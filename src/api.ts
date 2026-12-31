import { invoke } from "@tauri-apps/api/core";
import { t } from "./i18n";

/** true quando rodando dentro do Tauri (não no navegador puro). */
export const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri) {
    throw new Error(
      t("core.api.tauriRequired")
    );
  }
  return invoke<T>(command, args);
}

// Tipos soltos de propósito: a API do VRChat muda sem avisar, então
// tratamos os objetos como registros com campos conhecidos opcionais.
export type VrcUser = Record<string, any>;
export type VrcAvatar = Record<string, any>;
export type VrcWorld = Record<string, any>;
export type VrcGroup = Record<string, any>;
export type VrcNotification = Record<string, any>;

export type FavoriteKind = "friend" | "avatar" | "world";

/**
 * Biblioteca (grupo) de favoritos normalizada pelo backend.
 * Entradas de favorito individuais também podem vir na lista, com
 * `favoriteId` + `tags` (é assim que dá para saber em qual
 * biblioteca cada item está).
 */
export interface FavoriteGroup {
  id?: string;
  name?: string;
  displayName?: string;
  type?: string;
  tags?: string[];
  favoriteId?: string;
  [key: string]: any;
}

/** Galeria de imagens de um avatar (tolerante: pode não existir). */
export interface AvatarGallery {
  available: boolean;
  images: Record<string, any>[];
  /** Explicação em pt-BR quando `available` é false; senão null. */
  note: string | null;
  imageUrl?: string | null;
  thumbnailImageUrl?: string | null;
}

export interface LoginResult {
  status: "ok" | "2fa";
  user?: VrcUser;
  methods?: string[];
}

export interface Settings {
  contact: string;
  scanFolders: string[];
  unityPath: string | null;
  accent: string;
  repositories: string[];
  disabledRepositories: string[];
  projectUnity: Record<string, string>;
  /** Tema da interface: "system" | "light" | "dark". */
  theme: string;
  /** Idioma da interface: "system" ou código (en, pt-BR, ja, …). */
  language: string;
  /** Notas privadas sobre outras pessoas: id do usuário -> nota. */
  userNotes: Record<string, string>;
  /** Vínculos avatar -> projetos ALCOM: id do avatar -> vínculos. */
  avatarLinks: Record<string, AvatarLink[]>;
  /** Caminhos dos projetos favoritos (estrela na lista do ALCOM). */
  favoriteProjects: string[];
  /** Caminhos de editores Unity adicionados manualmente. */
  manualUnityEditors: string[];
  /** Editor Unity padrão (caminho) ou null = automático. */
  defaultUnity: string | null;
  /** Barra lateral recolhida. */
  sidebarCollapsed: boolean;
  /** Repositórios recomendados removidos pelo usuário. */
  removedRepositories: string[];
  /** Mundos fixados na tela inicial (ids, no máximo 4). */
  pinnedWorlds: string[];
  /** Ordem/visibilidade dos blocos da tela inicial. */
  dashboardBlocks: DashboardBlock[];
  /** Último dispositivo de RV conectado (aba RV). */
  lastVrDevice: LastVrDevice | null;
  /** Verificar atualizações ao abrir e a cada 12 h (padrão: sim). */
  autoUpdateCheck: boolean;
  /** Manter o login salvo neste computador (padrão: sim). */
  keepLoginSaved: boolean;
}

/** Último headset de RV visto conectado. */
export interface LastVrDevice {
  model: string | null;
  /** "Steam Link (sem fio)" | "USB" | "WiVRn" | … */
  method: string;
  ip: string | null;
  /** ISO 8601 da última vez visto conectado. */
  lastSeenAt: string;
}

/** Bloco da tela inicial: id conhecido + visível ou não. */
export interface DashboardBlock {
  id: string;
  visible: boolean;
}

export interface AvatarLink {
  projectPath: string;
  platform: string;
  avatarName: string | null;
  avatarImage: string | null;
}

export interface WorldInstance {
  instanceId: string;
  location: string;
  name: string | null;
  /** Nome de exibição da instância (displayName), quando a API traz. */
  displayName?: string | null;
  region: string | null;
  type: string | null;
  userCount: number | null;
  capacity: number | null;
  ownerId: string | null;
  /** Grupo dono da instância (grp_...), em instâncias de grupo. */
  groupId?: string | null;
}

export interface PackageVersion {
  version: string;
  repository: string;
  changelogUrl: string | null;
  documentationUrl: string | null;
  homepage: string | null;
  unity: string | null;
}

export interface NewsItem {
  title: string;
  link: string;
  date: string | null;
  summary: string | null;
  image: string | null;
  source: string;
}

export interface NewsStatus {
  indicator: string;
  description: string;
  components: { name: string; status: string }[];
}

export interface NewsFeed {
  items: NewsItem[];
  status: NewsStatus | null;
  errors: string[];
}

export interface ProjectSummary {
  name: string;
  path: string;
  unityVersion: string | null;
  created: number | null;
  modified: number | null;
  favorite: boolean;
  packageCount: number;
  preferredUnity: string | null;
  /** Pacotes oficiais instalados na criação ("nome@versão"). */
  setupPackages?: string[];
  /** Erro ao instalar os pacotes oficiais na criação; null = ok. */
  setupError?: string | null;
}

/** Resultado de (re)instalar os pacotes oficiais num projeto. */
export interface InstallOfficialPackagesResult {
  status: string;
  setupPackages: string[];
  setupError: string | null;
  project: ProjectSummary;
}

export interface InstalledPackage {
  name: string;
  displayName: string | null;
  version: string | null;
  description: string | null;
  unity: string | null;
}

export interface ProjectDetail extends ProjectSummary {
  dependencies: Record<string, string>;
  locked: Record<string, { version: string; dependencies?: Record<string, string> }>;
  installed: InstalledPackage[];
}

export interface RepoPackage {
  name: string;
  displayName: string | null;
  description: string | null;
  latestVersion: string;
  unity: string | null;
  repository: string;
  author: string | null;
  license: string | null;
  homepage: string | null;
  changelogUrl: string | null;
  documentationUrl: string | null;
}

export interface Repository {
  url: string;
  name: string | null;
  author: string | null;
  packages: RepoPackage[];
  packageCount: number;
  enabled: boolean;
  recommended: boolean;
  /** false = só no catálogo de recomendados, ainda não adicionado. */
  added: boolean;
  lastRefreshed: number | null;
  error?: string | null;
}

export interface RepositoriesResult {
  repositories: Repository[];
  errors: { url: string; error: string }[];
}

export interface UnityInstall {
  version: string;
  path: string;
  manual?: boolean;
}

export interface UpdateAllResult {
  status: string;
  updated: { name: string; from: string; to: string }[];
  errors: string[];
}

export interface CacheInfo {
  cacheDir: string;
  totalBytes: number;
  fileCount: number;
}

export interface ImportExternalResult {
  status: string;
  foldersAdded: number;
  reposAdded: number;
  found: string[];
}

export const api = {
  // Conta / sessão
  login: (username: string, password: string) =>
    call<LoginResult>("login", { username, password }),
  verify2fa: (code: string, method: string) =>
    call<LoginResult>("verify_2fa", { code, method }),
  logout: () => call("logout"),
  currentUser: () => call<VrcUser>("current_user"),

  // VRChat — pessoas
  friends: (offline: boolean) => call<VrcUser[]>("friends", { offline }),
  userProfile: (id: string) => call<VrcUser>("user_profile", { id }),
  userGroups: (id: string) => call<VrcGroup[]>("user_groups", { id }),
  /** Detalhes de um grupo (GET /groups/{id}); null se não der p/ ler. */
  groupDetails: (id: string) => call<VrcGroup | null>("group_details", { id }),
  userBadges: (id: string) =>
    call<Record<string, any>[]>("user_badges", { id }),
  userAvatars: (id: string) => call<VrcAvatar[]>("user_avatars", { id }),
  userWorlds: (id: string) => call<VrcWorld[]>("user_worlds", { id }),
  searchUsers: (query: string) => call<VrcUser[]>("search_users", { query }),
  updateProfile: (id: string, fields: Record<string, unknown>) =>
    call<VrcUser>("update_profile", { id, fields }),
  sendFriendRequest: (id: string) => call("send_friend_request", { id }),
  unfriend: (id: string) => call("unfriend", { id }),

  // VRChat — avatares
  myAvatars: () => call<VrcAvatar[]>("my_avatars"),
  avatarDetails: (id: string) => call<VrcAvatar>("avatar_details", { id }),
  selectAvatar: (id: string) => call("select_avatar", { id }),
  favoriteAvatars: () => call<VrcAvatar[]>("favorite_avatars"),
  searchAvatars: (query: string, sort: string) =>
    call<VrcAvatar[]>("search_avatars", { query, sort }),
  updateAvatar: (id: string, fields: Record<string, unknown>) =>
    call<VrcAvatar>("update_avatar", { id, fields }),
  deleteAvatar: (id: string) => call("delete_avatar", { id }),
  /** Galeria de imagens do avatar; `available=false` + `note` se a API não expuser. */
  avatarGallery: (id: string) => call<AvatarGallery>("avatar_gallery", { id }),
  /** Troca a imagem principal do avatar (arquivo em base64). Retorna o avatar atualizado. */
  uploadAvatarImage: (id: string, fileName: string, dataBase64: string, mime: string) =>
    call<VrcAvatar>("upload_avatar_image", { id, fileName, dataBase64, mime }),
  /** Adiciona uma imagem à galeria do avatar (arquivo em base64). */
  avatarGalleryAdd: (id: string, fileName: string, dataBase64: string, mime: string) =>
    call<{ status: string; imageUrl: string; fileId: string | null; gallery: AvatarGallery }>(
      "avatar_gallery_add",
      { id, fileName, dataBase64, mime }
    ),
  /** Remove uma imagem da galeria do avatar (id da imagem ou URL dela). */
  avatarGalleryRemove: (id: string, imageId: string) =>
    call<{ status: string; removed: string; gallery: AvatarGallery }>(
      "avatar_gallery_remove",
      { id, imageId }
    ),

  // VRChat — mundos
  myWorlds: () => call<VrcWorld[]>("my_worlds"),
  worldDetails: (id: string) => call<VrcWorld>("world_details", { id }),
  favoriteWorlds: () => call<VrcWorld[]>("favorite_worlds"),
  searchWorlds: (query: string, sort: string) =>
    call<VrcWorld[]>("search_worlds", { query, sort }),
  /** Uma categoria da aba Descobrir mundos (destaque/populares/ativos/novos/avatar/jogos/relaxar). */
  discoverWorlds: (category: string) =>
    call<VrcWorld[]>("discover_worlds", { category }),
  updateWorld: (id: string, fields: Record<string, unknown>) =>
    call<VrcWorld>("update_world", { id, fields }),
  deleteWorld: (id: string) => call("delete_world", { id }),

  // Favoritos
  favoriteGroups: (kind: FavoriteKind) =>
    call<FavoriteGroup[]>("favorite_groups", { kind }),
  /** Favorita um item; `group` opcional = biblioteca escolhida (nome/tag interno). */
  addFavorite: (kind: FavoriteKind, id: string, group?: string) =>
    call("add_favorite", { kind, id, group: group ?? null }),
  removeFavorite: (kind: FavoriteKind, id: string) =>
    call("remove_favorite", { kind, id }),
  /** Cria uma biblioteca de favoritos. A API pode recusar (erro claro em pt-BR). */
  createFavoriteGroup: (kind: FavoriteKind, name: string) =>
    call<FavoriteGroup>("create_favorite_group", { kind, name }),
  /** Renomeia uma biblioteca (`group` = nome/tag interno atual). */
  renameFavoriteGroup: (kind: FavoriteKind, group: string, name: string) =>
    call<FavoriteGroup>("rename_favorite_group", { kind, group, name }),
  /** Apaga uma biblioteca (`group` = nome/tag interno). */
  deleteFavoriteGroup: (kind: FavoriteKind, group: string) =>
    call<{ status: string; deleted: string; type: string }>(
      "delete_favorite_group",
      { kind, group }
    ),

  // Notificações
  notifications: () => call<VrcNotification[]>("notifications"),
  notificationAccept: (id: string) => call("notification_accept", { id }),
  notificationHide: (id: string) => call("notification_hide", { id }),

  // Instâncias / abrir coisas
  instanceDetails: (location: string) =>
    call<Record<string, any>>("instance_details", { location }),
  openUrl: (url: string) => call("open_url", { url }),
  launchVrchat: () => call("launch_vrchat"),
  launchWorld: (worldId: string, instance?: string) =>
    call("launch_world", { worldId, instance: instance ?? null }),
  joinInstance: (location: string) => call("join_instance", { location }),
  worldInstances: (worldId: string) =>
    call<WorldInstance[]>("world_instances", { worldId }),

  // Notícias (blog + status do VRChat, sem login)
  newsFeed: (force: boolean) => call<NewsFeed>("news_feed", { force }),

  /**
   * Baixa uma imagem https pelo backend e devolve uma data URL
   * (`data:{mime};base64,...`, teto de ~2 MB) — para extrair cores
   * num canvas sem CORS. Rejeita http, imagem grande demais e
   * conteúdo que não é imagem.
   */
  fetchImageDataUrl: (url: string) =>
    call<string>("fetch_image_data_url", { url }),

  // Configurações
  getSettings: () => call<Settings>("get_settings"),
  saveSettings: (settings: Settings) => call("save_settings", { settings }),

  // Notas privadas sobre usuários (só neste computador)
  getUserNote: (userId: string) =>
    call<string | null>("get_user_note", { userId }),
  setUserNote: (userId: string, note: string) =>
    call<void>("set_user_note", { userId, note }),

  // ALCOM integrado
  alcomProjects: () => call<ProjectSummary[]>("alcom_projects"),
  alcomProjectDetail: (path: string) =>
    call<ProjectDetail>("alcom_project_detail", { path }),
  /** Pasta padrão para criar projetos novos. */
  alcomDefaultProjectsDir: () => call<string>("alcom_default_projects_dir"),
  /**
   * Cria o projeto e já instala os pacotes oficiais do tipo
   * (avatars/worlds). O retorno traz `setupPackages`/`setupError`;
   * o projeto é criado mesmo se a instalação falhar.
   *
   * `unityVersion`/`editorPath` são opcionais (seletor de Unity):
   * a versão escolhida vai para `ProjectSettings/ProjectVersion.txt`
   * e o editor vira o Unity preferido do projeto. Aceita tanto
   * `alcomCreateProject(name, parent, kind, unityVersion, editorPath)`
   * quanto `alcomCreateProject(name, parent, kind, { unityVersion, editorPath })`;
   * sem eles (ou null), o comportamento é o padrão de sempre.
   */
  alcomCreateProject: (
    name: string,
    parent: string,
    kind: string,
    unityVersion?:
      | string
      | null
      | { unityVersion?: string | null; editorPath?: string | null },
    editorPath?: string | null
  ) => {
    const options =
      unityVersion && typeof unityVersion === "object" ? unityVersion : null;
    return call<ProjectSummary>("alcom_create_project", {
      name,
      parent,
      kind,
      unityVersion: options
        ? options.unityVersion ?? null
        : unityVersion ?? null,
      editorPath: options ? options.editorPath ?? null : editorPath ?? null,
    });
  },
  /** (Re)instala os pacotes oficiais num projeto existente. */
  alcomInstallOfficialPackages: (path: string, kind: string) =>
    call<InstallOfficialPackagesResult>("alcom_install_official_packages", {
      path,
      kind,
    }),
  alcomDuplicateProject: (path: string, newName: string) =>
    call<ProjectSummary>("alcom_duplicate_project", { path, newName }),
  alcomRenameProject: (path: string, newName: string) =>
    call<{ status: string; path: string }>("alcom_rename_project", { path, newName }),
  alcomDeleteProject: (path: string) => call("alcom_delete_project", { path }),
  alcomRepositories: (forceRefresh: boolean) =>
    call<RepositoriesResult>("alcom_repositories", { forceRefresh }),
  alcomAddRepository: (url: string) => call("alcom_add_repository", { url }),
  alcomRemoveRepository: (url: string) =>
    call("alcom_remove_repository", { url }),
  alcomSetRepositoryEnabled: (url: string, enabled: boolean) =>
    call("alcom_set_repository_enabled", { url, enabled }),
  alcomSearchPackages: (query: string) =>
    call<RepoPackage[]>("alcom_search_packages", { query }),
  alcomInstallPackage: (projectPath: string, pkg: string, version?: string) =>
    call<{ status: string; installed: { name: string; version: string }[] }>(
      "alcom_install_package",
      { projectPath, package: pkg, version: version ?? null }
    ),
  alcomRemovePackage: (projectPath: string, pkg: string) =>
    call("alcom_remove_package", { projectPath, package: pkg }),
  alcomPackageVersions: (pkg: string) =>
    call<PackageVersion[]>("alcom_package_versions", { package: pkg }),
  alcomReinstallPackage: (projectPath: string, pkg: string, version?: string | null) =>
    call<{ status: string; installed: { name: string; version: string }[] }>(
      "alcom_reinstall_package",
      { projectPath, package: pkg, version: version ?? null }
    ),
  alcomBackupProject: (path: string) =>
    call<{ status: string; backupPath: string }>("alcom_backup_project", { path }),
  alcomUpdateAll: (projectPath: string) =>
    call<UpdateAllResult>("alcom_update_all", { projectPath }),
  alcomUnityInstalls: () => call<UnityInstall[]>("alcom_unity_installs"),
  alcomSetProjectUnity: (path: string, unityPath: string | null) =>
    call("alcom_set_project_unity", { path, unityPath }),
  alcomCacheInfo: () => call<CacheInfo>("alcom_cache_info"),
  alcomClearCache: () =>
    call<{ status: string; removed: number }>("alcom_clear_cache"),
  alcomImportExternal: () => call<ImportExternalResult>("alcom_import_external"),
  alcomOpenUnity: (projectPath: string) =>
    call("alcom_open_unity", { projectPath }),
  alcomOpenFolder: (path: string) => call("alcom_open_folder", { path }),
  alcomOpenExternal: () => call("alcom_open_external"),
};
