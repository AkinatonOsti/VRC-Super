use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

use crate::vrchat::VrchatClient;

/// Remove um BOM UTF-8 (`\u{feff}`) e espaços em branco do início do
/// texto. Alguns índices VPM (ex.: o do lilxyzw) começam com BOM e o
/// `serde_json` recusa com "expected value at line 1 column 1".
/// Aceita BOM/espaços em qualquer ordem e repetidos.
pub fn strip_bom(text: &str) -> &str {
    let mut rest = text;
    loop {
        let trimmed = rest.trim_start();
        match trimmed.strip_prefix('\u{feff}') {
            Some(after_bom) => rest = after_bom,
            None => return trimmed,
        }
    }
}

/// `serde_json::from_str::<Value>` tolerante a BOM/espaços iniciais.
/// Use para TODO JSON externo ou de arquivo (índices VPM, settings,
/// sessão, manifests, respostas de API, notícias).
pub fn parse_json_lenient(text: &str) -> Result<Value, serde_json::Error> {
    serde_json::from_str(strip_bom(text))
}

/// Versão genérica de [`parse_json_lenient`] para structs tipadas.
pub fn parse_lenient<T: DeserializeOwned>(text: &str) -> Result<T, serde_json::Error> {
    serde_json::from_str(strip_bom(text))
}

/// Vínculo entre um avatar do VRChat e um projeto Unity local.
/// Guardado em `Settings::avatar_links`, indexado pelo id do avatar.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AvatarLink {
    /// Caminho da pasta do projeto Unity.
    pub project_path: String,
    /// Plataforma do avatar (ex.: "PC", "Quest"/"Android").
    pub platform: String,
    /// Nome do avatar no momento do vínculo (opcional).
    pub avatar_name: Option<String>,
    /// Imagem do avatar no momento do vínculo (opcional).
    pub avatar_image: Option<String>,
}

fn default_true() -> bool {
    true
}

/// Bloco da tela inicial (dashboard): ordem na lista = ordem de exibição.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct DashboardBlock {
    /// Identificador do bloco (ex.: "perfil", "amigos", "mundos-fixados").
    pub id: String,
    /// `false` esconde o bloco da tela inicial (sem apagar a ordem).
    #[serde(default = "default_true")]
    pub visible: bool,
}

impl Default for DashboardBlock {
    fn default() -> Self {
        Self {
            id: String::new(),
            visible: true,
        }
    }
}

/// Idioma padrão da interface: seguir o sistema.
pub fn default_language() -> String {
    "system".to_string()
}

/// Blocos padrão da tela inicial, nesta ordem, todos visíveis.
pub fn default_dashboard_blocks() -> Vec<DashboardBlock> {
    [
        "perfil",
        "amigos",
        "noticias",
        "mundos-fixados",
        "avatares",
        "mundos",
        "projetos",
    ]
    .iter()
    .map(|id| DashboardBlock {
        id: id.to_string(),
        visible: true,
    })
    .collect()
}

/// Configurações persistidas em `<config_dir>/settings.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// Contato incluído no User-Agent enviado à API do VRChat.
    /// A API não-oficial pede um User-Agent identificável com contato.
    pub contact: String,
    /// Pastas extras onde procurar projetos Unity.
    pub scan_folders: Vec<String>,
    /// Caminho manual do executável do Unity (opcional).
    pub unity_path: Option<String>,
    /// Cor de destaque da interface (hex).
    pub accent: String,
    /// URLs de repositórios VPM cadastrados pelo usuário.
    pub repositories: Vec<String>,
    /// URLs de repositórios (recomendados ou custom) desligados.
    pub disabled_repositories: Vec<String>,
    /// Unity preferido por projeto: caminho do projeto -> executável.
    pub project_unity: HashMap<String, String>,
    /// Tema da interface: "system" | "light" | "dark".
    pub theme: String,
    /// Notas privadas do usuário sobre outras pessoas:
    /// id do usuário (`usr_...`) -> nota. Só fica neste computador.
    pub user_notes: HashMap<String, String>,
    /// Vínculos avatar -> projetos Unity:
    /// id do avatar (`avtr_...`) -> vínculos (um por plataforma/projeto).
    pub avatar_links: HashMap<String, Vec<AvatarLink>>,
    /// Caminhos de projetos marcados como favoritos.
    pub favorite_projects: Vec<String>,
    /// Executáveis do Unity adicionados manualmente pelo usuário.
    pub manual_unity_editors: Vec<String>,
    /// Unity padrão (executável). `None` = casar automaticamente com a
    /// versão do projeto.
    pub default_unity: Option<String>,
    /// Barra lateral recolhida na interface.
    pub sidebar_collapsed: bool,
    /// URLs de repositórios recomendados que o usuário removeu. Eles
    /// continuam no catálogo como "não adicionados" até serem readicionados.
    pub removed_repositories: Vec<String>,
    /// Ids (`wrld_...`) de mundos fixados pelo usuário (tela inicial).
    #[serde(default)]
    pub pinned_worlds: Vec<String>,
    /// Blocos da tela inicial, na ordem de exibição, com visibilidade.
    /// Ausente em settings antigos = ordem padrão (ver
    /// [`default_dashboard_blocks`]); o `default` do container + o
    /// `default =` do campo garantem o round-trip sem perder os blocos.
    #[serde(default = "default_dashboard_blocks")]
    pub dashboard_blocks: Vec<DashboardBlock>,
    /// Último dispositivo de RV conectado (aba RV), para mostrar mesmo
    /// quando ele não estiver conectado.
    #[serde(default)]
    pub last_vr_device: Option<LastVrDevice>,
    /// Idioma da interface: "system" ou código (en, pt-BR, ja, …).
    #[serde(default = "default_language")]
    pub language: String,
    /// Verificar atualizações automaticamente (abrir + a cada 12 h).
    #[serde(default = "default_true")]
    pub auto_update_check: bool,
    /// Manter o login salvo neste computador entre aberturas.
    /// `false` = cookies de sessão nunca vão para o disco e o
    /// arquivo de sessão é apagado ao abrir/salvar a opção.
    #[serde(default = "default_true")]
    pub keep_login_saved: bool,
}

/// Último headset de RV visto conectado.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct LastVrDevice {
    /// Modelo/nome do aparelho, quando conhecido.
    pub model: Option<String>,
    /// Como conectou: "Steam Link (sem fio)", "USB", "WiVRn", …
    pub method: String,
    /// Endereço na rede, em conexão sem fio.
    pub ip: Option<String>,
    /// Última vez visto conectado (ISO 8601, gerado pela interface).
    pub last_seen_at: String,
}

impl Default for LastVrDevice {
    fn default() -> Self {
        Self {
            model: None,
            method: String::new(),
            ip: None,
            last_seen_at: String::new(),
        }
    }
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            contact: String::new(),
            scan_folders: Vec::new(),
            unity_path: None,
            accent: "#7c3aed".to_string(),
            repositories: Vec::new(),
            disabled_repositories: Vec::new(),
            project_unity: HashMap::new(),
            theme: "system".to_string(),
            user_notes: HashMap::new(),
            avatar_links: HashMap::new(),
            favorite_projects: Vec::new(),
            manual_unity_editors: Vec::new(),
            default_unity: None,
            sidebar_collapsed: false,
            removed_repositories: Vec::new(),
            pinned_worlds: Vec::new(),
            dashboard_blocks: default_dashboard_blocks(),
            last_vr_device: None,
            language: default_language(),
            auto_update_check: true,
            keep_login_saved: true,
        }
    }
}

impl Settings {
    pub fn user_agent(&self) -> String {
        if self.contact.trim().is_empty() {
            "VRC-Super/0.1.0".to_string()
        } else {
            format!("VRC-Super/0.1.0 {}", self.contact.trim())
        }
    }
}

/// Cookies de sessão do VRChat persistidos localmente.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Session {
    pub auth: Option<String>,
    pub two_factor_auth: Option<String>,
}

pub struct AppState {
    pub vrchat: Mutex<VrchatClient>,
    pub settings: Mutex<Settings>,
    pub config_dir: PathBuf,
    pub cache_dir: PathBuf,
}

impl AppState {
    pub fn settings_path(&self) -> PathBuf {
        self.config_dir.join("settings.json")
    }

    pub fn session_path(&self) -> PathBuf {
        self.config_dir.join("session.json")
    }

    pub fn load_settings(&self) -> Settings {
        let path = self.settings_path();
        if let Ok(text) = std::fs::read_to_string(&path) {
            if let Ok(settings) = parse_lenient::<Settings>(&text) {
                return settings;
            }
        }
        Settings::default()
    }

    pub fn save_settings_to_disk(&self, settings: &Settings) -> Result<(), String> {
        let _ = std::fs::create_dir_all(&self.config_dir);
        let text = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
        std::fs::write(self.settings_path(), text).map_err(|e| e.to_string())
    }

    pub fn load_session(&self) -> Session {
        let path = self.session_path();
        if let Ok(text) = std::fs::read_to_string(&path) {
            if let Ok(session) = parse_lenient::<Session>(&text) {
                return session;
            }
        }
        Session::default()
    }

    pub fn save_session_to_disk(&self, session: &Session) -> Result<(), String> {
        let _ = std::fs::create_dir_all(&self.config_dir);
        let text = serde_json::to_string_pretty(session).map_err(|e| e.to_string())?;
        std::fs::write(self.session_path(), text).map_err(|e| e.to_string())
    }

    pub fn clear_session(&self) {
        let _ = std::fs::remove_file(self.session_path());
    }
}

/// Diretórios de config/cache do app, criados se necessário.
pub fn app_dirs() -> (PathBuf, PathBuf) {
    let config = dirs::config_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("vrchub");
    let cache = dirs::cache_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("vrchub");
    let _ = std::fs::create_dir_all(&config);
    let _ = std::fs::create_dir_all(&cache);
    (config, cache)
}
