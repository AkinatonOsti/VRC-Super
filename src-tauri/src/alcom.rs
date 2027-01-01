//! Gerenciador de projetos Unity / pacotes VPM embutido no VRC Super.
//!
//! É a parte "ALCOM" do app, sem depender do ALCOM externo:
//! - descobre projetos Unity nas pastas conhecidas e nas configuradas;
//! - lê `Packages/vpm-manifest.json` e os `package.json` instalados;
//! - baixa índices de repositórios VPM (com cache em disco);
//! - instala/atualiza/remove pacotes VPM num projeto, incluindo as
//!   dependências declaradas em `vpmDependencies`;
//! - abre o projeto no Unity instalado na máquina.
//!
//! Formato do índice de repositório VPM:
//! `{ "packages": { "<nome>": { "versions": { "<versão>": { ...manifest... } } } } }`
//! O manifest de cada versão traz `url` (zip do pacote), `displayName`,
//! `description`, `unity` e `vpmDependencies`.

use serde_json::{json, Map, Value};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use crate::state::{parse_json_lenient, strip_bom};

/// Repositório oficial do VRChat (sempre presente na lista).
pub const OFFICIAL_REPO: &str = "https://packages.vrchat.com/official?download";

/// Repositórios recomendados (nome, URL), ligados por padrão.
/// Podem ser desligados ou removidos; removidos continuam no catálogo
/// como "não adicionados" (ver `Settings::removed_repositories`).
pub const RECOMMENDED_REPOSITORIES: &[(&str, &str)] = &[
    ("Official", OFFICIAL_REPO),
    ("Curated", "https://packages.vrchat.com/curated?download"),
    ("lilxyzw", "https://lilxyzw.github.io/vpm-repos/vpm.json"),
    ("VRCFury Repo", "https://vcc.vrcfury.com/"),
    ("bd_", "https://vpm.nadena.dev/vpm.json"),
    (
        "d4rkpl4y3r",
        "https://d4rkc0d3r.github.io/vpm-repos/main.json",
    ),
    ("anatawa12", "https://vpm.anatawa12.com/vpm.json"),
    (
        "GoGoLoco Listing",
        "https://spokeek.github.io/goloco/index.json",
    ),
];

pub fn is_recommended_repository(url: &str) -> bool {
    RECOMMENDED_REPOSITORIES.iter().any(|(_, u)| *u == url)
}

pub fn recommended_repository_name(url: &str) -> Option<&'static str> {
    RECOMMENDED_REPOSITORIES
        .iter()
        .find(|(_, u)| *u == url)
        .map(|(name, _)| *name)
}

// ---------------------------------------------------------------------------
// Descoberta de projetos
// ---------------------------------------------------------------------------

fn is_project_dir(path: &Path) -> bool {
    path.join("Assets").is_dir()
        && (path.join("Packages").join("vpm-manifest.json").is_file()
            || path.join("ProjectSettings").join("ProjectVersion.txt").is_file())
}

fn unity_version_of(project: &Path) -> Option<String> {
    let text = std::fs::read_to_string(
        project
            .join("ProjectSettings")
            .join("ProjectVersion.txt"),
    )
    .ok()?;
    for line in text.lines() {
        if let Some(rest) = line.trim().strip_prefix("m_EditorVersion:") {
            return Some(rest.trim().to_string());
        }
    }
    None
}

/// Coleta strings que parecem caminhos absolutos existentes de um JSON
/// qualquer (usado para aproveitar settings do ALCOM/VCC se existirem).
fn collect_paths(value: &Value, out: &mut Vec<PathBuf>) {
    match value {
        Value::String(s) => {
            let p = PathBuf::from(s);
            if p.is_absolute() && p.is_dir() {
                out.push(p);
            }
        }
        Value::Array(items) => {
            for item in items {
                collect_paths(item, out);
            }
        }
        Value::Object(map) => {
            for (_, item) in map {
                collect_paths(item, out);
            }
        }
        _ => {}
    }
}

fn scan_root(root: &Path, depth: usize, found: &mut Vec<PathBuf>) {
    if is_project_dir(root) {
        found.push(root.to_path_buf());
        return;
    }
    if depth == 0 {
        return;
    }
    if let Ok(entries) = std::fs::read_dir(root) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                let name = entry.file_name().to_string_lossy().to_string();
                // Não descer em pastas internas de projeto nem ocultas.
                if name.starts_with('.')
                    || name == "Library"
                    || name == "Temp"
                    || name == "node_modules"
                {
                    continue;
                }
                scan_root(&path, depth - 1, found);
            }
        }
    }
}

/// Raízes padrão onde procurar projetos.
fn default_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Some(home) = dirs::home_dir() {
        roots.push(home.join("ALCOM").join("Projects"));
        roots.push(home.join("ALCOM"));
        roots.push(home.join("VRChatCreatorCompanion").join("Projects"));
        roots.push(home.join("Documents").join("VRChatCreatorCompanion"));
    }
    if let Some(data) = dirs::data_dir() {
        roots.push(data.join("ALCOM").join("Projects"));
        roots.push(data.join("VRChatCreatorCompanion").join("Projects"));
        // Settings do ALCOM/VCC podem apontar para as pastas de projeto.
        for settings in [
            data.join("ALCOM").join("settings.json"),
            data.join("VRChatCreatorCompanion").join("settings.json"),
        ] {
            if let Ok(text) = std::fs::read_to_string(&settings) {
                if let Ok(value) = parse_json_lenient(&text) {
                    collect_paths(&value, &mut roots);
                }
            }
        }
    }
    roots
}

fn read_json(path: &Path) -> Option<Value> {
    let text = std::fs::read_to_string(path).ok()?;
    parse_json_lenient(&text).ok()
}

/// Pacotes instalados num projeto: `Packages/<nome>/package.json`.
fn installed_packages(project: &Path) -> Vec<Value> {
    let mut packages = Vec::new();
    let packages_dir = project.join("Packages");
    if let Ok(entries) = std::fs::read_dir(&packages_dir) {
        for entry in entries.flatten() {
            let dir = entry.path();
            if !dir.is_dir() {
                continue;
            }
            if let Some(manifest) = read_json(&dir.join("package.json")) {
                let name = manifest
                    .get("name")
                    .and_then(|v| v.as_str())
                    .unwrap_or(&entry.file_name().to_string_lossy())
                    .to_string();
                packages.push(json!({
                    "name": name,
                    "displayName": manifest.get("displayName").cloned().unwrap_or(Value::Null),
                    "version": manifest.get("version").cloned().unwrap_or(Value::Null),
                    "description": manifest.get("description").cloned().unwrap_or(Value::Null),
                    "unity": manifest.get("unity").cloned().unwrap_or(Value::Null),
                }));
            }
        }
    }
    packages.sort_by(|a, b| {
        a.get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .cmp(b.get("name").and_then(|v| v.as_str()).unwrap_or(""))
    });
    packages
}

fn epoch_secs(time: std::io::Result<std::time::SystemTime>) -> Option<u64> {
    time.ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
}

/// Data de criação do projeto (epoch em segundos): criação da pasta,
/// senão modificação de `ProjectSettings/ProjectVersion.txt`, senão a
/// modificação da própria pasta.
fn project_created(path: &Path, modified: Option<u64>) -> Option<u64> {
    let metadata = std::fs::metadata(path).ok();
    if let Some(created) = metadata.as_ref().and_then(|m| epoch_secs(m.created())) {
        return Some(created);
    }
    let version_file = path.join("ProjectSettings").join("ProjectVersion.txt");
    if let Some(changed) =
        std::fs::metadata(&version_file).ok().and_then(|m| epoch_secs(m.modified()))
    {
        return Some(changed);
    }
    modified
}

pub fn project_summary(path: &Path, favorite: bool) -> Value {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| path.display().to_string());
    let modified = std::fs::metadata(path)
        .ok()
        .and_then(|m| epoch_secs(m.modified()));
    let created = project_created(path, modified);
    let packages = installed_packages(path);
    json!({
        "name": name,
        "path": path.display().to_string(),
        "unityVersion": unity_version_of(path),
        "modified": modified,
        "created": created,
        "favorite": favorite,
        "packageCount": packages.len(),
        "preferredUnity": Value::Null,
    })
}

/// Lista os projetos encontrados (pastas padrão + configuradas).
/// `project_unity`: Unity preferido por caminho de projeto.
/// `favorite_projects`: caminhos marcados como favoritos.
pub fn list_projects(
    extra_folders: &[String],
    project_unity: &HashMap<String, String>,
    favorite_projects: &[String],
) -> Value {
    let mut roots = default_roots();
    for folder in extra_folders {
        roots.push(PathBuf::from(folder));
    }
    let mut found: Vec<PathBuf> = Vec::new();
    for root in &roots {
        if root.is_dir() {
            scan_root(root, 2, &mut found);
        }
    }
    // Deduplica por caminho canônico.
    let mut seen: HashSet<PathBuf> = HashSet::new();
    let mut projects: Vec<Value> = Vec::new();
    for path in found {
        let key = std::fs::canonicalize(&path).unwrap_or(path.clone());
        if seen.insert(key) {
            let favorite = favorite_projects.contains(&path.display().to_string());
            let mut summary = project_summary(&path, favorite);
            if let Value::Object(map) = &mut summary {
                let preferred = project_unity
                    .get(&path.display().to_string())
                    .cloned()
                    .map(Value::String)
                    .unwrap_or(Value::Null);
                map.insert("preferredUnity".to_string(), preferred);
            }
            projects.push(summary);
        }
    }
    projects.sort_by(|a, b| {
        b.get("modified")
            .and_then(|v| v.as_u64())
            .unwrap_or(0)
            .cmp(&a.get("modified").and_then(|v| v.as_u64()).unwrap_or(0))
    });
    Value::Array(projects)
}

/// Detalhe de um projeto: dependências do manifest + pacotes instalados.
pub fn project_detail(path: &str, favorite: bool) -> Result<Value, String> {
    let project = PathBuf::from(path);
    if !project.is_dir() {
        return Err(format!("Pasta do projeto não encontrada: {}", path));
    }
    let manifest = read_json(&project.join("Packages").join("vpm-manifest.json"))
        .unwrap_or_else(|| json!({ "dependencies": {}, "locked": {} }));
    let mut summary = project_summary(&project, favorite);
    if let Value::Object(map) = &mut summary {
        map.insert(
            "dependencies".to_string(),
            manifest
                .get("dependencies")
                .cloned()
                .unwrap_or_else(|| json!({})),
        );
        map.insert(
            "locked".to_string(),
            manifest.get("locked").cloned().unwrap_or_else(|| json!({})),
        );
        map.insert(
            "installed".to_string(),
            Value::Array(installed_packages(&project)),
        );
    }
    Ok(summary)
}

// ---------------------------------------------------------------------------
// Repositórios VPM
// ---------------------------------------------------------------------------

fn cache_file_for(cache_dir: &Path, url: &str) -> PathBuf {
    // Hash simples e estável da URL para nomear o arquivo de cache.
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in url.bytes() {
        hash ^= byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    cache_dir.join(format!("repo-{:016x}.json", hash))
}

/// Baixa (ou lê do cache) o índice de um repositório VPM.
pub async fn fetch_repository(
    client: &reqwest::Client,
    cache_dir: &Path,
    url: &str,
    force_refresh: bool,
) -> Result<Value, String> {
    let cache_file = cache_file_for(cache_dir, url);
    if !force_refresh {
        if let Some(cached) = read_json(&cache_file) {
            return Ok(cached);
        }
    }
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Falha ao baixar repositório {}: {}", url, e))?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        return Err(format!(
            "Repositório {} respondeu {}",
            url,
            status.as_u16()
        ));
    }
    // Alguns índices (lilxyzw) começam com BOM UTF-8: remove antes de
    // parsear e guarda a versão limpa no cache.
    let cleaned = strip_bom(&text);
    let value: Value = parse_json_lenient(cleaned)
        .map_err(|e| format!("Índice do repositório {} não é JSON válido: {}", url, e))?;
    let _ = std::fs::create_dir_all(cache_dir);
    let _ = std::fs::write(&cache_file, cleaned);
    Ok(value)
}

/// Compara versões no estilo semver simplificado ("1.9.2" > "1.8.0").
/// Sufixos de pré-release ("-beta") contam como menores que a release.
pub fn version_greater(a: &str, b: &str) -> bool {
    fn parts(v: &str) -> (Vec<u64>, bool) {
        let (core, pre) = match v.split_once('-') {
            Some((core, _)) => (core, true),
            None => (v, false),
        };
        let nums = core
            .split('.')
            .map(|p| p.parse::<u64>().unwrap_or(0))
            .collect::<Vec<_>>();
        (nums, pre)
    }
    let (pa, pre_a) = parts(a);
    let (pb, pre_b) = parts(b);
    let len = pa.len().max(pb.len());
    for i in 0..len {
        let x = pa.get(i).copied().unwrap_or(0);
        let y = pb.get(i).copied().unwrap_or(0);
        if x != y {
            return x > y;
        }
    }
    // Mesma versão base: release > pré-release.
    pre_b && !pre_a
}

fn latest_version(versions: &Map<String, Value>) -> Option<(String, Value)> {
    let mut best: Option<(String, Value)> = None;
    for (version, manifest) in versions {
        match &best {
            None => best = Some((version.clone(), manifest.clone())),
            Some((current, _)) => {
                if version_greater(version, current) {
                    best = Some((version.clone(), manifest.clone()));
                }
            }
        }
    }
    best
}

/// Autor pode vir como string ou objeto `{name, ...}`; normaliza.
fn normalize_author(value: Option<&Value>) -> Value {
    match value {
        Some(Value::String(s)) => Value::String(s.clone()),
        Some(Value::Object(map)) => map
            .get("name")
            .and_then(|v| v.as_str())
            .map(|s| Value::String(s.to_string()))
            .unwrap_or(Value::Null),
        _ => Value::Null,
    }
}

/// Quando o índice em cache foi baixado (epoch em segundos), se houver.
pub fn repository_last_refreshed(cache_dir: &Path, url: &str) -> Option<u64> {
    std::fs::metadata(cache_file_for(cache_dir, url))
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
}

/// Link do manifest (`changelogUrl`, `documentationUrl`, ...), com
/// fallback para `homepage`. Só aceita URLs http(s).
fn manifest_link(manifest: &Value, keys: &[&str]) -> Value {
    for key in keys.iter().copied().chain(std::iter::once("homepage")) {
        if let Some(url) = manifest.get(key).and_then(|v| v.as_str()) {
            let url = url.trim();
            if url.starts_with("http://") || url.starts_with("https://") {
                return Value::String(url.to_string());
            }
        }
    }
    Value::Null
}

/// Resume um índice de repositório: lista de pacotes com a versão mais
/// recente de cada um (sem despejar todos os manifests na interface).
pub fn summarize_repository(url: &str, index: &Value) -> Value {
    let mut packages: Vec<Value> = Vec::new();
    if let Some(map) = index.get("packages").and_then(|v| v.as_object()) {
        for (name, entry) in map {
            if let Some(versions) = entry.get("versions").and_then(|v| v.as_object()) {
                if let Some((version, manifest)) = latest_version(versions) {
                    packages.push(json!({
                        "name": name,
                        "displayName": manifest.get("displayName").cloned().unwrap_or(Value::Null),
                        "description": manifest.get("description").cloned().unwrap_or(Value::Null),
                        "latestVersion": version,
                        "unity": manifest.get("unity").cloned().unwrap_or(Value::Null),
                        "author": normalize_author(manifest.get("author")),
                        "license": manifest.get("license").cloned().unwrap_or(Value::Null),
                        "homepage": manifest.get("homepage").cloned().unwrap_or(Value::Null),
                        "changelogUrl": manifest_link(
                            &manifest,
                            &["changelogUrl", "changelog_url"],
                        ),
                        "documentationUrl": manifest_link(
                            &manifest,
                            &["documentationUrl", "documentation_url", "documentation", "docsUrl"],
                        ),
                        "repository": url,
                    }));
                }
            }
        }
    }
    packages.sort_by(|a, b| {
        a.get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .cmp(b.get("name").and_then(|v| v.as_str()).unwrap_or(""))
    });
    let package_count = packages.len();
    json!({
        "url": url,
        "name": index.get("name").cloned().unwrap_or(Value::Null),
        "author": normalize_author(index.get("author")),
        "packages": packages,
        "packageCount": package_count,
        // Quem monta a lista completa (lib.rs) sobrescreve para os
        // recomendados removidos do catálogo.
        "added": true,
    })
}

/// Versão mais recente de um pacote em qualquer índice, se existir.
pub fn latest_version_in_indexes(indexes: &[Value], package: &str) -> Option<String> {
    find_manifest(indexes, package, None).map(|(version, _)| version)
}

/// Todas as versões de um pacote nos índices dados (com a URL do
/// repositório de cada uma), mais nova primeiro.
/// Cada item: `{version, repository, changelogUrl, documentationUrl,
/// homepage, unity}` (nulls permitidos).
pub fn package_versions(indexes: &[(String, Value)], package: &str) -> Vec<Value> {
    let mut entries: Vec<Value> = Vec::new();
    let mut seen: HashSet<(String, String)> = HashSet::new();
    for (repository, index) in indexes {
        let versions = index
            .get("packages")
            .and_then(|p| p.get(package))
            .and_then(|e| e.get("versions"))
            .and_then(|v| v.as_object());
        let Some(versions) = versions else { continue };
        for (version, manifest) in versions {
            if !seen.insert((version.clone(), repository.clone())) {
                continue;
            }
            entries.push(json!({
                "version": version,
                "repository": repository,
                "changelogUrl": manifest_link(manifest, &["changelogUrl", "changelog_url"]),
                "documentationUrl": manifest_link(
                    manifest,
                    &["documentationUrl", "documentation_url", "documentation", "docsUrl"],
                ),
                "homepage": manifest.get("homepage").cloned().unwrap_or(Value::Null),
                "unity": manifest.get("unity").cloned().unwrap_or(Value::Null),
            }));
        }
    }
    entries.sort_by(|a, b| {
        let version_a = a.get("version").and_then(|v| v.as_str()).unwrap_or("");
        let version_b = b.get("version").and_then(|v| v.as_str()).unwrap_or("");
        if version_greater(version_a, version_b) {
            std::cmp::Ordering::Less
        } else if version_greater(version_b, version_a) {
            std::cmp::Ordering::Greater
        } else {
            a.get("repository")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .cmp(b.get("repository").and_then(|v| v.as_str()).unwrap_or(""))
        }
    });
    entries
}

/// Procura o manifest de um pacote/versão em todos os índices.
/// Se `version` for None, usa a mais recente encontrada.
pub(crate) fn find_manifest<'a>(
    indexes: &'a [Value],
    package: &str,
    version: Option<&str>,
) -> Option<(String, Value)> {
    let mut best: Option<(String, Value)> = None;
    for index in indexes {
        let versions = index
            .get("packages")
            .and_then(|p| p.get(package))
            .and_then(|e| e.get("versions"))
            .and_then(|v| v.as_object());
        if let Some(versions) = versions {
            if let Some(wanted) = version {
                if let Some(manifest) = versions.get(wanted) {
                    return Some((wanted.to_string(), manifest.clone()));
                }
            } else if let Some((ver, manifest)) = latest_version(versions) {
                match &best {
                    None => best = Some((ver, manifest)),
                    Some((current, _)) => {
                        if version_greater(&ver, current) {
                            best = Some((ver, manifest));
                        }
                    }
                }
            }
        }
    }
    best
}

// ---------------------------------------------------------------------------
// Instalar / remover pacotes
// ---------------------------------------------------------------------------

fn update_manifest(
    project: &Path,
    package: &str,
    version: Option<&str>,
    dependencies: &Value,
) -> Result<(), String> {
    let manifest_path = project.join("Packages").join("vpm-manifest.json");
    let mut manifest = read_json(&manifest_path)
        .unwrap_or_else(|| json!({ "dependencies": {}, "locked": {} }));
    let root = manifest
        .as_object_mut()
        .ok_or_else(|| "vpm-manifest.json inválido".to_string())?;
    root.entry("dependencies".to_string())
        .or_insert_with(|| json!({}));
    root.entry("locked".to_string())
        .or_insert_with(|| json!({}));
    match version {
        Some(version) => {
            if let Some(Value::Object(map)) = root.get_mut("dependencies") {
                map.insert(package.to_string(), json!(version));
            }
            if let Some(Value::Object(map)) = root.get_mut("locked") {
                map.insert(
                    package.to_string(),
                    json!({ "version": version, "dependencies": dependencies.clone() }),
                );
            }
        }
        None => {
            if let Some(Value::Object(map)) = root.get_mut("dependencies") {
                map.remove(package);
            }
            if let Some(Value::Object(map)) = root.get_mut("locked") {
                map.remove(package);
            }
        }
    }
    let text = serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())?;
    std::fs::write(&manifest_path, text).map_err(|e| e.to_string())
}

/// Nome de pacote seguro para virar pasta em `Packages/` (sem
/// separadores de caminho nem `..`).
pub(crate) fn validate_package_name(package: &str) -> Result<(), String> {
    let package = package.trim();
    if package.is_empty()
        || package.contains('/')
        || package.contains('\\')
        || package == "."
        || package == ".."
    {
        return Err(format!("Nome de pacote inválido: {}", package));
    }
    Ok(())
}

/// Baixa o zip do pacote e extrai em `Packages/<nome>`, substituindo o
/// que estiver lá. O download acontece antes de apagar qualquer coisa.
async fn download_and_extract(
    client: &reqwest::Client,
    project: &Path,
    package: &str,
    manifest: &Value,
) -> Result<(), String> {
    let url = manifest
        .get("url")
        .and_then(|v| v.as_str())
        .ok_or_else(|| format!("Pacote {} sem URL de download no repositório", package))?;
    let resp = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Falha ao baixar {}: {}", package, e))?;
    if !resp.status().is_success() {
        return Err(format!(
            "Download de {} respondeu {}",
            package,
            resp.status().as_u16()
        ));
    }
    let bytes = resp.bytes().await.map_err(|e| e.to_string())?;

    let target = project.join("Packages").join(package);
    let staging = project
        .join("Packages")
        .join(format!(".vrchub-staging-{}", package));
    let _ = std::fs::remove_dir_all(&staging);
    std::fs::create_dir_all(&staging).map_err(|e| e.to_string())?;

    let cursor = std::io::Cursor::new(bytes.to_vec());
    let mut archive =
        zip::ZipArchive::new(cursor).map_err(|e| format!("Zip de {} inválido: {}", package, e))?;
    for i in 0..archive.len() {
        let mut file = archive.by_index(i).map_err(|e| e.to_string())?;
        let Some(relative) = file.enclosed_name() else {
            continue; // ignora entradas com caminho perigoso (../)
        };
        let out_path = staging.join(relative);
        if file.is_dir() {
            std::fs::create_dir_all(&out_path).map_err(|e| e.to_string())?;
        } else {
            if let Some(parent) = out_path.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut out = std::fs::File::create(&out_path).map_err(|e| e.to_string())?;
            std::io::copy(&mut file, &mut out).map_err(|e| e.to_string())?;
        }
    }

    // Alguns zips VPM vêm com uma pasta raiz única; nesse caso o conteúdo
    // dela é o pacote.
    let mut source = staging.clone();
    if !staging.join("package.json").is_file() {
        if let Ok(entries) = std::fs::read_dir(&staging) {
            let dirs: Vec<PathBuf> = entries
                .flatten()
                .map(|e| e.path())
                .filter(|p| p.is_dir())
                .collect();
            if dirs.len() == 1 && dirs[0].join("package.json").is_file() {
                source = dirs[0].clone();
            }
        }
    }

    let _ = std::fs::remove_dir_all(&target);
    std::fs::rename(&source, &target).map_err(|e| {
        format!(
            "Não consegui mover o pacote {} para Packages/: {}",
            package, e
        )
    })?;
    let _ = std::fs::remove_dir_all(&staging);
    Ok(())
}

/// Instala (ou atualiza) um pacote e suas `vpmDependencies`.
/// Retorna a lista do que foi instalado: `[{name, version}, ...]`.
pub fn install_package<'a>(
    client: &'a reqwest::Client,
    indexes: &'a [Value],
    project_path: String,
    package: String,
    version: Option<String>,
    visited: &'a std::sync::Mutex<HashSet<String>>,
) -> std::pin::Pin<Box<dyn std::future::Future<Output = Result<Vec<Value>, String>> + Send + 'a>>
{
    Box::pin(async move {
        validate_package_name(&package)?;
        if !visited
            .lock()
            .expect("mutex de visitados envenenado")
            .insert(package.clone())
        {
            return Ok(Vec::new()); // dependência circular / já instalada nesta rodada
        }
        let project = PathBuf::from(&project_path);
        if !project.join("Packages").is_dir() {
            return Err(format!(
                "Pasta Packages/ não encontrada em {}",
                project_path
            ));
        }
        let (resolved_version, manifest) =
            find_manifest(indexes, &package, version.as_deref())
            .ok_or_else(|| {
                format!(
                    "Pacote {} não encontrado nos repositórios cadastrados",
                    package
                )
            })?;

        let mut installed = Vec::new();
        // Dependências primeiro.
        let dependencies = manifest
            .get("vpmDependencies")
            .cloned()
            .unwrap_or_else(|| json!({}));
        if let Value::Object(deps) = &dependencies {
            for (dep_name, dep_version) in deps {
                let wanted = dep_version.as_str();
                // Só instala a dependência se ela não estiver no projeto
                // ou se a versão pedida for maior que a instalada.
                let installed_version = read_json(
                    &project
                        .join("Packages")
                        .join(dep_name)
                        .join("package.json"),
                )
                .and_then(|m| {
                    m.get("version")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string())
                });
                let needs = match (&installed_version, wanted) {
                    (None, _) => true,
                    (Some(current), Some(wanted)) => version_greater(wanted, current),
                    _ => false,
                };
                if needs {
                    let mut sub = install_package(
                        client,
                        indexes,
                        project_path.clone(),
                        dep_name.clone(),
                        wanted.map(|w| w.to_string()),
                        visited,
                    )
                    .await?;
                    installed.append(&mut sub);
                }
            }
        }

        download_and_extract(client, &project, &package, &manifest).await?;
        update_manifest(&project, &package, Some(&resolved_version), &dependencies)?;
        installed.push(json!({ "name": package, "version": resolved_version }));
        Ok(installed)
    })
}

/// Remove um pacote do projeto (pasta + entradas no manifest).
pub fn remove_package(project_path: &str, package: &str) -> Result<Value, String> {
    validate_package_name(package)?;
    let project = PathBuf::from(project_path);
    let target = project.join("Packages").join(package);
    if target.is_dir() {
        std::fs::remove_dir_all(&target).map_err(|e| e.to_string())?;
    }
    update_manifest(&project, package, None, &json!({}))?;
    Ok(json!({ "status": "ok", "removed": package }))
}

// ---------------------------------------------------------------------------
// Unity
// ---------------------------------------------------------------------------

/// Procura executáveis do Unity nas instalações conhecidas.
/// Retorna pares (versão da pasta, caminho do executável).
pub fn find_unity_installs() -> Vec<(String, PathBuf)> {
    let mut installs = Vec::new();
    let mut editor_roots: Vec<PathBuf> = Vec::new();
    if let Some(home) = dirs::home_dir() {
        editor_roots.push(home.join("Unity").join("Hub").join("Editor"));
        editor_roots.push(
            home.join(".local")
                .join("share")
                .join("unityhub")
                .join("Editor"),
        );
    }
    #[cfg(target_os = "windows")]
    {
        editor_roots.push(PathBuf::from(r"C:\Program Files\Unity\Hub\Editor"));
    }
    #[cfg(target_os = "linux")]
    {
        // HDs montados em /mnt/<disco>/unity/inst/<versão>/Editor/Unity
        if let Ok(mounts) = std::fs::read_dir("/mnt") {
            for mount in mounts.flatten() {
                editor_roots.push(mount.path().join("unity").join("inst"));
                editor_roots.push(
                    mount
                        .path()
                        .join("Unity")
                        .join("Hub")
                        .join("Editor"),
                );
            }
        }
        editor_roots.push(PathBuf::from("/opt/unity/Editor"));
    }

    let exe_name = if cfg!(target_os = "windows") {
        "Unity.exe"
    } else {
        "Unity"
    };
    for root in editor_roots {
        if let Ok(entries) = std::fs::read_dir(&root) {
            for entry in entries.flatten() {
                let version = entry.file_name().to_string_lossy().to_string();
                let candidate = entry.path().join("Editor").join(exe_name);
                if candidate.is_file() {
                    installs.push((version.clone(), candidate));
                }
                // Layout alternativo: <versão>/Unity direto.
                let direct = entry.path().join(exe_name);
                if direct.is_file() {
                    installs.push((version, direct));
                }
            }
        }
    }
    installs
}

/// Versão deduzida do caminho de um executável adicionado manualmente:
/// o componente do caminho que parece versão do Unity (ex.:
/// `.../2022.3.22f1/Editor/Unity` -> `2022.3.22f1`), senão o nome da
/// pasta pai (se não for genérico), senão `"Manual"`.
pub(crate) fn manual_editor_version(executable: &str) -> String {
    let path = PathBuf::from(executable.trim());
    let components: Vec<String> = path
        .components()
        .map(|c| c.as_os_str().to_string_lossy().to_string())
        .collect();
    for component in components.iter().rev() {
        let looks_like_version = component
            .chars()
            .next()
            .map(|c| c.is_ascii_digit())
            .unwrap_or(false)
            && component.contains('.');
        if looks_like_version {
            return component.clone();
        }
    }
    if let Some(parent) = path.parent().and_then(|p| p.file_name()) {
        let parent = parent.to_string_lossy().to_string();
        if !parent.is_empty()
            && !matches!(parent.as_str(), "Editor" | "Unity" | "unity" | "bin")
        {
            return parent;
        }
    }
    "Manual".to_string()
}

/// Detectados + manuais (que existem), sem duplicar caminho.
fn all_unity_installs(manual_editors: &[String]) -> Vec<(String, PathBuf)> {
    let mut installs = find_unity_installs();
    for editor in manual_editors {
        let editor = editor.trim();
        if editor.is_empty() {
            continue;
        }
        let path = PathBuf::from(editor);
        if path.is_file() && !installs.iter().any(|(_, p)| p == &path) {
            installs.push((manual_editor_version(editor), path));
        }
    }
    installs
}

/// Escolhe o Unity, nesta ordem:
/// 1. `preferred_paths` na ordem dada (Unity do projeto > Unity padrão
///    > caminho manual global legado) — o primeiro que existir;
/// 2. versão igual à do projeto entre detectados + manuais;
/// 3. versão mais nova entre detectados + manuais.
pub fn resolve_unity(
    preferred_paths: &[String],
    manual_editors: &[String],
    project_unity_version: Option<&str>,
) -> Result<PathBuf, String> {
    let mut missing_preferred: Vec<&str> = Vec::new();
    for preferred in preferred_paths {
        let preferred = preferred.trim();
        if preferred.is_empty() {
            continue;
        }
        let path = PathBuf::from(preferred);
        if path.is_file() {
            return Ok(path);
        }
        missing_preferred.push(preferred);
    }
    let mut installs = all_unity_installs(manual_editors);
    if installs.is_empty() {
        if missing_preferred.is_empty() {
            return Err(
                "Nenhuma instalação do Unity encontrada. Configure o caminho do executável em Configurações."
                    .to_string(),
            );
        }
        return Err(format!(
            "O caminho do Unity configurado não existe: {}",
            missing_preferred.join(", ")
        ));
    }
    if let Some(wanted) = project_unity_version {
        if let Some((_, path)) = installs.iter().find(|(version, _)| version == wanted) {
            return Ok(path.clone());
        }
    }
    installs.sort_by(|a, b| {
        if version_greater(&a.0, &b.0) {
            std::cmp::Ordering::Greater
        } else if version_greater(&b.0, &a.0) {
            std::cmp::Ordering::Less
        } else {
            std::cmp::Ordering::Equal
        }
    });
    Ok(installs
        .last()
        .map(|(_, path)| path.clone())
        .expect("installs não está vazio"))
}

/// Abre o projeto no Unity. `preferred_paths` já vem na ordem de
/// prioridade (projeto > padrão > manual global legado).
pub fn open_in_unity(
    project_path: &str,
    preferred_paths: &[String],
    manual_editors: &[String],
) -> Result<Value, String> {
    let project = PathBuf::from(project_path);
    if !project.is_dir() {
        return Err(format!("Pasta do projeto não encontrada: {}", project_path));
    }
    let version = unity_version_of(&project);
    let unity = resolve_unity(preferred_paths, manual_editors, version.as_deref())?;
    std::process::Command::new(&unity)
        .arg("-projectPath")
        .arg(&project)
        // Rodando como AppImage, o ambiente traz LD_LIBRARY_PATH apontando
        // para as bibliotecas do mount temporário. Se o Unity herdar isso,
        // ferramentas que ele chama (git, p/ pacotes UPM via git) carregam
        // bibliotecas incompatíveis e quebram. Limpa antes de lançar.
        .env_remove("LD_LIBRARY_PATH")
        .env_remove("LD_PRELOAD")
        .env_remove("APPDIR")
        .env_remove("APPIMAGE")
        .spawn()
        .map_err(|e| format!("Não consegui abrir o Unity ({}): {}", unity.display(), e))?;
    Ok(json!({
        "status": "ok",
        "unity": unity.display().to_string(),
        "project": project_path,
    }))
}

// ---------------------------------------------------------------------------
// Criar / duplicar / renomear / apagar projetos
// ---------------------------------------------------------------------------

fn validate_project_name(name: &str) -> Result<String, String> {
    let name = name.trim().to_string();
    if name.is_empty()
        || name.contains('/')
        || name.contains('\\')
        || name == "."
        || name == ".."
    {
        return Err("Nome de projeto inválido (sem separadores de caminho).".to_string());
    }
    Ok(name)
}

/// Pacotes oficiais instalados automaticamente num projeto novo,
/// por tipo (versão mais recente do repositório oficial, com
/// dependências resolvidas pela instalação normal).
/// `kind`: "avatars" | "worlds" | "blank" (vazio = nenhum).
pub fn official_packages_for_kind(kind: &str) -> Vec<&'static str> {
    match kind {
        "avatars" => vec!["com.vrchat.base", "com.vrchat.avatars"],
        "worlds" => vec!["com.vrchat.base", "com.vrchat.worlds"],
        _ => Vec::new(),
    }
}

/// Pasta padrão onde criar projetos novos, nesta ordem:
/// 1. primeira pasta de varredura configurada no VRC Super;
/// 2. pasta de projetos dos settings do ALCOM/VCC externos;
/// 3. uma raiz padrão existente (`~/ALCOM/Projects` etc.);
/// 4. `~/ALCOM/Projects` (mesmo que ainda não exista).
pub fn default_projects_dir(scan_folders: &[String]) -> String {
    for folder in scan_folders {
        let folder = folder.trim();
        if !folder.is_empty() {
            return folder.to_string();
        }
    }
    let (folders, _repositories, _found) = import_external_data();
    let looks_like_alcom = |path: &str| {
        path.contains("ALCOM") || path.contains("VRChatCreatorCompanion")
    };
    // Pasta ".../Projects" do ALCOM/VCC externo.
    for folder in &folders {
        let path = PathBuf::from(folder);
        let is_projects = path
            .file_name()
            .map(|n| n.to_string_lossy() == "Projects")
            .unwrap_or(false);
        if is_projects && looks_like_alcom(folder) && path.is_dir() {
            return folder.clone();
        }
    }
    // Raiz do ALCOM/VCC externo: projetos ficam em "Projects/" dentro.
    for folder in &folders {
        let path = PathBuf::from(folder);
        let is_root = path
            .file_name()
            .map(|n| {
                let name = n.to_string_lossy();
                name == "ALCOM" || name == "VRChatCreatorCompanion"
            })
            .unwrap_or(false);
        if is_root && path.is_dir() {
            return path.join("Projects").display().to_string();
        }
    }
    for root in default_roots() {
        let is_projects = root
            .file_name()
            .map(|n| n.to_string_lossy() == "Projects")
            .unwrap_or(false);
        if is_projects && root.is_dir() {
            return root.display().to_string();
        }
    }
    match dirs::home_dir() {
        Some(home) => home
            .join("ALCOM")
            .join("Projects")
            .display()
            .to_string(),
        None => "ALCOM/Projects".to_string(),
    }
}

/// Versão do Unity escolhida na criação, validada para caber numa
/// linha do `ProjectVersion.txt` (ex.: `2022.3.22f1`, `6000.0.23f1`).
/// `None`/vazia = padrão histórico. Qualquer outra coisa (espaço,
/// quebra de linha, caminho) é recusada antes de criar pasta alguma.
fn validate_unity_version(version: Option<&str>) -> Result<Option<String>, String> {
    let Some(version) = version.map(|v| v.trim()).filter(|v| !v.is_empty()) else {
        return Ok(None);
    };
    let valid = version.len() <= 32
        && version
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'));
    if !valid {
        return Err(format!(
            "Versão do Unity inválida: \"{}\". Use algo como 2022.3.22f1.",
            version
        ));
    }
    Ok(Some(version.to_string()))
}

/// Cria um projeto Unity novo. `kind`: "avatars" | "worlds" | "blank".
/// O manifest nasce vazio: quem chama instala os pacotes oficiais
/// de verdade (versão mais recente), em vez de só declarar uma
/// versão fixa aqui. `unity_version` (opcional) é a versão escolhida
/// no seletor de Unity: vai para `ProjectSettings/ProjectVersion.txt`
/// (`m_EditorVersion: X`); sem ela, o padrão `2022.3.22f1` de sempre.
pub fn create_project(
    name: &str,
    parent: &str,
    _kind: &str,
    unity_version: Option<&str>,
) -> Result<Value, String> {
    let unity_version = validate_unity_version(unity_version)?;
    let name = validate_project_name(name)?;
    let parent = PathBuf::from(parent.trim());
    if parent.as_os_str().is_empty() {
        return Err("Informe a pasta onde o projeto será criado.".to_string());
    }
    std::fs::create_dir_all(&parent).map_err(|e| e.to_string())?;
    let project = parent.join(&name);
    if project.exists() {
        let non_empty = std::fs::read_dir(&project)
            .map(|mut entries| entries.next().is_some())
            .unwrap_or(true);
        if non_empty {
            return Err(format!(
                "Já existe uma pasta não vazia em {}",
                project.display()
            ));
        }
    }
    for dir in ["Assets", "Packages", "ProjectSettings"] {
        std::fs::create_dir_all(project.join(dir)).map_err(|e| e.to_string())?;
    }
    let manifest = json!({ "dependencies": {}, "locked": {} });
    let manifest_text =
        serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())?;
    std::fs::write(
        project.join("Packages").join("vpm-manifest.json"),
        manifest_text,
    )
    .map_err(|e| e.to_string())?;
    std::fs::write(
        project.join("ProjectSettings").join("ProjectVersion.txt"),
        format!(
            "m_EditorVersion: {}\n",
            unity_version.as_deref().unwrap_or("2022.3.22f1")
        ),
    )
    .map_err(|e| e.to_string())?;
    let _ = std::fs::write(project.join("Assets").join(".gitkeep"), "");
    Ok(project_summary(&project, false))
}

fn copy_dir_recursive(source: &Path, dest: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dest).map_err(|e| e.to_string())?;
    let entries = std::fs::read_dir(source).map_err(|e| e.to_string())?;
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if matches!(name.as_str(), "Library" | "Temp" | "Logs" | "obj" | ".git") {
            continue;
        }
        let from = entry.path();
        let to = dest.join(&name);
        if from.is_dir() {
            copy_dir_recursive(&from, &to)?;
        } else if from.is_file() {
            std::fs::copy(&from, &to).map_err(|e| e.to_string())?;
        }
        // Symlinks e afins são ignorados de propósito.
    }
    Ok(())
}

/// Duplica um projeto para uma pasta irmã `new_name`
/// (sem Library/Temp/Logs/obj/.git).
pub fn duplicate_project(path: &str, new_name: &str) -> Result<Value, String> {
    let source = PathBuf::from(path);
    if !source.is_dir() {
        return Err(format!("Pasta do projeto não encontrada: {}", path));
    }
    let new_name = validate_project_name(new_name)?;
    let parent = source
        .parent()
        .ok_or_else(|| "Projeto sem pasta pai.".to_string())?;
    let dest = parent.join(&new_name);
    if dest.exists() {
        return Err(format!("Já existe uma pasta em {}", dest.display()));
    }
    copy_dir_recursive(&source, &dest)?;
    Ok(project_summary(&dest, false))
}

/// Renomeia a pasta do projeto (irmã, mesmo pai). Retorna o novo caminho.
pub fn rename_project(path: &str, new_name: &str) -> Result<PathBuf, String> {
    let source = PathBuf::from(path);
    if !source.is_dir() {
        return Err(format!("Pasta do projeto não encontrada: {}", path));
    }
    let new_name = validate_project_name(new_name)?;
    let parent = source
        .parent()
        .ok_or_else(|| "Projeto sem pasta pai.".to_string())?;
    let dest = parent.join(&new_name);
    if dest.exists() {
        return Err(format!("Já existe uma pasta em {}", dest.display()));
    }
    std::fs::rename(&source, &dest).map_err(|e| e.to_string())?;
    Ok(dest)
}

/// Apaga um projeto. Só apaga se parecer projeto Unity/VPM de verdade.
pub fn delete_project(path: &str) -> Result<Value, String> {
    let project = PathBuf::from(path);
    if !project.is_dir() {
        return Err(format!("Pasta do projeto não encontrada: {}", path));
    }
    if !is_project_dir(&project) {
        return Err(
            "Essa pasta não parece um projeto Unity/VPM (faltam Assets/ e Packages/vpm-manifest.json ou ProjectSettings/ProjectVersion.txt). Nada foi apagado."
                .to_string(),
        );
    }
    std::fs::remove_dir_all(&project).map_err(|e| e.to_string())?;
    Ok(json!({ "status": "ok", "deleted": path }))
}

// ---------------------------------------------------------------------------
// Unity instalado, cache e importação do ALCOM/VCC externo
// ---------------------------------------------------------------------------

/// Editores Unity: detectados + adicionados manualmente
/// (`manual_editors`), sem duplicar caminho.
/// `[{version, path, manual}]`, versão mais nova antes. Manuais são
/// listados mesmo se o arquivo não existir mais (para poder remover).
pub fn unity_installs(manual_editors: &[String]) -> Value {
    let mut installs: Vec<(String, PathBuf, bool)> = Vec::new();
    for (version, path) in find_unity_installs() {
        if !installs.iter().any(|(_, p, _)| p == &path) {
            installs.push((version, path, false));
        }
    }
    for editor in manual_editors {
        let editor = editor.trim();
        if editor.is_empty() {
            continue;
        }
        let path = PathBuf::from(editor);
        if let Some(existing) = installs.iter_mut().find(|(_, p, _)| p == &path) {
            existing.2 = true; // já detectado: só marca como manual
        } else {
            installs.push((manual_editor_version(editor), path, true));
        }
    }
    installs.sort_by(|a, b| {
        if version_greater(&a.0, &b.0) {
            std::cmp::Ordering::Less
        } else if version_greater(&b.0, &a.0) {
            std::cmp::Ordering::Greater
        } else {
            a.1.cmp(&b.1)
        }
    });
    Value::Array(
        installs
            .into_iter()
            .map(|(version, path, manual)| {
                json!({
                    "version": version,
                    "path": path.display().to_string(),
                    "manual": manual,
                })
            })
            .collect(),
    )
}

fn cache_files(cache_dir: &Path) -> Vec<PathBuf> {
    let mut files = Vec::new();
    if let Ok(entries) = std::fs::read_dir(cache_dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with("repo-") && name.ends_with(".json") {
                files.push(entry.path());
            }
        }
    }
    files
}

pub fn cache_info(cache_dir: &Path) -> Value {
    let files = cache_files(cache_dir);
    let total_bytes: u64 = files
        .iter()
        .filter_map(|f| std::fs::metadata(f).ok())
        .map(|m| m.len())
        .sum();
    json!({
        "cacheDir": cache_dir.display().to_string(),
        "totalBytes": total_bytes,
        "fileCount": files.len(),
    })
}

pub fn clear_cache(cache_dir: &Path) -> Value {
    let mut removed = 0usize;
    for file in cache_files(cache_dir) {
        if std::fs::remove_file(&file).is_ok() {
            removed += 1;
        }
    }
    json!({ "status": "ok", "removed": removed })
}

fn collect_strings(value: &Value, out: &mut Vec<String>) {
    match value {
        Value::String(s) => out.push(s.clone()),
        Value::Array(items) => {
            for item in items {
                collect_strings(item, out);
            }
        }
        Value::Object(map) => {
            for (_, item) in map {
                collect_strings(item, out);
            }
        }
        _ => {}
    }
}

/// Lê os settings do ALCOM/VCC externos (se existirem) e extrai pastas
/// de projeto e URLs que parecem repositórios VPM.
/// Retorna (pastas, repositórios, arquivos de settings encontrados).
pub fn import_external_data() -> (Vec<String>, Vec<String>, Vec<String>) {
    let mut folders: Vec<String> = Vec::new();
    let mut repositories: Vec<String> = Vec::new();
    let mut found: Vec<String> = Vec::new();
    let Some(data) = dirs::data_dir() else {
        return (folders, repositories, found);
    };
    for settings_path in [
        data.join("ALCOM").join("settings.json"),
        data.join("VRChatCreatorCompanion").join("settings.json"),
    ] {
        let Ok(text) = std::fs::read_to_string(&settings_path) else {
            continue;
        };
        found.push(settings_path.display().to_string());
        let Ok(value) = parse_json_lenient(&text) else {
            continue;
        };
        let mut strings = Vec::new();
        collect_strings(&value, &mut strings);
        for s in strings {
            let trimmed = s.trim().to_string();
            if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
                let lower = trimmed.to_lowercase();
                if (lower.contains("vpm")
                    || lower.contains("packages")
                    || lower.contains("index.json"))
                    && !repositories.contains(&trimmed)
                {
                    repositories.push(trimmed);
                }
            } else {
                let path = PathBuf::from(&trimmed);
                if path.is_absolute() && path.is_dir() && !folders.contains(&trimmed) {
                    folders.push(trimmed);
                }
            }
        }
    }
    (folders, repositories, found)
}

// ---------------------------------------------------------------------------
// Backup de projeto
// ---------------------------------------------------------------------------

/// Formata epoch (segundos) como `AAAAMMDD-HHMMSS` em UTC, sem crate
/// de data (conversão civil a partir dos dias desde 1970-01-01).
fn format_timestamp_utc(epoch_secs: u64) -> String {
    let days = (epoch_secs / 86_400) as i64;
    let secs_of_day = epoch_secs % 86_400;
    let (hour, minute, second) = (
        secs_of_day / 3600,
        (secs_of_day % 3600) / 60,
        secs_of_day % 60,
    );
    // Algoritmo civil-from-days (Howard Hinnant).
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let day_of_era = z - era * 146_097;
    let year_of_era = (day_of_era - day_of_era / 1460 + day_of_era / 36_524
        - day_of_era / 146_096)
        / 365;
    let mut year = year_of_era + era * 400;
    let day_of_year =
        day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_prime = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * month_prime + 2) / 5 + 1;
    let month = if month_prime < 10 {
        month_prime + 3
    } else {
        month_prime - 9
    };
    if month <= 2 {
        year += 1;
    }
    format!(
        "{:04}{:02}{:02}-{:02}{:02}{:02}",
        year, month, day, hour, minute, second
    )
}

/// Pastas que nunca entram no backup (em qualquer nível).
const BACKUP_EXCLUDED_DIRS: [&str; 5] = ["Library", "Temp", "Logs", "obj", ".git"];

fn add_dir_to_zip(
    writer: &mut zip::ZipWriter<std::fs::File>,
    dir: &Path,
    entry_prefix: &str,
    options: zip::write::SimpleFileOptions,
) -> Result<(), String> {
    // Entrada da própria pasta (preserva pastas vazias).
    writer
        .start_file(format!("{}/", entry_prefix), options.clone())
        .map_err(|e| e.to_string())?;
    let mut entries: Vec<PathBuf> = Vec::new();
    let read_dir = std::fs::read_dir(dir).map_err(|e| e.to_string())?;
    for entry in read_dir.flatten() {
        entries.push(entry.path());
    }
    entries.sort();
    for path in entries {
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default();
        if name.is_empty() || BACKUP_EXCLUDED_DIRS.contains(&name.as_str()) {
            continue;
        }
        let metadata = match std::fs::symlink_metadata(&path) {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };
        if metadata.file_type().is_symlink() {
            continue; // não segue links
        }
        let entry_name = format!("{}/{}", entry_prefix, name);
        if metadata.is_dir() {
            add_dir_to_zip(writer, &path, &entry_name, options.clone())?;
        } else if metadata.is_file() {
            writer
                .start_file(&entry_name, options.clone())
                .map_err(|e| e.to_string())?;
            let mut file = std::fs::File::open(&path).map_err(|e| e.to_string())?;
            std::io::copy(&mut file, writer).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

fn write_backup_zip(dest: &Path, project: &Path, project_name: &str) -> Result<(), String> {
    let file = std::fs::File::create(dest).map_err(|e| e.to_string())?;
    let mut writer = zip::ZipWriter::new(file);
    let options = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .large_file(true);
    add_dir_to_zip(&mut writer, project, project_name, options)?;
    writer.finish().map_err(|e| e.to_string())?;
    Ok(())
}

/// Backup zipado do projeto em `~/VRCHubBackups/<nome>-<timestamp>.zip`
/// (timestamp UTC `AAAAMMDD-HHMMSS`), sem Library/Temp/Logs/obj/.git.
/// O zip contém a pasta do projeto como raiz.
/// Retorna `{status, backupPath}`.
pub fn backup_project(path: &str) -> Result<Value, String> {
    let project = PathBuf::from(path);
    if !project.is_dir() {
        return Err(format!("Pasta do projeto não encontrada: {}", path));
    }
    if !is_project_dir(&project) {
        return Err(
            "Essa pasta não parece um projeto Unity/VPM (faltam Assets/ e Packages/vpm-manifest.json ou ProjectSettings/ProjectVersion.txt). Nada foi zipado."
                .to_string(),
        );
    }
    let project_name = project
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| "project".to_string());
    let home = dirs::home_dir()
        .ok_or_else(|| "Não consegui localizar a pasta pessoal (home).".to_string())?;
    let backup_dir = home.join("VRCHubBackups");
    std::fs::create_dir_all(&backup_dir).map_err(|e| e.to_string())?;
    let timestamp = format_timestamp_utc(
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0),
    );
    // Mesmo segundo, outro backup: sufixo -2, -3, ... em vez de sobrescrever.
    let mut dest = backup_dir.join(format!("{}-{}.zip", project_name, timestamp));
    let mut suffix = 2usize;
    while dest.exists() {
        dest = backup_dir.join(format!("{}-{}-{}.zip", project_name, timestamp, suffix));
        suffix += 1;
    }
    if let Err(e) = write_backup_zip(&dest, &project, &project_name) {
        let _ = std::fs::remove_file(&dest); // não deixa zip parcial
        return Err(format!("Falha ao criar o backup: {}", e));
    }
    Ok(json!({
        "status": "ok",
        "backupPath": dest.display().to_string(),
    }))
}
