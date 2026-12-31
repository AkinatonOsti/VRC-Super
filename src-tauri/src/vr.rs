//! Aba RV: detecção (tolerante) de headset, baterias, SteamVR, sessão
//! Steam Link sem fio (logs/config da Steam no Linux), runtimes OpenXR,
//! Monado/WiVRn e GPU, além de abrir Steam/VRChat/SteamVR, trocar o
//! runtime OpenXR ativo (Linux) e iniciar/parar Monado/WiVRn.
//!
//! Regra de ouro: toda sonda é tolerante — qualquer falha (arquivo
//! ausente, comando que não existe, JSON inválido) vira "não detectado",
//! nunca panic nem erro para a tela de status. Sem crates novas: só
//! `std`, `serde`/`serde_json`, `dirs` e o plugin opener já usados.

use serde::Serialize;
use std::path::{Path, PathBuf};

use crate::state::parse_json_lenient;
use tauri_plugin_opener::OpenerExt;

// ---------------------------------------------------------------------------
// Tipos devolvidos para a interface (camelCase, espelhados em src/rvApi.ts)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HeadsetInfo {
    pub detected: bool,
    pub name: Option<String>,
    pub vendor: Option<String>,
    pub product: Option<String>,
    pub battery_percent: Option<u8>,
    pub charging: Option<bool>,
    /// De onde veio a detecção (ex.: "usb", "upower").
    pub source: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatteryInfo {
    pub name: String,
    pub percent: Option<u8>,
    pub charging: Option<bool>,
    /// "power_supply" (sysfs) ou "upower".
    pub source: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenXrActiveRuntime {
    pub name: Option<String>,
    /// `library_path` do manifest ativo (a .so do runtime).
    pub path: Option<String>,
    pub manifest_path: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenXrRuntime {
    pub name: String,
    pub version: Option<String>,
    pub manifest_path: String,
    pub library_path: Option<String>,
    pub active: bool,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenXrInfo {
    pub active_runtime: Option<OpenXrActiveRuntime>,
    pub runtimes: Vec<OpenXrRuntime>,
}

#[derive(Debug, Clone, Copy, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceInfo {
    pub running: bool,
    pub installed: bool,
}

/// Sessão Steam Link (sem fio) inferida dos logs/config da Steam.
/// Modelo/bateria só entram quando constam de verdade no log ou na
/// config — nunca são chutados.
#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SteamLinkInfo {
    /// SteamVR rodando + log indicando cliente sem fio ativo.
    pub connected: bool,
    /// "connected" | "steamvr-running" | "disconnected" |
    /// "not-running" | "unknown"
    pub state: String,
    pub headset_model: Option<String>,
    pub client_name: Option<String>,
    /// IP do headset/cliente na rede local, quando registrado.
    pub client_address: Option<String>,
    pub battery_percent: Option<u8>,
    pub charging: Option<bool>,
    /// Unix (segundos) da última modificação dos logs relevantes.
    pub last_log_unix: Option<u64>,
    /// Arquivos de onde saiu a informação (ex.: "driver_vrlink.txt").
    pub sources: Vec<String>,
}

/// Aplicativo recomendado da aba RV e se ele está instalado na Steam.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecommendedApp {
    /// "standable" | "ovr-advanced-settings"
    pub id: String,
    pub steam_app_id: u32,
    pub installed: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VrStatus {
    /// "linux" | "windows" | "macos" | …
    pub os: String,
    pub steam_running: bool,
    pub steam_path: Option<String>,
    pub steam_vr_installed: bool,
    pub steam_vr_path: Option<String>,
    pub steam_vr_running: bool,
    pub steam_link: SteamLinkInfo,
    pub vrchat_running: bool,
    pub gpu: Option<String>,
    pub headset: HeadsetInfo,
    pub batteries: Vec<BatteryInfo>,
    pub openxr: OpenXrInfo,
    pub monado: ServiceInfo,
    pub wivrn: ServiceInfo,
    pub recommended_apps: Vec<RecommendedApp>,
    pub notes: Vec<String>,
}

// ---------------------------------------------------------------------------
// Helpers tolerantes
// ---------------------------------------------------------------------------

fn home_dir() -> Option<PathBuf> {
    dirs::home_dir()
}

/// `~/.config` (ou `$XDG_CONFIG_HOME`) — onde o loader OpenXR procura o
/// `active_runtime.json` do usuário no Linux.
fn xdg_config_home() -> Option<PathBuf> {
    if let Ok(value) = std::env::var("XDG_CONFIG_HOME") {
        let value = value.trim();
        if !value.is_empty() {
            return Some(PathBuf::from(value));
        }
    }
    home_dir().map(|home| home.join(".config"))
}

/// `~/.local/share` (ou `$XDG_DATA_HOME`).
fn xdg_data_home() -> Option<PathBuf> {
    if let Ok(value) = std::env::var("XDG_DATA_HOME") {
        let value = value.trim();
        if !value.is_empty() {
            return Some(PathBuf::from(value));
        }
    }
    home_dir().map(|home| home.join(".local").join("share"))
}

#[allow(dead_code)]
fn read_trim(path: &Path) -> Option<String> {
    let text = std::fs::read_to_string(path).ok()?;
    let trimmed = text.trim().to_string();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed)
    }
}

fn path_string(path: &Path) -> String {
    path.to_string_lossy().to_string()
}

/// O binário existe em algum diretório do `PATH`?
fn which(name: &str) -> bool {
    let path_var = match std::env::var_os("PATH") {
        Some(value) => value,
        None => return false,
    };
    for dir in std::env::split_paths(&path_var) {
        if dir.join(name).is_file() {
            return true;
        }
        #[cfg(windows)]
        if dir.join(format!("{name}.exe")).is_file() {
            return true;
        }
    }
    false
}

/// Roda um comando e devolve o stdout como texto; qualquer falha = None.
fn command_stdout(program: &str, args: &[&str]) -> Option<String> {
    let output = std::process::Command::new(program)
        .args(args)
        .stderr(std::process::Stdio::null())
        .output()
        .ok()?;
    if !output.status.success() && output.stdout.is_empty() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout).to_string();
    if text.trim().is_empty() {
        None
    } else {
        Some(text)
    }
}

// ---------------------------------------------------------------------------
// Processos
// ---------------------------------------------------------------------------

/// Nomes (minúsculos) dos processos em execução. Linux: `/proc/*/comm`
/// + primeiro token do `cmdline` (pega VRChat.exe via Proton). Windows:
/// `tasklist`. Outros sistemas: lista vazia (nada detectado).
fn process_names() -> Vec<String> {
    #[cfg(target_os = "linux")]
    {
        let mut names: Vec<String> = Vec::new();
        if let Ok(entries) = std::fs::read_dir("/proc") {
            for entry in entries.flatten() {
                let file_name = entry.file_name().to_string_lossy().to_string();
                if file_name.is_empty() || !file_name.chars().all(|c| c.is_ascii_digit()) {
                    continue;
                }
                let dir = entry.path();
                if let Some(comm) = read_trim(&dir.join("comm")) {
                    names.push(comm.to_lowercase());
                }
                if let Ok(cmdline) = std::fs::read(dir.join("cmdline")) {
                    if let Some(first) = cmdline.split(|b| *b == 0).next() {
                        let first = String::from_utf8_lossy(first).to_string();
                        let base = first
                            .rsplit(['/', '\\'])
                            .next()
                            .unwrap_or("")
                            .trim()
                            .to_lowercase();
                        if !base.is_empty() && !names.contains(&base) {
                            names.push(base);
                        }
                    }
                }
            }
        }
        names
    }
    #[cfg(windows)]
    {
        let mut names: Vec<String> = Vec::new();
        if let Some(text) = command_stdout("tasklist", &["/FO", "CSV", "/NH"]) {
            for line in text.lines() {
                // "nome.exe","1234",...
                let first = line.trim().trim_start_matches('"');
                if let Some(end) = first.find('"') {
                    let name = first[..end].trim().to_lowercase();
                    if !name.is_empty() {
                        names.push(name);
                    }
                }
            }
        }
        names
    }
    #[cfg(not(any(target_os = "linux", windows)))]
    {
        Vec::new()
    }
}

fn has_process(names: &[String], candidates: &[&str]) -> bool {
    names.iter().any(|name| candidates.contains(&name.as_str()))
}

// ---------------------------------------------------------------------------
// SteamVR / GPU
// ---------------------------------------------------------------------------

/// Raízes prováveis da Steam (onde moram `logs/`, `config/` e
/// `steamapps/`). Linux primeiro — é onde o Steam Link sem fio do
/// usuário roda; os demais sistemas mantêm os caminhos de antes.
fn steam_roots() -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = Vec::new();
    #[cfg(target_os = "linux")]
    if let Some(home) = home_dir() {
        for base in [
            home.join(".steam").join("steam"),
            home.join(".local").join("share").join("Steam"),
            home.join(".steam").join("root"),
            home.join(".var")
                .join("app")
                .join("com.valvesoftware.Steam")
                .join(".local")
                .join("share")
                .join("Steam"),
        ] {
            roots.push(base);
        }
    }
    #[cfg(windows)]
    {
        roots.push(PathBuf::from(r"C:\Program Files (x86)\Steam"));
        roots.push(PathBuf::from(r"C:\Program Files\Steam"));
    }
    #[cfg(target_os = "macos")]
    if let Some(home) = home_dir() {
        roots.push(
            home.join("Library")
                .join("Application Support")
                .join("Steam"),
        );
    }
    roots
}

/// Primeira raiz da Steam que existe de verdade (tem `steamapps`,
/// `logs` ou `config`), para exibir na tela e ler logs/config.
fn steam_root() -> Option<PathBuf> {
    steam_roots().into_iter().find(|root| {
        root.join("steamapps").is_dir()
            || root.join("logs").is_dir()
            || root.join("config").is_dir()
    })
}

/// Bibliotecas extras do `steamapps/libraryfolders.vdf` (parse
/// tolerante: linhas `"path"  "/algum/lugar"`, sem parser de VDF).
fn steam_library_paths(roots: &[PathBuf]) -> Vec<PathBuf> {
    let mut libraries: Vec<PathBuf> = Vec::new();
    for root in roots {
        let vdf = root.join("steamapps").join("libraryfolders.vdf");
        let text = match std::fs::read_to_string(&vdf) {
            Ok(text) => text,
            Err(_) => continue,
        };
        for line in text.lines() {
            let quoted: Vec<&str> = line.split('"').collect();
            // `"path"  "/mnt/jogos/SteamLibrary"` -> ["", "path", "  ", "/mnt/...", ""]
            if quoted.len() >= 4 && quoted[1].eq_ignore_ascii_case("path") {
                let path = quoted[3].trim().replace("\\\\", "\\");
                if !path.is_empty() {
                    let library = PathBuf::from(path);
                    if !libraries.contains(&library) {
                        libraries.push(library);
                    }
                }
            }
        }
    }
    libraries
}

fn steam_vr_candidates() -> Vec<PathBuf> {
    let roots = steam_roots();
    let mut candidates: Vec<PathBuf> = Vec::new();
    for base in roots.iter().chain(steam_library_paths(&roots).iter()) {
        let candidate = base
            .join("steamapps")
            .join("common")
            .join("SteamVR");
        if !candidates.contains(&candidate) {
            candidates.push(candidate);
        }
    }
    #[cfg(windows)]
    candidates.push(PathBuf::from(r"D:\SteamLibrary\steamapps\common\SteamVR"));
    candidates
}

fn steam_vr_path() -> Option<PathBuf> {
    steam_vr_candidates().into_iter().find(|path| path.is_dir())
}

fn detect_gpu() -> Option<String> {
    #[cfg(target_os = "linux")]
    {
        // lspci primeiro (nome legível); sysfs como reserva.
        if which("lspci") {
            if let Some(text) = command_stdout("lspci", &[]) {
                for line in text.lines() {
                    let lower = line.to_lowercase();
                    if lower.contains("vga compatible controller")
                        || lower.contains("3d controller")
                        || lower.contains("display controller")
                    {
                        if let Some((_, rest)) = line.split_once(": ") {
                            let name = rest.trim();
                            if !name.is_empty() {
                                return Some(name.to_string());
                            }
                        }
                    }
                }
            }
        }
        if let Ok(entries) = std::fs::read_dir("/sys/class/drm") {
            let mut cards: Vec<PathBuf> = entries
                .flatten()
                .map(|entry| entry.path())
                .filter(|path| {
                    path.file_name()
                        .map(|name| {
                            let name = name.to_string_lossy();
                            name.starts_with("card") && !name.contains('-')
                        })
                        .unwrap_or(false)
                })
                .collect();
            cards.sort();
            for card in cards {
                let device = card.join("device");
                let vendor = read_trim(&device.join("vendor")).unwrap_or_default();
                let device_id = read_trim(&device.join("device")).unwrap_or_default();
                if vendor.is_empty() {
                    continue;
                }
                let vendor_name = match vendor.to_lowercase().as_str() {
                    "0x10de" => "NVIDIA",
                    "0x1002" => "AMD",
                    "0x8086" => "Intel",
                    _ => "GPU",
                };
                return Some(if device_id.is_empty() {
                    format!("{vendor_name} ({vendor})")
                } else {
                    format!("{vendor_name} ({vendor}:{device_id})")
                });
            }
        }
        None
    }
    #[cfg(not(target_os = "linux"))]
    {
        None
    }
}

// ---------------------------------------------------------------------------
// Headset USB + baterias
// ---------------------------------------------------------------------------

/// Fabricantes USB conhecidos de headsets: idVendor (hex minúsculo) -> nome.
#[allow(dead_code)]
fn known_headset_vendor(id_vendor: &str) -> Option<&'static str> {
    match id_vendor {
        "2833" => Some("Meta/Oculus"),
        "28de" => Some("Valve"),
        "0bb4" => Some("HTC"),
        "2d40" => Some("Pico"),
        _ => None,
    }
}

fn detect_usb_headset(notes: &mut Vec<String>) -> HeadsetInfo {
    let mut headset = HeadsetInfo::default();
    #[cfg(target_os = "linux")]
    {
        let mut found: Vec<HeadsetInfo> = Vec::new();
        if let Ok(entries) = std::fs::read_dir("/sys/bus/usb/devices") {
            let mut dirs: Vec<PathBuf> = entries.flatten().map(|entry| entry.path()).collect();
            dirs.sort();
            for dir in dirs {
                // Interfaces (ex.: "1-2:1.0") não são o aparelho em si.
                let dir_name = dir
                    .file_name()
                    .map(|name| name.to_string_lossy().to_string())
                    .unwrap_or_default();
                if dir_name.contains(':') {
                    continue;
                }
                let id_vendor = match read_trim(&dir.join("idVendor")) {
                    Some(value) => value.to_lowercase(),
                    None => continue,
                };
                let vendor = match known_headset_vendor(&id_vendor) {
                    Some(vendor) => vendor,
                    None => continue,
                };
                let product_name = read_trim(&dir.join("product"));
                let manufacturer = read_trim(&dir.join("manufacturer"));
                let id_product = read_trim(&dir.join("idProduct"))
                    .map(|value| value.to_lowercase());
                let name = product_name
                    .clone()
                    .or_else(|| manufacturer.clone())
                    .unwrap_or_else(|| vendor.to_string());
                let duplicate = found.iter().any(|item: &HeadsetInfo| {
                    item.vendor.as_deref() == Some(vendor)
                        && item.name.as_deref() == Some(name.as_str())
                        && item.product == product_name.clone().or_else(|| id_product.clone())
                });
                if !duplicate {
                    found.push(HeadsetInfo {
                        detected: true,
                        name: Some(name),
                        vendor: Some(vendor.to_string()),
                        product: product_name.or(id_product),
                        battery_percent: None,
                        charging: None,
                        source: Some("usb".to_string()),
                    });
                }
            }
        }
        if let Some(first) = found.first() {
            headset = first.clone();
            if found.len() > 1 {
                let others: Vec<String> = found[1..]
                    .iter()
                    .filter_map(|item| item.name.clone())
                    .collect();
                if !others.is_empty() {
                    notes.push(format!(
                        "Outros aparelhos de RV no USB: {}.",
                        others.join(", ")
                    ));
                }
            }
        }
    }
    #[cfg(not(target_os = "linux"))]
    {
        let _ = notes;
    }
    headset
}

fn charging_from_status(status: &str) -> Option<bool> {
    match status.trim().to_lowercase().as_str() {
        "charging" => Some(true),
        "discharging" | "full" | "not charging" | "fully-charged" | "pending-charge" => {
            Some(false)
        }
        _ => None,
    }
}

fn parse_percent(text: &str) -> Option<u8> {
    let digits: String = text
        .trim()
        .trim_end_matches('%')
        .trim()
        .chars()
        .take_while(|c| c.is_ascii_digit())
        .collect();
    digits.parse::<u32>().ok().map(|value| value.min(100) as u8)
}

/// Baterias do sysfs (`/sys/class/power_supply/*`) + `upower -d`,
/// deduplicadas. Falha em qualquer fonte = só a outra entra.
fn detect_batteries() -> Vec<BatteryInfo> {
    let mut batteries: Vec<BatteryInfo> = Vec::new();
    #[allow(unused_mut)]
    let mut sysfs_ids: Vec<String> = Vec::new();
    #[cfg(target_os = "linux")]
    {
        if let Ok(entries) = std::fs::read_dir("/sys/class/power_supply") {
            let mut dirs: Vec<PathBuf> = entries.flatten().map(|entry| entry.path()).collect();
            dirs.sort();
            for dir in dirs {
                let dir_name = dir
                    .file_name()
                    .map(|name| name.to_string_lossy().to_string())
                    .unwrap_or_default();
                let kind = read_trim(&dir.join("type")).unwrap_or_default();
                let capacity = read_trim(&dir.join("capacity"))
                    .and_then(|value| parse_percent(&value));
                // Adaptadores (Mains/USB sem capacity) não são bateria.
                if capacity.is_none() && !kind.eq_ignore_ascii_case("battery") {
                    continue;
                }
                if kind.eq_ignore_ascii_case("mains") {
                    continue;
                }
                let model = read_trim(&dir.join("model_name"));
                let manufacturer = read_trim(&dir.join("manufacturer"));
                let name = match (manufacturer, model) {
                    (Some(maker), Some(model)) if !model.to_lowercase().contains(&maker.to_lowercase()) => {
                        format!("{maker} {model}")
                    }
                    (_, Some(model)) => model,
                    (Some(maker), None) => maker,
                    (None, None) => dir_name.clone(),
                };
                let charging = read_trim(&dir.join("status"))
                    .and_then(|status| charging_from_status(&status));
                sysfs_ids.push(dir_name.to_lowercase());
                batteries.push(BatteryInfo {
                    name,
                    percent: capacity,
                    charging,
                    source: "power_supply".to_string(),
                });
            }
        }

        if which("upower") {
            if let Some(text) = command_stdout("upower", &["-d"]) {
                for (device, battery) in parse_upower(&text) {
                    // Mesmo aparelho já visto no sysfs (ex.: device
                    // ".../battery_BAT0" e power_supply/BAT0) ou nome igual.
                    let device_lower = device.to_lowercase();
                    let name_lower = battery.name.to_lowercase();
                    let duplicate = sysfs_ids
                        .iter()
                        .any(|id| id.len() >= 3 && device_lower.contains(id.as_str()))
                        || batteries.iter().any(|existing| {
                            let existing_lower = existing.name.to_lowercase();
                            existing_lower == name_lower
                                || existing_lower.contains(&name_lower)
                                || name_lower.contains(&existing_lower)
                        });
                    if !duplicate {
                        batteries.push(battery);
                    }
                }
            }
        }
    }
    batteries
}

/// Parse tolerante do `upower -d`: blocos separados por linha em branco,
/// com `model:`, `state:` e `percentage:`. Ignora o DisplayDevice
/// (duplicado) e aparelhos sem porcentagem. Devolve também o caminho do
/// device (para deduplicar com o sysfs).
#[allow(dead_code)]
fn parse_upower(text: &str) -> Vec<(String, BatteryInfo)> {
    let mut out: Vec<(String, BatteryInfo)> = Vec::new();
    let mut device = String::new();
    let mut model: Option<String> = None;
    let mut vendor: Option<String> = None;
    let mut percent: Option<u8> = None;
    let mut charging: Option<bool> = None;

    let flush = |device: &str,
                 model: &Option<String>,
                 vendor: &Option<String>,
                 percent: Option<u8>,
                 charging: Option<bool>,
                 out: &mut Vec<(String, BatteryInfo)>| {
        if device.is_empty() || device.contains("DisplayDevice") || percent.is_none() {
            return;
        }
        let name = match (vendor, model) {
            (Some(vendor), Some(model))
                if !model.to_lowercase().contains(&vendor.to_lowercase()) =>
            {
                format!("{vendor} {model}")
            }
            (_, Some(model)) => model.clone(),
            (Some(vendor), None) => vendor.clone(),
            (None, None) => device
                .rsplit('/')
                .next()
                .unwrap_or(device)
                .replace('_', " "),
        };
        out.push((
            device.to_string(),
            BatteryInfo {
                name,
                percent,
                charging,
                source: "upower".to_string(),
            },
        ));
    };

    for line in text.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("Device:") {
            flush(&device, &model, &vendor, percent, charging, &mut out);
            device = rest.trim().to_string();
            model = None;
            vendor = None;
            percent = None;
            charging = None;
            continue;
        }
        if let Some((key, value)) = trimmed.split_once(':') {
            let value = value.trim();
            match key.trim() {
                "model" if !value.is_empty() => model = Some(value.to_string()),
                "vendor" if !value.is_empty() => vendor = Some(value.to_string()),
                "percentage" => percent = parse_percent(value),
                "state" => charging = charging_from_status(value),
                _ => {}
            }
        }
    }
    flush(&device, &model, &vendor, percent, charging, &mut out);
    out
}

/// Bateria que provavelmente é do headset (pelo nome) — nunca chuta a
/// bateria do notebook como sendo do headset.
fn headset_battery(batteries: &[BatteryInfo]) -> Option<&BatteryInfo> {
    const KEYWORDS: [&str; 10] = [
        "quest", "oculus", "meta", "valve", "index", "htc", "vive", "pico", "headset", "vr",
    ];
    batteries.iter().find(|battery| {
        let name = battery.name.to_lowercase();
        KEYWORDS.iter().any(|keyword| name.contains(keyword))
    })
}

// ---------------------------------------------------------------------------
// OpenXR
// ---------------------------------------------------------------------------

/// Diretórios onde manifests de runtime OpenXR costumam morar.
fn openxr_manifest_dirs() -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = Vec::new();
    if let Some(data) = xdg_data_home() {
        dirs.push(data.join("openxr").join("1"));
    }
    dirs.push(PathBuf::from("/usr/share/openxr/1"));
    dirs.push(PathBuf::from("/usr/local/share/openxr/1"));
    dirs.push(PathBuf::from("/etc/xdg/openxr/1"));
    dirs
}

/// Lê um manifest OpenXR: `(nome, versão, library_path resolvido)`.
/// Qualquer problema = campos vazios, sem erro.
fn parse_openxr_manifest(path: &Path) -> (Option<String>, Option<String>, Option<String>) {
    let text = match std::fs::read_to_string(path) {
        Ok(text) => text,
        Err(_) => return (None, None, None),
    };
    let value = match parse_json_lenient(&text) {
        Ok(value) => value,
        Err(_) => return (None, None, None),
    };
    let runtime = value.get("runtime");
    let name = runtime
        .and_then(|runtime| runtime.get("name"))
        .and_then(|name| name.as_str())
        .map(|name| name.trim().to_string())
        .filter(|name| !name.is_empty());
    let version = runtime
        .and_then(|runtime| runtime.get("api_version"))
        .and_then(|version| version.as_str())
        .map(|version| version.trim().to_string())
        .filter(|version| !version.is_empty())
        .or_else(|| {
            value
                .get("file_format_version")
                .and_then(|version| version.as_str())
                .map(|version| version.trim().to_string())
                .filter(|version| !version.is_empty())
        });
    let library = runtime
        .and_then(|runtime| runtime.get("library_path"))
        .and_then(|library| library.as_str())
        .map(|library| library.trim().to_string())
        .filter(|library| !library.is_empty())
        .map(|library| {
            let library_path = PathBuf::from(&library);
            if library_path.is_absolute() {
                library
            } else if let Some(parent) = path.parent() {
                path_string(&parent.join(library_path))
            } else {
                library
            }
        });
    (name, version, library)
}

fn manifest_display_name(path: &Path, parsed_name: Option<String>) -> String {
    if let Some(name) = parsed_name {
        return name;
    }
    path.file_stem()
        .map(|stem| stem.to_string_lossy().to_string())
        .filter(|stem| !stem.is_empty())
        .unwrap_or_else(|| "Runtime OpenXR".to_string())
}

fn canonical_string(path: &Path) -> String {
    std::fs::canonicalize(path)
        .map(|canonical| path_string(&canonical))
        .unwrap_or_else(|_| path_string(path))
}

/// Runtime ativo: `~/.config/openxr/1/active_runtime.json` (pode ser
/// symlink) e, como reserva, `/etc/xdg/openxr/1/active_runtime.json`.
fn active_openxr_runtime() -> Option<(OpenXrActiveRuntime, Option<PathBuf>)> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(config) = xdg_config_home() {
        candidates.push(config.join("openxr").join("1").join("active_runtime.json"));
    }
    candidates.push(PathBuf::from("/etc/xdg/openxr/1/active_runtime.json"));

    for candidate in candidates {
        if std::fs::symlink_metadata(&candidate).is_err() {
            continue;
        }
        // Symlink: o manifest de verdade é o alvo (relativo resolve
        // a partir da pasta do link).
        let manifest_path = match std::fs::read_link(&candidate) {
            Ok(target) => {
                if target.is_absolute() {
                    target
                } else if let Some(parent) = candidate.parent() {
                    parent.join(target)
                } else {
                    target
                }
            }
            Err(_) => candidate.clone(),
        };
        let (name, _version, library) = parse_openxr_manifest(&manifest_path);
        return Some((
            OpenXrActiveRuntime {
                name,
                path: library,
                manifest_path: Some(path_string(&manifest_path)),
            },
            Some(manifest_path),
        ));
    }
    None
}

fn detect_openxr(steam_vr: Option<&Path>) -> OpenXrInfo {
    let (active_runtime, active_manifest) = match active_openxr_runtime() {
        Some((active, manifest)) => (Some(active), manifest),
        None => (None, None),
    };
    let active_canonical = active_manifest
        .as_ref()
        .map(|path| canonical_string(path));
    let active_library = active_runtime
        .as_ref()
        .and_then(|active| active.path.clone());

    let mut manifest_files: Vec<PathBuf> = Vec::new();
    for dir in openxr_manifest_dirs() {
        if let Ok(entries) = std::fs::read_dir(&dir) {
            let mut files: Vec<PathBuf> = entries
                .flatten()
                .map(|entry| entry.path())
                .filter(|path| {
                    path.extension()
                        .map(|ext| ext.eq_ignore_ascii_case("json"))
                        .unwrap_or(false)
                        && path
                            .file_name()
                            .map(|name| name.to_str() != Some("active_runtime.json"))
                            .unwrap_or(true)
                })
                .collect();
            files.sort();
            manifest_files.extend(files);
        }
    }
    // SteamVR traz o próprio manifest OpenXR fora dos diretórios padrão.
    if let Some(steam_vr) = steam_vr {
        for name in ["steamxr_linux64.json", "steamxr_win64.json"] {
            let candidate = steam_vr.join(name);
            if candidate.is_file() {
                manifest_files.push(candidate);
            }
        }
    }
    // O manifest ativo entra na lista mesmo se morar fora dos diretórios
    // escaneados, para a tela conseguir destacá-lo.
    if let Some(manifest) = &active_manifest {
        if manifest.is_file() {
            manifest_files.push(manifest.clone());
        }
    }

    let mut runtimes: Vec<OpenXrRuntime> = Vec::new();
    let mut seen: Vec<String> = Vec::new();
    for file in manifest_files {
        let canonical = canonical_string(&file);
        if seen.contains(&canonical) {
            continue;
        }
        seen.push(canonical.clone());
        let (name, version, library) = parse_openxr_manifest(&file);
        let is_active = active_canonical.as_deref() == Some(canonical.as_str())
            || (active_library.is_some()
                && library.is_some()
                && active_library == library
                && active_canonical.is_none());
        runtimes.push(OpenXrRuntime {
            name: manifest_display_name(&file, name),
            version,
            manifest_path: path_string(&file),
            library_path: library,
            active: is_active,
        });
    }
    runtimes.sort_by(|a, b| {
        b.active
            .cmp(&a.active)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    OpenXrInfo {
        active_runtime,
        runtimes,
    }
}

// ---------------------------------------------------------------------------
// Steam Link sem fio (logs + config da Steam, foco Linux)
// ---------------------------------------------------------------------------

/// Últimos `max_bytes` de um arquivo de log, como texto tolerante.
fn read_tail_text(path: &Path, max_bytes: u64) -> Option<String> {
    use std::io::{Read, Seek, SeekFrom};
    let mut file = std::fs::File::open(path).ok()?;
    let len = file.metadata().ok()?.len();
    if len > max_bytes {
        file.seek(SeekFrom::Start(len - max_bytes)).ok()?;
    }
    let mut bytes: Vec<u8> = Vec::new();
    file.read_to_end(&mut bytes).ok()?;
    let text = String::from_utf8_lossy(&bytes).to_string();
    if text.trim().is_empty() {
        None
    } else {
        Some(text)
    }
}

fn modified_unix(path: &Path) -> Option<u64> {
    std::fs::metadata(path)
        .and_then(|meta| meta.modified())
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs())
}

/// Arquivos de log relevantes para a sessão sem fio, do mais antigo
/// para o mais novo (para o último evento de conexão/desconexão valer).
fn steam_link_log_files(roots: &[PathBuf]) -> Vec<PathBuf> {
    const KNOWN: [&str; 5] = [
        "driver_vrlink.txt",
        "vrserver.txt",
        "vrcompositor.txt",
        "remote_connections.txt",
        "steamlink.txt",
    ];
    let mut files: Vec<PathBuf> = Vec::new();
    for root in roots {
        let logs = root.join("logs");
        for name in KNOWN {
            let candidate = logs.join(name);
            if candidate.is_file() && !files.contains(&candidate) {
                files.push(candidate);
            }
        }
        // Qualquer outro log com cara de streaming remoto.
        if let Ok(entries) = std::fs::read_dir(&logs) {
            for entry in entries.flatten() {
                let path = entry.path();
                let name = path
                    .file_name()
                    .map(|name| name.to_string_lossy().to_lowercase())
                    .unwrap_or_default();
                let relevant = name.ends_with(".txt")
                    && (name.contains("vrlink")
                        || name.contains("steamlink")
                        || name.contains("remote"));
                if relevant && path.is_file() && !files.contains(&path) {
                    files.push(path);
                }
            }
        }
    }
    files.sort_by_key(|path| modified_unix(path).unwrap_or(0));
    // Teto de segurança: no máximo os 8 mais recentes.
    if files.len() > 8 {
        files.drain(..files.len() - 8);
    }
    files
}

/// Trecho depois de um marcador (case-insensitive), limpo de
/// pontuação das bordas e cortado em vírgula/ponto-e-vírgula.
fn extract_after(line: &str, marker: &str) -> Option<String> {
    let lower = line.to_lowercase();
    let start = lower.find(&marker.to_lowercase())? + marker.len();
    let rest = line.get(start..)?.trim().trim_start_matches([':', '=', ' ']);
    let value = rest
        .split([',', ';', '(', ')'])
        .next()
        .unwrap_or("")
        .trim()
        .trim_matches('"')
        .trim();
    if value.is_empty() || value.len() > 80 {
        None
    } else {
        Some(value.to_string())
    }
}

/// "Oculus Quest3" -> "Oculus Quest 3", "Quest3S" -> "Quest 3S".
fn prettify_model(model: &str) -> String {
    let mut out = model.trim().to_string();
    for (from, to) in [
        ("Quest3S", "Quest 3S"),
        ("Quest3", "Quest 3"),
        ("Quest2", "Quest 2"),
        ("QuestPro", "Quest Pro"),
        ("Pico4", "Pico 4"),
        ("Pico3", "Pico 3"),
    ] {
        out = out.replace(from, to);
    }
    out
}

/// Modelo conhecido citado numa linha (só nomes bem específicos, para
/// não inventar modelo a partir de texto qualquer).
fn known_model_in(line_lower: &str) -> Option<&'static str> {
    const MODELS: [(&str, &str); 14] = [
        ("quest 3s", "Meta Quest 3S"),
        ("quest3s", "Meta Quest 3S"),
        ("quest 3", "Meta Quest 3"),
        ("quest3", "Meta Quest 3"),
        ("quest pro", "Meta Quest Pro"),
        ("questpro", "Meta Quest Pro"),
        ("quest 2", "Meta Quest 2"),
        ("quest2", "Meta Quest 2"),
        ("pico 4", "Pico 4"),
        ("pico4", "Pico 4"),
        ("vive pro", "HTC Vive Pro"),
        ("vive focus", "HTC Vive Focus"),
        ("valve index", "Valve Index"),
        ("steam frame", "Steam Frame"),
    ];
    MODELS
        .iter()
        .find(|(needle, _)| line_lower.contains(needle))
        .map(|(_, label)| *label)
}

/// Primeiro IPv4 plausível da linha (ignora 0.0.0.0 e loopback).
fn ipv4_in(line: &str) -> Option<String> {
    for token in line.split(|c: char| !(c.is_ascii_digit() || c == '.')) {
        let parts: Vec<&str> = token.trim_matches('.').split('.').collect();
        if parts.len() != 4 {
            continue;
        }
        let mut valid = true;
        let mut octets: Vec<u32> = Vec::new();
        for part in &parts {
            match part.parse::<u32>() {
                Ok(value) if value <= 255 && !(part.len() > 1 && part.starts_with('0')) => {
                    octets.push(value)
                }
                _ => {
                    valid = false;
                    break;
                }
            }
        }
        if valid && octets.len() == 4 && octets[0] != 0 && octets[0] != 127 {
            return Some(token.trim_matches('.').to_string());
        }
    }
    None
}

/// Bateria citada numa linha: "battery 85%", "battery: 85",
/// "battery level 0.85". Só com a palavra battery/bateria na linha e
/// fora de linhas de controle (a bateria do controle não é a do headset).
fn battery_in_line(line_lower: &str) -> Option<u8> {
    if !(line_lower.contains("battery") || line_lower.contains("bateria")) {
        return None;
    }
    if line_lower.contains("controller") || line_lower.contains("controle") {
        return None;
    }
    // Percentual explícito perto da palavra.
    if let Some(pos) = line_lower.find('%') {
        let before: String = line_lower[..pos]
            .chars()
            .rev()
            .take_while(|c| c.is_ascii_digit() || *c == '.' || *c == ' ')
            .collect::<String>()
            .chars()
            .rev()
            .collect();
        if let Ok(value) = before.trim().parse::<f32>() {
            if (0.0..=100.0).contains(&value) {
                return Some(value.round() as u8);
            }
        }
    }
    // Número solto depois de "battery"/"bateria" (0..=1 vira fração).
    for marker in ["battery", "bateria"] {
        if let Some(pos) = line_lower.find(marker) {
            let rest = &line_lower[pos + marker.len()..];
            let number: String = rest
                .chars()
                .skip_while(|c| !(c.is_ascii_digit()))
                .take_while(|c| c.is_ascii_digit() || *c == '.')
                .collect();
            if let Ok(value) = number.parse::<f32>() {
                if (0.0..=1.0).contains(&value) && number.contains('.') {
                    return Some((value * 100.0).round() as u8);
                }
                if (2.0..=100.0).contains(&value) {
                    return Some(value.round() as u8);
                }
            }
        }
    }
    None
}

/// Procura recursivamente, num JSON de config, um modelo de headset
/// conhecido (chaves com model/headset/hmd) e se o driver vrlink está
/// configurado. Devolve `(modelo, tem_driver_vrlink)`.
fn scan_vrsettings(value: &serde_json::Value) -> (Option<String>, bool) {
    let mut model: Option<String> = None;
    let mut has_vrlink = false;
    fn walk(
        value: &serde_json::Value,
        model: &mut Option<String>,
        has_vrlink: &mut bool,
        depth: usize,
    ) {
        if depth > 8 {
            return;
        }
        match value {
            serde_json::Value::Object(map) => {
                for (key, child) in map {
                    let key_lower = key.to_lowercase();
                    if key_lower.contains("vrlink") || key_lower.contains("steamlink") {
                        *has_vrlink = true;
                    }
                    if model.is_none() {
                        if let Some(text) = child.as_str() {
                            let text_lower = text.to_lowercase();
                            let key_is_model = key_lower.contains("model")
                                || key_lower.contains("headset")
                                || key_lower.contains("hmd");
                            if key_is_model {
                                if let Some(known) = known_model_in(&text_lower) {
                                    *model = Some(known.to_string());
                                } else if text_lower.contains("quest")
                                    || text_lower.contains("pico")
                                    || text_lower.contains("vive")
                                    || text_lower.contains("index")
                                    || text_lower.contains("frame")
                                {
                                    *model = Some(prettify_model(text));
                                }
                            }
                        }
                    }
                    walk(child, model, has_vrlink, depth + 1);
                }
            }
            serde_json::Value::Array(items) => {
                for item in items {
                    walk(item, model, has_vrlink, depth + 1);
                }
            }
            serde_json::Value::String(text) => {
                let text_lower = text.to_lowercase();
                if text_lower.contains("vrlink") || text_lower.contains("steamlink") {
                    *has_vrlink = true;
                }
            }
            _ => {}
        }
    }
    walk(value, &mut model, &mut has_vrlink, 0);
    (model, has_vrlink)
}

/// Modelo/driver a partir das configs: `config/steamvr.vrsettings` da
/// Steam e `~/.config/openvr/openvrpaths.vrpath` (runtime/config/logs
/// do OpenVR; os caminhos também revelam onde o SteamVR guarda logs).
fn steam_link_config(roots: &[PathBuf]) -> (Option<String>, bool, Vec<PathBuf>) {
    let mut model: Option<String> = None;
    let mut has_vrlink = false;
    let mut extra_log_dirs: Vec<PathBuf> = Vec::new();

    let mut config_files: Vec<PathBuf> = roots
        .iter()
        .map(|root| root.join("config").join("steamvr.vrsettings"))
        .collect();
    if let Some(config) = xdg_config_home() {
        config_files.push(config.join("openvr").join("openvrpaths.vrpath"));
        config_files.push(config.join("steamvr").join("steamvr.vrsettings"));
    }
    if let Some(home) = home_dir() {
        config_files.push(
            home.join(".steam")
                .join("steam")
                .join("config")
                .join("steamvr.vrsettings"),
        );
    }

    for file in config_files {
        let text = match std::fs::read_to_string(&file) {
            Ok(text) => text,
            Err(_) => continue,
        };
        let value = match parse_json_lenient(&text) {
            Ok(value) => value,
            Err(_) => continue,
        };
        let (found_model, found_vrlink) = scan_vrsettings(&value);
        if model.is_none() {
            model = found_model;
        }
        has_vrlink = has_vrlink || found_vrlink;
        // openvrpaths.vrpath: "log": ["/.../Steam/logs"], "config": [...]
        for key in ["log", "config"] {
            if let Some(items) = value.get(key).and_then(|v| v.as_array()) {
                for item in items {
                    if let Some(path) = item.as_str() {
                        let dir = PathBuf::from(path);
                        if dir.is_dir() && !extra_log_dirs.contains(&dir) {
                            extra_log_dirs.push(dir);
                        }
                    }
                }
            }
        }
    }
    (model, has_vrlink, extra_log_dirs)
}

/// Sessão Steam Link: SteamVR rodando + logs indicando cliente sem
/// fio. Sem SteamVR rodando, o que os logs/config guardam é só
/// histórico (modelo da última sessão), nunca "conectado".
fn detect_steam_link(steam_vr_running: bool) -> SteamLinkInfo {
    let roots = steam_roots();
    let (config_model, config_has_vrlink, extra_log_dirs) = steam_link_config(&roots);

    let mut files = steam_link_log_files(&roots);
    for dir in &extra_log_dirs {
        for name in ["driver_vrlink.txt", "vrserver.txt", "remote_connections.txt"] {
            let candidate = dir.join(name);
            if candidate.is_file() && !files.contains(&candidate) {
                files.push(candidate);
            }
        }
    }
    files.sort_by_key(|path| modified_unix(path).unwrap_or(0));

    let mut info = SteamLinkInfo {
        state: if steam_vr_running {
            "steamvr-running".to_string()
        } else {
            "not-running".to_string()
        },
        headset_model: config_model,
        ..SteamLinkInfo::default()
    };
    let _ = config_has_vrlink; // só confirma que o driver existe; não é conexão

    // Último evento de conexão/desconexão na ordem dos logs.
    let mut last_event_connected: Option<bool> = None;
    let mut saw_wireless = false;

    for file in &files {
        let text = match read_tail_text(file, 768 * 1024) {
            Some(text) => text,
            None => continue,
        };
        let file_name = file
            .file_name()
            .map(|name| name.to_string_lossy().to_string())
            .unwrap_or_default();
        let mut file_relevant = false;
        // Só as linhas recentes de cada log (o resto é histórico velho).
        let lines: Vec<&str> = text.lines().collect();
        let start = lines.len().saturating_sub(4000);
        for line in &lines[start..] {
            let lower = line.to_lowercase();
            let wireless_line = lower.contains("vrlink")
                || lower.contains("steam link")
                || lower.contains("steamlink")
                || lower.contains("remoteplay")
                || lower.contains("remote play")
                || lower.contains("streaming request")
                || lower.contains("wireless");
            if wireless_line {
                saw_wireless = true;
                file_relevant = true;
            }

            // Eventos de conexão/desconexão do cliente sem fio.
            if lower.contains("activatehmdnow")
                || lower.contains("new session detected")
                || lower.contains("k_eremotedevicestreamingsuccess")
                || lower.contains("found primary link")
                || lower.contains("headset connected")
                || lower.contains("client connected")
            {
                last_event_connected = Some(true);
                file_relevant = true;
            }
            if lower.contains("disconnected vrlink headset")
                || lower.contains("headset disconnected")
                || lower.contains("client disconnected")
                || lower.contains("session ended")
                || lower.contains("streaming stopped")
                || lower.contains("vriniterror_driver_wirelesshmdnotconnected")
            {
                last_event_connected = Some(false);
                file_relevant = true;
            }

            // Modelo: linha explícita do driver vence; nome conhecido
            // em linha de headset/HMD também serve.
            if lower.contains("model number") || lower.contains("model:") {
                if let Some(model) = extract_after(line, "model number")
                    .or_else(|| extract_after(line, "model"))
                {
                    info.headset_model = Some(prettify_model(&model));
                    file_relevant = true;
                }
            } else if wireless_line
                || lower.contains("headset")
                || lower.contains("hmd")
            {
                if let Some(known) = known_model_in(&lower) {
                    info.headset_model = Some(known.to_string());
                    file_relevant = true;
                }
            }

            // Nome do cliente, quando registrado.
            for marker in ["client name", "device name", "headset name"] {
                if lower.contains(marker) {
                    if let Some(name) = extract_after(line, marker) {
                        info.client_name = Some(name);
                        file_relevant = true;
                    }
                }
            }

            // IP do headset: pedido de streaming, link primário ou
            // linha de cliente/headset. Linhas de bind do host
            // (SVLDataLinkTransferUDP::Init) são o PC, não o headset.
            let host_bind = lower.contains("svldatalinktransferudp::init")
                || lower.contains("socket bound");
            if !host_bind
                && (lower.contains("streaming request")
                    || lower.contains("found primary link")
                    || lower.contains("headset")
                    || lower.contains("client"))
            {
                if let Some(ip) = ipv4_in(line) {
                    info.client_address = Some(ip);
                    file_relevant = true;
                }
            }

            // Bateria só se constar no log.
            if let Some(percent) = battery_in_line(&lower) {
                info.battery_percent = Some(percent);
                info.charging = if lower.contains("charging")
                    || lower.contains("carregando")
                {
                    Some(true)
                } else if lower.contains("discharging") {
                    Some(false)
                } else {
                    info.charging
                };
                file_relevant = true;
            }
        }
        if file_relevant {
            if !info.sources.contains(&file_name) {
                info.sources.push(file_name);
            }
            if let Some(unix) = modified_unix(file) {
                info.last_log_unix = Some(match info.last_log_unix {
                    Some(current) => current.max(unix),
                    None => unix,
                });
            }
        }
    }

    // Log velho demais não prova sessão atual (ex.: SteamVR reaberto
    // depois de um fechamento anormal sem registrar desconexão).
    let log_fresh = match info.last_log_unix {
        Some(unix) => {
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|duration| duration.as_secs())
                .unwrap_or(unix);
            now.saturating_sub(unix) <= 30 * 60
        }
        None => false,
    };
    info.connected = steam_vr_running
        && saw_wireless
        && log_fresh
        && last_event_connected == Some(true);
    info.state = if info.connected {
        "connected".to_string()
    } else if steam_vr_running && last_event_connected == Some(false) {
        // SteamVR aberto, cliente sem fio desconectou/aguardando.
        "disconnected".to_string()
    } else if steam_vr_running {
        "steamvr-running".to_string()
    } else {
        "not-running".to_string()
    };
    info
}

/// Aplicativos recomendados instalados? Procura o
/// `steamapps/appmanifest_<id>.acf` nas raízes da Steam e nas
/// bibliotecas extras do `libraryfolders.vdf`. Tolerante: qualquer
/// falha = não instalado.
fn detect_recommended_apps() -> Vec<RecommendedApp> {
    let roots = steam_roots();
    let libraries = steam_library_paths(&roots);
    let installed = |app_id: u32| {
        roots
            .iter()
            .chain(libraries.iter())
            .any(|base| {
                base.join("steamapps")
                    .join(format!("appmanifest_{app_id}.acf"))
                    .is_file()
            })
    };
    [
        ("standable", 2370570),
        ("ovr-advanced-settings", 1009850),
    ]
    .into_iter()
    .map(|(id, steam_app_id)| RecommendedApp {
        id: id.to_string(),
        steam_app_id,
        installed: installed(steam_app_id),
    })
    .collect()
}

// ---------------------------------------------------------------------------
// Status completo
// ---------------------------------------------------------------------------

pub fn status() -> VrStatus {
    let os = std::env::consts::OS.to_string();
    let mut notes: Vec<String> = Vec::new();
    let processes = process_names();

    let steam_running = has_process(&processes, &["steam", "steam.exe", "steam.sh"]);
    let steam_vr_running = has_process(
        &processes,
        &[
            "vrserver",
            "vrserver.exe",
            "vrmonitor",
            "vrmonitor.exe",
            "vrcompositor",
            "vrcompositor.exe",
            "steamvr",
        ],
    );
    let vrchat_running = has_process(&processes, &["vrchat", "vrchat.exe"]);
    let monado_running = has_process(&processes, &["monado-service"]);
    let wivrn_running = has_process(&processes, &["wivrn-server", "wivrn"]);

    let steam_vr = steam_vr_path();
    let steam_vr_installed = steam_vr.is_some();
    if !steam_vr_installed && os == "linux" {
        notes.push(
            "SteamVR não encontrado nas pastas padrão da Steam (~/.steam/steam e ~/.local/share/Steam)."
                .to_string(),
        );
    }

    let openxr = detect_openxr(steam_vr.as_deref());
    if os == "linux" && openxr.active_runtime.is_none() {
        notes.push(
            "Nenhum runtime OpenXR ativo (~/.config/openxr/1/active_runtime.json não existe); aplicativos OpenXR usam o padrão do sistema, se houver."
                .to_string(),
        );
    }

    let runtime_mentions = |needle: &str| {
        openxr.runtimes.iter().any(|runtime| {
            runtime.name.to_lowercase().contains(needle)
                || runtime.manifest_path.to_lowercase().contains(needle)
        })
    };
    let monado = ServiceInfo {
        running: monado_running,
        installed: which("monado-service") || runtime_mentions("monado"),
    };
    let wivrn = ServiceInfo {
        running: wivrn_running,
        installed: which("wivrn-server") || runtime_mentions("wivrn"),
    };
    if wivrn_running {
        notes.push(
            "WiVRn rodando: o headset pode estar conectado via Wi-Fi (a bateria dele nem sempre é exposta ao PC)."
                .to_string(),
        );
    }

    let steam_link = detect_steam_link(steam_vr_running);

    let batteries = detect_batteries();
    let mut headset = detect_usb_headset(&mut notes);
    if steam_link.connected {
        // Sessão Steam Link ativa = headset conectado sem fio, mesmo
        // sem modelo/bateria conhecidos e sem nada no USB. O USB, se
        // houver, só complementa (modelo/bateria que faltarem).
        let usb_name = headset.name.clone();
        headset = HeadsetInfo {
            detected: true,
            name: steam_link
                .headset_model
                .clone()
                .or_else(|| steam_link.client_name.clone())
                .or(usb_name)
                .or_else(|| Some("Headset via Steam Link".to_string())),
            vendor: headset.vendor.clone(),
            product: headset.product.clone(),
            battery_percent: steam_link.battery_percent.or(headset.battery_percent),
            charging: steam_link.charging.or(headset.charging),
            source: Some("steam-link".to_string()),
        };
    }
    if let Some(battery) = headset_battery(&batteries) {
        if headset.detected {
            if headset.battery_percent.is_none() {
                headset.battery_percent = battery.percent;
            }
            if headset.charging.is_none() {
                headset.charging = battery.charging;
            }
        } else {
            // Sem USB, mas uma bateria com cara de headset apareceu
            // (ex.: via upower): mostra como detectado por essa fonte.
            headset = HeadsetInfo {
                detected: true,
                name: Some(battery.name.clone()),
                vendor: None,
                product: None,
                battery_percent: battery.percent,
                charging: battery.charging,
                source: Some(battery.source.clone()),
            };
        }
    }

    VrStatus {
        os,
        steam_running,
        steam_path: steam_root().as_ref().map(|path| path_string(path)),
        steam_vr_installed,
        steam_vr_path: steam_vr.as_ref().map(|path| path_string(path)),
        steam_vr_running,
        steam_link,
        vrchat_running,
        gpu: detect_gpu(),
        headset,
        batteries,
        openxr,
        monado,
        wivrn,
        recommended_apps: detect_recommended_apps(),
        notes,
    }
}

// ---------------------------------------------------------------------------
// Abrir Steam / SteamVR / VRChat
// ---------------------------------------------------------------------------

/// Abre um alvo conhecido via URL `steam://` (whitelist fechada).
pub fn launch(app: &tauri::AppHandle, target: &str) -> Result<String, String> {
    let (url, message) = match target {
        "steamvr" => ("steam://run/250820", "Abrindo o SteamVR…"),
        "vrchat-vr" => ("steam://run/438100", "Abrindo o VRChat em RV…"),
        "vrchat-desktop" => (
            "steam://run/438100//--no-vr/",
            "Abrindo o VRChat em modo desktop…",
        ),
        "steam" => ("steam://open/main", "Abrindo a Steam…"),
        "standable" => ("steam://run/2370570", "Abrindo o Standable…"),
        "ovr-advanced-settings" => {
            ("steam://run/1009850", "Abrindo o OVR Advanced Settings…")
        }
        _ => return Err(format!("Alvo desconhecido: {target}")),
    };
    app.opener()
        .open_url(url, None::<String>)
        .map_err(|error| error.to_string())?;
    Ok(message.to_string())
}

// ---------------------------------------------------------------------------
// Trocar o runtime OpenXR ativo (Linux)
// ---------------------------------------------------------------------------

/// Pastas de onde um manifest pode ser ativado (evita apontar o
/// `active_runtime.json` para um arquivo qualquer).
fn allowed_openxr_roots() -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = vec![
        PathBuf::from("/usr/share/openxr"),
        PathBuf::from("/usr/local/share/openxr"),
        PathBuf::from("/etc/xdg/openxr"),
    ];
    if let Some(data) = xdg_data_home() {
        roots.push(data.join("openxr"));
    }
    for candidate in steam_vr_candidates() {
        roots.push(candidate);
    }
    roots
}

/// Aponta `~/.config/openxr/1/active_runtime.json` (symlink) para o
/// manifest escolhido, guardando o anterior em
/// `active_runtime.json.bak-vrchub` (só na primeira troca).
pub fn set_openxr_runtime(manifest_path: &str) -> Result<String, String> {
    #[cfg(not(target_os = "linux"))]
    {
        let _ = manifest_path;
        Err(
            "Trocar o runtime OpenXR pelo VRC Super só funciona no Linux (no Windows quem manda é o registro/SteamVR)."
                .to_string(),
        )
    }
    #[cfg(target_os = "linux")]
    {
        let manifest = PathBuf::from(manifest_path.trim());
        let canonical = std::fs::canonicalize(&manifest).map_err(|_| {
            format!(
                "Manifest não encontrado: {}",
                path_string(&manifest)
            )
        })?;
        if !canonical.is_file() {
            return Err(format!(
                "Manifest não é um arquivo: {}",
                path_string(&canonical)
            ));
        }
        let allowed = allowed_openxr_roots().iter().any(|root| {
            let root_canonical =
                std::fs::canonicalize(root).unwrap_or_else(|_| root.clone());
            canonical.starts_with(&root_canonical)
        });
        if !allowed {
            return Err(
                "Esse manifest está fora das pastas OpenXR conhecidas (/usr/share/openxr, ~/.local/share/openxr, /etc/xdg/openxr ou SteamVR); por segurança o VRC Super não ativa."
                    .to_string(),
            );
        }
        let (name, _version, library) = parse_openxr_manifest(&canonical);
        if library.is_none() {
            return Err(
                "Esse manifest não tem runtime.library_path válido; não parece um runtime OpenXR."
                    .to_string(),
            );
        }
        let display_name = manifest_display_name(&canonical, name);

        let config = xdg_config_home()
            .ok_or_else(|| "Não consegui descobrir a pasta ~/.config.".to_string())?;
        let dir = config.join("openxr").join("1");
        std::fs::create_dir_all(&dir)
            .map_err(|error| format!("Não consegui criar {}: {error}", path_string(&dir)))?;
        let target = dir.join("active_runtime.json");
        let backup = dir.join("active_runtime.json.bak-vrchub");

        // Já é o ativo? Nada a fazer (e nenhum backup novo).
        if let Ok(existing) = std::fs::read_link(&target) {
            let resolved = if existing.is_absolute() {
                existing
            } else {
                dir.join(existing)
            };
            if canonical_string(&resolved) == path_string(&canonical) {
                return Ok(format!("{display_name} já é o runtime OpenXR ativo."));
            }
        }

        let mut backup_note = String::new();
        if std::fs::symlink_metadata(&target).is_ok()
            && std::fs::symlink_metadata(&backup).is_err()
        {
            // Preserva o anterior: symlink continua symlink (mesmo alvo),
            // arquivo comum é copiado.
            let backed_up = match std::fs::read_link(&target) {
                Ok(existing_target) => {
                    std::os::unix::fs::symlink(&existing_target, &backup).is_ok()
                }
                Err(_) => std::fs::copy(&target, &backup).is_ok(),
            };
            if backed_up {
                backup_note = format!(
                    " O runtime anterior ficou guardado em {}.",
                    path_string(&backup)
                );
            }
        }

        if std::fs::symlink_metadata(&target).is_ok() {
            std::fs::remove_file(&target).map_err(|error| {
                format!(
                    "Não consegui substituir {}: {error}",
                    path_string(&target)
                )
            })?;
        }
        std::os::unix::fs::symlink(&canonical, &target).map_err(|error| {
            format!(
                "Não consegui criar o link {}: {error}",
                path_string(&target)
            )
        })?;
        Ok(format!(
            "{display_name} agora é o runtime OpenXR ativo.{backup_note} Feche e reabra os aplicativos de RV para valer."
        ))
    }
}

// ---------------------------------------------------------------------------
// Monado / WiVRn: iniciar e parar
// ---------------------------------------------------------------------------

/// `service`: "monado" | "wivrn"; `action`: "start" | "stop".
/// Só os binários conhecidos entram (whitelist fechada).
pub fn service(action: &str, service: &str) -> Result<String, String> {
    let (label, binary) = match service {
        "monado" | "monado-service" => ("Monado", "monado-service"),
        "wivrn" | "wivrn-server" => ("WiVRn", "wivrn-server"),
        _ => return Err(format!("Serviço desconhecido: {service}")),
    };
    match action {
        "start" => start_service(label, binary),
        "stop" => stop_service(label, binary),
        _ => Err(format!("Ação desconhecida: {action}")),
    }
}

fn start_service(label: &str, binary: &str) -> Result<String, String> {
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (label, binary);
        Err(format!(
            "Iniciar o {label} pelo VRC Super só funciona no Linux."
        ))
    }
    #[cfg(target_os = "linux")]
    {
        if has_process(&process_names(), &[binary]) {
            return Ok(format!("O {label} já está rodando."));
        }
        if !which(binary) {
            return Err(format!(
                "{binary} não foi encontrado no PATH — o {label} parece não estar instalado."
            ));
        }
        let mut child = std::process::Command::new(binary)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .map_err(|error| format!("Não consegui iniciar o {label} ({binary}): {error}"))?;
        // Dá um instante para ele cair na hora (config errada, headset
        // ausente…) em vez de fingir que subiu.
        std::thread::sleep(std::time::Duration::from_millis(400));
        match child.try_wait() {
            Ok(Some(status)) => Err(format!(
                "O {label} fechou logo ao iniciar (código {}). Rode `{binary}` no terminal para ver o erro.",
                status
                    .code()
                    .map(|code| code.to_string())
                    .unwrap_or_else(|| "?".to_string())
            )),
            _ => Ok(format!("{label} iniciado ({binary}).")),
        }
    }
}

fn stop_service(label: &str, binary: &str) -> Result<String, String> {
    #[cfg(not(target_os = "linux"))]
    {
        let _ = (label, binary);
        Err(format!("Parar o {label} pelo VRC Super só funciona no Linux."))
    }
    #[cfg(target_os = "linux")]
    {
        if !has_process(&process_names(), &[binary]) {
            return Ok(format!("O {label} não está rodando."));
        }
        // -x casa o nome exato do processo; binary vem da whitelist.
        let output = std::process::Command::new("pkill")
            .args(["-x", binary])
            .output()
            .map_err(|error| format!("Não consegui rodar o pkill: {error}"))?;
        match output.status.code() {
            Some(0) => Ok(format!("{label} parado.")),
            Some(1) => Ok(format!("O {label} não está rodando.")),
            _ => Err(format!(
                "O pkill não conseguiu parar o {label} (código {}).",
                output
                    .status
                    .code()
                    .map(|code| code.to_string())
                    .unwrap_or_else(|| "?".to_string())
            )),
        }
    }
}
