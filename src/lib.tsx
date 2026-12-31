import { createContext, useContext, useEffect, useState, type CSSProperties } from "react";
import { BadgeCheck, Boxes, Gamepad2, Glasses, Globe, ImageOff, Link2, Loader2, MapPin, Monitor, Pencil, Play, Plus, Search, Smartphone, Sparkles, Trash2, X } from "lucide-react";
// @ts-ignore -- asset PNG do Vite (sem vite-env.d.ts no projeto)
import vrcPlusImg from "./assets/vrc-plus.png";
import { fmtDate as i18nFmtDate, getLocale, t } from "./i18n";
import { api, type DashboardBlock, type FavoriteKind, type LastVrDevice, type ProjectSummary, type Settings, type VrcAvatar, type VrcNotification, type VrcUser, type VrcWorld } from "./api";

export type { DashboardBlock };

// Contrato v3 (backend em paralelo): newsFeed/userBadges/notas/tema.
// Tipado aqui p/ compilar antes e depois de o api.ts ganhar os membros;
// em runtime chama exatamente esses métodos do `api`.
export interface NewsItem { title: string; link: string; date: string | null; summary: string | null; image: string | null; source: string; }
export interface NewsFeed {
  items: NewsItem[];
  status: { indicator: string; description: string; components: { name: string; status: string }[] } | null;
  errors: string[];
}
export interface WorldInstance {
  instanceId: string; location: string; name: string | null;
  displayName?: string | null; region: string | null;
  type: string | null; userCount: number | null; capacity: number | null;
  ownerId: string | null; groupId?: string | null;
}
export interface AvatarLink {
  projectPath: string; platform: string; avatarName: string | null; avatarImage: string | null;
}
export type AvatarLinksMap = Record<string, AvatarLink[]>;
export const extApi = api as typeof api & {
  newsFeed: (force: boolean) => Promise<NewsFeed>;
  userBadges: (id: string) => Promise<any[]>;
  getUserNote: (userId: string) => Promise<string | null>;
  setUserNote: (userId: string, note: string) => Promise<unknown>;
  worldInstances: (worldId: string) => Promise<WorldInstance[]>;
  groupDetails: (id: string) => Promise<Record<string, any> | null>;
};

export type ThemeMode = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";
export function settingsTheme(s: Settings | null | undefined): ThemeMode {
  const t = (s as any)?.theme;
  return t === "light" || t === "dark" || t === "system" ? t : "system";
}
/** Blocos da tela inicial, na ordem padrão (todos visíveis). */
export const DEFAULT_DASHBOARD_BLOCKS: DashboardBlock[] = [
  { id: "perfil", visible: true },
  { id: "amigos", visible: true },
  { id: "noticias", visible: true },
  { id: "mundos-fixados", visible: true },
  { id: "avatares", visible: true },
  { id: "mundos", visible: true },
  { id: "projetos", visible: true },
];
const DASHBOARD_BLOCK_LABEL_KEYS: Record<string, string> = {
  perfil: "core.dashboard.block.profile",
  amigos: "core.dashboard.block.friends",
  noticias: "core.dashboard.block.news",
  "mundos-fixados": "core.dashboard.block.pinnedWorlds",
  avatares: "core.dashboard.block.avatars",
  mundos: "core.dashboard.block.worlds",
  projetos: "core.dashboard.block.projects",
};
/**
 * Rótulos dos blocos no idioma ativo. Proxy (e não objeto literal) p/
 * quem indexa de fora (SettingsPage) receber a tradução do momento,
 * sem mudar a assinatura `Record<string, string>`.
 */
export const DASHBOARD_BLOCK_LABELS: Record<string, string> = new Proxy(
  {},
  {
    get(_target, prop) {
      return typeof prop === "string" &&
        Object.prototype.hasOwnProperty.call(DASHBOARD_BLOCK_LABEL_KEYS, prop)
        ? t(DASHBOARD_BLOCK_LABEL_KEYS[prop])
        : undefined;
    },
    has(_target, prop) {
      return (
        typeof prop === "string" &&
        Object.prototype.hasOwnProperty.call(DASHBOARD_BLOCK_LABEL_KEYS, prop)
      );
    },
    ownKeys() {
      return Object.keys(DASHBOARD_BLOCK_LABEL_KEYS);
    },
    getOwnPropertyDescriptor(_target, prop) {
      return typeof prop === "string" &&
        Object.prototype.hasOwnProperty.call(DASHBOARD_BLOCK_LABEL_KEYS, prop)
        ? { enumerable: true, configurable: true, value: t(DASHBOARD_BLOCK_LABEL_KEYS[prop]) }
        : undefined;
    },
  }
);
/**
 * Mescla os blocos salvos com os padrões: mantém ordem/visibilidade do
 * que é conhecido (sem duplicar), ignora ids desconhecidos e acrescenta
 * os que faltam no fim, visíveis.
 */
export function normalizeDashboardBlocks(
  input?: DashboardBlock[] | null | unknown
): DashboardBlock[] {
  const known = new Set(DEFAULT_DASHBOARD_BLOCKS.map((b) => b.id));
  const out: DashboardBlock[] = [];
  const seen = new Set<string>();
  if (Array.isArray(input)) {
    for (const raw of input) {
      const id = (raw as any)?.id;
      if (typeof id !== "string" || !known.has(id) || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, visible: (raw as any).visible !== false });
    }
  }
  for (const block of DEFAULT_DASHBOARD_BLOCKS) {
    if (!seen.has(block.id)) out.push({ ...block });
  }
  return out;
}
/** Máximo de mundos fixados na tela inicial. */
export const MAX_PINNED_WORLDS = 4;
/** Ids dos mundos fixados, saneados (strings únicas, até o máximo). */
export function pinnedWorldsOf(settings: Settings | null | undefined): string[] {
  const raw = (settings as any)?.pinnedWorlds;
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((id: any) => typeof id === "string" && id))]
    .slice(0, MAX_PINNED_WORLDS);
}
/** Último dispositivo de RV salvo, saneado (ou null). */
export function lastVrDeviceOf(settings: Settings | null | undefined): LastVrDevice | null {
  const raw = (settings as any)?.lastVrDevice;
  if (!raw || typeof raw !== "object") return null;
  const method = typeof raw.method === "string" ? raw.method.trim() : "";
  const lastSeenAt = typeof raw.lastSeenAt === "string" ? raw.lastSeenAt : "";
  if (!method && !lastSeenAt) return null;
  return {
    model: typeof raw.model === "string" && raw.model.trim() ? raw.model.trim() : null,
    method: method || "RV",
    ip: typeof raw.ip === "string" && raw.ip.trim() ? raw.ip.trim() : null,
    lastSeenAt,
  };
}
/**
 * Fixa/desfixa um mundo na tela inicial e persiste. No limite, avisa e
 * não salva. Retorna true se a lista mudou.
 */
export async function togglePinnedWorld(
  app: AppContextValue,
  worldId: string
): Promise<boolean> {
  const base = app.settings || (await api.getSettings().catch(() => null));
  if (!base) {
    app.toast("erro", t("core.pinned.settingsLoadError"));
    return false;
  }
  const current = pinnedWorldsOf(base);
  const isPinned = current.includes(worldId);
  if (!isPinned && current.length >= MAX_PINNED_WORLDS) {
    app.toast("erro", t("core.pinned.limit", { count: MAX_PINNED_WORLDS }));
    return false;
  }
  const pinnedWorlds = isPinned
    ? current.filter((id) => id !== worldId)
    : [...current, worldId];
  try {
    await app.saveSettings({ ...withSettingsDefaults(base), pinnedWorlds });
  } catch {
    /* toast já mostrado pelo App */
    return false;
  }
  app.toast("ok", isPinned ? t("core.pinned.unpinned") : t("core.pinned.pinned"));
  return true;
}
export function withSettingsDefaults(s: Settings): Settings {
  const anyS = s as any;
  return {
    ...s,
    userNotes: anyS.userNotes || {},
    avatarLinks: anyS.avatarLinks || {},
    favoriteProjects: anyS.favoriteProjects || [],
    manualUnityEditors: anyS.manualUnityEditors || [],
    defaultUnity: anyS.defaultUnity ?? null,
    sidebarCollapsed: anyS.sidebarCollapsed ?? false,
    removedRepositories: anyS.removedRepositories || [],
    pinnedWorlds: pinnedWorldsOf(s),
    dashboardBlocks: normalizeDashboardBlocks(anyS.dashboardBlocks),
    lastVrDevice: lastVrDeviceOf(s),
    language: typeof anyS.language === "string" && anyS.language ? anyS.language : "system",
    autoUpdateCheck: anyS.autoUpdateCheck ?? true,
    keepLoginSaved: anyS.keepLoginSaved ?? true,
  } as Settings;
}
export function withTheme(s: Settings, theme: ThemeMode): Settings {
  return { ...withSettingsDefaults(s), theme } as Settings;
}
export function avatarLinksOf(settings: Settings | null | undefined): AvatarLinksMap {
  const raw = (settings as any)?.avatarLinks;
  if (!raw || typeof raw !== "object") return {};
  const out: AvatarLinksMap = {};
  for (const [id, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    out[id] = list.filter((l: any) => l && typeof l.projectPath === "string" && l.projectPath).map((l: any) => ({
      projectPath: l.projectPath,
      platform: typeof l.platform === "string" && l.platform ? l.platform : "Outro",
      avatarName: l.avatarName ?? null,
      avatarImage: l.avatarImage ?? null,
    }));
  }
  return out;
}
export function linksForAvatar(settings: Settings | null | undefined, avatarId: string): AvatarLink[] {
  return avatarLinksOf(settings)[avatarId] || [];
}
export function withAvatarLinks(s: Settings, avatarLinks: AvatarLinksMap): Settings {
  return { ...withSettingsDefaults(s), avatarLinks } as Settings;
}
/** Abre o projeto no ALCOM: navegação existente + evento/sessionStorage p/ o AlcomPage. */
export function openAlcomProject(app: AppContextValue, path: string): void {
  try { sessionStorage.setItem("vrchub:openProject", path); } catch { /* ignore */ }
  try { window.dispatchEvent(new CustomEvent("vrchub:open-alcom-project", { detail: { path } })); } catch { /* ignore */ }
  app.openProject(path);
}
export function systemTheme(): ResolvedTheme {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}
export function resolveTheme(mode: ThemeMode): ResolvedTheme { return mode === "system" ? systemTheme() : mode; }
export function applyTheme(mode: ThemeMode): ResolvedTheme {
  const resolved = resolveTheme(mode);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  return resolved;
}

export type Route =
  | { page: "inicio" }
  | { page: "perfil"; userId: string }
  | { page: "amigos" }
  | { page: "favoritos" }
  | { page: "noticias" }
  | { page: "rv" }
  | { page: "avatares"; avatarId?: string }
  | { page: "mundos"; worldId?: string }
  | { page: "alcom"; projectPath?: string }
  | { page: "config" };

export interface ConfirmOptions { title: string; message: string; confirmLabel?: string; danger?: boolean; }
export interface PromptOptions { title: string; label: string; initial?: string; placeholder?: string; confirmLabel?: string; }

export interface AppContextValue {
  user: VrcUser; settings: Settings | null;
  saveSettings: (s: Settings) => Promise<void>;
  themeMode: ThemeMode; resolvedTheme: ResolvedTheme;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  /** Idioma ativo (código resolvido) e preferência salva ("system"|código). */
  language: string; languageSetting: string;
  setLanguage: (setting: string) => Promise<void>;
  toast: (kind: "ok" | "erro", text: string) => void;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  promptText: (opts: PromptOptions) => Promise<string | null>;
  navigate: (route: Route) => void; goBack: () => void; canGoBack: boolean;
  openProfile: (userId: string) => void; openAvatar: (avatarId: string) => void;
  openWorld: (worldId: string) => void; openProject: (path: string) => void;
  friendsOnline: VrcUser[]; friendsOffline: VrcUser[];
  isFriend: (userId: string) => boolean;
  findPerson: (userId: string) => VrcUser | undefined;
  avatars: VrcAvatar[]; favAvatars: VrcAvatar[]; worlds: VrcWorld[]; favWorlds: VrcWorld[];
  favFriendIds: Set<string>; projects: ProjectSummary[]; notifications: VrcNotification[];
  refreshUser: (fresh?: VrcUser) => Promise<void>; refreshFriends: () => Promise<void>;
  refreshAvatars: () => Promise<void>; refreshWorlds: () => Promise<void>;
  refreshProjects: () => Promise<void>; refreshNotifications: () => Promise<void>;
  refreshAll: () => Promise<void>;
  toggleFavorite: (kind: FavoriteKind, id: string, currentlyFav: boolean, group?: string) => Promise<boolean>;
  logout: () => Promise<void>;
}
export const AppContext = createContext<AppContextValue | null>(null);
export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp fora do AppContext");
  return ctx;
}

export function errMsg(err: unknown): string {
  const msg = err instanceof Error ? err.message : err == null ? "" : String(err);
  return msg.trim() ? msg : t("core.common.unknownError");
}
export function isHttpUrl(v: unknown): v is string {
  return typeof v === "string" && /^https?:\/\//i.test(v.trim());
}
/** Candidatas de foto da pessoa, em ordem de preferência (sem vazias/duplicadas). */
export function personCandidates(user: VrcUser | null | undefined): string[] {
  if (!user) return [];
  const raw = [user.userIcon, user.profilePicOverride, user.currentAvatarThumbnailImageUrl, user.currentAvatarImageUrl];
  return [...new Set(raw.filter(isHttpUrl).map((u) => u.trim()))];
}
export function personIcon(user: VrcUser): string | null {
  return personCandidates(user)[0] || null;
}
/** Candidatas de imagem de avatar/mundo/grupo/badge, tolerante a campos. */
export function imageCandidates(item: Record<string, any> | null | undefined): string[] {
  if (!item) return [];
  const raw = [
    item.thumbnailImageUrl, item.imageUrl, item.currentAvatarThumbnailImageUrl,
    item.currentAvatarImageUrl, item.userIcon, item.profilePicOverride,
    item.iconUrl, item.icon, item.bannerUrl, item.badgeImageUrl,
  ];
  return [...new Set(raw.filter(isHttpUrl).map((u) => u.trim()))];
}
export function imageOf(item: Record<string, any>): string | null {
  return imageCandidates(item)[0] || null;
}
/**
 * Mescla `fetched` sobre `base` sem apagar dados bons: campo vazio/nulo/
 * array vazio na resposta nova NÃO sobrescreve o que já tínhamos
 * (era a causa da foto/bio sumirem ao abrir o perfil).
 */
export function mergeUser<T extends Record<string, any>>(base: T | null | undefined, fetched: T | null | undefined): T {
  const out: Record<string, any> = { ...(base || {}) };
  const isEmpty = (v: any) =>
    v === null || v === undefined ||
    (typeof v === "string" && v.trim() === "") ||
    (Array.isArray(v) && v.length === 0);
  for (const [k, v] of Object.entries(fetched || {})) {
    // Campo vazio (incl. bio só com espaços) na resposta fresca não
    // apaga o que já tínhamos; campo preenchido sempre vence (fresco).
    if (isEmpty(v) && !isEmpty(out[k])) continue;
    out[k] = v;
  }
  // Bio/links (só p/ objetos de usuário; mundo/avatar têm description
  // própria e não devem ganhar um campo bio): se um lado tem e o outro
  // não, fica o que tem conteúdo, mesmo se vier aninhado.
  const userLike = (o: any) =>
    !!o && (o.displayName !== undefined || o.username !== undefined ||
      o.bio !== undefined || o.bioLinks !== undefined);
  if (!userLike(base) && !userLike(fetched)) return out as T;
  const freshBio = bioOf(fetched as any);
  const baseBio = bioOf(base as any);
  if (freshBio) out.bio = freshBio;
  else if (baseBio && !bioOf(out as any)) out.bio = baseBio;
  const freshLinks = bioLinksOf(fetched as any);
  const baseLinks = bioLinksOf(base as any);
  if (freshLinks.length) out.bioLinks = freshLinks;
  else if (baseLinks.length && !bioLinksOf(out as any).length) out.bioLinks = baseLinks;
  return out as T;
}
function findBioDeep(obj: any, depth: number, seen: WeakSet<object>): string | null {
  if (!obj || typeof obj !== "object" || depth > 4 || seen.has(obj)) return null;
  seen.add(obj);
  for (const key of ["bio", "aboutMe", "bioText", "about_me"]) {
    if (typeof obj[key] === "string" && obj[key].trim()) return obj[key];
  }
  for (const v of Object.values(obj)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const found = findBioDeep(v, depth + 1, seen);
      if (found) return found;
    }
  }
  return null;
}
/** Bio robusta: bio/description/aboutMe/about e busca recursiva por "bio".
 *  Normaliza \r\n e "\n" literais p/ quebra de verdade (CSS pre-line). */
export function bioOf(user: VrcUser | null | undefined): string {
  if (!user) return "";
  let raw = "";
  for (const v of [user.bio, user.description, user.aboutMe, user.about]) {
    if (typeof v === "string" && v.trim()) { raw = v; break; }
  }
  if (!raw) raw = findBioDeep(user, 0, new WeakSet()) || "";
  return raw.replace(/\r\n?/g, "\n").replace(/\\n/g, "\n").trim();
}

const TAG_ACRONYMS: Record<string, string> = {
  br: "BR", ios: "iOS", pc: "PC", vr: "VR", usa: "USA", uk: "UK", eu: "EU",
  jp: "JP", "3d": "3D", vrchat: "VRChat", quest: "Quest", android: "Android",
};
/**
 * Tag legível, não código: esconde adm_* (exceto adm_ios_spotlight ->
 * "Spotlight iOS"), tira prefixos author_tag_/system_/tag_/author_,
 * "_" vira espaço e title-case preservando siglas (BR, iOS, PC, VR).
 * Retorna null p/ tags que não devem aparecer.
 */
export function prettyTag(tag: string): string | null {
  if (typeof tag !== "string") return null;
  let raw = tag.trim();
  if (!raw) return null;
  const low = raw.toLowerCase();
  if (low === "adm_ios_spotlight") return t("core.lib.tagSpotlightIos");
  if (low.startsWith("adm_") || low.startsWith("admin_")) return null;
  // Idiomas têm seção própria (languagesOf): nunca "Language Por".
  if (low.startsWith("language_") || low.startsWith("language-") || low.startsWith("lang_")) return null;
  let changed = true;
  while (changed) {
    changed = false;
    for (const prefix of ["author_tag_", "system_", "tag_", "author_"]) {
      if (raw.toLowerCase().startsWith(prefix)) { raw = raw.slice(prefix.length); changed = true; }
    }
  }
  const words = raw.split(/[_\-\s]+/).filter(Boolean);
  if (!words.length) return null;
  return words.map((w) => {
    const lw = w.toLowerCase();
    if (TAG_ACRONYMS[lw]) return TAG_ACRONYMS[lw];
    if (/^[A-Z0-9]{2,}$/.test(w)) return w;
    return lw.charAt(0).toUpperCase() + lw.slice(1);
  }).join(" ");
}
/** Tags públicas já legíveis e deduplicadas, p/ exibição (não p/ edição). */
export function prettyTags(item: Record<string, any>): string[] {
  const out: string[] = [];
  for (const t of item?.tags || []) {
    if (typeof t !== "string") continue;
    if (t.startsWith("system_") || t.startsWith("admin_")) continue;
    const pretty = prettyTag(t);
    if (pretty && !out.includes(pretty)) out.push(pretty);
  }
  return out;
}

export interface NormalizedBadge { id: string; name: string; image: string | null; description: string | null; }
/** Mescla listas de badges (user.badges + api.userBadges), deduplicando. */
export function mergeBadges(...lists: (any[] | null | undefined)[]): NormalizedBadge[] {
  const out: NormalizedBadge[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const b of list || []) {
      if (!b || typeof b !== "object") continue;
      const name = b.badgeName || b.name || b.displayName || b.title || t("core.lib.badgeFallback");
      const imageRaw = b.imageUrl || b.badgeImageUrl || b.icon || b.url || b.iconUrl || b.badgeIconUrl || null;
      const image = isHttpUrl(imageRaw) ? imageRaw : null;
      const key = String(b.id || b.badgeId || `${name}|${image || ""}`);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ id: key, name: String(name), image, description: b.description || b.badgeDescription || null });
    }
  }
  return out;
}
export function trustRank(user: VrcUser): { label: string; color: string; key: string } {
  const tags: string[] = user.tags || [];
  if (tags.includes("system_trust_legend")) return { label: t("core.trust.legend"), color: "#ffd700", key: "legend" };
  if (tags.includes("system_trust_veteran")) return { label: t("core.trust.veteran"), color: "#b18cff", key: "veteran" };
  if (tags.includes("system_trust_trusted")) return { label: t("core.trust.trusted"), color: "#ff7b42", key: "trusted" };
  if (tags.includes("system_trust_known")) return { label: t("core.trust.known"), color: "#2ecc71", key: "known" };
  if (tags.includes("system_trust_basic")) return { label: t("core.trust.basic"), color: "#4aa3ff", key: "basic" };
  if (tags.includes("system_troll")) return { label: t("core.trust.troll"), color: "#e74c3c", key: "troll" };
  return { label: t("core.trust.visitor"), color: "#9aa4b2", key: "visitor" };
}
export function isSupporter(user: VrcUser | null | undefined): boolean {
  if (!user) return false;
  const tags: string[] = user.tags || [];
  return !!(tags.includes("system_supporter") || user.isSupporter || user.supporter || user.isVrcPlus || user.vrcPlus);
}
export function isAgeVerified(user: VrcUser | null | undefined): boolean {
  if (!user) return false;
  const tags: string[] = user.tags || [];
  return !!(user.ageVerified || user.isAgeVerified || tags.includes("system_age_verified") || tags.includes("system_verified_age") || tags.includes("age_verified"));
}
export function representedGroup(user: VrcUser): { name: string; icon?: string | null; id?: string } | null {
  const g = user.representedGroup || user.represented_group || user.primaryGroup || user.groupRepresented;
  if (!g) {
    if (user.representedGroupName) return { name: user.representedGroupName, icon: user.representedGroupIcon };
    return null;
  }
  if (typeof g === "string") return { name: g };
  const name = g.name || g.displayName || g.shortCode;
  if (!name) return null;
  return { name, icon: g.iconUrl || g.icon || g.bannerUrl || null, id: g.id || g.groupId };
}
/** Código de idioma (ISO 639-2/1) -> nome nativo, p/ chip só com o nome. */
export const LANGUAGE_NAMES: Record<string, string> = {
  por: "Português", pt: "Português",
  eng: "English", en: "English",
  jpn: "日本語", ja: "日本語",
  spa: "Español", es: "Español",
  fra: "Français", fr: "Français",
  deu: "Deutsch", ger: "Deutsch", de: "Deutsch",
  kor: "한국어", ko: "한국어",
  zho: "中文", chi: "中文", zh: "中文",
  rus: "Русский", ru: "Русский",
  ita: "Italiano", it: "Italiano",
  nld: "Nederlands", dut: "Nederlands", nl: "Nederlands",
  pol: "Polski", pl: "Polski",
  tur: "Türkçe", tr: "Türkçe",
  ara: "العربية", ar: "العربية",
  hin: "हिन्दी", hi: "हिन्दी",
  tha: "ไทย", th: "ไทย",
  vie: "Tiếng Việt", vi: "Tiếng Việt",
  ind: "Bahasa Indonesia", id: "Bahasa Indonesia",
  ukr: "Українська", uk: "Українська",
  swe: "Svenska", sv: "Svenska",
  dan: "Dansk", da: "Dansk",
  nor: "Norsk", no: "Norsk", nob: "Norsk", nno: "Norsk",
  fin: "Suomi", fi: "Suomi",
  ces: "Čeština", cze: "Čeština", cs: "Čeština",
  hun: "Magyar", hu: "Magyar",
  ron: "Română", rum: "Română", ro: "Română",
  ell: "Ελληνικά", gre: "Ελληνικά", el: "Ελληνικά",
  heb: "עברית", he: "עברית",
};
/** "language_por" / "por" / "pt-BR" / "Português" -> só o nome do idioma. */
export function languageLabel(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let code = raw.trim();
  if (!code) return null;
  code = code.replace(/^(language|lang)[_-]/i, "");
  const base = code.split(/[-_]/)[0].toLowerCase();
  if (LANGUAGE_NAMES[base]) return LANGUAGE_NAMES[base];
  if (LANGUAGE_NAMES[code.toLowerCase()]) return LANGUAGE_NAMES[code.toLowerCase()];
  // Já é um nome (ex.: "Português", "English"): mostra como veio.
  if (/[^\x00-\x7F]/.test(code) || code.length > 3 || /\s/.test(code)) return code;
  return code.toUpperCase();
}
/** Idiomas do usuário: languages/language/langs + tags language_*. */
export function languagesOf(user: VrcUser | null | undefined): string[] {
  if (!user) return [];
  const out: string[] = [];
  const push = (v: unknown) => {
    const label = languageLabel(v);
    if (label && !out.includes(label)) out.push(label);
  };
  for (const raw of [user.languages, user.language, user.langs]) {
    if (Array.isArray(raw)) raw.forEach(push);
    else if (typeof raw === "string" && raw.trim()) raw.split(/[,;/]/).forEach(push);
  }
  for (const t of user.tags || []) {
    if (typeof t === "string" && /^(language|lang)[_-]/i.test(t)) push(t);
  }
  return out;
}
export function bioLinksOf(user: VrcUser | null | undefined): string[] {
  if (!user) return [];
  // Bio/links vêm mesclados do backend (GET /profile/{id}); aceita
  // string[], objetos {url|link|href}, string única e campos aninhados
  // em profile — e devolve TODOS os links, sem cortar a lista.
  const sources = [
    user.bioLinks, user.links, user.socialLinks,
    (user as any).profile?.bioLinks, (user as any).profile?.links,
    (user as any).profile?.socialLinks,
  ];
  const out: string[] = [];
  const push = (raw: unknown) => {
    let link = (typeof raw === "string" ? raw : (raw as any)?.url || (raw as any)?.link || (raw as any)?.href || "")
      .toString().trim().replace(/[),.;]+$/, "");
    if (!link) return;
    // Domínio sem esquema (ex.: "discord.gg/abc") vira https://.
    if (!/^https?:\/\//i.test(link) && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(link)) {
      link = `https://${link}`;
    }
    if (/^https?:\/\//i.test(link) && !out.includes(link)) out.push(link);
  };
  for (const raw of sources) {
    if (Array.isArray(raw)) raw.forEach(push);
    else if (typeof raw === "string" && raw.trim()) raw.split(/[\s,;]+/).forEach(push);
  }
  return out;
}
export function statusColor(status?: string): string {
  switch (status) {
    case "join me": return "#2ecc71";
    case "active": return "#4aa3ff";
    case "ask me": return "#f39c12";
    case "busy": return "#e74c3c";
    default: return "#6b7280";
  }
}
export function statusLabel(status?: string): string {
  switch (status) {
    case "join me": return t("core.status.joinMe");
    case "active": return t("core.status.active");
    case "ask me": return t("core.status.askMe");
    case "busy": return t("core.status.busy");
    default: return t("core.status.offline");
  }
}
export function platformLabel(platform?: string): string {
  switch (platform) {
    case "standalonewindows": return "PC";
    case "android": return "Quest";
    case "ios": return "iOS";
    case "web": return "Web";
    default: return platform || "—";
  }
}
export type PresenceKind = "jogando" | "web" | "offline";
export function presenceLabel(kind: PresenceKind): string {
  switch (kind) {
    case "jogando": return t("core.presence.playing");
    case "web": return t("core.presence.web");
    default: return t("core.status.offline");
  }
}
/**
 * Onde a pessoa está, tolerante aos campos que a API mistura:
 * - jogando: location com wrld_/private/traveling, ou state "online";
 * - offline: state/status "offline" (sem instância que contradiga);
 * - web: state "active", platform atual "web", ou location "offline"
 *   com status não-offline;
 * - null: nenhum campo diz nada (quem chama usa o fallback da lista).
 */
export function presenceOf(user: VrcUser | null | undefined): PresenceKind | null {
  if (!user) return null;
  const presence = (user as any).presence && typeof (user as any).presence === "object"
    ? (user as any).presence : {};
  const state = String(user.state || presence.state || user.userState || "").trim().toLowerCase();
  const status = String(user.status || presence.status || "").trim().toLowerCase();
  const location = String(
    user.location || presence.location || user.worldLocation || user.currentLocation || ""
  ).trim().toLowerCase();
  const platform = String(
    user.platform || user.currentPlatform || presence.platform || ""
  ).trim().toLowerCase();
  const inInstance =
    location.includes("wrld_") || location.startsWith("private") ||
    location === "traveling";
  if (inInstance || state === "online") return "jogando";
  if (state === "offline" || status === "offline") return "offline";
  if (state === "active" || platform === "web") return "web";
  if (location === "offline" && status) return "web";
  if (location === "offline" && state) return "web";
  return null;
}
/** Agrupa amigos deduplicando por id; sem sinal de presença, vale a
 *  lista de origem (online -> web, offline -> offline). */
export function groupFriendsByPresence(
  online: VrcUser[], offline: VrcUser[]
): Record<PresenceKind, VrcUser[]> {
  const out: Record<PresenceKind, VrcUser[]> = { jogando: [], web: [], offline: [] };
  const seen = new Set<string>();
  const add = (user: VrcUser, fallback: PresenceKind) => {
    if (!user?.id || seen.has(user.id)) return;
    seen.add(user.id);
    out[presenceOf(user) || fallback].push(user);
  };
  (online || []).forEach((u) => add(u, "web"));
  (offline || []).forEach((u) => add(u, "offline"));
  return out;
}
export function isJoinable(location?: string): boolean {
  return !!location && location.includes("wrld_") && !location.startsWith("private") && location !== "offline";
}
export function locationLabel(user: VrcUser): string {
  const loc: string = user.location || "";
  if (loc.startsWith("private")) return t("core.location.privateInstance");
  if (loc === "traveling") return t("core.location.traveling");
  if (loc.includes("wrld_")) return t("core.location.inWorld");
  const presence = presenceOf(user);
  if (presence === "web") return t("core.presence.web");
  if (presence === "jogando") return t("core.location.inWorld");
  if (!loc || loc === "offline" || presence === "offline") return t("core.status.offline");
  // Nunca mostra código bruto de instância como "localização".
  if (loc.includes("~") || loc.includes(":")) return t("core.location.inWorld");
  return loc;
}
// Datas/números no idioma ativo (i18n). A lib mantém a semântica antiga
// p/ quem importa daqui: número = epoch em segundos; fmtNumber compacto
// (o fmtNumber do i18n é cheio, mudaria "1,2 mil" p/ "1.234").
export function fmtDate(value?: string | number | null): string {
  if (value === undefined || value === null || value === "") return "—";
  const d = typeof value === "number" ? new Date(value * 1000) : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return i18nFmtDate(d);
}
export function fmtDateTime(value?: string | number | null): string {
  if (value === undefined || value === null || value === "") return "—";
  const d = typeof value === "number" ? new Date(value * 1000) : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return i18nFmtDate(d, true);
}
export function fmtNumber(value?: number | null): string {
  if (value === undefined || value === null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat(getLocale(), { notation: "compact", maximumFractionDigits: 1 }).format(value);
}
export function fmtBytes(bytes?: number | null): string {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = bytes, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toLocaleString(getLocale(), { maximumFractionDigits: 1 })} ${units[i]}`;
}
export function versionGreater(a: string, b: string): boolean {
  const parse = (v: string) => { const [core, pre] = v.split("-", 2); return { nums: core.split(".").map((p) => parseInt(p, 10) || 0), pre: !!pre }; };
  const pa = parse(a), pb = parse(b);
  const len = Math.max(pa.nums.length, pb.nums.length);
  for (let i = 0; i < len; i++) { const x = pa.nums[i] || 0, y = pb.nums[i] || 0; if (x !== y) return x > y; }
  return pb.pre && !pa.pre;
}
export function publicTags(item: Record<string, any>): string[] {
  return (item.tags || []).filter((t: string) => typeof t === "string" && !t.startsWith("system_") && !t.startsWith("admin_"));
}
export function releaseLabel(status?: string): string { return status === "public" ? t("core.release.public") : t("core.release.private"); }
export function unityPlatforms(item: Record<string, any>): string[] {
  const out: string[] = [];
  for (const p of item.unityPackages || []) {
    const label = platformLabel(p.platform);
    if (label !== "—" && !out.includes(label)) out.push(label);
  }
  for (const raw of [item.platforms, item.supportedPlatforms]) {
    if (Array.isArray(raw)) for (const r of raw) {
      const label = platformLabel(String(r));
      if (label !== "—" && !out.includes(label)) out.push(label);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tema do usuário (perfil estilo site do VRChat)
// ---------------------------------------------------------------------------
const NAMED_THEMES: Record<string, { accent: string; bg: string }> = {
  dark: { accent: "#7c3aed", bg: "#14101f" }, light: { accent: "#2563eb", bg: "#eef2ff" },
  midnight: { accent: "#6366f1", bg: "#0b1026" }, purple: { accent: "#9333ea", bg: "#1e1033" },
  violet: { accent: "#8b5cf6", bg: "#1c1430" }, pink: { accent: "#ec4899", bg: "#2a0f1e" },
  rose: { accent: "#f43f5e", bg: "#2a0f16" }, red: { accent: "#ef4444", bg: "#260f10" },
  orange: { accent: "#f97316", bg: "#261407" }, gold: { accent: "#eab308", bg: "#26200a" },
  green: { accent: "#22c55e", bg: "#0c2114" }, teal: { accent: "#14b8a6", bg: "#08211d" },
  cyan: { accent: "#06b6d4", bg: "#08222a" }, blue: { accent: "#3b82f6", bg: "#0b1a33" },
  sakura: { accent: "#f9a8d4", bg: "#2b1522" }, ocean: { accent: "#0ea5e9", bg: "#082633" },
  sunset: { accent: "#fb7185", bg: "#2a1420" }, forest: { accent: "#4ade80", bg: "#0d2013" },
};
function asColor(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return s;
  if (/^(rgb|rgba|hsl|hsla)\([\d\s.,%/]+\)$/i.test(s)) return s;
  if (/^[0-9a-f]{6}$/i.test(s)) return `#${s}`;
  return null;
}
function luminance(color: string | null): number | null {
  if (!color) return null;
  const m = color.match(/^#([0-9a-f]{6})$/i) || color.match(/^#([0-9a-f]{3})$/i);
  if (!m) return null;
  let hex = m[1];
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function dig(obj: any, keys: string[], depth = 0): any {
  if (!obj || typeof obj !== "object" || depth > 3) return undefined;
  for (const k of keys) if (obj[k] !== undefined && obj[k] !== null && obj[k] !== "") return obj[k];
  for (const v of Object.values(obj)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const found = dig(v, keys, depth + 1);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}
export interface UserTheme { banner: string | null; icon: string | null; accent: string; hasTheme: boolean; style: CSSProperties; }

/**
 * Extrai tolerantemente o tema do usuário: profileTheme/theme/profile_theme
 * (objeto, string-cor ou nome), cores aninhadas background/primary/accent/
 * text/banner, banner em profileBanner/bannerUrl/banner/profileBannerUrl,
 * ícone em userIcon/profilePicOverride/currentAvatarThumbnailImageUrl.
 * Sem dados: gradiente da cor do trust rank via color-mix sobre as
 * superfícies do tema claro/escuro atual (funciona nos dois modos).
 */
export function extractUserTheme(user: VrcUser): UserTheme {
  const rawTheme = user.profileTheme ?? user.theme ?? user.profile_theme ?? user.profile?.theme ?? user.userTheme ?? user.profileStyle ?? user.themeName ?? user.profileThemeName ?? null;
  const themeObj = rawTheme && typeof rawTheme === "object" ? rawTheme : null;
  const themeStr = typeof rawTheme === "string" ? rawTheme
    : rawTheme && typeof rawTheme === "object"
      ? (typeof (rawTheme as any).name === "string" ? (rawTheme as any).name
        : typeof (rawTheme as any).theme === "string" ? (rawTheme as any).theme : null)
      : null;
  const named = themeStr ? NAMED_THEMES[themeStr.toLowerCase()] : undefined;
  // Campos reais do tema do VRChat (themeButtonColor /
  // backgroundGradientTop / backgroundGradientBottom), no usuário ou
  // aninhados no objeto de tema. São secundários: quem chama pode
  // sobrepor a cor extraída da foto do perfil (ProfilePage).
  const themeButtonColor =
    asColor(dig(themeObj, ["themeButtonColor", "buttonColor"])) ||
    asColor(dig(user, ["themeButtonColor", "buttonColor"]));
  const gradientTop =
    asColor(dig(themeObj, ["backgroundGradientTop", "gradientTop"])) ||
    asColor(dig(user, ["backgroundGradientTop", "gradientTop"]));
  const gradientBottom =
    asColor(dig(themeObj, ["backgroundGradientBottom", "gradientBottom"])) ||
    asColor(dig(user, ["backgroundGradientBottom", "gradientBottom"]));
  const accent =
    asColor(dig(themeObj, ["accent", "primary", "accentColor", "primaryColor", "color"])) ||
    asColor(dig(user, ["profileAccent", "accentColor"])) ||
    themeButtonColor || gradientTop ||
    asColor(themeStr) || named?.accent || trustRank(user).color;
  const bg = asColor(dig(themeObj, ["background", "backgroundColor", "bg", "surface", "card"])) || gradientBottom || named?.bg || null;
  const bannerColor = asColor(dig(themeObj, ["banner", "bannerColor", "header", "headerColor"])) || gradientTop;
  const textColor = asColor(dig(themeObj, ["text", "textColor", "foreground"]));
  const bannerRaw =
    user.profileBanner || user.bannerUrl || user.userBanner || user.coverImage ||
    user.banner || user.profileBannerUrl || user.profile?.bannerUrl || user.profile?.banner ||
    user.profile?.coverImage ||
    dig(themeObj, ["bannerUrl", "bannerImage", "bannerImageUrl", "profileBanner", "coverImage", "image", "imageUrl"]);
  const banner = typeof bannerRaw === "string" && /^https?:\/\//i.test(bannerRaw) ? bannerRaw : null;
  const bgLum = luminance(bg || bannerColor);
  const derivedText = textColor || (bgLum !== null ? (bgLum > 0.55 ? "#171a21" : "#f4f6fb") : null);
  const style = {
    "--profile-accent": accent,
    "--profile-accent-2": bannerColor || accent,
    "--profile-gradient-top": gradientTop || bannerColor || accent,
    "--profile-gradient-bottom": gradientBottom || bg || accent,
    ...(themeButtonColor ? { "--profile-button": themeButtonColor } : {}),
    ...(bg
      ? {
          "--profile-bg": bg,
          "--profile-card": `color-mix(in srgb, ${bg} 72%, var(--surface))`,
          "--profile-border": `color-mix(in srgb, ${accent} 38%, var(--border))`,
        }
      : {
          "--profile-bg": `color-mix(in srgb, ${accent} 16%, var(--bg-soft))`,
          "--profile-card": `color-mix(in srgb, ${accent} 9%, var(--surface))`,
          "--profile-border": `color-mix(in srgb, ${accent} 42%, var(--border))`,
        }),
    ...(derivedText && bg ? { "--profile-text": derivedText } : {}),
  } as CSSProperties;
  return { banner, icon: personIcon(user), accent, hasTheme: !!(themeObj || named || asColor(themeStr) || banner || themeButtonColor || gradientTop || gradientBottom), style };
}

// ---------------------------------------------------------------------------
// Localização / mundo atual (cache global, sem refetch)
// ---------------------------------------------------------------------------
export interface ParsedLocation {
  worldId: string | null; instanceId: string | null;
  /** Só o número da instância (ex.: "63339"), sem o código bruto. */
  instanceNumber: string | null;
  type: string | null; region: string | null;
  /** Grupo dono (grp_...) em instância de grupo. */
  groupId: string | null;
  raw: string;
}
export function parseLocation(location?: string | null): ParsedLocation {
  const raw = location || "";
  const m = raw.match(/(wrld_[0-9a-f-]{8,})/i);
  const worldId = m ? m[1] : null;
  const after = worldId ? raw.slice(raw.indexOf(worldId) + worldId.length).replace(/^:/, "") : "";
  const instanceId = after ? after.split("~")[0] || null : null;
  const numberM = instanceId ? instanceId.match(/^\d+/) : null;
  let type: string | null = null;
  if (/^private/.test(raw)) type = "private";
  else if (/~group\(/.test(raw) || /~groupAccessType/.test(raw)) type = "group";
  else if (/~hidden\(/.test(raw)) type = "friends+";
  else if (/~friends\(/.test(raw)) type = "friends";
  else if (/~private\(/.test(raw)) type = "invite";
  else if (worldId) type = "public";
  const regionM = raw.match(/~region\(([^)]+)\)/);
  const groupM = raw.match(/~group\((grp_[^)]+)\)/);
  return {
    worldId, instanceId,
    instanceNumber: numberM ? numberM[0] : null,
    type, region: regionM ? regionM[1] : null,
    groupId: groupM ? groupM[1] : null,
    raw,
  };
}
/** Número da instância a partir de id/location crus (só dígitos iniciais). */
export function instanceNumberOf(value?: string | null): string | null {
  if (!value) return null;
  const parsed = parseLocation(value);
  if (parsed.instanceNumber) return parsed.instanceNumber;
  const m = String(value).trim().match(/^\d+/);
  return m ? m[0] : null;
}
/**
 * Nome de exibição limpo de uma instância (objeto da lista ou detalhe):
 * displayName/instanceName/name, rejeitando código bruto
 * (`63339~group(...)~...`), location, id puro e só-número.
 */
export function cleanInstanceName(
  inst: Record<string, any> | null | undefined
): string | null {
  if (!inst) return null;
  const rawId = typeof inst.instanceId === "string" ? inst.instanceId : "";
  for (const v of [inst.displayName, inst.display_name, inst.instanceName, inst.name, inst.shortName]) {
    if (typeof v !== "string") continue;
    const name = v.trim();
    if (!name || name.includes("~") || name.startsWith("wrld_") ||
        name === rawId || name === "private" || name === "offline" ||
        /^\d+$/.test(name)) continue;
    return name;
  }
  // Nome do grupo aninhado no próprio objeto, quando vier.
  const groupName = inst.group?.name || inst.group?.displayName;
  if (typeof groupName === "string" && groupName.trim() && !groupName.includes("~")) {
    return groupName.trim();
  }
  return null;
}
/** grp_... dono da instância, de qualquer campo conhecido/location. */
export function groupIdOfInstance(
  inst: Record<string, any> | null | undefined
): string | null {
  if (!inst) return null;
  for (const v of [inst.groupId, inst.group_id, inst.group?.id, inst.ownerId, inst.creatorId]) {
    if (typeof v === "string" && v.startsWith("grp_")) return v;
  }
  return parseLocation(inst.location || inst.instanceId || "").groupId;
}
export function instanceTypeLabel(type?: string | null): string {
  switch ((type || "").toLowerCase()) {
    case "public": return t("core.instanceType.public");
    case "friends+": case "hidden": return t("core.instanceType.friendsPlus");
    case "friends": return t("core.nav.friends");
    case "invite": case "invite+": return t("core.instanceType.invite");
    case "group": case "grouppublic": return t("core.instanceType.group");
    case "group+": case "groupplus": return t("core.instanceType.groupPlus");
    case "private": return t("core.instanceType.private");
    default: return type || t("core.instanceType.fallback");
  }
}
export function regionLabel(region?: string | null): string | null {
  if (!region) return null;
  const map: Record<string, string> = { us: t("core.region.us"), use: t("core.region.use"), usw: t("core.region.usw"), eu: t("core.region.eu"), jp: t("core.region.jp"), au: t("core.region.au") };
  return map[region.toLowerCase()] || region.toUpperCase();
}

const worldCache = new Map<string, Promise<VrcWorld | null>>();
const instanceCache = new Map<string, Promise<Record<string, any> | null>>();
/** Cache de módulo: nome do grupo por id (dedupe entre telas/linhas). */
const groupNameCache = new Map<string, Promise<string | null>>();
export function fetchGroupNameCached(groupId: string): Promise<string | null> {
  let p = groupNameCache.get(groupId);
  if (!p) {
    p = extApi.groupDetails(groupId)
      .then((g) => {
        const name = g?.name || g?.displayName || g?.shortCode;
        return typeof name === "string" && name.trim() ? name.trim() : null;
      })
      .catch(() => null);
    groupNameCache.set(groupId, p);
    p.then((name) => { if (!name) groupNameCache.delete(groupId); });
  }
  return p;
}
/** Nome do grupo (grp_...) com cache; null enquanto carrega/sem acesso. */
export function useGroupName(groupId?: string | null): string | null {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setName(null);
    if (!groupId || !groupId.startsWith("grp_")) return;
    fetchGroupNameCached(groupId).then((n) => { if (alive) setName(n); });
    return () => { alive = false; };
  }, [groupId]);
  return name;
}
export function fetchWorldCached(worldId: string): Promise<VrcWorld | null> {
  let p = worldCache.get(worldId);
  if (!p) {
    p = api.worldDetails(worldId).catch(() => null);
    worldCache.set(worldId, p);
    p.then((w) => { if (!w) worldCache.delete(worldId); });
  }
  return p;
}
export function fetchInstanceCached(location: string): Promise<Record<string, any> | null> {
  let p = instanceCache.get(location);
  if (!p) {
    p = api.instanceDetails(location).catch(() => null);
    instanceCache.set(location, p);
    p.then((d) => { if (!d) instanceCache.delete(location); });
  }
  return p;
}
export interface WorldInfo {
  parsed: ParsedLocation; world: VrcWorld | null;
  instance: Record<string, any> | null; loading: boolean; name: string | null;
  /** displayName/name limpo da instância, nome do grupo, ou "#número". */
  instanceName: string | null;
  groupId: string | null;
  groupName: string | null;
}
/** Nome (e opcionalmente instância) da localização; cache de módulo dedupe. */
export function useWorldInfo(location?: string | null, opts: { instance?: boolean } = {}): WorldInfo {
  const parsed = parseLocation(location);
  const [world, setWorld] = useState<VrcWorld | null>(null);
  const [instance, setInstance] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(false);
  const worldId = parsed.worldId;
  const wantInstance = !!opts.instance;
  useEffect(() => {
    let alive = true;
    setWorld(null); setInstance(null);
    if (!worldId) { setLoading(false); return; }
    setLoading(true);
    fetchWorldCached(worldId).then((w) => { if (alive) { setWorld(w); setLoading(false); } });
    if (wantInstance && location) fetchInstanceCached(location).then((d) => { if (alive) setInstance(d); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId, location, wantInstance]);
  const groupId = parsed.groupId || groupIdOfInstance(instance);
  const groupName = useGroupName(wantInstance ? groupId : null);
  const instanceName =
    cleanInstanceName(instance) ||
    groupName ||
    (parsed.instanceNumber ? `#${parsed.instanceNumber}` : null);
  return {
    parsed, world, instance, loading,
    name: world?.name || instance?.world?.name || null,
    instanceName, groupId, groupName,
  };
}

export function LocationLine({ user, className, showInstanceType }: { user: VrcUser; className?: string; showInstanceType?: boolean }) {
  const info = useWorldInfo(user.location);
  const text = info.name || (info.loading && info.parsed.worldId ? t("core.location.loadingWorld") : locationLabel(user));
  return (
    <span className={`location-line-inline ${className || ""}`} title={text}>
      <MapPin size={13} />
      <span className="location-name">{text}</span>
      {showInstanceType && info.name && info.parsed.type && (
        <span className="badge-soft mini">{instanceTypeLabel(info.parsed.type)}</span>
      )}
      {info.loading && info.parsed.worldId && <Loader2 size={12} className="spin" />}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Favoritos: agrupamento tolerante por coleção/grupo
// ---------------------------------------------------------------------------
export interface FavSection<T> { id: string; label: string; items: T[]; }
function prettifyGroupName(name: string): string {
  const m = name.match(/^group_(\d+)$/i);
  if (m) return t("core.lib.groupNumber", { count: parseInt(m[1], 10) + 1 });
  return name.replace(/[_-]+/g, " ").trim() || name;
}
/**
 * Agrupa favoritos pelas coleções de api.favoriteGroups(kind): grupo por
 * name/displayName/title/type; item entra se tag/favoriteGroup/groupName/
 * collection casa com name/displayName/id do grupo. Se `groups` vier como
 * entradas de favorito (favoriteId+tags), enriquece os itens com essas tags.
 * Sem casamento: uma única seção.
 */
export function groupFavorites<T extends Record<string, any>>(
  items: T[], groups: Record<string, any>[] | null | undefined, fallbackLabel = t("core.lib.allFavorites")
): FavSection<T>[] {
  const tagsById = new Map<string, string[]>();
  const collections: { id: string; label: string; keys: string[] }[] = [];
  for (const g of groups || []) {
    if (g.favoriteId && Array.isArray(g.tags)) { tagsById.set(g.favoriteId, g.tags); continue; }
    const name = g.name || g.displayName || g.title || g.type;
    if (!name) continue;
    collections.push({
      id: String(g.id || name),
      label: g.displayName || prettifyGroupName(String(name)),
      keys: [g.name, g.displayName, g.title, g.id].filter(Boolean).map(String),
    });
  }
  if (collections.length === 0) return items.length ? [{ id: "__all", label: fallbackLabel, items }] : [];
  const sections = new Map<string, FavSection<T>>();
  for (const c of collections) sections.set(c.id, { id: c.id, label: c.label, items: [] });
  const unmatched: T[] = [];
  for (const item of items) {
    const tags: string[] = [
      ...((item.tags as string[]) || []), ...(tagsById.get(item.id) || []),
      item.favoriteGroup, item.groupName, item.collection, item.favoriteGroupName,
    ].filter(Boolean).map(String);
    const hit = collections.find((c) => c.keys.some((k) => tags.includes(k)));
    if (hit) sections.get(hit.id)!.items.push(item); else unmatched.push(item);
  }
  const out = [...sections.values()].filter((s) => s.items.length > 0);
  if (out.length === 0) return items.length ? [{ id: "__all", label: fallbackLabel, items }] : [];
  if (unmatched.length) out.push({ id: "__sem-grupo", label: t("core.lib.noGroup"), items: unmatched });
  return out;
}

// ---------------------------------------------------------------------------
// Componentes compartilhados
// ---------------------------------------------------------------------------
/**
 * Imagem com cadeia de fallback: tenta cada URL candidata (só http/https),
 * onError avança p/ a próxima e, no fim, mostra placeholder com a inicial
 * (ou ícone) — nunca fica em branco nem some ao trocar de fonte.
 */
export function SmartImg({ sources, alt, className, fallbackLabel, title }: {
  sources: (string | null | undefined)[];
  alt: string;
  className?: string;
  /** Texto do placeholder; "" = só o gradiente. Padrão: inicial do alt. */
  fallbackLabel?: string;
  title?: string;
}) {
  const candidates = [...new Set(sources.filter(isHttpUrl).map((u) => u.trim()))];
  const key = candidates.join("|");
  const [idx, setIdx] = useState(0);
  useEffect(() => { setIdx(0); }, [key]);
  if (idx >= candidates.length) {
    const label = fallbackLabel !== undefined ? fallbackLabel : (alt || "?").slice(0, 1).toUpperCase();
    return (
      <div className={`img-fallback ${className || ""}`} role="img" aria-label={alt} title={title || alt}>
        {label || <ImageOff size={22} aria-hidden="true" />}
      </div>
    );
  }
  return (
    <img className={className} src={candidates[idx]} alt={alt} title={title} loading="lazy"
      onError={() => setIdx((i) => i + 1)} />
  );
}

export function PersonAvatar({ user, size = 44, showStatus = true }: { user: VrcUser; size?: number; showStatus?: boolean }) {
  const rank = trustRank(user);
  const name = user.displayName || user.username || "?";
  const dot = Math.max(10, Math.round(size * 0.28));
  const supporter = isSupporter(user);
  return (
    <span className="person-avatar"
      style={{ width: size, height: size, borderColor: rank.color }}
      title={`${name} · ${rank.label}${supporter ? " · VRC+" : ""}`}>
      <SmartImg sources={personCandidates(user)} alt={name} className="person-avatar-img"
        fallbackLabel={name.slice(0, 1).toUpperCase()} />
      {showStatus && (user.status !== undefined || presenceOf(user)) && (
        <span className="person-status" style={{ width: dot, height: dot, background: user.status ? statusColor(user.status) : presenceOf(user) === "jogando" ? "#2ecc71" : presenceOf(user) === "web" ? "#4aa3ff" : "#6b7280" }} title={user.status ? statusLabel(user.status) : presenceLabel(presenceOf(user) || "offline")} />
      )}
    </span>
  );
}
export function RankBadge({ user }: { user: VrcUser }) {
  const rank = trustRank(user);
  return (
    <span className="rank" style={{ color: rank.color, borderColor: rank.color, background: `color-mix(in srgb, ${rank.color} 14%, transparent)` }}>
      {rank.label}
    </span>
  );
}
export function VrcPlusChip({ user, compact }: { user: VrcUser; compact?: boolean }) {
  if (!isSupporter(user)) return null;
  return (
    <span className={`chip-vrcplus chip-vrcplus-img${compact ? " compact" : ""}`} title="VRC+">
      <img src={vrcPlusImg} alt="VRC+" className="vrc-plus-img" />
    </span>
  );
}
export function VerifiedChip({ user }: { user: VrcUser }) {
  if (!isAgeVerified(user)) return null;
  return <span className="chip-verified" title={t("core.lib.ageVerified")}><BadgeCheck size={12} /> 18+</span>;
}
export function UserChips({ user, rank = true, group = false }: { user: VrcUser; rank?: boolean; group?: boolean }) {
  const rep = group ? representedGroup(user) : null;
  return (
    <span className="user-chips">
      <VrcPlusChip user={user} />
      <VerifiedChip user={user} />
      {rank && <RankBadge user={user} />}
      {rep && (
        <span className="chip-group" title={t("core.lib.represents", { name: rep.name })}>
          {rep.icon ? <SmartImg sources={[rep.icon]} alt="" className="chip-group-img" fallbackLabel="" /> : null}{rep.name}
        </span>
      )}
    </span>
  );
}
export function StatusPill({ user }: { user: VrcUser }) {
  const presence = presenceOf(user);
  const label = user.status
    ? statusLabel(user.status)
    : presence
      ? presenceLabel(presence)
      : statusLabel(user.status);
  const color = user.status
    ? statusColor(user.status)
    : presence === "jogando"
      ? "#2ecc71"
      : presence === "web"
        ? "#4aa3ff"
        : statusColor(user.status);
  return (
    <span className="status-pill">
      <span className="dot" style={{ background: color }} />
      {label}
      {user.statusDescription && <span className="muted">— {user.statusDescription}</span>}
    </span>
  );
}
/** Selo curto de presença: Jogando agora / Online na web / Offline. */
export function PresenceBadge({ user, fallback }: { user: VrcUser; fallback?: PresenceKind }) {
  const kind = presenceOf(user) || fallback;
  if (!kind) return null;
  return (
    <span className={`badge-soft mini presence-badge presence-${kind}`} title={presenceLabel(kind)}>
      {kind === "jogando" ? <Gamepad2 size={11} /> : kind === "web" ? <Globe size={11} /> : <span className="dot" style={{ background: "#6b7280" }} />}
      {presenceLabel(kind)}
    </span>
  );
}
export function PlatformIcons({ platforms }: { platforms: string[] }) {
  if (!platforms.length) return null;
  return (
    <span className="platform-icons">
      {platforms.map((p) => (
        <span key={p} className="badge-soft mini" title={p}>
          {p === "PC" ? <Monitor size={12} /> : p === "Quest" ? <Glasses size={12} /> : <Smartphone size={12} />}
          {p}
        </span>
      ))}
    </span>
  );
}
export function PlatformBadge({ platform }: { platform?: string }) {
  const label = platformLabel(platform);
  if (label === "—") return null;
  return <PlatformIcons platforms={[label]} />;
}
export function AuthorLink({ authorId, authorName, author, size = 26 }: { authorId?: string; authorName?: string; author?: VrcUser | null; size?: number }) {
  const { openProfile, findPerson } = useApp();
  const person = mergeUser(
    mergeUser({ id: authorId, displayName: authorName }, authorId ? findPerson(authorId) : undefined),
    author || undefined
  );
  const name = authorName || person.displayName || t("core.lib.unknownAuthor");
  if (!authorId) return <span className="author-link static"><span>{name}</span><VrcPlusChip user={person} compact /></span>;
  return (
    <button type="button" className="author-link"
      onClick={(e) => { e.stopPropagation(); openProfile(authorId); }}
      title={t("core.common.viewProfile", { name })}>
      <PersonAvatar user={person} size={size} showStatus={false} />
      <span>{name}</span>
      <VrcPlusChip user={person} compact />
    </button>
  );
}
export function VrcImage({ item, className, src }: { item?: Record<string, any>; className?: string; src?: string | null }) {
  const name = item?.displayName || item?.name || "?";
  const sources = [src, ...imageCandidates(item)];
  return <SmartImg sources={sources} alt={name} className={className} />;
}
export function SkeletonGrid({ count = 8 }: { count?: number }) {
  return <div className="grid" aria-busy="true">{Array.from({ length: count }).map((_, i) => <div key={i} className="card skeleton" />)}</div>;
}
export function SkeletonRows({ count = 5 }: { count?: number }) {
  return <div className="list" aria-busy="true">{Array.from({ length: count }).map((_, i) => <div key={i} className="row skeleton skeleton-row" />)}</div>;
}
export function Empty({ title, hint, icon }: { title: string; hint?: string; icon?: React.ReactNode }) {
  return <div className="empty">{icon || <Sparkles size={28} />}<strong>{title}</strong>{hint && <span>{hint}</span>}</div>;
}
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal${wide ? " wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t("core.common.close")}><X size={18} /></button>
        </header>
        {children}
      </div>
    </div>
  );
}
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: React.ReactNode }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((tab) => (
        <button key={tab.id} type="button" role="tab" aria-selected={value === tab.id}
          className={value === tab.id ? "active" : ""} onClick={() => onChange(tab.id)}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}
export function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
      className={`toggle${checked ? " on" : ""}`}
      onClick={(e) => { e.stopPropagation(); onChange(!checked); }}>
      <span />
    </button>
  );
}

// ---------------------------------------------------------------------------
// Vínculo avatar <-> projeto ALCOM (settings.avatarLinks)
// ---------------------------------------------------------------------------
export function projectBaseName(path: string): string {
  const parts = path.replace(/[\\/]+$/, "").split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] || path;
}
export function AvatarLinkedBadge({ avatarId }: { avatarId: string }) {
  const app = useApp();
  const links = linksForAvatar(app.settings, avatarId);
  if (!links.length) return null;
  return (
    <span className="badge-soft accent" title={links.map((l) => `${projectBaseName(l.projectPath)} (${platformDisplay(l.platform)})`).join(", ")}>
      <Link2 size={11} /> {links.length > 1 ? t("core.lib.alcomProjectCount", { count: links.length }) : t("core.palette.hintProject")}
    </span>
  );
}

const LINK_PLATFORMS = ["PC", "Android", "iOS", "Outro"] as const;
/** "Outro" é valor salvo nas settings; só a exibição traduz. */
function platformDisplay(platform: string): string {
  return platform === "Outro" ? t("core.common.other") : platform;
}

export function AvatarAlcomLinks({ avatar }: { avatar: VrcAvatar }) {
  const app = useApp();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<string>("PC");
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const links = linksForAvatar(app.settings, avatar.id);

  const persist = async (nextLinks: AvatarLink[]) => {
    const base = app.settings || (await api.getSettings());
    const map = { ...avatarLinksOf(base) };
    if (nextLinks.length) map[avatar.id] = nextLinks; else delete map[avatar.id];
    await app.saveSettings(withAvatarLinks(base, map));
  };

  const openPicker = async () => {
    setPickerOpen(true);
    setSelected(null);
    setQuery("");
    setLoadingProjects(true);
    try {
      setProjects((await api.alcomProjects()) || []);
    } catch (err) {
      setProjects(app.projects || []);
      app.toast("erro", errMsg(err));
    } finally {
      setLoadingProjects(false);
    }
  };

  const addLink = async () => {
    if (!selected) return;
    if (links.some((l) => l.projectPath === selected && l.platform === platform)) {
      app.toast("erro", t("core.lib.alreadyLinkedError"));
      return;
    }
    setBusy("add");
    try {
      await persist([...links, {
        projectPath: selected,
        platform,
        avatarName: avatar.name || null,
        avatarImage: imageOf(avatar),
      }]);
      app.toast("ok", t("core.lib.linkedToast"));
      setPickerOpen(false);
    } catch (err) {
      app.toast("erro", errMsg(err));
    } finally {
      setBusy(null);
    }
  };

  const removeLink = async (link: AvatarLink) => {
    const yes = await app.confirm({
      title: t("core.lib.removeLink"),
      message: t("core.lib.removeLinkMessage", { name: projectBaseName(link.projectPath), platform: platformDisplay(link.platform) }),
      confirmLabel: t("core.lib.removeLink"),
      danger: true,
    });
    if (!yes) return;
    setBusy(`remove:${link.projectPath}|${link.platform}`);
    try {
      await persist(links.filter((l) => !(l.projectPath === link.projectPath && l.platform === link.platform)));
      app.toast("ok", t("core.lib.linkRemoved"));
    } catch (err) {
      app.toast("erro", errMsg(err));
    } finally {
      setBusy(null);
    }
  };

  const openUnity = async (path: string) => {
    setBusy(`unity:${path}`);
    try {
      await api.alcomOpenUnity(path);
      app.toast("ok", t("core.lib.openingUnity"));
    } catch (err) {
      app.toast("erro", errMsg(err));
    } finally {
      setBusy(null);
    }
  };

  const shownProjects = (projects || []).filter((p) =>
    !query.trim() || `${p.name} ${p.path}`.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <section className="card alcom-links">
      <div className="alcom-links-head">
        <h3><Boxes size={16} /> {t("core.lib.linkedProjects")}</h3>
        <button type="button" className="btn small" onClick={openPicker}>
          <Plus size={14} /> {t("core.lib.associateProject")}
        </button>
      </div>
      {links.length === 0 ? (
        <p className="muted small-text" style={{ margin: 0 }}>
          {t("core.lib.noLinkedProjects")}
        </p>
      ) : (
        <div className="list">
          {links.map((link) => (
            <div key={`${link.projectPath}|${link.platform}`} className="row alcom-link-row">
              <Boxes size={18} />
              <div className="row-text">
                <strong>
                  {projectBaseName(link.projectPath)}
                  <span className="badge-soft mini accent">{platformDisplay(link.platform)}</span>
                </strong>
                <span className="muted mono">{link.projectPath}</span>
              </div>
              <span className="alcom-link-actions">
                <button type="button" className="btn small" onClick={() => openAlcomProject(app, link.projectPath)}>
                  <Pencil size={14} /> {t("core.lib.editInAlcom")}
                </button>
                <button type="button" className="btn small" disabled={busy === `unity:${link.projectPath}`}
                  onClick={() => openUnity(link.projectPath)}>
                  {busy === `unity:${link.projectPath}` ? <Loader2 className="spin" size={14} /> : <Play size={14} />}
                  {t("core.lib.openInUnity")}
                </button>
                <button type="button" className="btn small ghost danger-text"
                  disabled={busy === `remove:${link.projectPath}|${link.platform}`}
                  title={t("core.lib.removeLink")} onClick={() => removeLink(link)}>
                  <Trash2 size={14} /> {t("core.lib.removeLink")}
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      {pickerOpen && (
        <Modal title={t("core.lib.associateProject")} onClose={() => setPickerOpen(false)} wide>
          <div className="toolbar" style={{ marginBottom: 12 }}>
            <label className="search grow">
              <Search size={16} />
              <input placeholder={t("core.lib.filterProjects")} value={query} autoFocus
                onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label className="field inline-field" style={{ margin: 0 }}>
              {t("core.lib.platform")}
              <select value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label={t("core.lib.platformAria")}>
                {LINK_PLATFORMS.map((p) => <option key={p} value={p}>{platformDisplay(p)}</option>)}
              </select>
            </label>
          </div>
          {loadingProjects ? (
            <div className="boot inline"><Loader2 className="spin" size={22} /> {t("core.lib.loadingProjects")}</div>
          ) : shownProjects.length === 0 ? (
            <Empty title={t("core.lib.noProjects")}
              hint={t("core.lib.noProjectsHint")} />
          ) : (
            <div className="list alcom-picker-list">
              {shownProjects.map((p) => {
                const already = links.some((l) => l.projectPath === p.path && l.platform === platform);
                return (
                  <button key={p.path} type="button" disabled={already}
                    className={`row clickable${selected === p.path ? " active" : ""}`}
                    onClick={() => setSelected(p.path)}>
                    <Boxes size={18} />
                    <span className="row-text">
                      <strong>{p.name}</strong>
                      <span className="muted mono">{p.path}</span>
                    </span>
                    {already
                      ? <span className="badge-soft mini">{t("core.lib.alreadyLinked", { platform: platformDisplay(platform) })}</span>
                      : p.unityVersion && <span className="badge-soft mini">{t("core.lib.unityVersion", { version: p.unityVersion })}</span>}
                  </button>
                );
              })}
            </div>
          )}
          <div className="modal-actions">
            <button type="button" className="btn primary" disabled={!selected || busy === "add"} onClick={addLink}>
              {busy === "add" ? <Loader2 className="spin" size={16} /> : <Link2 size={16} />}
              {selected ? t("core.lib.linkNamed", { name: projectBaseName(selected), platform: platformDisplay(platform) }) : t("core.lib.link")}
            </button>
            <button type="button" className="btn ghost" onClick={() => setPickerOpen(false)}>{t("core.common.cancel")}</button>
          </div>
        </Modal>
      )}
    </section>
  );
}
