//! Cliente da API (não-oficial) do VRChat.
//!
//! Base: https://api.vrchat.cloud/api/1
//! A sessão é mantida por cookies (`auth` e `twoFactorAuth`), guardados
//! num `reqwest::cookie::Jar` compartilhado e persistidos em disco pelo
//! estado do app para o login sobreviver a reinícios.
//!
//! Seja gentil com a API: nada de polling, User-Agent identificável e
//! paginação só sob demanda do usuário.
//!
//! Atenção (spec vrchatapi v1.21.0): bio, bioLinks, userIcon,
//! profilePicOverride e badges **saíram** de `CurrentUser`/`User`/
//! amigos/busca e moram em `GET`/`PUT /profile/{userId}`. O
//! `PUT /users/{id}` ignora esses campos (200 sem salvar);
//! status/statusDescription/pronouns continuam nele. Ver
//! `user_profile`, `current_user` e `update_profile`.

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use reqwest::cookie::{CookieStore, Jar};
use serde_json::{json, Value};
use std::sync::Arc;

use crate::state::{parse_json_lenient, Session};

pub const API_BASE: &str = "https://api.vrchat.cloud/api/1";

pub struct VrchatClient {
    client: reqwest::Client,
    jar: Arc<Jar>,
    user_agent: String,
}

/// Clone barato: o `reqwest::Client` e o jar de cookies são
/// compartilhados, então comandos assíncronos podem trabalhar com um
/// clone sem segurar o Mutex do estado durante a rede.
impl Clone for VrchatClient {
    fn clone(&self) -> Self {
        Self {
            client: self.client.clone(),
            jar: self.jar.clone(),
            user_agent: self.user_agent.clone(),
        }
    }
}

fn build_client(jar: Arc<Jar>, user_agent: &str) -> reqwest::Client {
    reqwest::Client::builder()
        .cookie_provider(jar)
        .user_agent(user_agent)
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
}

/// Primeira string não vazia entre as chaves dadas.
fn value_string(value: &Value, keys: &[&str]) -> Option<String> {
    for key in keys {
        if let Some(text) = value.get(key).and_then(|v| v.as_str()) {
            let text = text.trim();
            if !text.is_empty() {
                return Some(text.to_string());
            }
        }
    }
    None
}

/// Primeiro inteiro não negativo entre as chaves dadas (aceita número
/// ou string numérica).
fn value_u64(value: &Value, keys: &[&str]) -> Option<u64> {
    for key in keys {
        match value.get(key) {
            Some(Value::Number(n)) => {
                if let Some(u) = n.as_u64() {
                    return Some(u);
                }
                if let Some(f) = n.as_f64() {
                    if f >= 0.0 {
                        return Some(f as u64);
                    }
                }
            }
            Some(Value::String(text)) => {
                if let Ok(u) = text.trim().parse::<u64>() {
                    return Some(u);
                }
            }
            _ => {}
        }
    }
    None
}

/// Extrai tipo/região/dono das dicas na string da instância, ex.:
/// `12345~hidden(usr_...)~region(us)`, `12345~friends(usr_...)`,
/// `12345~private(usr_...)~canRequestInvite`, `12345~group(grp_...)`.
/// Sem dica de tipo, a instância é pública.
/// Retorna (tipo, região, dono).
fn parse_instance_hints(instance_id: &str) -> (Option<String>, Option<String>, Option<String>) {
    let mut kind: Option<String> = None;
    let mut region: Option<String> = None;
    let mut owner: Option<String> = None;
    let mut can_request_invite = false;
    let mut group_plus = false;
    for segment in instance_id.split('~') {
        let segment = segment.trim();
        let inside = |prefix: &str| -> Option<String> {
            segment
                .strip_prefix(prefix)
                .and_then(|rest| rest.strip_suffix(')'))
                .map(|inner| inner.trim().to_string())
                .filter(|inner| !inner.is_empty())
        };
        if let Some(id) = inside("hidden(") {
            kind = Some("friends+".to_string());
            owner = Some(id);
        } else if let Some(id) = inside("friends(") {
            kind = Some("friends".to_string());
            owner = Some(id);
        } else if let Some(id) = inside("private(") {
            kind = Some("invite".to_string());
            owner = Some(id);
        } else if let Some(id) = inside("group(") {
            kind = Some("group".to_string());
            owner = Some(id);
        } else if let Some(access) = inside("groupAccessType(") {
            if access == "plus" {
                group_plus = true;
            }
        } else if let Some(code) = inside("region(") {
            region = Some(code);
        } else if segment == "canRequestInvite" {
            can_request_invite = true;
        }
    }
    if kind.as_deref() == Some("invite") && can_request_invite {
        kind = Some("invite+".to_string());
    }
    if kind.as_deref() == Some("group") && group_plus {
        kind = Some("group+".to_string());
    }
    (kind, region, owner)
}

/// Nome de exibição limpo de uma instância: rejeita o código bruto
/// (`63339~group(grp_...)~...`), location, id puro e só-número — nesses
/// casos a interface mostra `#número` (ou o nome do grupo).
fn clean_instance_name(raw: Option<String>, instance_id: &str) -> Option<String> {
    let name = raw?;
    let name = name.trim();
    if name.is_empty()
        || name.contains('~')
        || name.starts_with("wrld_")
        || name == instance_id
        || name == "private"
        || name == "offline"
        || name.chars().all(|c| c.is_ascii_digit())
    {
        return None;
    }
    Some(name.to_string())
}

/// Grupo dono (`grp_...`) a partir dos campos conhecidos de um objeto
/// de instância (direto, aninhado em `group` ou como dono).
fn group_id_of(value: &Value, owner: &Option<String>) -> Option<String> {
    if let Some(id) = value_string(value, &["groupId", "group_id"]) {
        if id.starts_with("grp_") {
            return Some(id);
        }
    }
    if let Some(group) = value.get("group") {
        if let Some(id) = value_string(group, &["id", "groupId"]) {
            if id.starts_with("grp_") {
                return Some(id);
            }
        }
    }
    match owner {
        Some(id) if id.starts_with("grp_") => Some(id.clone()),
        _ => None,
    }
}

/// Remove o prefixo `<worldId>:` se o id vier como location completa.
fn strip_world_prefix(world_id: &str, id: &str) -> String {
    let prefix = format!("{}:", world_id);
    id.strip_prefix(&prefix)
        .unwrap_or(id)
        .trim()
        .to_string()
}

/// Ordena instâncias por lotação (maior antes; sem contagem por último).
fn sort_instances_by_users(instances: &mut [Value]) {
    instances.sort_by(|a, b| {
        let count_a = a.get("userCount").and_then(|v| v.as_u64());
        let count_b = b.get("userCount").and_then(|v| v.as_u64());
        match (count_a, count_b) {
            (Some(x), Some(y)) => y.cmp(&x),
            (Some(_), None) => std::cmp::Ordering::Less,
            (None, Some(_)) => std::cmp::Ordering::Greater,
            (None, None) => std::cmp::Ordering::Equal,
        }
    });
}

/// Valor "com conteúdo": string não vazia, array/objeto não vazio,
/// número/booleano sempre contam. `null` nunca conta.
fn is_nonempty_value(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::String(text) => !text.trim().is_empty(),
        Value::Array(items) => !items.is_empty(),
        Value::Object(map) => !map.is_empty(),
        _ => true,
    }
}

/// Mescla dois objetos (ex.: `/users/{id}` + `/auth/user`): o
/// `overlay` vence onde tiver conteúdo; onde o overlay vier vazio
/// (bio `""`, bioLinks `[]`, campo ausente), o valor do `base` é
/// mantido. É o conserto da bio que some: nem todo endpoint devolve
/// bio/bioLinks preenchidos, então preferimos o lado não vazio.
fn merge_user_objects(base: Value, overlay: Value) -> Value {
    match (base, overlay) {
        (Value::Object(mut base_map), Value::Object(overlay_map)) => {
            for (key, value) in overlay_map {
                let keep_base = !is_nonempty_value(&value)
                    && base_map
                        .get(&key)
                        .map(is_nonempty_value)
                        .unwrap_or(false);
                if !keep_base {
                    base_map.insert(key, value);
                }
            }
            Value::Object(base_map)
        }
        (base, overlay) => {
            if is_nonempty_value(&overlay) {
                overlay
            } else {
                base
            }
        }
    }
}

/// Campo que hoje mora no perfil público (`GET /profile/{id}`), não
/// mais em `CurrentUser`/`User`/amigos/busca (spec vrchatapi v1.21.0:
/// bio, bioLinks, userIcon, profilePicOverride e badges saíram desses
/// objetos). Tema/banner vêm com nomes variados (`theme*`/`banner*`),
/// então o prefixo conta.
fn is_profile_field(key: &str) -> bool {
    matches!(
        key,
        "bio"
            | "bioLinks"
            | "userIcon"
            | "iconUrl"
            | "profilePicOverride"
            | "badges"
            | "languages"
            | "pronouns"
            | "hasVrcPlus"
    ) || key.starts_with("theme")
        || key.starts_with("banner")
        || key.starts_with("profileTheme")
        || key.starts_with("profileBanner")
}

/// Desembrulha a resposta de `/profile/{id}`: objeto direto ou
/// aninhado em `profile`/`data` (com os campos do nível de cima
/// vencendo os aninhados). `None` se não for objeto.
fn profile_object(value: &Value) -> Option<Value> {
    let map = value.as_object()?;
    for nested_key in ["profile", "data"] {
        if let Some(nested) = map.get(nested_key).and_then(|v| v.as_object()) {
            let mut merged = nested.clone();
            for (key, item) in map {
                if key != nested_key {
                    merged.insert(key.clone(), item.clone());
                }
            }
            return Some(Value::Object(merged));
        }
    }
    Some(value.clone())
}

/// Mescla a resposta de `/profile/{id}` sobre um objeto de usuário
/// (`/users/{id}` e/ou `/auth/user`): os campos de perfil vencem
/// **mesmo vazios** (`bio: ""`, `bioLinks: []`, `userIcon: ""` são a
/// verdade atual — limpar a bio tem que aparecer limpa, sem o valor
/// antigo ressuscitar do outro endpoint). `null`/ausente não apaga o
/// que o base tinha. Campos fora da lista de perfil só entram se o
/// base não tiver a chave (nunca sobrescrevem displayName/status/
/// location etc. do objeto de usuário).
fn merge_profile_fields(base: Value, profile_response: &Value) -> Value {
    let Some(profile) = profile_object(profile_response) else {
        return base;
    };
    let Value::Object(profile_map) = profile else {
        return base;
    };
    let mut base_map = match base {
        Value::Object(map) => map,
        other => return other,
    };
    let mut user_icon_cleared = false;
    let mut profile_icon_url_nonempty = false;
    for (key, value) in profile_map {
        if value.is_null() {
            continue;
        }
        if is_profile_field(&key) {
            if key == "userIcon"
                && matches!(&value, Value::String(text) if text.trim().is_empty())
            {
                user_icon_cleared = true;
            }
            if key == "iconUrl"
                && matches!(&value, Value::String(text) if !text.trim().is_empty())
            {
                profile_icon_url_nonempty = true;
            }
            base_map.insert(key, value);
        } else {
            base_map.entry(key).or_insert(value);
        }
    }
    // Fallback de ícone: `iconUrl` acompanha `userIcon` quando o
    // perfil não traz um `iconUrl` próprio com conteúdo; ícone
    // limpo limpa o fallback também (senão a foto antiga volta).
    let icon_url = base_map
        .get("iconUrl")
        .and_then(|v| v.as_str())
        .map(|text| text.trim().to_string())
        .unwrap_or_default();
    let user_icon = base_map
        .get("userIcon")
        .and_then(|v| v.as_str())
        .map(|text| text.trim().to_string())
        .unwrap_or_default();
    if icon_url.is_empty() && !user_icon.is_empty() {
        base_map.insert("iconUrl".to_string(), Value::String(user_icon));
    } else if user_icon_cleared && user_icon.is_empty() && !profile_icon_url_nonempty {
        base_map.insert("iconUrl".to_string(), Value::String(String::new()));
    }
    Value::Object(base_map)
}

/// Extrai uma lista de uma resposta tolerante: array direto, objeto
/// com uma das chaves dadas, ou objeto-mapa de objetos.
fn extract_list(value: &Value, keys: &[&str]) -> Option<Vec<Value>> {
    if let Some(items) = value.as_array() {
        return Some(items.clone());
    }
    for key in keys {
        if let Some(items) = value.get(key).and_then(|v| v.as_array()) {
            return Some(items.clone());
        }
    }
    if let Some(map) = value.as_object() {
        let values: Vec<Value> = map
            .values()
            .filter(|v| v.is_object())
            .cloned()
            .collect();
        if !values.is_empty() {
            return Some(values);
        }
    }
    None
}

/// Primeira string http(s) encontrada nas chaves dadas, procurando
/// também em objetos/arrays aninhados (ex.: `versions[0].url` de um
/// arquivo). Chaves do nível atual têm prioridade sobre as aninhadas.
fn find_url_recursive(value: &Value, keys: &[&str], depth: usize) -> Option<String> {
    if let Some(text) = value_string(value, keys) {
        if text.starts_with("http://") || text.starts_with("https://") {
            return Some(text);
        }
    }
    if depth == 0 {
        return None;
    }
    match value {
        Value::Object(map) => {
            for child in map.values() {
                if let Some(found) = find_url_recursive(child, keys, depth - 1) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(items) => {
            for child in items {
                if let Some(found) = find_url_recursive(child, keys, depth - 1) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

/// Normaliza um item de galeria: preserva o objeto original e garante
/// `url`/`imageUrl` quando alguma chave conhecida traz a imagem.
/// String solta vira `{id: null, url, imageUrl}`.
fn normalize_gallery_image(item: &Value) -> Value {
    match item {
        Value::String(text) => json!({
            "id": Value::Null,
            "url": text,
            "imageUrl": text,
        }),
        Value::Object(_) => {
            let mut normalized = item.clone();
            let url = value_string(
                item,
                &[
                    "url",
                    "imageUrl",
                    "thumbnailImageUrl",
                    "src",
                    "fileUrl",
                    "downloadUrl",
                ],
            );
            if let (Some(url), Value::Object(map)) = (url, &mut normalized) {
                map.entry("url".to_string())
                    .or_insert_with(|| Value::String(url.clone()));
                map.entry("imageUrl".to_string())
                    .or_insert_with(|| Value::String(url));
            }
            normalized
        }
        _ => item.clone(),
    }
}

/// Normaliza grupos/entradas de favoritos para objetos com
/// `id`/`name`/`displayName`/`type`/`tags` (e `favoriteId` quando a
/// entrada é um favorito, não um grupo), preservando os campos
/// originais. Tags vistas em entradas de favorito sem grupo
/// correspondente ganham um grupo sintetizado, para a interface
/// conseguir agrupar mesmo quando a API só devolve as entradas.
fn normalize_favorite_groups(items: Vec<Value>, kind: &str) -> Vec<Value> {
    let mut normalized: Vec<Value> = Vec::new();
    let mut entry_tags: Vec<String> = Vec::new();
    for item in items {
        match item {
            Value::String(text) => {
                let text = text.trim().to_string();
                if text.is_empty() {
                    continue;
                }
                normalized.push(json!({
                    "id": text.clone(),
                    "name": text.clone(),
                    "displayName": text.clone(),
                    "type": kind,
                    "tags": [text],
                }));
            }
            Value::Object(_) => {
                let favorite_id = value_string(&item, &["favoriteId", "favorite_id"]);
                let tags: Vec<String> = item
                    .get("tags")
                    .and_then(|v| v.as_array())
                    .map(|list| {
                        list.iter()
                            .filter_map(|t| t.as_str())
                            .map(|t| t.trim().to_string())
                            .filter(|t| !t.is_empty())
                            .collect()
                    })
                    .unwrap_or_default();
                if favorite_id.is_some() {
                    for tag in &tags {
                        if !entry_tags.contains(tag) {
                            entry_tags.push(tag.clone());
                        }
                    }
                }
                let name = value_string(&item, &["name", "displayName", "title"])
                    .or_else(|| tags.first().cloned());
                let display_name =
                    value_string(&item, &["displayName", "name", "title"]).or_else(|| name.clone());
                let id = value_string(&item, &["id"])
                    .or_else(|| name.clone())
                    .or_else(|| favorite_id.clone());
                let mut object = item.clone();
                if let Value::Object(map) = &mut object {
                    if let Some(id) = id {
                        map.entry("id".to_string())
                            .or_insert_with(|| Value::String(id));
                    }
                    if let Some(name) = name {
                        map.entry("name".to_string())
                            .or_insert_with(|| Value::String(name));
                    }
                    if let Some(display_name) = display_name {
                        map.entry("displayName".to_string())
                            .or_insert_with(|| Value::String(display_name));
                    }
                    map.entry("type".to_string())
                        .or_insert_with(|| Value::String(kind.to_string()));
                    map.entry("tags".to_string())
                        .or_insert_with(|| json!(tags));
                }
                normalized.push(object);
            }
            _ => {}
        }
    }
    // Grupos sintetizados a partir das tags das entradas.
    for tag in entry_tags {
        let already_group = normalized.iter().any(|entry| {
            entry.get("favoriteId").is_none()
                && (value_string(entry, &["name"]).as_deref() == Some(tag.as_str())
                    || value_string(entry, &["id"]).as_deref() == Some(tag.as_str()))
        });
        if !already_group {
            normalized.push(json!({
                "id": tag.clone(),
                "name": tag.clone(),
                "displayName": tag.clone(),
                "type": kind,
                "tags": [tag],
            }));
        }
    }
    normalized
}

/// Só os campos permitidos de um objeto de edição, preservando
/// valores vazios (`""`, `[]`) para limpar campo ser possível.
/// `null` é descartado (a API costuma recusar).
fn pick_allowed_fields(fields: &Value, allowed: &[&str]) -> Value {
    let mut body = serde_json::Map::new();
    if let Value::Object(map) = fields {
        for key in allowed {
            if let Some(value) = map.get(*key) {
                if !value.is_null() {
                    body.insert(key.to_string(), value.clone());
                }
            }
        }
    }
    Value::Object(body)
}

/// Completa campos ausentes/vazios do objeto com os valores enviados
/// (quando a resposta da API vem vazia e não deu para reler).
fn fill_missing_fields(mut object: Value, sent: &Value) -> Value {
    if let (Value::Object(map), Value::Object(sent_map)) = (&mut object, sent) {
        for (key, value) in sent_map {
            let current = map.get(key).cloned().unwrap_or(Value::Null);
            if !is_nonempty_value(&current) && is_nonempty_value(value) {
                map.insert(key.clone(), value.clone());
            }
        }
    }
    object
}

/// Decodifica base64 de imagem vindo da interface (aceita prefixo
/// `data:...;base64,` e quebras de linha).
fn decode_base64_image(data_base64: &str) -> Result<Vec<u8>, String> {
    let mut text = data_base64.trim();
    if let Some(rest) = text.strip_prefix("data:") {
        if let Some((_, payload)) = rest.split_once(',') {
            text = payload;
        }
    }
    let cleaned: String = text.chars().filter(|c| !c.is_whitespace()).collect();
    BASE64
        .decode(cleaned.as_bytes())
        .or_else(|_| {
            base64::engine::general_purpose::URL_SAFE.decode(cleaned.as_bytes())
        })
        .map_err(|_| "A imagem enviada não está em base64 válido.".to_string())
}

/// Nome de arquivo seguro para o multipart (só o nome base).
fn sanitize_file_name(file_name: &str) -> String {
    let base = file_name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("")
        .trim()
        .to_string();
    if base.is_empty() {
        "imagem.png".to_string()
    } else {
        base
    }
}

/// MIME provável pela extensão, quando a interface não informa.
fn guess_image_mime(file_name: &str) -> &'static str {
    let lower = file_name.to_lowercase();
    if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        "image/jpeg"
    } else if lower.ends_with(".gif") {
        "image/gif"
    } else if lower.ends_with(".webp") {
        "image/webp"
    } else {
        "image/png"
    }
}

/// Grupo/tag padrão de favorito por tipo (nomes internos do VRChat).
fn default_favorite_group(kind: &str) -> &'static str {
    match kind {
        "world" => "worlds1",
        "friend" => "friends0",
        _ => "avatars1",
    }
}

impl VrchatClient {
    pub fn new(user_agent: String) -> Self {
        let jar = Arc::new(Jar::default());
        let client = build_client(jar.clone(), &user_agent);
        Self {
            client,
            jar,
            user_agent,
        }
    }

    /// Troca o User-Agent (ex.: usuário preencheu o contato nas
    /// configurações) mantendo os cookies de sessão.
    pub fn set_user_agent(&mut self, user_agent: String) {
        if user_agent != self.user_agent {
            self.user_agent = user_agent;
            self.client = build_client(self.jar.clone(), &self.user_agent);
        }
    }

    /// Restaura cookies salvos em disco.
    pub fn restore_session(&mut self, session: &Session) {
        let url: reqwest::Url = API_BASE.parse().expect("API_BASE é uma URL válida");
        if let Some(auth) = &session.auth {
            self.jar.add_cookie_str(
                &format!("auth={}; Domain=api.vrchat.cloud; Path=/", auth),
                &url,
            );
        }
        if let Some(two) = &session.two_factor_auth {
            self.jar.add_cookie_str(
                &format!("twoFactorAuth={}; Domain=api.vrchat.cloud; Path=/", two),
                &url,
            );
        }
    }

    /// Extrai os cookies atuais para persistir em disco.
    pub fn extract_session(&self) -> Session {
        let url: reqwest::Url = API_BASE.parse().expect("API_BASE é uma URL válida");
        let mut session = Session::default();
        if let Some(header) = self.jar.cookies(&url) {
            if let Ok(text) = header.to_str() {
                for pair in text.split(';') {
                    let pair = pair.trim();
                    if let Some(value) = pair.strip_prefix("auth=") {
                        session.auth = Some(value.to_string());
                    } else if let Some(value) = pair.strip_prefix("twoFactorAuth=") {
                        session.two_factor_auth = Some(value.to_string());
                    }
                }
            }
        }
        session
    }

    /// Limpa os cookies (logout local).
    pub fn clear_cookies(&mut self) {
        self.jar = Arc::new(Jar::default());
        self.client = build_client(self.jar.clone(), &self.user_agent);
    }

    async fn parse_response(&self, resp: reqwest::Response) -> Result<Value, String> {
        let status = resp.status();
        let text = resp.text().await.map_err(|e| e.to_string())?;
        if status.is_success() {
            if text.trim().is_empty() {
                return Ok(json!({}));
            }
            parse_json_lenient(&text)
                .map_err(|e| format!("Resposta inválida da API do VRChat: {}", e))
        } else {
            let excerpt: String = text.chars().take(300).collect();
            // A API devolve {"error":{"message":"...","status_code":401}}
            let message = parse_json_lenient(&text)
                .ok()
                .and_then(|v| {
                    v.get("error")
                        .and_then(|e| e.get("message"))
                        .and_then(|m| m.as_str())
                        .map(|s| s.to_string())
                })
                .unwrap_or(excerpt);
            Err(format!("VRChat respondeu {}: {}", status.as_u16(), message))
        }
    }

    async fn get(&self, path: &str) -> Result<Value, String> {
        let resp = self
            .client
            .get(format!("{}{}", API_BASE, path))
            .send()
            .await
            .map_err(|e| format!("Falha de rede ao falar com o VRChat: {}", e))?;
        self.parse_response(resp).await
    }

    async fn post_json(&self, path: &str, body: &Value) -> Result<Value, String> {
        let resp = self
            .client
            .post(format!("{}{}", API_BASE, path))
            .json(body)
            .send()
            .await
            .map_err(|e| format!("Falha de rede ao falar com o VRChat: {}", e))?;
        self.parse_response(resp).await
    }

    async fn put_json(&self, path: &str, body: &Value) -> Result<Value, String> {
        let resp = self
            .client
            .put(format!("{}{}", API_BASE, path))
            .json(body)
            .send()
            .await
            .map_err(|e| format!("Falha de rede ao falar com o VRChat: {}", e))?;
        self.parse_response(resp).await
    }

    async fn put_empty(&self, path: &str) -> Result<Value, String> {
        let resp = self
            .client
            .put(format!("{}{}", API_BASE, path))
            .send()
            .await
            .map_err(|e| format!("Falha de rede ao falar com o VRChat: {}", e))?;
        self.parse_response(resp).await
    }

    async fn delete(&self, path: &str) -> Result<Value, String> {
        let resp = self
            .client
            .delete(format!("{}{}", API_BASE, path))
            .send()
            .await
            .map_err(|e| format!("Falha de rede ao falar com o VRChat: {}", e))?;
        self.parse_response(resp).await
    }

    /// Requisição genérica com corpo JSON opcional (usada nas
    /// tentativas tolerantes de endpoints pouco documentados).
    async fn send_json(
        &self,
        method: &str,
        path: &str,
        body: Option<&Value>,
    ) -> Result<Value, String> {
        let url = format!("{}{}", API_BASE, path);
        let request = match method {
            "POST" => self.client.post(url),
            "PUT" => self.client.put(url),
            "DELETE" => self.client.delete(url),
            _ => self.client.get(url),
        };
        let request = match body {
            Some(body) => request.json(body),
            None => request,
        };
        let resp = request
            .send()
            .await
            .map_err(|e| format!("Falha de rede ao falar com o VRChat: {}", e))?;
        self.parse_response(resp).await
    }

    /// Tenta cada `(método, caminho, corpo)` até um dar certo.
    /// Se todos falharem, devolve o último erro.
    async fn try_attempts(
        &self,
        attempts: Vec<(&str, String, Option<Value>)>,
    ) -> Result<Value, String> {
        let mut last_error = "Nenhuma tentativa foi feita.".to_string();
        for (method, path, body) in attempts {
            match self.send_json(method, &path, body.as_ref()).await {
                Ok(value) => return Ok(value),
                Err(error) => last_error = error,
            }
        }
        Err(last_error)
    }

    /// Login com usuário/senha (Basic auth em GET /auth/user).
    /// Retorna `{ status: "ok", user }` ou
    /// `{ status: "2fa", methods: ["totp", "emailOtp", ...] }`.
    pub async fn login(&self, username: &str, password: &str) -> Result<Value, String> {
        let credentials = format!(
            "{}:{}",
            urlencoding::encode(username),
            urlencoding::encode(password)
        );
        let basic = BASE64.encode(credentials.as_bytes());
        let resp = self
            .client
            .get(format!("{}/auth/user", API_BASE))
            .header(reqwest::header::AUTHORIZATION, format!("Basic {}", basic))
            .send()
            .await
            .map_err(|e| format!("Falha de rede ao falar com o VRChat: {}", e))?;
        let value = self.parse_response(resp).await?;
        if let Some(methods) = value.get("requiresTwoFactorAuth") {
            return Ok(json!({
                "status": "2fa",
                "methods": methods.clone(),
            }));
        }
        let user = self.enrich_self(value).await;
        Ok(json!({ "status": "ok", "user": user }))
    }

    /// Verifica o código de dois fatores.
    /// `method`: "totp" | "emailOtp" | "otp".
    pub async fn verify_2fa(&self, code: &str, method: &str) -> Result<Value, String> {
        let endpoint = match method {
            "totp" => "totp",
            "emailOtp" => "emailOtp",
            _ => "otp",
        };
        let resp = self
            .client
            .post(format!(
                "{}/auth/twofactorauth/{}/verify",
                API_BASE, endpoint
            ))
            .json(&json!({ "code": code }))
            .send()
            .await
            .map_err(|e| format!("Falha de rede ao falar com o VRChat: {}", e))?;
        let value = self.parse_response(resp).await?;
        let verified = value
            .get("verified")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        if !verified {
            return Err("Código de verificação não aceito pelo VRChat.".to_string());
        }
        let user = self.current_user().await?;
        Ok(json!({ "status": "ok", "user": user }))
    }

    pub async fn logout(&self) -> Result<Value, String> {
        let resp = self
            .client
            .put(format!("{}/logout", API_BASE))
            .send()
            .await
            .map_err(|e| format!("Falha de rede ao falar com o VRChat: {}", e))?;
        // Mesmo se a API reclamar, o logout local acontece no chamador.
        let _ = self.parse_response(resp).await;
        Ok(json!({ "status": "ok" }))
    }

    /// Perfil público (`GET /profile/{id}`), onde bio/bioLinks/
    /// userIcon/badges/tema moram hoje. `as_self` adiciona
    /// `?asSelf=true` (visão do próprio dono). Tolerante: qualquer
    /// falha vira `None` e quem chama segue com o comportamento
    /// antigo (só `/users/{id}` + `/auth/user`).
    async fn fetch_public_profile(&self, id: &str, as_self: bool) -> Option<Value> {
        let path = if as_self {
            format!("/profile/{}?asSelf=true", urlencoding::encode(id))
        } else {
            format!("/profile/{}", urlencoding::encode(id))
        };
        match self.get(&path).await {
            Ok(value) if value.is_object() => Some(value),
            _ => None,
        }
    }

    /// Completa o objeto do próprio usuário (`/auth/user`):
    /// 1. mescla um `GET /users/{id}` fresco (campos privados do
    ///    `/auth/user` — email, location, ... — vencem onde tiverem
    ///    conteúdo, como antes);
    /// 2. por cima, `GET /profile/{id}?asSelf=true`, cujos campos
    ///    (bio, bioLinks, userIcon/iconUrl, badges, tema/banner,
    ///    languages, pronouns, hasVrcPlus) vencem mesmo vazios.
    /// Falha em qualquer etapa extra não quebra nada: volta o que
    /// deu para montar (no pior caso, só o `/auth/user`).
    async fn enrich_self(&self, auth_user: Value) -> Value {
        let Some(id) = value_string(&auth_user, &["id"]) else {
            return auth_user;
        };
        let mut merged = auth_user;
        if let Ok(user) = self
            .get(&format!("/users/{}", urlencoding::encode(&id)))
            .await
        {
            if user.is_object() {
                merged = merge_user_objects(user, merged);
            }
        }
        if let Some(profile) = self.fetch_public_profile(&id, true).await {
            merged = merge_profile_fields(merged, &profile);
        }
        merged
    }

    pub async fn current_user(&self) -> Result<Value, String> {
        let auth_user = self.get("/auth/user").await?;
        Ok(self.enrich_self(auth_user).await)
    }

    /// Amigos (online por padrão; `offline=true` traz os offline).
    /// Pagina de 100 em 100 até acabar (com teto de segurança).
    pub async fn friends(&self, offline: bool) -> Result<Value, String> {
        let mut all: Vec<Value> = Vec::new();
        let mut offset = 0usize;
        loop {
            let path = format!(
                "/auth/user/friends?n=100&offset={}&offline={}",
                offset, offline
            );
            let page = self.get(&path).await?;
            let items = page.as_array().cloned().unwrap_or_default();
            let count = items.len();
            all.extend(items);
            if count < 100 || all.len() >= 1000 {
                break;
            }
            offset += 100;
        }
        Ok(Value::Array(all))
    }

    /// Perfil de um usuário: `GET /users/{id}` fresco mesclado com
    /// `GET /profile/{id}` (bio/bioLinks/userIcon/iconUrl/badges/
    /// tema/banner/languages/pronouns/hasVrcPlus vêm do perfil e
    /// vencem, mesmo vazios). Se for o próprio usuário logado
    /// (conferido em `/auth/user`), mescla também os campos
    /// privados do `/auth/user` e pede o perfil com `?asSelf=true`.
    /// Falha no `/profile` não quebra nada: volta o comportamento
    /// antigo (`/users/{id}`, + `/auth/user` se for o próprio).
    pub async fn user_profile(&self, id: &str) -> Result<Value, String> {
        let user = self
            .get(&format!("/users/{}", urlencoding::encode(id)))
            .await?;
        let mut merged = user;
        let mut is_self = false;
        if let Ok(auth_user) = self.get("/auth/user").await {
            if value_string(&auth_user, &["id"]).as_deref() == Some(id)
                && auth_user.is_object()
            {
                is_self = true;
                merged = merge_user_objects(merged, auth_user);
            }
        }
        if let Some(profile) = self.fetch_public_profile(id, is_self).await {
            merged = merge_profile_fields(merged, &profile);
        }
        Ok(merged)
    }

    async fn paginated(&self, base_path: &str) -> Result<Value, String> {
        let mut all: Vec<Value> = Vec::new();
        let mut offset = 0usize;
        loop {
            let separator = if base_path.contains('?') { '&' } else { '?' };
            let path = format!("{}{}n=100&offset={}", base_path, separator, offset);
            let page = self.get(&path).await?;
            let items = page.as_array().cloned().unwrap_or_default();
            let count = items.len();
            all.extend(items);
            if count < 100 || all.len() >= 1000 {
                break;
            }
            offset += 100;
        }
        Ok(Value::Array(all))
    }

    pub async fn my_avatars(&self) -> Result<Value, String> {
        self.paginated("/avatars?user=me&releaseStatus=all&sort=updated")
            .await
    }

    /// Detalhes completos do avatar, sem cortar nenhum campo:
    /// `unityPackages` (com performance/rating por plataforma),
    /// tags, styles, contentWarnings etc. vão inteiros para a
    /// interface.
    pub async fn avatar_details(&self, id: &str) -> Result<Value, String> {
        self.get(&format!("/avatars/{}", urlencoding::encode(id)))
            .await
    }

    pub async fn select_avatar(&self, id: &str) -> Result<Value, String> {
        let resp = self
            .client
            .put(format!(
                "{}/avatars/{}/select",
                API_BASE,
                urlencoding::encode(id)
            ))
            .send()
            .await
            .map_err(|e| format!("Falha de rede ao falar com o VRChat: {}", e))?;
        self.parse_response(resp).await
    }

    pub async fn favorite_avatars(&self) -> Result<Value, String> {
        self.paginated("/avatars/favorites").await
    }

    pub async fn my_worlds(&self) -> Result<Value, String> {
        self.paginated("/worlds?user=me&releaseStatus=all&sort=updated")
            .await
    }

    pub async fn world_details(&self, id: &str) -> Result<Value, String> {
        self.get(&format!("/worlds/{}", urlencoding::encode(id)))
            .await
    }

    pub async fn favorite_worlds(&self) -> Result<Value, String> {
        self.paginated("/worlds/favorites").await
    }

    // -- Perfis, busca e conteúdo de outros usuários ---------------------

    /// Grupos de um usuário. Erro vira lista vazia (nem todo perfil
    /// expõe grupos; a interface só esconde a seção).
    pub async fn user_groups(&self, id: &str) -> Result<Value, String> {
        match self
            .get(&format!("/users/{}/groups", urlencoding::encode(id)))
            .await
        {
            Ok(value) => Ok(value),
            Err(_) => Ok(json!([])),
        }
    }

    /// Detalhes de um grupo (`GET /groups/{id}`). Tolerante: qualquer
    /// erro (404, sem permissão, id vazio) vira `null` e a interface
    /// só usa o fallback (`#número` da instância).
    pub async fn group_details(&self, id: &str) -> Value {
        let id = id.trim();
        if id.is_empty() {
            return Value::Null;
        }
        match self
            .get(&format!("/groups/{}", urlencoding::encode(id)))
            .await
        {
            Ok(value) if value.is_object() => value,
            _ => Value::Null,
        }
    }

    /// Badges de um usuário. Endpoint pouco documentado: qualquer erro
    /// (404, formato estranho) vira lista vazia e a interface só esconde
    /// a seção. Aceita array direto ou objeto com `badges`/`items`.
    pub async fn user_badges(&self, id: &str) -> Result<Value, String> {
        match self
            .get(&format!("/users/{}/badges", urlencoding::encode(id)))
            .await
        {
            Ok(value) => {
                if value.is_array() {
                    return Ok(value);
                }
                for key in ["badges", "items"] {
                    if let Some(list) = value.get(key).and_then(|v| v.as_array()) {
                        return Ok(Value::Array(list.clone()));
                    }
                }
                Ok(json!([]))
            }
            Err(_) => Ok(json!([])),
        }
    }

    pub async fn user_avatars(&self, id: &str) -> Result<Value, String> {
        let path = format!(
            "/avatars?userId={}&releaseStatus=public&sort=updated",
            urlencoding::encode(id)
        );
        match self.paginated(&path).await {
            Ok(value) => Ok(value),
            Err(_) => Ok(json!([])),
        }
    }

    pub async fn user_worlds(&self, id: &str) -> Result<Value, String> {
        let path = format!(
            "/worlds?userId={}&releaseStatus=public&sort=updated",
            urlencoding::encode(id)
        );
        match self.paginated(&path).await {
            Ok(value) => Ok(value),
            Err(_) => Ok(json!([])),
        }
    }

    pub async fn search_users(&self, query: &str) -> Result<Value, String> {
        self.get(&format!(
            "/users?search={}&n=60",
            urlencoding::encode(query)
        ))
        .await
    }

    pub async fn search_avatars(&self, query: &str, sort: &str) -> Result<Value, String> {
        let sort = if sort.trim().is_empty() {
            "updated"
        } else {
            sort.trim()
        };
        self.get(&format!(
            "/avatars?search={}&releaseStatus=public&n=60&sort={}",
            urlencoding::encode(query),
            urlencoding::encode(sort)
        ))
        .await
    }

    pub async fn search_worlds(&self, query: &str, sort: &str) -> Result<Value, String> {
        let sort = if sort.trim().is_empty() {
            "popularity"
        } else {
            sort.trim()
        };
        self.get(&format!(
            "/worlds?search={}&releaseStatus=public&n=60&sort={}",
            urlencoding::encode(query),
            urlencoding::encode(sort)
        ))
        .await
    }

    /// Lista de mundos públicos com parâmetros crus já montados.
    async fn worlds_query(&self, params: &str) -> Result<Value, String> {
        self.get(&format!(
            "/worlds?releaseStatus=public&n=20&offset=0&{params}"
        ))
        .await
    }

    /// Descobrir mundos: uma categoria por chamada (fileiras da aba
    /// Descobrir mundos). Parâmetros da API não-oficial de mundos:
    /// `featured`, `sort`, `tag`, `n` e `offset`, sempre só públicos.
    /// Categorias sazonais do site são curadoria interna e não são
    /// expostas — não tentamos reproduzi-las.
    pub async fn discover_worlds(&self, category: &str) -> Result<Value, String> {
        // (query principal, query reserva se a principal vier vazia/falhar)
        let (primary, fallback): (&str, Option<&str>) = match category {
            "destaque" => ("featured=true&sort=popularity", None),
            "populares" => ("sort=popularity", None),
            "ativos" => ("sort=heat", None),
            "novos" => ("sort=publicationDate", Some("sort=_created_at")),
            "avatar" => (
                "tag=system_avatar_world&sort=popularity",
                Some("tag=avatar&sort=popularity"),
            ),
            "jogos" => ("tag=game&sort=popularity", None),
            "relaxar" => (
                "tag=chill&sort=popularity",
                Some("tag=social&sort=popularity"),
            ),
            other => return Err(format!("Categoria de descoberta desconhecida: {other}")),
        };
        match self.worlds_query(primary).await {
            Ok(value) => {
                let empty = value.as_array().map(|list| list.is_empty()).unwrap_or(false);
                if empty {
                    if let Some(reserve) = fallback {
                        if let Ok(reserve_value) = self.worlds_query(reserve).await {
                            return Ok(reserve_value);
                        }
                    }
                }
                Ok(value)
            }
            Err(err) => match fallback {
                Some(reserve) => self.worlds_query(reserve).await.map_err(|_| err),
                None => Err(err),
            },
        }
    }

    // -- Favoritos --------------------------------------------------------

    /// Bibliotecas (grupos) de favoritos. `kind`: "avatar" |
    /// "world" | "friend". Tolerante: tenta os endpoints conhecidos
    /// de grupos e, se eles não trouxerem as entradas de favorito
    /// (favoriteId + tags), completa com `GET /favorites?type=`.
    /// Retorna sempre um array normalizado (ver
    /// `normalize_favorite_groups`); falha total vira lista vazia.
    pub async fn favorite_groups(&self, kind: &str) -> Result<Value, String> {
        if !matches!(kind, "avatar" | "world" | "friend") {
            return Err(format!("Tipo de favorito desconhecido: {}", kind));
        }
        let mut items: Vec<Value> = Vec::new();
        for path in [
            format!("/favorites/groups?type={}", urlencoding::encode(kind)),
            format!("/favorite/groups?type={}", urlencoding::encode(kind)),
        ] {
            if let Ok(value) = self.get(&path).await {
                if let Some(list) = extract_list(&value, &["groups", "items", "data"]) {
                    items.extend(list);
                    break;
                }
            }
        }
        let has_entries = items
            .iter()
            .any(|item| value_string(item, &["favoriteId", "favorite_id"]).is_some());
        if !has_entries {
            let path = format!("/favorites?type={}", urlencoding::encode(kind));
            if let Ok(value) = self.paginated(&path).await {
                if let Some(list) = extract_list(&value, &["favorites", "items", "data"]) {
                    items.extend(list);
                }
            }
        }
        Ok(Value::Array(normalize_favorite_groups(items, kind)))
    }

    /// Favorita um item, opcionalmente numa biblioteca escolhida
    /// (`group` = nome/tag interno do grupo, ex.: "avatars2").
    /// Sem grupo, usa o padrão do tipo.
    pub async fn add_favorite(
        &self,
        kind: &str,
        id: &str,
        group: Option<&str>,
    ) -> Result<Value, String> {
        if !matches!(kind, "avatar" | "world" | "friend") {
            return Err(format!("Tipo de favorito desconhecido: {}", kind));
        }
        let group = group
            .map(|g| g.trim())
            .filter(|g| !g.is_empty())
            .unwrap_or_else(|| default_favorite_group(kind));
        self.post_json(
            "/favorites",
            &json!({ "type": kind, "favoriteId": id, "tags": [group] }),
        )
        .await
        .map_err(|e| format!("Não consegui favoritar na biblioteca \"{}\": {}", group, e))
    }

    /// Cria uma biblioteca de favoritos. A API não-oficial pode não
    /// permitir isso fora do cliente oficial; se todos os endpoints
    /// conhecidos recusarem, o erro diz isso claramente.
    pub async fn create_favorite_group(
        &self,
        kind: &str,
        name: &str,
    ) -> Result<Value, String> {
        let name = name.trim();
        if name.is_empty() {
            return Err("Informe o nome da nova biblioteca de favoritos.".to_string());
        }
        let body = json!({ "type": kind, "name": name, "displayName": name });
        let attempts = vec![
            ("POST", "/favorites/groups".to_string(), Some(body.clone())),
            ("POST", "/favorite/groups".to_string(), Some(body)),
        ];
        match self.try_attempts(attempts).await {
            Ok(value) => {
                let mut group = if value.is_object() {
                    normalize_favorite_groups(vec![value], kind)
                        .into_iter()
                        .next()
                        .unwrap_or_else(|| json!({}))
                } else {
                    json!({})
                };
                if let Value::Object(map) = &mut group {
                    map.entry("id".to_string())
                        .or_insert_with(|| Value::String(name.to_string()));
                    map.entry("name".to_string())
                        .or_insert_with(|| Value::String(name.to_string()));
                    map.entry("displayName".to_string())
                        .or_insert_with(|| Value::String(name.to_string()));
                    map.entry("type".to_string())
                        .or_insert_with(|| Value::String(kind.to_string()));
                    map.entry("tags".to_string())
                        .or_insert_with(|| json!([name]));
                    map.insert("status".to_string(), json!("ok"));
                }
                Ok(group)
            }
            Err(error) => Err(format!(
                "Não consegui criar a biblioteca \"{}\". A API do VRChat pode não permitir criar bibliotecas de favoritos fora do cliente oficial. Detalhe: {}",
                name, error
            )),
        }
    }

    /// Renomeia uma biblioteca de favoritos (`group` = nome/tag
    /// interno atual). Tolerante nos endpoints; erro honesto se a
    /// API recusar todos.
    pub async fn rename_favorite_group(
        &self,
        kind: &str,
        group: &str,
        name: &str,
    ) -> Result<Value, String> {
        let group = group.trim();
        let name = name.trim();
        if group.is_empty() || name.is_empty() {
            return Err("Informe a biblioteca e o novo nome.".to_string());
        }
        let encoded = urlencoding::encode(group).into_owned();
        let body = json!({ "type": kind, "name": group, "displayName": name });
        let attempts = vec![
            (
                "PUT",
                format!("/favorites/groups/{}/{}", urlencoding::encode(kind), encoded),
                Some(body.clone()),
            ),
            (
                "PUT",
                format!("/favorites/groups/{}", encoded),
                Some(body.clone()),
            ),
            (
                "PUT",
                format!("/favorite/groups/{}", encoded),
                Some(body.clone()),
            ),
            ("PUT", "/favorites/groups".to_string(), Some(body)),
        ];
        match self.try_attempts(attempts).await {
            Ok(_) => Ok(json!({
                "status": "ok",
                "id": group,
                "name": group,
                "displayName": name,
                "type": kind,
                "tags": [group],
            })),
            Err(error) => Err(format!(
                "Não consegui renomear a biblioteca \"{}\" para \"{}\". A API do VRChat pode não permitir isso fora do cliente oficial. Detalhe: {}",
                group, name, error
            )),
        }
    }

    /// Apaga uma biblioteca de favoritos (`group` = nome/tag
    /// interno). Tolerante nos endpoints; erro honesto se a API
    /// recusar todos.
    pub async fn delete_favorite_group(
        &self,
        kind: &str,
        group: &str,
    ) -> Result<Value, String> {
        let group = group.trim();
        if group.is_empty() {
            return Err("Informe qual biblioteca apagar.".to_string());
        }
        let encoded = urlencoding::encode(group).into_owned();
        let attempts = vec![
            (
                "DELETE",
                format!(
                    "/favorites/groups/{}/{}",
                    urlencoding::encode(kind),
                    encoded
                ),
                None,
            ),
            (
                "DELETE",
                format!(
                    "/favorites/groups/{}?type={}",
                    encoded,
                    urlencoding::encode(kind)
                ),
                None,
            ),
            (
                "DELETE",
                format!(
                    "/favorite/groups/{}?type={}",
                    encoded,
                    urlencoding::encode(kind)
                ),
                None,
            ),
            (
                "DELETE",
                format!(
                    "/favorites/groups?type={}&name={}",
                    urlencoding::encode(kind),
                    encoded
                ),
                None,
            ),
        ];
        match self.try_attempts(attempts).await {
            Ok(_) => Ok(json!({ "status": "ok", "deleted": group, "type": kind })),
            Err(error) => Err(format!(
                "Não consegui apagar a biblioteca \"{}\". A API do VRChat pode não permitir isso fora do cliente oficial. Detalhe: {}",
                group, error
            )),
        }
    }

    pub async fn remove_favorite(&self, kind: &str, id: &str) -> Result<Value, String> {
        self.delete(&format!(
            "/favorites/{}/{}",
            urlencoding::encode(kind),
            urlencoding::encode(id)
        ))
        .await
    }

    // -- Edição / exclusão do próprio conteúdo e perfil -------------------

    /// Atualiza um avatar próprio. Só repassa os campos editáveis
    /// conhecidos (incluindo vazios, para limpar descrição/tags) e
    /// devolve o avatar fresco (`GET /avatars/{id}`) quando der.
    pub async fn update_avatar(&self, id: &str, fields: &Value) -> Result<Value, String> {
        const ALLOWED: [&str; 11] = [
            "name",
            "description",
            "releaseStatus",
            "tags",
            "contentWarnings",
            "styles",
            "primaryStyle",
            "secondaryStyle",
            "acknowledgements",
            "imageUrl",
            "thumbnailImageUrl",
        ];
        let body = pick_allowed_fields(fields, &ALLOWED);
        if body.as_object().map(|map| map.is_empty()).unwrap_or(true) {
            return Err(
                "Nenhum campo editável do avatar foi informado (nome, descrição, visibilidade, tags, avisos de conteúdo, estilos, agradecimentos ou imagem)."
                    .to_string(),
            );
        }
        let updated = self
            .put_json(&format!("/avatars/{}", urlencoding::encode(id)), &body)
            .await
            .map_err(|e| format!("Não consegui atualizar o avatar: {}", e))?;
        match self.avatar_details(id).await {
            Ok(details) if details.is_object() => {
                Ok(merge_user_objects(updated, details))
            }
            _ => Ok(fill_missing_fields(updated, &body)),
        }
    }

    /// Galeria de imagens do avatar. Nunca falha: tenta os
    /// endpoints conhecidos e os campos de galeria do próprio
    /// objeto do avatar. Retorna
    /// `{available, images, note, imageUrl, thumbnailImageUrl}`;
    /// sem galeria acessível, `available=false` e `note` explica.
    pub async fn avatar_gallery(&self, id: &str) -> Value {
        let encoded = urlencoding::encode(id).into_owned();
        let mut errors: Vec<String> = Vec::new();
        for path in [
            format!("/avatars/{}/gallery", encoded),
            format!("/avatars/{}/images", encoded),
        ] {
            match self.get(&path).await {
                Ok(value) => {
                    if let Some(list) =
                        extract_list(&value, &["images", "gallery", "items", "data", "results"])
                    {
                        let images: Vec<Value> =
                            list.iter().map(normalize_gallery_image).collect();
                        return json!({
                            "available": true,
                            "images": images,
                            "note": Value::Null,
                            "imageUrl": Value::Null,
                            "thumbnailImageUrl": Value::Null,
                        });
                    }
                    errors.push(format!("{} respondeu num formato desconhecido", path));
                }
                Err(error) => errors.push(error),
            }
        }
        // Campos de galeria no próprio objeto do avatar.
        let mut image_url = Value::Null;
        let mut thumbnail_url = Value::Null;
        if let Ok(avatar) = self.avatar_details(id).await {
            image_url = avatar.get("imageUrl").cloned().unwrap_or(Value::Null);
            thumbnail_url = avatar
                .get("thumbnailImageUrl")
                .cloned()
                .unwrap_or(Value::Null);
            for key in ["gallery", "galleryImages", "images", "imageGallery", "photos"] {
                if let Some(list) = avatar.get(key).and_then(|v| v.as_array()) {
                    let images: Vec<Value> =
                        list.iter().map(normalize_gallery_image).collect();
                    return json!({
                        "available": true,
                        "images": images,
                        "note": Value::Null,
                        "imageUrl": image_url,
                        "thumbnailImageUrl": thumbnail_url,
                    });
                }
            }
        }
        let detail = errors
            .first()
            .map(|e| format!(" Detalhe: {}", e))
            .unwrap_or_default();
        json!({
            "available": false,
            "images": [],
            "note": format!(
                "A API do VRChat não expôs uma galeria de imagens para este avatar (os endpoints de galeria não responderam e o avatar não traz campo de galeria).{}",
                detail
            ),
            "imageUrl": image_url,
            "thumbnailImageUrl": thumbnail_url,
        })
    }

    /// Sobe uma imagem (`POST /file/image`, multipart) e devolve
    /// `(url, fileId, resposta crua)`. Nomes de campo do formulário
    /// são tentados em ordem ("file", "image", "upload"); só repete
    /// com outro nome se a API recusar o formato (4xx).
    async fn upload_image_file(
        &self,
        file_name: &str,
        data_base64: &str,
        mime: &str,
    ) -> Result<(String, Option<String>, Value), String> {
        let bytes = decode_base64_image(data_base64)?;
        if bytes.is_empty() {
            return Err("A imagem enviada está vazia.".to_string());
        }
        if bytes.len() > 20 * 1024 * 1024 {
            return Err("A imagem é grande demais (limite de 20 MB aqui).".to_string());
        }
        let file_name = sanitize_file_name(file_name);
        let mime = if mime.trim().is_empty() {
            guess_image_mime(&file_name).to_string()
        } else {
            mime.trim().to_string()
        };
        let mut last_error = String::new();
        for field in ["file", "image", "upload"] {
            let part = reqwest::multipart::Part::bytes(bytes.clone())
                .file_name(file_name.clone())
                .mime_str(&mime)
                .map_err(|e| format!("Tipo de imagem inválido ({}): {}", mime, e))?;
            let form = reqwest::multipart::Form::new().part(field, part);
            let resp = self
                .client
                .post(format!("{}/file/image", API_BASE))
                .multipart(form)
                .send()
                .await
                .map_err(|e| format!("Falha de rede ao enviar a imagem: {}", e))?;
            match self.parse_response(resp).await {
                Ok(value) => {
                    let file_id = value_string(&value, &["id", "fileId", "file_id"])
                        .or_else(|| {
                            value
                                .get("file")
                                .and_then(|f| value_string(f, &["id", "fileId"]))
                        });
                    let mut url = find_url_recursive(
                        &value,
                        &["url", "imageUrl", "fileUrl", "downloadUrl", "src"],
                        3,
                    );
                    if url.is_none() {
                        if let Some(file_id) = &file_id {
                            if let Ok(file) = self
                                .get(&format!("/file/{}", urlencoding::encode(file_id)))
                                .await
                            {
                                url = find_url_recursive(
                                    &file,
                                    &["url", "imageUrl", "fileUrl", "downloadUrl", "src"],
                                    3,
                                );
                            }
                        }
                    }
                    return match url {
                        Some(url) => Ok((url, file_id, value)),
                        None => Err(
                            "O VRChat aceitou o envio da imagem, mas não devolveu a URL dela. Nada foi alterado no avatar."
                                .to_string(),
                        ),
                    };
                }
                Err(error) => {
                    let retryable = [" 400", " 404", " 405", " 415", " 422"]
                        .iter()
                        .any(|code| error.contains(code));
                    last_error = error;
                    if !retryable {
                        break;
                    }
                }
            }
        }
        Err(format!(
            "Não consegui enviar a imagem para o VRChat. Detalhe: {}",
            last_error
        ))
    }

    /// Troca a imagem principal do avatar: sobe a imagem e faz
    /// `PUT /avatars/{id}` com o novo `imageUrl`. Retorna o avatar
    /// atualizado. Se o upload der certo e o PUT falhar, o erro
    /// traz a URL enviada para não perder o arquivo.
    pub async fn upload_avatar_image(
        &self,
        id: &str,
        file_name: &str,
        data_base64: &str,
        mime: &str,
    ) -> Result<Value, String> {
        let (url, _file_id, _raw) = self.upload_image_file(file_name, data_base64, mime).await?;
        match self
            .update_avatar(id, &json!({ "imageUrl": url.clone() }))
            .await
        {
            Ok(mut avatar) => {
                if let Value::Object(map) = &mut avatar {
                    let current = map.get("imageUrl").cloned().unwrap_or(Value::Null);
                    if !is_nonempty_value(&current) {
                        map.insert("imageUrl".to_string(), Value::String(url));
                    }
                }
                Ok(avatar)
            }
            Err(error) => Err(format!(
                "A imagem subiu ({}), mas não consegui aplicá-la ao avatar: {}",
                url, error
            )),
        }
    }

    /// Adiciona uma imagem à galeria do avatar: sobe o arquivo e
    /// tenta registrar na galeria. Erro honesto (com a URL enviada)
    /// se a API não aceitar o registro.
    pub async fn avatar_gallery_add(
        &self,
        id: &str,
        file_name: &str,
        data_base64: &str,
        mime: &str,
    ) -> Result<Value, String> {
        let (url, file_id, _raw) = self.upload_image_file(file_name, data_base64, mime).await?;
        let encoded = urlencoding::encode(id).into_owned();
        let body = json!({
            "imageUrl": url.clone(),
            "url": url.clone(),
            "fileId": file_id,
        });
        let attempts = vec![
            (
                "POST",
                format!("/avatars/{}/gallery", encoded),
                Some(body.clone()),
            ),
            (
                "POST",
                format!("/avatars/{}/images", encoded),
                Some(body.clone()),
            ),
            ("PUT", format!("/avatars/{}/gallery", encoded), Some(body)),
        ];
        match self.try_attempts(attempts).await {
            Ok(_) => Ok(json!({
                "status": "ok",
                "imageUrl": url,
                "fileId": file_id,
                "gallery": self.avatar_gallery(id).await,
            })),
            Err(error) => Err(format!(
                "A imagem subiu ({}), mas a API do VRChat não aceitou adicioná-la à galeria deste avatar. Detalhe: {}",
                url, error
            )),
        }
    }

    /// Remove uma imagem da galeria do avatar (`image_id` = id da
    /// imagem na galeria, ou a URL dela). Erro honesto se a API
    /// recusar todos os endpoints conhecidos.
    pub async fn avatar_gallery_remove(
        &self,
        id: &str,
        image_id: &str,
    ) -> Result<Value, String> {
        let image_id = image_id.trim();
        if image_id.is_empty() {
            return Err("Informe qual imagem da galeria remover.".to_string());
        }
        let encoded = urlencoding::encode(id).into_owned();
        let encoded_image = urlencoding::encode(image_id).into_owned();
        let attempts = vec![
            (
                "DELETE",
                format!("/avatars/{}/gallery/{}", encoded, encoded_image),
                None,
            ),
            (
                "DELETE",
                format!("/avatars/{}/images/{}", encoded, encoded_image),
                None,
            ),
        ];
        match self.try_attempts(attempts).await {
            Ok(_) => Ok(json!({
                "status": "ok",
                "removed": image_id,
                "gallery": self.avatar_gallery(id).await,
            })),
            Err(error) => Err(format!(
                "Não consegui remover a imagem da galeria. A API do VRChat pode não permitir isso fora do cliente oficial. Detalhe: {}",
                error
            )),
        }
    }

    pub async fn delete_avatar(&self, id: &str) -> Result<Value, String> {
        self.delete(&format!("/avatars/{}", urlencoding::encode(id)))
            .await
    }

    pub async fn update_world(&self, id: &str, fields: &Value) -> Result<Value, String> {
        self.put_json(&format!("/worlds/{}", urlencoding::encode(id)), fields)
            .await
    }

    pub async fn delete_world(&self, id: &str) -> Result<Value, String> {
        self.delete(&format!("/worlds/{}", urlencoding::encode(id)))
            .await
    }

    /// Atualiza o próprio perfil, dividindo os campos entre os dois
    /// endpoints que hoje cuidam deles (spec vrchatapi v1.21.0):
    ///
    /// - `bio`, `bioLinks`, `userIcon` (e `profilePicOverride`,
    ///   `theme*`, `banner*`, `profileTheme*`, `profileBanner*` se
    ///   vierem) vão para `PUT /profile/{id}` — é lá que esses
    ///   campos moram; o `PUT /users/{id}` os **ignora** (responde
    ///   200 sem salvar, que era o bug da bio que não salvava);
    /// - `status`, `statusDescription`, `pronouns`, `displayName`,
    ///   `email` e `tags` continuam no `PUT /users/{id}`.
    ///
    /// Só chama o endpoint que tiver corpo não vazio, preserva
    /// valores vazios (`""`, `[]`) para limpar campo funcionar, e
    /// devolve o usuário fresco e mesclado (`user_profile`, que já
    /// junta `/users/{id}` + `/auth/user` se for o próprio +
    /// `/profile/{id}`). Campo limpo de propósito continua limpo no
    /// retorno mesmo se a releitura ainda mostrar o valor antigo.
    pub async fn update_profile(&self, id: &str, fields: &Value) -> Result<Value, String> {
        const USER_FIELDS: [&str; 6] = [
            "status",
            "statusDescription",
            "pronouns",
            "displayName",
            "email",
            "tags",
        ];
        if id.trim().is_empty() {
            return Err("Informe o id do usuário para atualizar o perfil.".to_string());
        }
        // Split dinâmico: tema/banner têm nomes variados, então
        // qualquer `theme*`/`banner*` presente vai para o /profile.
        // `iconUrl`/`badges`/`languages`/`hasVrcPlus` são leitura
        // (derivados do perfil), nunca escrita.
        let mut profile_body = serde_json::Map::new();
        if let Value::Object(map) = fields {
            for (key, value) in map {
                if value.is_null() {
                    continue;
                }
                let writable_profile_field = matches!(
                    key.as_str(),
                    "bio" | "bioLinks" | "userIcon" | "profilePicOverride"
                ) || key.starts_with("theme")
                    || key.starts_with("banner")
                    || key.starts_with("profileTheme")
                    || key.starts_with("profileBanner");
                if writable_profile_field {
                    profile_body.insert(key.clone(), value.clone());
                }
            }
        }
        let profile_body = Value::Object(profile_body);
        let user_body = pick_allowed_fields(fields, &USER_FIELDS);
        let profile_empty = profile_body
            .as_object()
            .map(|map| map.is_empty())
            .unwrap_or(true);
        let user_empty = user_body
            .as_object()
            .map(|map| map.is_empty())
            .unwrap_or(true);
        if profile_empty && user_empty {
            return Err(
                "Nenhum campo editável do perfil foi informado (bio, links da bio, ícone, tema/banner, status, descrição de status, pronomes ou nome de exibição)."
                    .to_string(),
            );
        }

        let mut last_response = json!({});
        if !profile_empty {
            last_response = self
                .put_json(
                    &format!("/profile/{}", urlencoding::encode(id)),
                    &profile_body,
                )
                .await
                .map_err(|e| {
                    format!(
                        "Não consegui atualizar a bio/links/ícone do perfil: {}",
                        e
                    )
                })?;
        }
        if !user_empty {
            last_response = self
                .put_json(&format!("/users/{}", urlencoding::encode(id)), &user_body)
                .await
                .map_err(|e| format!("Não consegui atualizar o perfil: {}", e))?;
        }

        // Tudo que foi enviado, para completar/forçar no retorno.
        let mut sent = serde_json::Map::new();
        for body in [&profile_body, &user_body] {
            if let Value::Object(map) = body {
                for (key, value) in map {
                    sent.insert(key.clone(), value.clone());
                }
            }
        }
        let sent = Value::Object(sent);

        // Relê mesclado (users + auth se próprio + profile). Se a
        // releitura falhar, usa a última resposta do PUT.
        let mut merged = match self.user_profile(id).await {
            Ok(fresh) if fresh.is_object() => fresh,
            _ if last_response.is_object() => last_response,
            _ => json!({}),
        };
        // Campo enviado com conteúdo que a releitura ainda não
        // mostra (atraso da API): completa sem sobrescrever o que
        // a API devolveu.
        merged = fill_missing_fields(merged, &sent);
        if let Value::Object(map) = &mut merged {
            // Limpeza intencional vence a releitura atrasada.
            if let Value::Object(sent_map) = &sent {
                for (key, value) in sent_map {
                    let cleared = matches!(value, Value::String(text) if text.is_empty())
                        || matches!(value, Value::Array(items) if items.is_empty());
                    if cleared {
                        map.insert(key.clone(), value.clone());
                    }
                }
            }
            if matches!(sent.get("userIcon"), Some(Value::String(text)) if text.is_empty()) {
                map.insert("iconUrl".to_string(), Value::String(String::new()));
            }
        }
        Ok(merged)
    }

    // -- Amizade e notificações -------------------------------------------

    pub async fn send_friend_request(&self, id: &str) -> Result<Value, String> {
        self.post_json(
            &format!("/user/{}/friendRequest", urlencoding::encode(id)),
            &json!({}),
        )
        .await
    }

    pub async fn unfriend(&self, id: &str) -> Result<Value, String> {
        self.delete(&format!(
            "/auth/user/friends/{}",
            urlencoding::encode(id)
        ))
        .await
    }

    pub async fn notifications(&self) -> Result<Value, String> {
        match self.get("/auth/user/notifications").await {
            Ok(value) => Ok(value),
            Err(_) => Ok(json!([])),
        }
    }

    pub async fn notification_accept(&self, id: &str) -> Result<Value, String> {
        self.put_empty(&format!(
            "/auth/user/notifications/{}/accept",
            urlencoding::encode(id)
        ))
        .await
    }

    pub async fn notification_hide(&self, id: &str) -> Result<Value, String> {
        self.put_empty(&format!(
            "/auth/user/notifications/{}/hide",
            urlencoding::encode(id)
        ))
        .await
    }

    /// Detalhes de uma instância (`wrld_...:12345~hidden(usr_...)`).
    /// A location vai como está no path (não encodar inteira, senão os
    /// `:`/`~`/`()` quebram). Erro vira objeto vazio.
    pub async fn instance_details(&self, location: &str) -> Result<Value, String> {
        match self.get(&format!("/instances/{}", location)).await {
            Ok(value) => Ok(value),
            Err(_) => Ok(json!({})),
        }
    }

    /// Instâncias públicas/visíveis de um mundo.
    ///
    /// Lê `GET /worlds/{id}` (campo `instances`, que pode vir como pares
    /// `[instanceId, userCount]`, objetos ou strings) e enriquece até 20
    /// instâncias com `GET /instances/{worldId}:{instanceId}`.
    /// Tolerante a tudo: qualquer falha vira lista vazia ou os dados
    /// parciais já conhecidos (tipo/região/dono são deduzidos da string
    /// da instância quando o detalhe não vem).
    /// Cada item: `{instanceId, location, name, displayName, region,
    /// type, userCount, capacity, ownerId, groupId}` (nulls permitidos).
    /// `name`/`displayName` nunca são o código bruto da instância.
    pub async fn world_instances(&self, world_id: &str) -> Vec<Value> {
        let world_id = world_id.trim();
        if world_id.is_empty() {
            return Vec::new();
        }
        let world = match self
            .get(&format!("/worlds/{}", urlencoding::encode(world_id)))
            .await
        {
            Ok(value) => value,
            Err(_) => return Vec::new(),
        };
        let world_capacity = value_u64(&world, &["capacity", "recommendedCapacity"]);
        let raw_instances = match world.get("instances").and_then(|v| v.as_array()) {
            Some(list) => list.clone(),
            None => return Vec::new(),
        };

        let mut instances: Vec<Value> = Vec::new();
        for item in &raw_instances {
            // Normaliza os formatos conhecidos para (instanceId, userCount).
            let (raw_id, pair_count): (Option<String>, Option<u64>) = match item {
                Value::String(text) => (Some(text.clone()), None),
                Value::Array(pair) => {
                    let id = match pair.first() {
                        Some(Value::String(text)) => Some(text.clone()),
                        Some(Value::Number(n)) => Some(n.to_string()),
                        _ => None,
                    };
                    let count = pair.get(1).and_then(|v| match v {
                        Value::Number(n) => n.as_u64(),
                        Value::String(text) => text.trim().parse::<u64>().ok(),
                        _ => None,
                    });
                    (id, count)
                }
                Value::Object(_) => {
                    let id = value_string(item, &["instanceId", "location", "id", "name"]);
                    let count = value_u64(item, &["userCount", "n_users", "count"])
                        .or_else(|| {
                            item.get("users")
                                .and_then(|v| v.as_array())
                                .map(|users| users.len() as u64)
                        });
                    (id, count)
                }
                _ => (None, None),
            };
            let Some(raw_id) = raw_id else { continue };
            let instance_id = strip_world_prefix(world_id, &raw_id);
            if instance_id.is_empty() {
                continue;
            }
            if instances
                .iter()
                .any(|e| e.get("instanceId").and_then(|v| v.as_str()) == Some(&instance_id))
            {
                continue; // duplicada
            }
            let (kind, region, owner) = parse_instance_hints(&instance_id);
            // Se o item já era um objeto, aproveita o que ele trouxer.
            let (name, display_name, obj_region, obj_kind, obj_capacity, obj_owner) =
                if item.is_object() {
                    (
                        clean_instance_name(
                            value_string(item, &["name", "shortName"]),
                            &instance_id,
                        ),
                        clean_instance_name(
                            value_string(
                                item,
                                &["displayName", "display_name", "instanceName"],
                            ),
                            &instance_id,
                        ),
                        value_string(item, &["region", "photonRegion"]),
                        value_string(item, &["type"]),
                        value_u64(item, &["capacity", "recommendedCapacity"]),
                        value_string(item, &["ownerId", "creatorId"]),
                    )
                } else {
                    (None, None, None, None, None, None)
                };
            let owner_id = obj_owner.or(owner);
            let group_id = if item.is_object() {
                group_id_of(item, &owner_id)
            } else {
                group_id_of(&Value::Null, &owner_id)
            };
            instances.push(json!({
                "instanceId": instance_id.clone(),
                "location": format!("{}:{}", world_id, instance_id),
                "name": name,
                "displayName": display_name,
                "region": obj_region.or(region),
                "type": obj_kind.or(kind).unwrap_or_else(|| "public".to_string()),
                "userCount": pair_count,
                "capacity": obj_capacity.or(world_capacity),
                "ownerId": owner_id,
                "groupId": group_id,
            }));
        }

        sort_instances_by_users(&mut instances);

        // Enriquece as 20 mais cheias com o detalhe da instância.
        // Falha individual é ignorada: fica o dado parcial/deduzido.
        for entry in instances.iter_mut().take(20) {
            let location = entry
                .get("location")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if location.is_empty() {
                continue;
            }
            let details = match self.get(&format!("/instances/{}", location)).await {
                Ok(value) if value.is_object() => value,
                _ => continue,
            };
            let entry_id = entry
                .get("instanceId")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let detail_name = clean_instance_name(
                value_string(&details, &["name", "shortName"]),
                &entry_id,
            );
            let detail_display_name = clean_instance_name(
                value_string(
                    &details,
                    &["displayName", "display_name", "instanceName"],
                ),
                &entry_id,
            );
            let detail_region = value_string(&details, &["region", "photonRegion"]);
            let detail_kind = value_string(&details, &["type"]);
            let detail_users = value_u64(&details, &["userCount", "n_users", "count"])
                .or_else(|| {
                    details
                        .get("users")
                        .and_then(|v| v.as_array())
                        .map(|users| users.len() as u64)
                });
            let detail_capacity =
                value_u64(&details, &["capacity", "recommendedCapacity"]);
            let detail_owner = value_string(&details, &["ownerId", "creatorId"]).or_else(|| {
                details
                    .get("owner")
                    .and_then(|owner| value_string(owner, &["id"]))
            });
            let detail_location = value_string(&details, &["location"]);
            let detail_group = group_id_of(&details, &detail_owner);
            if let Value::Object(map) = entry {
                if let Some(name) = detail_name {
                    map.insert("name".to_string(), Value::String(name));
                }
                if let Some(display_name) = detail_display_name {
                    map.insert(
                        "displayName".to_string(),
                        Value::String(display_name),
                    );
                }
                if let Some(group_id) = detail_group {
                    map.insert("groupId".to_string(), Value::String(group_id));
                }
                if let Some(region) = detail_region {
                    map.insert("region".to_string(), Value::String(region));
                }
                if let Some(kind) = detail_kind {
                    map.insert("type".to_string(), Value::String(kind));
                }
                if let Some(users) = detail_users {
                    map.insert("userCount".to_string(), json!(users));
                }
                if let Some(capacity) = detail_capacity {
                    map.insert("capacity".to_string(), json!(capacity));
                }
                if let Some(owner) = detail_owner {
                    map.insert("ownerId".to_string(), Value::String(owner));
                }
                if let Some(location) = detail_location {
                    map.insert("location".to_string(), Value::String(location));
                }
            }
        }

        sort_instances_by_users(&mut instances);
        instances
    }
}
