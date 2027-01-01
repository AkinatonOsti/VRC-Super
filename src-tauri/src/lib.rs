mod alcom;
mod news;
mod state;
mod vr;
mod vrchat;

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde_json::{json, Value};
use std::collections::HashSet;
use tauri::State;
use tauri_plugin_opener::OpenerExt;

use state::{AppState, Settings};
use vrchat::VrchatClient;

fn vrchat_handle(state: &AppState) -> VrchatClient {
    state
        .vrchat
        .lock()
        .expect("mutex do cliente VRChat envenenado")
        .clone()
}

fn persist_session(state: &AppState) {
    // "Manter login salvo" desligado: sessão vive só na memória.
    let keep = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .keep_login_saved;
    if !keep {
        state.clear_session();
        return;
    }
    let session = state
        .vrchat
        .lock()
        .expect("mutex do cliente VRChat envenenado")
        .extract_session();
    let _ = state.save_session_to_disk(&session);
}

fn http_client(state: &AppState) -> reqwest::Client {
    let user_agent = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .user_agent();
    reqwest::Client::builder()
        .user_agent(user_agent)
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
}

/// Repositórios ADICIONADOS e LIGADOS (recomendados não removidos +
/// custom, menos os desligados), sem duplicar.
/// Busca/instalação/versões só usam esses.
fn repository_urls(state: &AppState) -> Vec<String> {
    let settings = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado");
    let mut urls: Vec<String> = Vec::new();
    for (_, url) in alcom::RECOMMENDED_REPOSITORIES {
        let url = url.to_string();
        if !settings.removed_repositories.contains(&url)
            && !settings.disabled_repositories.contains(&url)
            && !urls.contains(&url)
        {
            urls.push(url);
        }
    }
    for url in &settings.repositories {
        if !settings.removed_repositories.contains(url)
            && !settings.disabled_repositories.contains(url)
            && !urls.contains(url)
        {
            urls.push(url.clone());
        }
    }
    urls
}

/// Clona as configurações, aplica a mudança, salva em disco e no estado.
fn update_settings<F>(state: &AppState, change: F) -> Result<(), String>
where
    F: FnOnce(&mut Settings),
{
    let mut settings = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .clone();
    change(&mut settings);
    state.save_settings_to_disk(&settings)?;
    *state
        .settings
        .lock()
        .expect("mutex de configurações envenenado") = settings;
    Ok(())
}

/// Índices dos repositórios adicionados e ligados, com a URL de cada um.
async fn fetch_all_indexes_with_urls(
    state: &AppState,
    force_refresh: bool,
) -> (Vec<(String, Value)>, Vec<Value>) {
    let client = http_client(state);
    let mut indexes = Vec::new();
    let mut errors = Vec::new();
    for url in repository_urls(state) {
        match alcom::fetch_repository(&client, &state.cache_dir, &url, force_refresh).await {
            Ok(index) => indexes.push((url, index)),
            Err(e) => errors.push(json!({ "url": url, "error": e })),
        }
    }
    (indexes, errors)
}

async fn fetch_all_indexes(
    state: &AppState,
    force_refresh: bool,
) -> (Vec<Value>, Vec<Value>) {
    let (indexes, errors) = fetch_all_indexes_with_urls(state, force_refresh).await;
    let raw = indexes.into_iter().map(|(_, index)| index).collect();
    (raw, errors)
}

// ---------------------------------------------------------------------------
// VRChat: conta e sessão
// ---------------------------------------------------------------------------

#[tauri::command]
async fn login(
    state: State<'_, AppState>,
    username: String,
    password: String,
) -> Result<Value, String> {
    let client = vrchat_handle(&state);
    let result = client.login(&username, &password).await?;
    persist_session(&state);
    Ok(result)
}

#[tauri::command]
async fn verify_2fa(
    state: State<'_, AppState>,
    code: String,
    method: String,
) -> Result<Value, String> {
    let client = vrchat_handle(&state);
    let result = client.verify_2fa(&code, &method).await?;
    persist_session(&state);
    Ok(result)
}

#[tauri::command]
async fn logout(state: State<'_, AppState>) -> Result<Value, String> {
    let client = vrchat_handle(&state);
    let _ = client.logout().await;
    state
        .vrchat
        .lock()
        .expect("mutex do cliente VRChat envenenado")
        .clear_cookies();
    state.clear_session();
    Ok(json!({ "status": "ok" }))
}

#[tauri::command]
async fn current_user(state: State<'_, AppState>) -> Result<Value, String> {
    vrchat_handle(&state).current_user().await
}

// ---------------------------------------------------------------------------
// VRChat: amigos, avatares, mundos
// ---------------------------------------------------------------------------

#[tauri::command]
async fn friends(state: State<'_, AppState>, offline: bool) -> Result<Value, String> {
    vrchat_handle(&state).friends(offline).await
}

#[tauri::command]
async fn user_profile(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).user_profile(&id).await
}

#[tauri::command]
async fn my_avatars(state: State<'_, AppState>) -> Result<Value, String> {
    vrchat_handle(&state).my_avatars().await
}

#[tauri::command]
async fn avatar_details(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).avatar_details(&id).await
}

#[tauri::command]
async fn select_avatar(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).select_avatar(&id).await
}

#[tauri::command]
async fn favorite_avatars(state: State<'_, AppState>) -> Result<Value, String> {
    vrchat_handle(&state).favorite_avatars().await
}

#[tauri::command]
async fn my_worlds(state: State<'_, AppState>) -> Result<Value, String> {
    vrchat_handle(&state).my_worlds().await
}

#[tauri::command]
async fn world_details(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).world_details(&id).await
}

#[tauri::command]
async fn favorite_worlds(state: State<'_, AppState>) -> Result<Value, String> {
    vrchat_handle(&state).favorite_worlds().await
}

#[tauri::command]
async fn user_groups(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).user_groups(&id).await
}

/// Detalhes de um grupo (`GET /groups/{id}`); erro vira `null`.
#[tauri::command]
async fn group_details(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    Ok(vrchat_handle(&state).group_details(&id).await)
}

#[tauri::command]
async fn user_badges(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).user_badges(&id).await
}

#[tauri::command]
async fn user_avatars(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).user_avatars(&id).await
}

#[tauri::command]
async fn user_worlds(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).user_worlds(&id).await
}

#[tauri::command]
async fn search_users(state: State<'_, AppState>, query: String) -> Result<Value, String> {
    vrchat_handle(&state).search_users(&query).await
}

#[tauri::command]
async fn search_avatars(
    state: State<'_, AppState>,
    query: String,
    sort: String,
) -> Result<Value, String> {
    vrchat_handle(&state).search_avatars(&query, &sort).await
}

#[tauri::command]
async fn search_worlds(
    state: State<'_, AppState>,
    query: String,
    sort: String,
) -> Result<Value, String> {
    vrchat_handle(&state).search_worlds(&query, &sort).await
}

#[tauri::command]
async fn discover_worlds(
    state: State<'_, AppState>,
    category: String,
) -> Result<Value, String> {
    vrchat_handle(&state).discover_worlds(&category).await
}

#[tauri::command]
async fn favorite_groups(state: State<'_, AppState>, kind: String) -> Result<Value, String> {
    vrchat_handle(&state).favorite_groups(&kind).await
}

/// Favorita um item; `group` (opcional) é a biblioteca escolhida
/// (nome/tag interno). Sem grupo, vale o padrão do tipo.
#[tauri::command]
async fn add_favorite(
    state: State<'_, AppState>,
    kind: String,
    id: String,
    group: Option<String>,
) -> Result<Value, String> {
    vrchat_handle(&state)
        .add_favorite(&kind, &id, group.as_deref())
        .await
}

/// Cria uma biblioteca (grupo) de favoritos.
#[tauri::command]
async fn create_favorite_group(
    state: State<'_, AppState>,
    kind: String,
    name: String,
) -> Result<Value, String> {
    vrchat_handle(&state)
        .create_favorite_group(&kind, &name)
        .await
}

/// Renomeia uma biblioteca de favoritos (`group` = nome/tag atual).
#[tauri::command]
async fn rename_favorite_group(
    state: State<'_, AppState>,
    kind: String,
    group: String,
    name: String,
) -> Result<Value, String> {
    vrchat_handle(&state)
        .rename_favorite_group(&kind, &group, &name)
        .await
}

/// Apaga uma biblioteca de favoritos (`group` = nome/tag interno).
#[tauri::command]
async fn delete_favorite_group(
    state: State<'_, AppState>,
    kind: String,
    group: String,
) -> Result<Value, String> {
    vrchat_handle(&state)
        .delete_favorite_group(&kind, &group)
        .await
}

#[tauri::command]
async fn remove_favorite(
    state: State<'_, AppState>,
    kind: String,
    id: String,
) -> Result<Value, String> {
    vrchat_handle(&state).remove_favorite(&kind, &id).await
}

#[tauri::command]
async fn update_avatar(
    state: State<'_, AppState>,
    id: String,
    fields: Value,
) -> Result<Value, String> {
    vrchat_handle(&state).update_avatar(&id, &fields).await
}

#[tauri::command]
async fn delete_avatar(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).delete_avatar(&id).await
}

/// Galeria de imagens do avatar:
/// `{available, images, note, imageUrl, thumbnailImageUrl}`.
/// Nunca falha; sem galeria acessível, `available=false` + `note`.
#[tauri::command]
async fn avatar_gallery(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    Ok(vrchat_handle(&state).avatar_gallery(&id).await)
}

/// Troca a imagem principal do avatar (upload + `imageUrl`).
/// `data_base64` é o conteúdo do arquivo em base64.
#[tauri::command]
async fn upload_avatar_image(
    state: State<'_, AppState>,
    id: String,
    file_name: String,
    data_base64: String,
    mime: String,
) -> Result<Value, String> {
    vrchat_handle(&state)
        .upload_avatar_image(&id, &file_name, &data_base64, &mime)
        .await
}

/// Adiciona uma imagem à galeria do avatar (upload + registro).
#[tauri::command]
async fn avatar_gallery_add(
    state: State<'_, AppState>,
    id: String,
    file_name: String,
    data_base64: String,
    mime: String,
) -> Result<Value, String> {
    vrchat_handle(&state)
        .avatar_gallery_add(&id, &file_name, &data_base64, &mime)
        .await
}

/// Remove uma imagem da galeria do avatar.
#[tauri::command]
async fn avatar_gallery_remove(
    state: State<'_, AppState>,
    id: String,
    image_id: String,
) -> Result<Value, String> {
    vrchat_handle(&state)
        .avatar_gallery_remove(&id, &image_id)
        .await
}

#[tauri::command]
async fn update_world(
    state: State<'_, AppState>,
    id: String,
    fields: Value,
) -> Result<Value, String> {
    vrchat_handle(&state).update_world(&id, &fields).await
}

#[tauri::command]
async fn delete_world(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).delete_world(&id).await
}

#[tauri::command]
async fn update_profile(
    state: State<'_, AppState>,
    id: String,
    fields: Value,
) -> Result<Value, String> {
    vrchat_handle(&state).update_profile(&id, &fields).await
}

#[tauri::command]
async fn send_friend_request(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).send_friend_request(&id).await
}

#[tauri::command]
async fn unfriend(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).unfriend(&id).await
}

#[tauri::command]
async fn notifications(state: State<'_, AppState>) -> Result<Value, String> {
    vrchat_handle(&state).notifications().await
}

#[tauri::command]
async fn notification_accept(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).notification_accept(&id).await
}

#[tauri::command]
async fn notification_hide(state: State<'_, AppState>, id: String) -> Result<Value, String> {
    vrchat_handle(&state).notification_hide(&id).await
}

#[tauri::command]
async fn instance_details(
    state: State<'_, AppState>,
    location: String,
) -> Result<Value, String> {
    vrchat_handle(&state).instance_details(&location).await
}

/// Instâncias de um mundo: `[{instanceId, location, name, displayName,
/// region, type, userCount, capacity, ownerId, groupId}]`.
/// Tolerante: falha vira lista vazia.
#[tauri::command]
async fn world_instances(
    state: State<'_, AppState>,
    world_id: String,
) -> Result<Vec<Value>, String> {
    Ok(vrchat_handle(&state).world_instances(&world_id).await)
}

/// Notícias públicas (blog + status do VRChat), sem login.
/// `force=true` ignora o cache de 30 minutos.
#[tauri::command]
async fn news_feed(state: State<'_, AppState>, force: bool) -> Result<Value, String> {
    let user_agent = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .user_agent();
    let cache_dir = state.cache_dir.clone();
    news::fetch_news_feed(&cache_dir, &user_agent, force).await
}

/// MIME de imagem pelos magic bytes (quando o servidor manda
/// `application/octet-stream` ou nenhum Content-Type).
fn sniff_image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]) {
        Some("image/png")
    } else if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        Some("image/jpeg")
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some("image/gif")
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some("image/webp")
    } else if bytes.starts_with(b"BM") {
        Some("image/bmp")
    } else if bytes.len() >= 12 && &bytes[4..8] == b"ftyp" && &bytes[8..12] == b"avif" {
        Some("image/avif")
    } else {
        None
    }
}

/// Baixa uma imagem **https** e devolve como data URL
/// (`data:{mime};base64,...`), para a interface extrair cores num
/// canvas sem esbarrar em CORS. Teto de ~2 MB (aborta durante a
/// leitura, sem baixar o resto), redirects só para https, timeout
/// de 15s, e o conteúdo precisa ser imagem de verdade (Content-Type
/// `image/*` ou magic bytes conhecidos).
#[tauri::command]
async fn fetch_image_data_url(
    state: State<'_, AppState>,
    url: String,
) -> Result<String, String> {
    const MAX_BYTES: usize = 2 * 1024 * 1024;
    let parsed = reqwest::Url::parse(url.trim())
        .map_err(|_| "URL de imagem inválida.".to_string())?;
    if parsed.scheme() != "https" {
        return Err("Só imagens https podem ser baixadas pelo app.".to_string());
    }
    if parsed.host_str().is_none() {
        return Err("URL de imagem sem host.".to_string());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("URL de imagem com credenciais não é aceita.".to_string());
    }
    let user_agent = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .user_agent();
    let client = reqwest::Client::builder()
        .user_agent(user_agent)
        .timeout(std::time::Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            if attempt.url().scheme() != "https" {
                attempt.error("redirect para fora do https recusado")
            } else if attempt.previous().len() >= 5 {
                attempt.stop()
            } else {
                attempt.follow()
            }
        }))
        .build()
        .map_err(|e| format!("Não consegui preparar o download da imagem: {}", e))?;
    let mut resp = client
        .get(parsed)
        .header(reqwest::header::ACCEPT, "image/*")
        .send()
        .await
        .map_err(|e| format!("Falha de rede ao baixar a imagem: {}", e))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!(
            "O servidor da imagem respondeu {}.",
            status.as_u16()
        ));
    }
    if let Some(length) = resp.content_length() {
        if length > MAX_BYTES as u64 {
            return Err("Imagem grande demais (limite de 2 MB).".to_string());
        }
    }
    let header_mime = resp
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .map(|value| {
            value
                .split(';')
                .next()
                .unwrap_or("")
                .trim()
                .to_lowercase()
        })
        .filter(|mime| mime.starts_with("image/"));
    let mut bytes: Vec<u8> = Vec::new();
    while let Some(chunk) = resp
        .chunk()
        .await
        .map_err(|e| format!("Falha ao ler a imagem: {}", e))?
    {
        if bytes.len() + chunk.len() > MAX_BYTES {
            return Err("Imagem grande demais (limite de 2 MB).".to_string());
        }
        bytes.extend_from_slice(&chunk);
    }
    if bytes.is_empty() {
        return Err("O servidor devolveu uma imagem vazia.".to_string());
    }
    let mime = match (header_mime, sniff_image_mime(&bytes)) {
        // Magic bytes vencem um Content-Type genérico/errado, mas um
        // `image/svg+xml` declarado é aceito como está (SVG não tem
        // magic bytes).
        (_, Some(sniffed)) => sniffed.to_string(),
        (Some(declared), None) => declared,
        (None, None) => {
            return Err("O conteúdo baixado não parece ser uma imagem.".to_string());
        }
    };
    Ok(format!("data:{};base64,{}", mime, BASE64.encode(&bytes)))
}

// ---------------------------------------------------------------------------
// Abrir coisas (VRChat, pastas, links)
// ---------------------------------------------------------------------------

#[tauri::command]
fn open_url(app: tauri::AppHandle, url: String) -> Result<Value, String> {
    app.opener()
        .open_url(url, None::<String>)
        .map_err(|e| e.to_string())?;
    Ok(json!({ "status": "ok" }))
}

#[tauri::command]
fn launch_vrchat(app: tauri::AppHandle) -> Result<Value, String> {
    app.opener()
        .open_url("steam://rungameid/438100", None::<String>)
        .map_err(|e| e.to_string())?;
    Ok(json!({ "status": "ok" }))
}

/// Entra num mundo. `instance` é o trecho depois dos dois pontos no
/// link `vrchat://launch?id=<worldId>:<instance>`; se vier vazio, abre
/// só o mundo (o jogo mostra a página dele).
#[tauri::command]
fn launch_world(
    app: tauri::AppHandle,
    world_id: String,
    instance: Option<String>,
) -> Result<Value, String> {
    let url = match instance {
        Some(instance) if !instance.trim().is_empty() => {
            format!("vrchat://launch?id={}:{}", world_id, instance.trim())
        }
        _ => format!("vrchat://launch?id={}", world_id),
    };
    app.opener()
        .open_url(url, None::<String>)
        .map_err(|e| e.to_string())?;
    Ok(json!({ "status": "ok" }))
}

/// Entra na instância onde um amigo está (`location` no formato
/// `wrld_...:12345~hidden(usr_...)` etc.).
#[tauri::command]
fn join_instance(app: tauri::AppHandle, location: String) -> Result<Value, String> {
    let url = format!("vrchat://launch?id={}", location);
    app.opener()
        .open_url(url, None::<String>)
        .map_err(|e| e.to_string())?;
    Ok(json!({ "status": "ok" }))
}

// ---------------------------------------------------------------------------
// RV (headset, SteamVR, OpenXR, Monado/WiVRn) — ver vr.rs
// ---------------------------------------------------------------------------

/// Status de RV da máquina. Sondas tolerantes: falha = não detectado.
#[tauri::command]
fn vr_status() -> Result<vr::VrStatus, String> {
    Ok(vr::status())
}

/// Abre Steam/SteamVR/VRChat (alvos da whitelist em vr::launch).
#[tauri::command]
fn vr_launch(app: tauri::AppHandle, target: String) -> Result<Value, String> {
    let message = vr::launch(&app, &target)?;
    Ok(json!({ "status": "ok", "message": message }))
}

/// Troca o runtime OpenXR ativo (Linux; backup do anterior).
#[tauri::command]
fn vr_set_openxr_runtime(manifest_path: String) -> Result<Value, String> {
    let message = vr::set_openxr_runtime(&manifest_path)?;
    Ok(json!({ "status": "ok", "message": message }))
}

/// Inicia/para Monado ou WiVRn (Linux).
#[tauri::command]
fn vr_service(action: String, service: String) -> Result<Value, String> {
    let message = vr::service(&action, &service)?;
    Ok(json!({ "status": "ok", "message": message }))
}

// ---------------------------------------------------------------------------
// Configurações
// ---------------------------------------------------------------------------

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> Result<Value, String> {
    let settings = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .clone();
    serde_json::to_value(settings).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_settings(state: State<'_, AppState>, settings: Settings) -> Result<Value, String> {
    state.save_settings_to_disk(&settings)?;
    if !settings.keep_login_saved {
        // Desligou "manter login salvo": apaga a sessão do disco já.
        state.clear_session();
    }
    let user_agent = settings.user_agent();
    *state
        .settings
        .lock()
        .expect("mutex de configurações envenenado") = settings;
    state
        .vrchat
        .lock()
        .expect("mutex do cliente VRChat envenenado")
        .set_user_agent(user_agent);
    Ok(json!({ "status": "ok" }))
}

/// Nota privada sobre um usuário (guardada nas configurações locais).
#[tauri::command]
fn get_user_note(
    state: State<'_, AppState>,
    user_id: String,
) -> Result<Option<String>, String> {
    let settings = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado");
    Ok(settings.user_notes.get(&user_id).cloned())
}

/// Salva a nota privada sobre um usuário; nota vazia remove a entrada.
#[tauri::command]
fn set_user_note(
    state: State<'_, AppState>,
    user_id: String,
    note: String,
) -> Result<(), String> {
    update_settings(&state, |settings| {
        if note.trim().is_empty() {
            settings.user_notes.remove(&user_id);
        } else {
            settings.user_notes.insert(user_id.clone(), note.clone());
        }
    })
}

// ---------------------------------------------------------------------------
// ALCOM integrado: projetos e pacotes VPM
// ---------------------------------------------------------------------------

#[tauri::command]
fn alcom_projects(state: State<'_, AppState>) -> Result<Value, String> {
    let settings = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .clone();
    Ok(alcom::list_projects(
        &settings.scan_folders,
        &settings.project_unity,
        &settings.favorite_projects,
    ))
}

#[tauri::command]
fn alcom_project_detail(state: State<'_, AppState>, path: String) -> Result<Value, String> {
    let favorite = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .favorite_projects
        .contains(&path);
    alcom::project_detail(&path, favorite)
}

/// Lista TODOS os repositórios (recomendados primeiro, depois custom)
/// com os pacotes de cada um adicionado e ligado. Desligados não são
/// baixados. Recomendados removidos voltam como catálogo
/// (`added=false`, `enabled=false`, sem pacotes) para poder readicionar.
/// `force_refresh=true` ignora o cache e baixa os índices de novo.
#[tauri::command]
async fn alcom_repositories(
    state: State<'_, AppState>,
    force_refresh: bool,
) -> Result<Value, String> {
    let settings = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .clone();
    // (url, recommended) na ordem de exibição.
    let mut all: Vec<(String, bool)> = alcom::RECOMMENDED_REPOSITORIES
        .iter()
        .map(|(_, url)| (url.to_string(), true))
        .collect();
    for url in &settings.repositories {
        if !all.iter().any(|(u, _)| u == url) {
            all.push((url.clone(), false));
        }
    }
    let client = http_client(&state);
    let mut repositories = Vec::new();
    let mut errors = Vec::new();
    for (url, recommended) in all {
        let removed = settings.removed_repositories.contains(&url);
        let enabled = !removed && !settings.disabled_repositories.contains(&url);
        let recommended_name = alcom::recommended_repository_name(&url)
            .map(|n| Value::String(n.to_string()))
            .unwrap_or(Value::Null);
        if removed {
            // Catálogo: recomendado removido, ainda não readicionado.
            repositories.push(json!({
                "url": url,
                "name": recommended_name,
                "author": Value::Null,
                "packages": [],
                "packageCount": 0,
                "enabled": false,
                "added": false,
                "recommended": recommended,
                "lastRefreshed": alcom::repository_last_refreshed(&state.cache_dir, &url),
            }));
            continue;
        }
        if !enabled {
            let last_refreshed =
                alcom::repository_last_refreshed(&state.cache_dir, &url);
            repositories.push(json!({
                "url": url,
                "name": recommended_name,
                "author": Value::Null,
                "packages": [],
                "packageCount": 0,
                "enabled": false,
                "added": true,
                "recommended": recommended,
                "lastRefreshed": last_refreshed,
            }));
            continue;
        }
        match alcom::fetch_repository(&client, &state.cache_dir, &url, force_refresh).await {
            Ok(index) => {
                let mut entry = alcom::summarize_repository(&url, &index);
                if let Value::Object(map) = &mut entry {
                    if recommended {
                        map.insert("name".to_string(), recommended_name);
                    }
                    map.insert("enabled".to_string(), json!(true));
                    map.insert("added".to_string(), json!(true));
                    map.insert("recommended".to_string(), json!(recommended));
                    map.insert(
                        "lastRefreshed".to_string(),
                        json!(alcom::repository_last_refreshed(&state.cache_dir, &url)),
                    );
                }
                repositories.push(entry);
            }
            Err(e) => {
                let last_refreshed =
                    alcom::repository_last_refreshed(&state.cache_dir, &url);
                errors.push(json!({ "url": url.clone(), "error": e.clone() }));
                repositories.push(json!({
                    "url": url,
                    "name": recommended_name,
                    "author": Value::Null,
                    "packages": [],
                    "packageCount": 0,
                    "enabled": true,
                    "added": true,
                    "recommended": recommended,
                    "lastRefreshed": last_refreshed,
                    "error": e,
                }));
            }
        }
    }
    Ok(json!({ "repositories": repositories, "errors": errors }))
}

#[tauri::command]
fn alcom_set_repository_enabled(
    state: State<'_, AppState>,
    url: String,
    enabled: bool,
) -> Result<Value, String> {
    update_settings(&state, |settings| {
        if enabled {
            settings.disabled_repositories.retain(|r| r != &url);
            // Ligar um recomendado removido também o readiciona.
            settings.removed_repositories.retain(|r| r != &url);
        } else if !settings.disabled_repositories.contains(&url) {
            settings.disabled_repositories.push(url.clone());
        }
    })?;
    Ok(json!({ "status": "ok" }))
}

#[tauri::command]
fn alcom_add_repository(state: State<'_, AppState>, url: String) -> Result<Value, String> {
    let url = url.trim().to_string();
    if url.is_empty() {
        return Err("Informe a URL do repositório VPM.".to_string());
    }
    update_settings(&state, |settings| {
        // Recomendado já existe no catálogo: adicionar = readicionar + religar.
        settings.removed_repositories.retain(|r| r != &url);
        settings.disabled_repositories.retain(|r| r != &url);
        if !alcom::is_recommended_repository(&url)
            && !settings.repositories.contains(&url)
        {
            settings.repositories.push(url.clone());
        }
    })?;
    Ok(json!({ "status": "ok" }))
}

/// Remove um repositório. Recomendado: sai dos adicionados mas continua
/// no catálogo como não adicionado (`removedRepositories`). Custom:
/// some de vez.
#[tauri::command]
fn alcom_remove_repository(state: State<'_, AppState>, url: String) -> Result<Value, String> {
    update_settings(&state, |settings| {
        settings.repositories.retain(|r| r != &url);
        settings.disabled_repositories.retain(|r| r != &url);
        if alcom::is_recommended_repository(&url)
            && !settings.removed_repositories.contains(&url)
        {
            settings.removed_repositories.push(url.clone());
        }
    })?;
    Ok(json!({ "status": "ok" }))
}

/// Busca pacotes em todos os repositórios (nome, displayName, descrição).
#[tauri::command]
async fn alcom_search_packages(
    state: State<'_, AppState>,
    query: String,
) -> Result<Value, String> {
    let (indexes, _errors) = fetch_all_indexes_with_urls(&state, false).await;
    let needle = query.trim().to_lowercase();
    let mut results: Vec<Value> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    for (repository_url, index) in &indexes {
        let summary = alcom::summarize_repository(repository_url, index);
        if let Some(packages) = summary.get("packages").and_then(|v| v.as_array()) {
            for package in packages {
                let name = package
                    .get("name")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                if seen.contains(&name) {
                    continue;
                }
                let haystack = format!(
                    "{} {} {}",
                    name,
                    package
                        .get("displayName")
                        .and_then(|v| v.as_str())
                        .unwrap_or(""),
                    package
                        .get("description")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                )
                .to_lowercase();
                if needle.is_empty() || haystack.contains(&needle) {
                    seen.insert(name);
                    results.push(package.clone());
                }
            }
        }
    }
    Ok(Value::Array(results))
}

#[tauri::command]
async fn alcom_install_package(
    state: State<'_, AppState>,
    project_path: String,
    package: String,
    version: Option<String>,
) -> Result<Value, String> {
    let (indexes, _errors) = fetch_all_indexes(&state, false).await;
    if indexes.is_empty() {
        return Err(
            "Nenhum repositório VPM pôde ser carregado. Verifique a conexão e as URLs cadastradas."
                .to_string(),
        );
    }
    let client = http_client(&state);
    let visited = std::sync::Mutex::new(HashSet::new());
    let installed = alcom::install_package(
        &client,
        &indexes,
        project_path,
        package,
        version,
        &visited,
    )
    .await?;
    Ok(json!({ "status": "ok", "installed": installed }))
}

#[tauri::command]
fn alcom_remove_package(project_path: String, package: String) -> Result<Value, String> {
    alcom::remove_package(&project_path, &package)
}

/// Todas as versões de um pacote nos repositórios adicionados e ligados,
/// mais nova primeiro: `[{version, repository, changelogUrl,
/// documentationUrl, homepage, unity}]`. Sem resultado = lista vazia.
#[tauri::command]
async fn alcom_package_versions(
    state: State<'_, AppState>,
    package: String,
) -> Result<Vec<Value>, String> {
    let (indexes, _errors) = fetch_all_indexes_with_urls(&state, false).await;
    Ok(alcom::package_versions(&indexes, package.trim()))
}

/// Reinstala um pacote: apaga `Packages/<nome>` e instala de novo.
/// `version` dada = aquela versão; `null` = a versão atualmente
/// instalada (reparo) ou, se não estiver instalado, a mais recente.
/// Só apaga depois de confirmar que a versão existe nos repositórios.
/// Retorna o mesmo formato da instalação: `{status, installed}`.
#[tauri::command]
async fn alcom_reinstall_package(
    state: State<'_, AppState>,
    project_path: String,
    package: String,
    version: Option<String>,
) -> Result<Value, String> {
    alcom::validate_package_name(&package)?;
    let (indexes, _errors) = fetch_all_indexes(&state, false).await;
    if indexes.is_empty() {
        return Err(
            "Nenhum repositório VPM pôde ser carregado. Verifique a conexão e as URLs cadastradas."
                .to_string(),
        );
    }
    // Versão alvo: a pedida, senão a instalada hoje, senão a mais recente.
    let wanted = match version {
        Some(version) if !version.trim().is_empty() => Some(version.trim().to_string()),
        _ => std::fs::read_to_string(
            std::path::PathBuf::from(&project_path)
                .join("Packages")
                .join(&package)
                .join("package.json"),
        )
        .ok()
        .and_then(|text| crate::state::parse_json_lenient(&text).ok())
        .and_then(|manifest| {
            manifest
                .get("version")
                .and_then(|v| v.as_str())
                .map(|v| v.to_string())
        }),
    };
    if alcom::find_manifest(&indexes, &package, wanted.as_deref()).is_none() {
        return Err(match &wanted {
            Some(version) => format!(
                "Pacote {} na versão {} não encontrado nos repositórios cadastrados. Nada foi apagado.",
                package, version
            ),
            None => format!(
                "Pacote {} não encontrado nos repositórios cadastrados. Nada foi apagado.",
                package
            ),
        });
    }
    alcom::remove_package(&project_path, &package)?;
    let client = http_client(&state);
    let visited = std::sync::Mutex::new(HashSet::new());
    let installed = alcom::install_package(
        &client,
        &indexes,
        project_path,
        package,
        wanted,
        &visited,
    )
    .await?;
    Ok(json!({ "status": "ok", "installed": installed }))
}

/// Backup zipado do projeto em `~/VRCHubBackups/`:
/// `{status, backupPath}` (sem Library/Temp/Logs/obj/.git).
#[tauri::command]
fn alcom_backup_project(path: String) -> Result<Value, String> {
    alcom::backup_project(&path)
}

#[tauri::command]
fn alcom_open_unity(state: State<'_, AppState>, project_path: String) -> Result<Value, String> {
    let settings = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .clone();
    // Ordem: Unity do projeto > Unity padrão > caminho manual global
    // legado > versão igual à do projeto > mais novo (detectados +
    // manuais). Os três primeiros só valem se o arquivo existir.
    let mut preferred: Vec<String> = Vec::new();
    if let Some(unity) = settings.project_unity.get(&project_path) {
        preferred.push(unity.clone());
    }
    if let Some(unity) = &settings.default_unity {
        preferred.push(unity.clone());
    }
    if let Some(unity) = &settings.unity_path {
        preferred.push(unity.clone());
    }
    alcom::open_in_unity(&project_path, &preferred, &settings.manual_unity_editors)
}

#[tauri::command]
fn alcom_open_folder(app: tauri::AppHandle, path: String) -> Result<Value, String> {
    app.opener()
        .open_path(path, None::<String>)
        .map_err(|e| e.to_string())?;
    Ok(json!({ "status": "ok" }))
}

/// Pasta padrão para criar projetos novos (settings do VRC Super,
/// settings do ALCOM/VCC externos ou `~/ALCOM/Projects`).
#[tauri::command]
fn alcom_default_projects_dir(state: State<'_, AppState>) -> Result<String, String> {
    let scan_folders = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .scan_folders
        .clone();
    Ok(alcom::default_projects_dir(&scan_folders))
}

/// Instala os pacotes oficiais do tipo do projeto (versão mais
/// recente do repositório oficial, dependências resolvidas pela
/// instalação normal). Garante o repositório oficial presente e
/// ligado. Retorna `(instalados "nome@versão", erro ou None)`;
/// falha num pacote não impede tentar os outros.
async fn install_official_packages(
    state: &AppState,
    project_path: &str,
    kind: &str,
) -> (Vec<String>, Option<String>) {
    let packages = alcom::official_packages_for_kind(kind);
    if packages.is_empty() {
        return (Vec::new(), None);
    }
    // Repositório oficial sempre presente e ligado.
    let _ = update_settings(state, |settings| {
        settings
            .removed_repositories
            .retain(|r| r.as_str() != alcom::OFFICIAL_REPO);
        settings
            .disabled_repositories
            .retain(|r| r.as_str() != alcom::OFFICIAL_REPO);
    });
    let client = http_client(state);
    // Índice oficial fresco (para pegar a versão mais recente);
    // se a rede falhar, usa o cache se houver.
    let index = match alcom::fetch_repository(
        &client,
        &state.cache_dir,
        alcom::OFFICIAL_REPO,
        true,
    )
    .await
    {
        Ok(index) => index,
        Err(fresh_error) => match alcom::fetch_repository(
            &client,
            &state.cache_dir,
            alcom::OFFICIAL_REPO,
            false,
        )
        .await
        {
            Ok(cached) => cached,
            Err(_) => {
                return (
                    Vec::new(),
                    Some(format!(
                        "Não consegui baixar o repositório oficial do VRChat para instalar os pacotes do projeto: {}",
                        fresh_error
                    )),
                );
            }
        },
    };
    let indexes = vec![index];
    let visited = std::sync::Mutex::new(HashSet::new());
    let mut installed: Vec<String> = Vec::new();
    let mut errors: Vec<String> = Vec::new();
    for package in packages {
        match alcom::install_package(
            &client,
            &indexes,
            project_path.to_string(),
            package.to_string(),
            None,
            &visited,
        )
        .await
        {
            Ok(list) => {
                for item in list {
                    let name = item
                        .get("name")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    let version = item
                        .get("version")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    if !name.is_empty() {
                        let label = if version.is_empty() {
                            name
                        } else {
                            format!("{}@{}", name, version)
                        };
                        if !installed.contains(&label) {
                            installed.push(label);
                        }
                    }
                }
            }
            Err(error) => errors.push(format!("{}: {}", package, error)),
        }
    }
    let setup_error = if errors.is_empty() {
        None
    } else {
        Some(format!(
            "O projeto foi criado, mas nem todos os pacotes oficiais instalaram: {}",
            errors.join("; ")
        ))
    };
    (installed, setup_error)
}

/// Cria o projeto e já instala os pacotes oficiais do tipo
/// (avatars: base + avatars; worlds: base + worlds; blank:
/// nenhum). Retorna o resumo do projeto mais `setupPackages`
/// (["nome@versão", ...]) e `setupError` (null se deu tudo certo).
/// O projeto é criado mesmo se a instalação falhar.
///
/// `unity_version`/`editor_path` são opcionais (seletor de Unity da
/// criação; invoke: `unityVersion`/`editorPath`, podem ser omitidos
/// ou `null` — chamadas antigas continuam valendo): a versão vai
/// para `ProjectSettings/ProjectVersion.txt` e o editor vira o
/// Unity preferido do projeto nas configurações (`projectUnity`,
/// mesmo mecanismo de `alcom_set_project_unity`). Sem eles, o
/// comportamento é o de sempre (versão padrão, nenhum preferido).
#[tauri::command]
async fn alcom_create_project(
    state: State<'_, AppState>,
    name: String,
    parent: String,
    kind: String,
    unity_version: Option<String>,
    editor_path: Option<String>,
) -> Result<Value, String> {
    let summary = alcom::create_project(&name, &parent, &kind, unity_version.as_deref())?;
    let path = summary
        .get("path")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let editor_path = editor_path
        .map(|editor| editor.trim().to_string())
        .filter(|editor| !editor.is_empty());
    if let Some(editor) = &editor_path {
        let project_path = path.clone();
        let editor = editor.clone();
        // Falha ao gravar a preferência não desfaz o projeto criado;
        // o resumo devolvido ainda mostra o editor escolhido.
        let _ = update_settings(&state, |settings| {
            settings.project_unity.insert(project_path, editor);
        });
    }
    let (setup_packages, setup_error) =
        install_official_packages(&state, &path, &kind).await;
    // Resumo relido depois da instalação (packageCount atualizado).
    let mut summary = alcom::project_summary(std::path::Path::new(&path), false);
    if let Value::Object(map) = &mut summary {
        map.insert("setupPackages".to_string(), json!(setup_packages));
        map.insert("setupError".to_string(), json!(setup_error));
        if let Some(editor) = &editor_path {
            map.insert(
                "preferredUnity".to_string(),
                Value::String(editor.clone()),
            );
        }
    }
    Ok(summary)
}

/// (Re)instala os pacotes oficiais num projeto existente — o
/// "tentar de novo" quando a criação terminou com `setupError`.
/// Retorna `{status, setupPackages, setupError, project}`.
#[tauri::command]
async fn alcom_install_official_packages(
    state: State<'_, AppState>,
    path: String,
    kind: String,
) -> Result<Value, String> {
    if alcom::official_packages_for_kind(&kind).is_empty() {
        return Err(
            "Esse tipo de projeto não tem pacotes oficiais para instalar (use \"avatars\" ou \"worlds\")."
                .to_string(),
        );
    }
    if !std::path::Path::new(&path).is_dir() {
        return Err(format!("Pasta do projeto não encontrada: {}", path));
    }
    let (setup_packages, setup_error) =
        install_official_packages(&state, &path, &kind).await;
    let project = alcom::project_summary(std::path::Path::new(&path), false);
    Ok(json!({
        "status": if setup_error.is_none() { "ok" } else { "partial" },
        "setupPackages": setup_packages,
        "setupError": setup_error,
        "project": project,
    }))
}

#[tauri::command]
fn alcom_duplicate_project(path: String, new_name: String) -> Result<Value, String> {
    alcom::duplicate_project(&path, &new_name)
}

#[tauri::command]
fn alcom_rename_project(
    state: State<'_, AppState>,
    path: String,
    new_name: String,
) -> Result<Value, String> {
    let new_path = alcom::rename_project(&path, &new_name)?;
    let new_path_text = new_path.display().to_string();
    update_settings(&state, |settings| {
        if let Some(unity) = settings.project_unity.remove(&path) {
            settings.project_unity.insert(new_path_text.clone(), unity);
        }
        for favorite in settings.favorite_projects.iter_mut() {
            if *favorite == path {
                *favorite = new_path_text.clone();
            }
        }
        for links in settings.avatar_links.values_mut() {
            for link in links.iter_mut() {
                if link.project_path == path {
                    link.project_path = new_path_text.clone();
                }
            }
        }
    })?;
    Ok(json!({ "status": "ok", "path": new_path_text }))
}

#[tauri::command]
fn alcom_delete_project(state: State<'_, AppState>, path: String) -> Result<Value, String> {
    let result = alcom::delete_project(&path)?;
    update_settings(&state, |settings| {
        settings.project_unity.remove(&path);
        settings.favorite_projects.retain(|p| p != &path);
    })?;
    Ok(result)
}

#[tauri::command]
fn alcom_unity_installs(state: State<'_, AppState>) -> Result<Value, String> {
    let manual = state
        .settings
        .lock()
        .expect("mutex de configurações envenenado")
        .manual_unity_editors
        .clone();
    Ok(alcom::unity_installs(&manual))
}

#[tauri::command]
fn alcom_set_project_unity(
    state: State<'_, AppState>,
    path: String,
    unity_path: Option<String>,
) -> Result<Value, String> {
    update_settings(&state, |settings| {
        match unity_path {
            Some(unity) if !unity.trim().is_empty() => {
                settings.project_unity.insert(path.clone(), unity);
            }
            _ => {
                settings.project_unity.remove(&path);
            }
        }
    })?;
    Ok(json!({ "status": "ok" }))
}

/// Atualiza todos os pacotes instalados que têm versão mais nova nos
/// repositórios ligados.
#[tauri::command]
async fn alcom_update_all(
    state: State<'_, AppState>,
    project_path: String,
) -> Result<Value, String> {
    let (indexes, _errors) = fetch_all_indexes(&state, false).await;
    if indexes.is_empty() {
        return Err(
            "Nenhum repositório VPM pôde ser carregado. Verifique a conexão e as URLs cadastradas."
                .to_string(),
        );
    }
    let detail = alcom::project_detail(&project_path, false)?;
    let installed = detail
        .get("installed")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let client = http_client(&state);
    let visited = std::sync::Mutex::new(HashSet::new());
    let mut updated: Vec<Value> = Vec::new();
    let mut errors: Vec<Value> = Vec::new();
    for package in &installed {
        let name = package
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        let from = package
            .get("version")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        if name.is_empty() || from.is_empty() {
            continue;
        }
        let Some(latest) = alcom::latest_version_in_indexes(&indexes, &name) else {
            continue;
        };
        if !alcom::version_greater(&latest, &from) {
            continue;
        }
        match alcom::install_package(
            &client,
            &indexes,
            project_path.clone(),
            name.clone(),
            None,
            &visited,
        )
        .await
        {
            Ok(_) => updated.push(json!({ "name": name, "from": from, "to": latest })),
            Err(e) => errors.push(json!({ "name": name, "error": e })),
        }
    }
    Ok(json!({ "status": "ok", "updated": updated, "errors": errors }))
}

#[tauri::command]
fn alcom_cache_info(state: State<'_, AppState>) -> Result<Value, String> {
    Ok(alcom::cache_info(&state.cache_dir))
}

#[tauri::command]
fn alcom_clear_cache(state: State<'_, AppState>) -> Result<Value, String> {
    Ok(alcom::clear_cache(&state.cache_dir))
}

/// Aproveita pastas/repositórios dos settings do ALCOM/VCC externos.
#[tauri::command]
fn alcom_import_external(state: State<'_, AppState>) -> Result<Value, String> {
    let (folders, repositories, found) = alcom::import_external_data();
    let mut folders_added = 0usize;
    let mut repos_added = 0usize;
    update_settings(&state, |settings| {
        for folder in &folders {
            if !settings.scan_folders.contains(folder) {
                settings.scan_folders.push(folder.clone());
                folders_added += 1;
            }
        }
        for url in &repositories {
            // Recomendado importado volta a ser adicionado.
            if settings.removed_repositories.contains(url) {
                settings.removed_repositories.retain(|r| r != url);
                repos_added += 1;
            }
            if !alcom::is_recommended_repository(url)
                && !settings.repositories.contains(url)
            {
                settings.repositories.push(url.clone());
                repos_added += 1;
            }
        }
    })?;
    Ok(json!({
        "status": "ok",
        "foldersAdded": folders_added,
        "reposAdded": repos_added,
        "found": found,
    }))
}

/// Extra opcional: abrir o ALCOM externo (se instalado) via deep link.
/// O núcleo do VRC Super não depende dele.
#[tauri::command]
fn alcom_open_external(app: tauri::AppHandle) -> Result<Value, String> {
    app.opener()
        .open_url("alcom://", None::<String>)
        .map_err(|e| e.to_string())?;
    Ok(json!({ "status": "ok" }))
}

// ---------------------------------------------------------------------------
// Entrada do app
// ---------------------------------------------------------------------------

pub fn run() {
    let (config_dir, cache_dir) = state::app_dirs();

    // AppImage: o atualizador baixa a nova versão para o diretório
    // temporário e a move para o lugar do AppImage atual. Se /tmp estiver
    // em outro ponto de montagem (tmpfs, comum no Linux), esse move falha
    // com "temp directory is not on the same mount point as the app".
    // Apontar TMPDIR para uma pasta ao lado do AppImage evita o problema.
    if let Ok(appimage) = std::env::var("APPIMAGE") {
        if let Some(parent) = std::path::Path::new(&appimage).parent() {
            let tmp = parent.join(".vrc-super-tmp");
            if std::fs::create_dir_all(&tmp).is_ok() {
                std::env::set_var("TMPDIR", &tmp);
            }
        }
    }

    // Estado inicial: configurações + sessão restaurada.
    let bootstrap = AppState {
        vrchat: std::sync::Mutex::new(VrchatClient::new("VRC-Super/0.1.0".to_string())),
        settings: std::sync::Mutex::new(Settings::default()),
        config_dir: config_dir.clone(),
        cache_dir: cache_dir.clone(),
    };
    let settings = bootstrap.load_settings();
    // "Manter login salvo" desligado: não restaura (e apaga) a sessão.
    let session = if settings.keep_login_saved {
        bootstrap.load_session()
    } else {
        bootstrap.clear_session();
        state::Session::default()
    };
    let mut client = VrchatClient::new(settings.user_agent());
    client.restore_session(&session);

    let app_state = AppState {
        vrchat: std::sync::Mutex::new(client),
        settings: std::sync::Mutex::new(settings),
        config_dir,
        cache_dir,
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            login,
            verify_2fa,
            logout,
            current_user,
            friends,
            user_profile,
            my_avatars,
            avatar_details,
            select_avatar,
            favorite_avatars,
            my_worlds,
            world_details,
            favorite_worlds,
            user_groups,
            group_details,
            user_badges,
            user_avatars,
            user_worlds,
            search_users,
            search_avatars,
            search_worlds,
            discover_worlds,
            favorite_groups,
            add_favorite,
            remove_favorite,
            create_favorite_group,
            rename_favorite_group,
            delete_favorite_group,
            update_avatar,
            delete_avatar,
            avatar_gallery,
            upload_avatar_image,
            avatar_gallery_add,
            avatar_gallery_remove,
            update_world,
            delete_world,
            update_profile,
            send_friend_request,
            unfriend,
            notifications,
            notification_accept,
            notification_hide,
            instance_details,
            world_instances,
            news_feed,
            fetch_image_data_url,
            open_url,
            launch_vrchat,
            launch_world,
            join_instance,
            get_settings,
            save_settings,
            get_user_note,
            set_user_note,
            alcom_projects,
            alcom_project_detail,
            alcom_repositories,
            alcom_set_repository_enabled,
            alcom_add_repository,
            alcom_remove_repository,
            alcom_search_packages,
            alcom_install_package,
            alcom_remove_package,
            alcom_package_versions,
            alcom_reinstall_package,
            alcom_backup_project,
            alcom_open_unity,
            alcom_open_folder,
            alcom_create_project,
            alcom_default_projects_dir,
            alcom_install_official_packages,
            alcom_duplicate_project,
            alcom_rename_project,
            alcom_delete_project,
            alcom_unity_installs,
            alcom_set_project_unity,
            alcom_update_all,
            alcom_cache_info,
            alcom_clear_cache,
            alcom_import_external,
            alcom_open_external,
            vr_status,
            vr_launch,
            vr_set_openxr_runtime,
            vr_service,
        ])
        .run(tauri::generate_context!())
        .expect("erro ao executar o VRC Super");
}
