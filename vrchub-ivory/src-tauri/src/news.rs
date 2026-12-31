//! Notícias públicas do VRChat: blog (RSS/Atom) + status dos serviços.
//!
//! Sem autenticação e tolerante a falhas: cada fonte que falha vira uma
//! string em `errors` e o resto é devolvido normalmente. O resultado fica
//! em cache (`<cache_dir>/news.json`) por 30 minutos.
//!
//! O XML é lido com helpers simples de string (sem crate nova): basta
//! para RSS 2.0/Atom bem-formados, que é o que o blog (Squarespace) e o
//! status (Statuspage) publicam.

use serde_json::{json, Value};

use crate::state::{parse_json_lenient, strip_bom};
use std::collections::HashSet;
use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const BLOG_RSS_URLS: [&str; 2] = [
    "https://hello.vrchat.com/blog?format=rss",
    "https://vrchat.com/blog?format=rss",
];
const BLOG_ATOM_URL: &str = "https://hello.vrchat.com/blog?format=atom";
const STATUS_SUMMARY_URL: &str = "https://status.vrchat.com/api/v2/summary.json";
const STATUS_HISTORY_URL: &str = "https://status.vrchat.com/history.atom";

const MAX_ITEMS: usize = 40;
const SUMMARY_MAX_CHARS: usize = 300;
const CACHE_TTL_SECS: u64 = 30 * 60;
const TIMEOUT_SECS: u64 = 15;

/// Busca (ou lê do cache) o feed de notícias no formato do contrato:
/// `{ items, status, errors }`. Só erra se tudo falhar e não houver cache.
pub async fn fetch_news_feed(
    cache_dir: &Path,
    user_agent: &str,
    force: bool,
) -> Result<Value, String> {
    let cache_path = cache_dir.join("news.json");
    let cached = read_cache(&cache_path);
    if !force {
        if let Some((fetched_at, feed)) = &cached {
            if now_secs().saturating_sub(*fetched_at) < CACHE_TTL_SECS {
                return Ok(feed.clone());
            }
        }
    }

    let user_agent = if user_agent.trim().is_empty() {
        "VRC-Super/0.1.0"
    } else {
        user_agent.trim()
    };
    let client = reqwest::Client::builder()
        .user_agent(user_agent)
        .build()
        .unwrap_or_else(|_| reqwest::Client::new());

    let mut items: Vec<Value> = Vec::new();
    let mut seen_links: HashSet<String> = HashSet::new();
    let mut errors: Vec<String> = Vec::new();

    // Blog: os dois RSS em ordem, mesclados e deduplicados por link.
    // Erros do blog só são expostos se nenhuma fonte render item:
    // vrchat.com/blog?format=rss responde 404 hoje e não faz sentido
    // mostrar esse erro quando o hello.vrchat.com funcionou.
    let mut blog_errors: Vec<String> = Vec::new();
    for url in BLOG_RSS_URLS {
        match fetch_text(&client, url).await {
            Ok(xml) => {
                let parsed = parse_feed(&xml, "VRChat Blog");
                if parsed.is_empty() {
                    blog_errors.push(format!("Nenhuma notícia encontrada em {}", url));
                }
                push_items(&mut items, &mut seen_links, parsed);
            }
            Err(e) => blog_errors.push(e),
        }
    }
    // Atom só se o RSS não rendeu nada.
    if items.is_empty() {
        match fetch_text(&client, BLOG_ATOM_URL).await {
            Ok(xml) => {
                let parsed = parse_feed(&xml, "VRChat Blog");
                if parsed.is_empty() {
                    blog_errors.push(format!(
                        "Nenhuma notícia encontrada em {}",
                        BLOG_ATOM_URL
                    ));
                }
                push_items(&mut items, &mut seen_links, parsed);
            }
            Err(e) => blog_errors.push(e),
        }
    }

    if items.is_empty() {
        errors.extend(blog_errors);
    }

    // Status dos serviços (Statuspage).
    let mut status: Option<Value> = None;
    match fetch_text(&client, STATUS_SUMMARY_URL).await {
        Ok(text) => match parse_status(&text) {
            Ok(value) => status = Some(value),
            Err(e) => errors.push(e),
        },
        Err(e) => errors.push(e),
    }

    // Histórico de incidentes como notícia só se o blog não rendeu nada.
    if items.is_empty() {
        match fetch_text(&client, STATUS_HISTORY_URL).await {
            Ok(xml) => {
                let parsed = parse_feed(&xml, "VRChat Status");
                if parsed.is_empty() {
                    errors.push(format!(
                        "Nenhum item encontrado em {}",
                        STATUS_HISTORY_URL
                    ));
                }
                push_items(&mut items, &mut seen_links, parsed);
            }
            Err(e) => errors.push(e),
        }
    }

    items.truncate(MAX_ITEMS);
    let succeeded = !items.is_empty() || status.is_some();
    if !succeeded {
        // Tudo falhou: cache velho é melhor que tela vazia.
        if let Some((_, feed)) = cached {
            return Ok(feed_with_errors(feed, &errors));
        }
        return Err(format!(
            "Não foi possível buscar as notícias do VRChat. {}",
            errors.join(" ")
        ));
    }

    let feed = json!({
        "items": items,
        "status": status,
        "errors": errors,
    });
    write_cache(&cache_path, &feed);
    Ok(feed)
}

/// Acrescenta os erros atuais aos de um feed vindo do cache.
fn feed_with_errors(mut feed: Value, errors: &[String]) -> Value {
    if let Value::Object(map) = &mut feed {
        let mut merged: Vec<Value> = map
            .get("errors")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        for error in errors {
            merged.push(Value::String(error.clone()));
        }
        map.insert("errors".to_string(), Value::Array(merged));
    }
    feed
}

fn push_items(items: &mut Vec<Value>, seen_links: &mut HashSet<String>, parsed: Vec<Value>) {
    for item in parsed {
        if items.len() >= MAX_ITEMS {
            break;
        }
        let link = item
            .get("link")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .trim_end_matches('/')
            .to_string();
        if link.is_empty() || !seen_links.insert(link) {
            continue;
        }
        items.push(item);
    }
}

async fn fetch_text(client: &reqwest::Client, url: &str) -> Result<String, String> {
    let request = async {
        let resp = client
            .get(url)
            .send()
            .await
            .map_err(|e| format!("{}: {}", url, e))?;
        let status = resp.status();
        let text = resp
            .text()
            .await
            .map_err(|e| format!("{}: {}", url, e))?;
        if status.is_success() {
            Ok(strip_bom(&text).to_string())
        } else {
            Err(format!("{}: HTTP {}", url, status.as_u16()))
        }
    };
    match tokio::time::timeout(Duration::from_secs(TIMEOUT_SECS), request).await {
        Ok(result) => result,
        Err(_) => Err(format!(
            "{}: tempo esgotado ({}s)",
            url, TIMEOUT_SECS
        )),
    }
}

// ---------------------------------------------------------------------------
// Status (Statuspage summary.json)
// ---------------------------------------------------------------------------

fn parse_status(text: &str) -> Result<Value, String> {
    let root: Value = parse_json_lenient(text)
        .map_err(|e| format!("Status do VRChat em formato inesperado: {}", e))?;
    let status = root.get("status").cloned().unwrap_or(Value::Null);
    let indicator = status
        .get("indicator")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown")
        .to_string();
    let description = status
        .get("description")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let mut components: Vec<Value> = Vec::new();
    if let Some(list) = root.get("components").and_then(|v| v.as_array()) {
        for component in list {
            // Componentes-grupo são só cabeçalhos de agrupamento.
            if component
                .get("group")
                .and_then(|v| v.as_bool())
                .unwrap_or(false)
            {
                continue;
            }
            let name = component
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if name.is_empty() {
                continue;
            }
            let component_status = component
                .get("status")
                .and_then(|v| v.as_str())
                .unwrap_or("unknown")
                .to_string();
            components.push(json!({ "name": name, "status": component_status }));
        }
    }
    Ok(json!({
        "indicator": indicator,
        "description": description,
        "components": components,
    }))
}

// ---------------------------------------------------------------------------
// Cache em disco
// ---------------------------------------------------------------------------

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn read_cache(path: &Path) -> Option<(u64, Value)> {
    let text = std::fs::read_to_string(path).ok()?;
    let root: Value = parse_json_lenient(&text).ok()?;
    let fetched_at = root.get("fetchedAt").and_then(|v| v.as_u64())?;
    let feed = root.get("feed").cloned()?;
    if feed.get("items").is_none() {
        return None;
    }
    Some((fetched_at, feed))
}

fn write_cache(path: &Path, feed: &Value) {
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let payload = json!({ "fetchedAt": now_secs(), "feed": feed });
    if let Ok(text) = serde_json::to_string(&payload) {
        let _ = std::fs::write(path, text);
    }
}

// ---------------------------------------------------------------------------
// Parsing RSS/Atom com helpers de string
// ---------------------------------------------------------------------------

/// Converte um feed RSS (`<item>`) ou Atom (`<entry>`) em itens do contrato.
fn parse_feed(xml: &str, source: &str) -> Vec<Value> {
    let mut blocks = extract_blocks(xml, "item");
    if blocks.is_empty() {
        blocks = extract_blocks(xml, "entry");
    }
    let mut items: Vec<Value> = Vec::new();
    for block in &blocks {
        let title = tag_text(block, "title")
            .map(|raw| clean_text(&raw))
            .unwrap_or_default();
        let link = extract_link(block);
        if title.is_empty() || link.is_empty() {
            continue;
        }
        let date = ["pubDate", "published", "updated", "dc:date"]
            .iter()
            .filter_map(|tag| tag_text(block, tag))
            .map(|raw| clean_plain(&raw))
            .find(|value| !value.is_empty());
        // Resumo: primeiro campo com texto aproveitável, nessa ordem.
        let mut summary: Option<String> = None;
        let mut html_parts: Vec<String> = Vec::new();
        for tag in ["description", "summary", "content:encoded", "content"] {
            if let Some(raw) = tag_text(block, tag) {
                if summary.is_none() {
                    let cleaned = clean_text(&raw);
                    if !cleaned.is_empty() {
                        summary = Some(truncate_chars(&cleaned, SUMMARY_MAX_CHARS));
                    }
                }
                html_parts.push(raw);
            }
        }
        let image = extract_image(block, &html_parts.join(" "));
        items.push(json!({
            "title": title,
            "link": link,
            "date": date,
            "summary": summary,
            "image": image,
            "source": source,
        }));
    }
    items
}

/// Link do item: RSS `<link>texto</link>`, Atom `<link href="..."/>`
/// (preferindo `rel="alternate"` ou sem `rel`) e, por último, `<guid>`.
fn extract_link(block: &str) -> String {
    if let Some(raw) = tag_text(block, "link") {
        let link = clean_plain(&raw);
        if !link.is_empty() {
            return link;
        }
    }
    let mut fallback: Option<String> = None;
    for fragment in tag_fragments(block, "link") {
        if let Some(href) = attr_value(&fragment, "href") {
            let href = href.trim().to_string();
            if href.is_empty() {
                continue;
            }
            match attr_value(&fragment, "rel").as_deref() {
                None | Some("alternate") => return href,
                _ => {
                    if fallback.is_none() {
                        fallback = Some(href);
                    }
                }
            }
        }
    }
    if let Some(href) = fallback {
        return href;
    }
    if let Some(raw) = tag_text(block, "guid") {
        let guid = clean_plain(&raw);
        if guid.starts_with("http://") || guid.starts_with("https://") {
            return guid;
        }
    }
    String::new()
}

/// Imagem do item: `media:content`, `media:thumbnail`, `enclosure`
/// (só tipos de imagem) ou o primeiro `<img src>` do conteúdo.
fn extract_image(block: &str, html: &str) -> Option<String> {
    for fragment in tag_fragments(block, "media:content") {
        let kind = attr_value(&fragment, "type").unwrap_or_default();
        let medium = attr_value(&fragment, "medium").unwrap_or_default();
        if !kind.is_empty() && !kind.starts_with("image") && medium != "image" {
            continue;
        }
        if let Some(url) = non_empty(attr_value(&fragment, "url")) {
            return Some(url);
        }
    }
    for fragment in tag_fragments(block, "media:thumbnail") {
        if let Some(url) = non_empty(attr_value(&fragment, "url")) {
            return Some(url);
        }
    }
    for fragment in tag_fragments(block, "enclosure") {
        let kind = attr_value(&fragment, "type").unwrap_or_default();
        if !kind.is_empty() && !kind.starts_with("image") {
            continue;
        }
        if let Some(url) = non_empty(attr_value(&fragment, "url")) {
            return Some(url);
        }
    }
    // O HTML pode vir escapado (&lt;img ...&gt;): decodifica antes.
    let decoded = decode_entities(&strip_cdata_markers(html));
    for fragment in tag_fragments(&decoded, "img") {
        if let Some(url) = non_empty(attr_value(&fragment, "src")) {
            return Some(url);
        }
        if let Some(url) = non_empty(attr_value(&fragment, "data-src")) {
            return Some(url);
        }
    }
    None
}

fn non_empty(value: Option<String>) -> Option<String> {
    value
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

/// Blocos `<tag>...</tag>` de primeiro nível (sem aninhamento do mesmo nome).
fn extract_blocks(xml: &str, tag: &str) -> Vec<String> {
    let open = format!("<{}", tag);
    let close = format!("</{}>", tag);
    let mut blocks: Vec<String> = Vec::new();
    let mut pos = 0usize;
    while let Some(rel) = xml[pos..].find(&open) {
        let start = pos + rel;
        let after = start + open.len();
        let next = xml[after..].chars().next();
        if next == Some('>') || next.map(|c| c.is_whitespace()).unwrap_or(false) {
            match xml[after..].find(&close) {
                Some(rel_close) => {
                    let end = after + rel_close + close.len();
                    blocks.push(xml[start..end].to_string());
                    pos = end;
                }
                None => break,
            }
        } else {
            // Ex.: "<items>" não é "<item>".
            pos = after;
        }
    }
    blocks
}

/// Texto interno da primeira `<tag>...</tag>` (com ou sem atributos).
/// Tags auto-fechadas (`<link href="..."/>`) são puladas.
fn tag_text(block: &str, tag: &str) -> Option<String> {
    let open = format!("<{}", tag);
    let close = format!("</{}>", tag);
    let mut pos = 0usize;
    while let Some(rel) = block[pos..].find(&open) {
        let start = pos + rel;
        let after = start + open.len();
        match block[after..].chars().next() {
            Some('>') => {
                let content_start = after + 1;
                let rel_end = block[content_start..].find(&close)?;
                return Some(block[content_start..content_start + rel_end].to_string());
            }
            Some(c) if c.is_whitespace() => {
                let rel_gt = block[after..].find('>')?;
                let tag_end = after + rel_gt;
                if block[..tag_end].ends_with('/') {
                    pos = tag_end + 1;
                    continue;
                }
                let content_start = tag_end + 1;
                let rel_end = block[content_start..].find(&close)?;
                return Some(block[content_start..content_start + rel_end].to_string());
            }
            _ => {
                // Ex.: "<content:encoded>" não casa com a tag "content".
                pos = after;
            }
        }
    }
    None
}

/// Fragmentos de abertura `<tag ...>` (para ler atributos).
fn tag_fragments(block: &str, tag: &str) -> Vec<String> {
    let open = format!("<{}", tag);
    let mut fragments: Vec<String> = Vec::new();
    let mut pos = 0usize;
    while let Some(rel) = block[pos..].find(&open) {
        let start = pos + rel;
        let after = start + open.len();
        let next = block[after..].chars().next();
        let is_tag = next == Some('>')
            || next == Some('/')
            || next.map(|c| c.is_whitespace()).unwrap_or(false);
        if is_tag {
            match block[start..].find('>') {
                Some(rel_gt) => {
                    let end = start + rel_gt + 1;
                    fragments.push(block[start..end].to_string());
                    pos = end;
                }
                None => break,
            }
        } else {
            pos = after;
        }
    }
    fragments
}

/// Valor de um atributo (`nome="..."` ou `nome='...'`) num fragmento de tag.
fn attr_value(fragment: &str, attr: &str) -> Option<String> {
    let mut pos = 0usize;
    while let Some(rel) = fragment[pos..].find(attr) {
        let start = pos + rel;
        // O nome precisa começar depois de espaço (evita casar dentro de
        // outro atributo, ex.: "src" dentro de "data-src" vem com '-').
        let before_ok = start == 0
            || fragment[..start]
                .chars()
                .last()
                .map(|c| c.is_whitespace())
                .unwrap_or(true);
        if before_ok {
            let rest = fragment[start + attr.len()..].trim_start();
            if let Some(rest) = rest.strip_prefix('=') {
                let rest = rest.trim_start();
                if let Some(quote) = rest.chars().next() {
                    if quote == '"' || quote == '\'' {
                        let value = &rest[quote.len_utf8()..];
                        if let Some(end) = value.find(quote) {
                            return Some(decode_entities(&value[..end]));
                        }
                    }
                }
            }
        }
        pos = start + attr.len();
    }
    None
}

// ---------------------------------------------------------------------------
// Limpeza de texto
// ---------------------------------------------------------------------------

fn strip_cdata_markers(input: &str) -> String {
    input.replace("<![CDATA[", "").replace("]]>", "")
}

/// Texto legível: sem CDATA, sem tags HTML, entidades decodificadas e
/// espaços colapsados. Decodifica antes de tirar as tags para o HTML
/// escapado (`&lt;p&gt;`) também ser removido.
fn clean_text(raw: &str) -> String {
    let decoded = decode_entities(&strip_cdata_markers(raw));
    let without_tags = strip_tags(&decoded);
    let decoded_again = decode_entities(&without_tags);
    decoded_again.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Valor simples (link, data): sem CDATA/entidades, só aparado.
fn clean_plain(raw: &str) -> String {
    decode_entities(&strip_cdata_markers(raw))
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn strip_tags(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut in_tag = false;
    for ch in input.chars() {
        match ch {
            '<' => {
                in_tag = true;
                out.push(' ');
            }
            '>' => {
                in_tag = false;
                out.push(' ');
            }
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out
}

fn truncate_chars(text: &str, max_chars: usize) -> String {
    if text.chars().count() <= max_chars {
        return text.to_string();
    }
    let truncated: String = text.chars().take(max_chars).collect();
    format!("{}…", truncated.trim_end())
}

/// Decodifica entidades básicas (`&amp;`, `&lt;`, `&gt;`, `&quot;`,
/// `&#39;`, `&nbsp;`, algumas tipográficas e numéricas `&#123;`/`&#x7b;`).
/// O que não reconhecer fica como está.
fn decode_entities(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(idx) = rest.find('&') {
        out.push_str(&rest[..idx]);
        let after = &rest[idx + 1..];
        let mut handled = false;
        if let Some(end) = after.find(';') {
            if end <= 10 {
                if let Some(text) = decode_entity(&after[..end]) {
                    out.push_str(&text);
                    rest = &after[end + 1..];
                    handled = true;
                }
            }
        }
        if !handled {
            out.push('&');
            rest = after;
        }
    }
    out.push_str(rest);
    out
}

fn decode_entity(entity: &str) -> Option<String> {
    let text = match entity {
        "amp" => "&",
        "lt" => "<",
        "gt" => ">",
        "quot" => "\"",
        "apos" => "'",
        "nbsp" => " ",
        "hellip" => "…",
        "mdash" => "—",
        "ndash" => "–",
        "rsquo" => "’",
        "lsquo" => "‘",
        "rdquo" => "”",
        "ldquo" => "“",
        "copy" => "©",
        "reg" => "®",
        "trade" => "™",
        "middot" => "·",
        "bull" => "•",
        "deg" => "°",
        _ => {
            if let Some(hex) = entity
                .strip_prefix("#x")
                .or_else(|| entity.strip_prefix("#X"))
            {
                return u32::from_str_radix(hex, 16)
                    .ok()
                    .and_then(char::from_u32)
                    .map(|c| c.to_string());
            }
            if let Some(decimal) = entity.strip_prefix('#') {
                return decimal
                    .parse::<u32>()
                    .ok()
                    .and_then(char::from_u32)
                    .map(|c| c.to_string());
            }
            return None;
        }
    };
    Some(text.to_string())
}
