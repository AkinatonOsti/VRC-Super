import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  Boxes,
  Check,
  CircleAlert,
  CircleCheck,
  EyeOff,
  Gamepad2,
  Glasses,
  Globe,
  Heart,
  Home,
  Loader2,
  LogOut,
  Moon,
  Newspaper,
  PanelLeft,
  PanelLeftClose,
  Pencil,
  Play,
  Search,
  Settings as SettingsIcon,
  Shirt,
  Sun,
  User,
  Users,
  X,
} from "lucide-react";
import {
  api,
  isTauri,
  FavoriteKind,
  ProjectSummary,
  Settings,
  VrcAvatar,
  VrcNotification,
  VrcUser,
  VrcWorld,
} from "./api";
import {
  AppContext,
  AppContextValue,
  ConfirmOptions,
  Modal,
  PersonAvatar,
  PromptOptions,
  ResolvedTheme,
  Route,
  ThemeMode,
  VrcPlusChip,
  applyTheme,
  bioOf,
  mergeUser,
  errMsg,
  fmtDateTime,
  settingsTheme,
  statusColor,
  statusLabel,
  systemTheme,
  withSettingsDefaults,
  withTheme,
} from "./lib";
import appIcon from "./assets/app-icon.png";
import { resolveLanguage, setLocale, t, type LanguageCode } from "./i18n";
import Dashboard from "./pages/Dashboard";
import { UpdateModal, checkForUpdate, UPDATE_CHECK_INTERVAL_MS, type Update } from "./updater";
import ProfilePage from "./pages/ProfilePage";
import FriendsPage from "./pages/FriendsPage";
import AvatarsPage from "./pages/AvatarsPage";
import WorldsPage from "./pages/WorldsPage";
import AlcomPage from "./pages/AlcomPage";
import SettingsPage, { type SettingsTabId } from "./pages/SettingsPage";
import NewsPage from "./pages/NewsPage";
import FavoritesPage from "./pages/FavoritesPage";
import RvPage from "./pages/RvPage";

interface Toast {
  id: number;
  kind: "ok" | "erro";
  text: string;
}

const DEFAULT_SETTINGS = {
  contact: "",
  scanFolders: [],
  unityPath: null,
  accent: "#7c3aed",
  repositories: [],
  disabledRepositories: [],
  projectUnity: {},
  theme: "system",
  userNotes: {},
  avatarLinks: {},
  favoriteProjects: [],
  manualUnityEditors: [],
  defaultUnity: null,
  sidebarCollapsed: false,
  removedRepositories: [],
  pinnedWorlds: [],
  dashboardBlocks: [],
  lastVrDevice: null,
  language: "system",
  autoUpdateCheck: true,
  keepLoginSaved: true,
} as Settings;

function normalizeSettings(s: Partial<Settings> | null | undefined): Settings {
  const merged = withSettingsDefaults({ ...DEFAULT_SETTINGS, ...(s || {}) } as Settings);
  return withTheme(merged, settingsTheme(merged));
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<VrcUser | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  const [languageSetting, setLanguageSetting] = useState<string>("system");
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const code = resolveLanguage("system");
    setLocale(code);
    return code;
  });
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() => systemTheme());
  const [route, setRoute] = useState<Route>({ page: "inicio" });
  const [history, setHistory] = useState<Route[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [friendsOnline, setFriendsOnline] = useState<VrcUser[]>([]);
  const [friendsOffline, setFriendsOffline] = useState<VrcUser[]>([]);
  const [avatars, setAvatars] = useState<VrcAvatar[]>([]);
  const [favAvatars, setFavAvatars] = useState<VrcAvatar[]>([]);
  const [worlds, setWorlds] = useState<VrcWorld[]>([]);
  const [favWorlds, setFavWorlds] = useState<VrcWorld[]>([]);
  const [favFriendIds, setFavFriendIds] = useState<Set<string>>(new Set());
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [notifications, setNotifications] = useState<VrcNotification[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>("conta");
  const [navSeq, setNavSeq] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [statusDraft, setStatusDraft] = useState("active");
  const [statusDescDraft, setStatusDescDraft] = useState("");
  const [statusBusy, setStatusBusy] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<Update | null>(null);
  const [promptState, setPromptState] = useState<PromptOptions | null>(null);
  const routeRef = useRef<Route>(route);
  const lastOpenProject = useRef<{ path: string; at: number } | null>(null);
  const confirmResolve = useRef<((v: boolean) => void) | null>(null);
  const promptResolve = useRef<((v: string | null) => void) | null>(null);
  const toastId = useRef(0);

  const toast = useCallback((kind: "ok" | "erro", text: string) => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev.slice(-4), { id, kind, text }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5200);
  }, []);

  // Atualizações (GitHub Releases): verifica ao abrir e a cada 12 h,
  // se a opção estiver ligada. Erros aqui são silenciosos (dev mode,
  // sem release ainda, sem rede) — a verificação manual nas
  // Configurações mostra o erro de verdade.
  const autoUpdateCheck = settings?.autoUpdateCheck;
  useEffect(() => {
    if (!autoUpdateCheck) return;
    let cancelled = false;
    const run = async () => {
      try {
        const update = await checkForUpdate();
        if (!cancelled && update) setPendingUpdate(update);
      } catch {
        /* silencioso na verificação automática */
      }
    };
    void run();
    const id = setInterval(() => void run(), UPDATE_CHECK_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [autoUpdateCheck]);

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      confirmResolve.current = resolve;
      setConfirmState(opts);
    });
  }, []);

  const promptText = useCallback((opts: PromptOptions) => {
    return new Promise<string | null>((resolve) => {
      promptResolve.current = resolve;
      setPromptState(opts);
    });
  }, []);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  // -- navegação com histórico (voltar) --
  // Idempotente: navegar para a rota atual não empilha histórico duplicado.
  const navigate = useCallback((next: Route) => {
    const cur = routeRef.current;
    if (JSON.stringify(cur) === JSON.stringify(next)) {
      setNotifOpen(false);
      return;
    }
    setHistory((prev) => [...prev.slice(-30), cur]);
    routeRef.current = next;
    setRoute(next);
    setNotifOpen(false);
    document.querySelector(".content")?.scrollTo({ top: 0 });
  }, []);

  // openAlcomProject (lib) dispara evento + chama openProject: as duas
  // vias caem aqui e a segunda é ignorada (mesmo caminho, janela curta
  // ou já estamos nesse projeto).
  const openProject = useCallback(
    (path: string) => {
      const now = Date.now();
      const last = lastOpenProject.current;
      if (last && last.path === path && now - last.at < 1500) return;
      lastOpenProject.current = { path, at: now };
      navigate({ page: "alcom", projectPath: path });
    },
    [navigate]
  );

  useEffect(() => {
    const onOpen = (e: Event) => {
      const path = (e as CustomEvent<{ path?: string }>).detail?.path;
      if (path) openProject(path);
    };
    window.addEventListener("vrchub:open-alcom-project", onOpen);
    return () => window.removeEventListener("vrchub:open-alcom-project", onOpen);
  }, [openProject]);
  const goBack = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) {
        routeRef.current = { page: "inicio" };
        setRoute({ page: "inicio" });
        return prev;
      }
      routeRef.current = prev[prev.length - 1];
      setRoute(prev[prev.length - 1]);
      return prev.slice(0, -1);
    });
    document.querySelector(".content")?.scrollTo({ top: 0 });
  }, []);
  const goTop = useCallback((next: Route) => {
    setNavSeq((n) => n + 1);
    setHistory([]);
    routeRef.current = next;
    setRoute(next);
    setNotifOpen(false);
    document.querySelector(".content")?.scrollTo({ top: 0 });
  }, []);

  // Configurações com aba (ex.: ALCOM): estado aqui no App, controlado
  // via props no SettingsPage. Outras páginas podem pedir a aba pelo
  // evento "vrchub:open-settings" com detail { tab: "alcom" }.
  const openSettings = useCallback(
    (tab: SettingsTabId = "conta") => {
      setSettingsTab(tab);
      goTop({ page: "config" });
    },
    [goTop]
  );

  useEffect(() => {
    const onOpenSettings = (e: Event) => {
      const tab = (e as CustomEvent<{ tab?: SettingsTabId }>).detail?.tab;
      openSettings(tab || "conta");
    };
    window.addEventListener("vrchub:open-settings", onOpenSettings);
    return () => window.removeEventListener("vrchub:open-settings", onOpenSettings);
  }, [openSettings]);


  // -- carregamentos --
  // `fresh` (ex.: retorno do updateProfile): campos editados valem
  // mesmo vazios (bio apagada não ressuscita pelo merge não-vazio).
  const refreshUser = useCallback(async (fresh?: VrcUser) => {
    const applyFresh = (base: VrcUser | null): VrcUser | null => {
      if (!fresh) return base;
      const merged = mergeUser(base, fresh) as VrcUser;
      if ("bio" in fresh) merged.bio = (fresh as any).bio ?? "";
      else if (bioOf(fresh)) merged.bio = bioOf(fresh);
      if ("statusDescription" in fresh)
        merged.statusDescription = (fresh as any).statusDescription ?? "";
      if ("status" in fresh && fresh.status) merged.status = fresh.status;
      return merged;
    };
    try {
      const me = await api.currentUser();
      setUser((prev) => applyFresh(mergeUser(prev, me)));
    } catch {
      if (fresh) setUser((prev) => applyFresh(prev));
      /* sem fresh: mantém o atual */
    }
  }, []);

  const refreshFriends = useCallback(async () => {
    const [online, offline, favs] = await Promise.allSettled([
      api.friends(false),
      api.friends(true),
      api.favoriteGroups("friend"),
    ]);
    if (online.status === "fulfilled") setFriendsOnline(online.value || []);
    if (offline.status === "fulfilled") setFriendsOffline(offline.value || []);
    if (favs.status === "fulfilled") {
      setFavFriendIds(
        new Set((favs.value || []).map((f: any) => f.favoriteId || f.id).filter(Boolean))
      );
    }
  }, []);

  const refreshAvatars = useCallback(async () => {
    const [mine, favs] = await Promise.allSettled([api.myAvatars(), api.favoriteAvatars()]);
    if (mine.status === "fulfilled") setAvatars(mine.value || []);
    if (favs.status === "fulfilled") setFavAvatars(favs.value || []);
  }, []);

  const refreshWorlds = useCallback(async () => {
    const [mine, favs] = await Promise.allSettled([api.myWorlds(), api.favoriteWorlds()]);
    if (mine.status === "fulfilled") setWorlds(mine.value || []);
    if (favs.status === "fulfilled") setFavWorlds(favs.value || []);
  }, []);

  const refreshProjects = useCallback(async () => {
    try {
      setProjects((await api.alcomProjects()) || []);
    } catch {
      /* ALCOM pode estar sem pastas configuradas */
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      setNotifications((await api.notifications()) || []);
    } catch {
      setNotifications([]);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.allSettled([
      refreshUser(),
      refreshFriends(),
      refreshAvatars(),
      refreshWorlds(),
      refreshProjects(),
      refreshNotifications(),
    ]);
  }, [refreshUser, refreshFriends, refreshAvatars, refreshWorlds, refreshProjects, refreshNotifications]);

  const saveSettings = useCallback(
    async (nextIn: Settings) => {
      const next = withTheme(withSettingsDefaults(nextIn), settingsTheme(nextIn));
      try {
        await api.saveSettings(next);
        setSettings(next);
        document.documentElement.style.setProperty("--accent", next.accent);
        setThemeModeState(settingsTheme(next));
        setResolvedTheme(applyTheme(settingsTheme(next)));
        const langSetting = (next as any).language || "system";
        setLanguageSetting(langSetting);
        const code = resolveLanguage(langSetting);
        setLocale(code);
        setLanguageState(code);
      } catch (err) {
        toast("erro", errMsg(err));
        throw err;
      }
    },
    [toast]
  );

  const setThemeMode = useCallback(
    async (mode: ThemeMode) => {
      setThemeModeState(mode);
      setResolvedTheme(applyTheme(mode));
      if (settings) {
        try {
          await saveSettings(withTheme(settings, mode));
        } catch {
          /* toast já mostrado */
        }
      }
    },
    [settings, saveSettings]
  );

  const setLanguage = useCallback(
    async (setting: string) => {
      setLanguageSetting(setting);
      const code = resolveLanguage(setting);
      setLocale(code);
      setLanguageState(code);
      if (settings) {
        try {
          await saveSettings({ ...withSettingsDefaults(settings), language: setting } as Settings);
        } catch {
          /* toast já mostrado */
        }
      }
    },
    [settings, saveSettings]
  );

  const sidebarCollapsed = !!settings?.sidebarCollapsed;
  const toggleSidebar = useCallback(async () => {
    if (!settings) return;
    try {
      await saveSettings({ ...withSettingsDefaults(settings), sidebarCollapsed: !settings.sidebarCollapsed });
    } catch {
      /* toast já mostrado */
    }
  }, [settings, saveSettings]);

  // tema "sistema": acompanha mudanças do SO
  useEffect(() => {
    setResolvedTheme(applyTheme(themeMode));
    if (themeMode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => setResolvedTheme(applyTheme("system"));
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, [themeMode]);

  const toggleFavorite = useCallback(
    async (kind: FavoriteKind, id: string, currentlyFav: boolean, group?: string): Promise<boolean> => {
      // Otimista para amigos; listas de avatar/mundo são recarregadas por quem chama.
      if (kind === "friend") {
        setFavFriendIds((prev) => {
          const next = new Set(prev);
          if (currentlyFav) next.delete(id);
          else next.add(id);
          return next;
        });
      }
      try {
        if (currentlyFav) await api.removeFavorite(kind, id);
        else await api.addFavorite(kind, id, group);
        toast("ok", currentlyFav ? t("core.favorites.removed") : t("core.favorites.added"));
        if (kind === "friend") refreshFriends();
        return true;
      } catch (err) {
        if (kind === "friend") {
          setFavFriendIds((prev) => {
            const next = new Set(prev);
            if (currentlyFav) next.add(id);
            else next.delete(id);
            return next;
          });
        }
        toast("erro", errMsg(err));
        return false;
      }
    },
    [toast, refreshFriends]
  );

  // -- status (menu na área do nome, no bloco inferior da sidebar) --
  const openStatusMenu = useCallback(() => {
    if (!user) return;
    setStatusDraft(user.status || "active");
    setStatusDescDraft(user.statusDescription || "");
    setNotifOpen(false);
    setStatusMenuOpen(true);
  }, [user]);

  const saveStatus = useCallback(async () => {
    if (!user || statusBusy) return;
    const prev = user;
    const fields = { status: statusDraft, statusDescription: statusDescDraft.trim() };
    setStatusBusy(true);
    setUser({ ...user, ...fields }); // otimista; reverte em erro
    try {
      const returned = await api.updateProfile(user.id, { ...fields });
      // Campos editados valem como enviados (descrição vazia incluída).
      await refreshUser({ ...(returned || user), ...fields } as VrcUser);
      setStatusMenuOpen(false);
      toast("ok", t("core.status.updated"));
    } catch (err) {
      setUser(prev);
      toast("erro", errMsg(err));
    } finally {
      setStatusBusy(false);
    }
  }, [user, statusBusy, statusDraft, statusDescDraft, refreshUser, toast]);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* sai mesmo assim */
    }
    setUser(null);
    setRoute({ page: "inicio" });
    setHistory([]);
    setFriendsOnline([]);
    setFriendsOffline([]);
    setAvatars([]);
    setFavAvatars([]);
    setWorlds([]);
    setFavWorlds([]);
    setNotifications([]);
  }, []);

  // -- boot --
  useEffect(() => {
    if (!isTauri) {
      setBooting(false);
      return;
    }
    (async () => {
      try {
        const s = normalizeSettings(await api.getSettings());
        setSettings(s);
        setLanguageSetting((s as any).language || "system");
        const bootCode = resolveLanguage((s as any).language || "system");
        setLocale(bootCode);
        setLanguageState(bootCode);
        document.documentElement.style.setProperty("--accent", s.accent);
        setThemeModeState(settingsTheme(s));
        setResolvedTheme(applyTheme(settingsTheme(s)));
      } catch {
        setSettings(DEFAULT_SETTINGS);
      }
      try {
        const me = await api.currentUser();
        setUser(me);
      } catch {
        setUser(null);
      }
      setBooting(false);
    })();
  }, []);

  useEffect(() => {
    if (user) refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    const timer = setInterval(refreshNotifications, 60000);
    return () => clearInterval(timer);
  }, [user, refreshNotifications]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setNotifOpen(false);
        setStatusMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ctx: AppContextValue | null = useMemo(() => {
    if (!user) return null;
    const allFriends = [...friendsOnline, ...friendsOffline];
    return {
      user,
      settings,
      saveSettings,
      themeMode,
      resolvedTheme,
      setThemeMode,
      language,
      languageSetting,
      setLanguage,
      toast,
      confirm,
      promptText,
      navigate,
      goBack,
      canGoBack: history.length > 0,
      openProfile: (userId) => navigate({ page: "perfil", userId }),
      openAvatar: (avatarId) => navigate({ page: "avatares", avatarId }),
      openWorld: (worldId) => navigate({ page: "mundos", worldId }),
      openProject,
      friendsOnline,
      friendsOffline,
      isFriend: (id) => allFriends.some((f) => f.id === id),
      findPerson: (id) =>
        id === user.id ? user : allFriends.find((f) => f.id === id),
      avatars,
      favAvatars,
      worlds,
      favWorlds,
      favFriendIds,
      projects,
      notifications,
      refreshUser,
      refreshFriends,
      refreshAvatars,
      refreshWorlds,
      refreshProjects,
      refreshNotifications,
      refreshAll,
      toggleFavorite,
      logout,
    };
  }, [
    user, settings, saveSettings, themeMode, resolvedTheme, setThemeMode, language, languageSetting, setLanguage, toast, confirm, promptText, navigate, goBack, openProject, history.length,
    friendsOnline, friendsOffline, avatars, favAvatars, worlds, favWorlds, favFriendIds,
    projects, notifications, refreshUser, refreshFriends, refreshAvatars, refreshWorlds,
    refreshProjects, refreshNotifications, refreshAll, toggleFavorite, logout,
  ]);

  if (!isTauri) {
    return (
      <div className="boot full-message">
        <img className="brand-mark brand-mark-img big" src={appIcon} alt="VRC Super" />
        <h1>VRC Super</h1>
        <p>{t("core.boot.desktopOnly")}</p>
        <p className="muted">
          {t("core.boot.runHint").split("{command}")[0]}
          <code>npm run tauri dev</code>
          {t("core.boot.runHint").split("{command}")[1]}
        </p>
      </div>
    );
  }

  if (booting) {
    return (
      <div className="boot">
        <img className="brand-mark brand-mark-img big" src={appIcon} alt="VRC Super" />
        <Loader2 className="spin" size={26} />
        <span>{t("core.boot.loading")}</span>
      </div>
    );
  }

  if (!user || !ctx) {
    return (
      <>
        <LoginScreen
          toast={toast}
          onLoggedIn={(me) => {
            setUser(me);
            setRoute({ page: "inicio" });
            setHistory([]);
          }}
        />
        {pendingUpdate && (
          <UpdateModal update={pendingUpdate} onClose={() => setPendingUpdate(null)} toast={toast} />
        )}
        <Toasts toasts={toasts} />
      </>
    );
  }

  const navItems: { route: Route; label: string; icon: React.ReactNode; badge?: number }[] = [
    { route: { page: "inicio" }, label: t("core.nav.home"), icon: <Home size={18} /> },
    { route: { page: "perfil", userId: user.id }, label: t("core.nav.profile"), icon: <User size={18} /> },
    {
      route: { page: "amigos" },
      label: t("core.nav.friends"),
      icon: <Users size={18} />,
      badge: friendsOnline.length || undefined,
    },
    { route: { page: "avatares" }, label: t("core.nav.avatars"), icon: <Shirt size={18} /> },
    { route: { page: "mundos" }, label: t("core.nav.worlds"), icon: <Globe size={18} /> },
    { route: { page: "favoritos" }, label: t("core.nav.favorites"), icon: <Heart size={18} /> },
    { route: { page: "noticias" }, label: t("core.nav.news"), icon: <Newspaper size={18} /> },
    { route: { page: "rv" }, label: t("core.nav.vr"), icon: <Glasses size={18} /> },
    { route: { page: "alcom" }, label: t("core.nav.alcom"), icon: <Boxes size={18} /> },
    { route: { page: "config" }, label: t("core.nav.settings"), icon: <SettingsIcon size={18} /> },
  ];

  const isActive = (r: Route) =>
    r.page === route.page &&
    (r.page !== "perfil" || (route.page === "perfil" && route.userId === user.id));

  return (
    <AppContext.Provider value={ctx}>
      <div className={`layout${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
        <aside className={`sidebar${sidebarCollapsed ? " collapsed" : ""}`}>
          {/* Recolhida: só ícones são renderizados (nada largo escondido
              via CSS), tudo centralizado e empilhado. */}
          <div className={`brand${sidebarCollapsed ? " brand-collapsed" : ""}`}>
            <img className="brand-mark brand-mark-img" src={appIcon} alt="VRC Super" title="VRC Super" />
            {!sidebarCollapsed && (
              <div className="brand-text">
                <strong>VRC Super</strong>
                <span>{t("core.brand.tagline")}</span>
              </div>
            )}
          </div>

          {sidebarCollapsed ? (
            <>
              <button
                className="icon-btn sidebar-icon-btn palette-icon-btn"
                title={t("core.common.searchShortcut")}
                aria-label={t("core.common.searchShortcut")}
                onClick={() => setPaletteOpen(true)}
              >
                <Search size={18} />
              </button>
            </>
          ) : (
            <button className="palette-hint" title={t("core.common.searchShortcut")} aria-label={t("core.common.search")} onClick={() => setPaletteOpen(true)}>
              <Search size={15} />
              <span>{t("core.sidebar.searchPlaceholder")}</span>
              <kbd>Ctrl K</kbd>
            </button>
          )}

          <nav className="sidebar-nav">
            {navItems.map((item) => (
              <button
                key={item.label}
                className={`nav-item${isActive(item.route) ? " active" : ""}`}
                title={item.badge !== undefined ? t("core.nav.onlineBadge", { label: item.label, count: item.badge }) : item.label}
                aria-label={item.badge !== undefined ? t("core.nav.onlineBadge", { label: item.label, count: item.badge }) : item.label}
                onClick={() =>
                  item.route.page === "config" ? openSettings("conta") : goTop(item.route)
                }
              >
                {item.icon}
                {!sidebarCollapsed && <span>{item.label}</span>}
                {!sidebarCollapsed && item.badge !== undefined && <em className="badge">{item.badge}</em>}
              </button>
            ))}
          </nav>

          {/* Bloco inferior único: avatar/nome/status + notificações,
              recolher, tema e sair — o sino fica DENTRO do bloco
              também com a sidebar recolhida. */}
          <div
            className={`sidebar-user${
              sidebarCollapsed ? " sidebar-user-collapsed" : " sidebar-user-expanded"
            }`}
          >
            <div className="sidebar-user-main">
              <button
                className="sidebar-user-avatar"
                title={t("core.sidebar.profileTitle", { name: user.displayName })}
                aria-label={t("core.nav.profile")}
                onClick={() => goTop({ page: "perfil", userId: user.id })}
              >
                <PersonAvatar user={user} size={sidebarCollapsed ? 36 : 40} />
              </button>
              {sidebarCollapsed ? (
                <button
                  className="sidebar-status-dot-btn"
                  title={t("core.status.titleTooltip", { status: statusLabel(user.status) })}
                  aria-label={t("core.status.changeAria", { status: statusLabel(user.status) })}
                  aria-haspopup="menu"
                  aria-expanded={statusMenuOpen}
                  onClick={openStatusMenu}
                >
                  <span className="dot" style={{ background: statusColor(user.status) }} />
                </button>
              ) : (
                <span className="sidebar-user-text">
                  <button
                    className="sidebar-user-name-btn"
                    title={t("core.sidebar.profileTitle", { name: user.displayName })}
                    onClick={() => goTop({ page: "perfil", userId: user.id })}
                  >
                    <strong title={user.displayName}>
                      <span className="sidebar-user-name">{user.displayName}</span>
                      <VrcPlusChip user={user} compact />
                    </strong>
                  </button>
                  <button
                    className="sidebar-user-subtitle sidebar-status-btn"
                    title={t("core.status.changeTitle")}
                    aria-haspopup="menu"
                    aria-expanded={statusMenuOpen}
                    onClick={openStatusMenu}
                  >
                    <span className="dot" style={{ background: statusColor(user.status) }} />
                    <span className="sidebar-status-label">
                      {statusLabel(user.status)}
                      {user.statusDescription ? ` — ${user.statusDescription}` : ""}
                    </span>
                    <Pencil size={11} />
                  </button>
                </span>
              )}
            </div>
            <span className={`sidebar-actions${sidebarCollapsed ? " sidebar-actions-stacked" : ""}`}>
              <button
                className="icon-btn bell sidebar-bottom-bell"
                aria-label={t("core.sidebar.notificationsAria", { count: notifications.length })}
                title={t("core.sidebar.notifications")}
                onClick={() => {
                  setStatusMenuOpen(false);
                  setNotifOpen((v) => !v);
                  refreshNotifications();
                }}
              >
                <Bell size={sidebarCollapsed ? 19 : 18} />
                {notifications.length > 0 && (
                  <em className="bell-badge">{notifications.length}</em>
                )}
              </button>
              <button
                className="icon-btn"
                title={sidebarCollapsed ? t("core.sidebar.expand") : t("core.sidebar.collapse")}
                aria-label={sidebarCollapsed ? t("core.sidebar.expand") : t("core.sidebar.collapse")}
                aria-pressed={sidebarCollapsed}
                onClick={toggleSidebar}
              >
                {sidebarCollapsed ? <PanelLeft size={17} /> : <PanelLeftClose size={17} />}
              </button>
              <button
                className="icon-btn"
                title={resolvedTheme === "light" ? t("core.theme.useDark") : t("core.theme.useLight")}
                aria-label={resolvedTheme === "light" ? t("core.theme.useDark") : t("core.theme.useLight")}
                onClick={() => setThemeMode(resolvedTheme === "light" ? "dark" : "light")}
              >
                {resolvedTheme === "light" ? <Moon size={17} /> : <Sun size={17} />}
              </button>
              <button className="icon-btn" title={t("core.sidebar.logout")} aria-label={t("core.sidebar.logout")} onClick={logout}>
                <LogOut size={17} />
              </button>
            </span>
          </div>
        </aside>

        <main className="content">
          {route.page === "inicio" && <Dashboard />}
          {route.page === "perfil" && <ProfilePage key={route.userId} userId={route.userId} />}
          {route.page === "amigos" && <FriendsPage />}
          {route.page === "avatares" && <AvatarsPage avatarId={route.avatarId} />}
          {route.page === "mundos" && <WorldsPage worldId={route.worldId} />}
          {route.page === "favoritos" && <FavoritesPage />}
          {route.page === "noticias" && <NewsPage />}
          {route.page === "rv" && <RvPage />}
          {route.page === "alcom" && (
            <AlcomPage key={`${navSeq}:${route.projectPath || ""}`} projectPath={route.projectPath} />
          )}
          {route.page === "config" && <SettingsPage tab={settingsTab} onTabChange={setSettingsTab} />}
        </main>
      </div>

      {statusMenuOpen && (
        <div className="status-menu-backdrop" onClick={() => !statusBusy && setStatusMenuOpen(false)}>
          <section
            className={`status-menu${sidebarCollapsed ? " status-menu-collapsed" : ""}`}
            role="menu"
            aria-label={t("core.status.change")}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="status-menu-title">{t("core.status.myStatus")}</h3>
            {(
              ["active", "join me", "ask me", "busy", "offline"] as string[]
            ).map((value) => (
              <button
                key={value}
                role="menuitemradio"
                aria-checked={statusDraft === value}
                className={`status-menu-item${statusDraft === value ? " active" : ""}`}
                disabled={statusBusy}
                onClick={() => setStatusDraft(value)}
              >
                <span className="dot" style={{ background: statusColor(value) }} />
                <span>{statusLabel(value)}</span>
                {statusDraft === value && <Check size={15} />}
              </button>
            ))}
            <label className="field status-menu-field">
              {t("core.status.description")}
              <input
                type="text"
                value={statusDescDraft}
                maxLength={64}
                disabled={statusBusy}
                placeholder={t("core.status.descriptionPlaceholder")}
                onChange={(e) => setStatusDescDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void saveStatus();
                  }
                }}
              />
            </label>
            <div className="modal-actions status-menu-actions">
              <button
                className="btn ghost small"
                disabled={statusBusy}
                onClick={() => setStatusMenuOpen(false)}
              >
                {t("core.common.cancel")}
              </button>
              <button className="btn primary small" disabled={statusBusy} onClick={() => void saveStatus()}>
                {statusBusy ? <Loader2 className="spin" size={14} /> : <Check size={14} />}
                {t("core.status.save")}
              </button>
            </div>
          </section>
        </div>
      )}

      {notifOpen && (
        <NotificationsPanel
          collapsed={sidebarCollapsed}
          notifications={notifications}
          onClose={() => setNotifOpen(false)}
          onOpenProfile={(id) => {
            setNotifOpen(false);
            navigate({ page: "perfil", userId: id });
          }}
          refresh={refreshNotifications}
          toast={toast}
          findPerson={ctx.findPerson}
          refreshFriends={refreshFriends}
        />
      )}

      {paletteOpen && (
        <CommandPalette
          ctx={ctx}
          onClose={() => setPaletteOpen(false)}
          goTop={goTop}
          openSettings={openSettings}
        />
      )}

      {confirmState && (
        <Modal
          title={confirmState.title}
          onClose={() => {
            confirmResolve.current?.(false);
            setConfirmState(null);
          }}
        >
          <p className="confirm-message">{confirmState.message}</p>
          <div className="modal-actions">
            <button
              className="btn ghost"
              onClick={() => {
                confirmResolve.current?.(false);
                setConfirmState(null);
              }}
            >
              {t("core.common.cancel")}
            </button>
            <button
              className={`btn ${confirmState.danger ? "danger-solid" : "primary"}`}
              autoFocus
              onClick={() => {
                confirmResolve.current?.(true);
                setConfirmState(null);
              }}
            >
              {confirmState.confirmLabel || t("core.common.confirm")}
            </button>
          </div>
        </Modal>
      )}

      {promptState && (
        <PromptModal
          opts={promptState}
          onDone={(value) => {
            promptResolve.current?.(value);
            setPromptState(null);
          }}
        />
      )}

      {pendingUpdate && (
        <UpdateModal update={pendingUpdate} onClose={() => setPendingUpdate(null)} toast={toast} />
      )}

      <Toasts toasts={toasts} />
    </AppContext.Provider>
  );
}

function PromptModal({ opts, onDone }: { opts: PromptOptions; onDone: (v: string | null) => void }) {
  const [value, setValue] = useState(opts.initial || "");
  return (
    <Modal title={opts.title} onClose={() => onDone(null)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) onDone(value.trim());
        }}
      >
        <label className="field">
          {opts.label}
          <input
            type="text"
            value={value}
            placeholder={opts.placeholder}
            onChange={(e) => setValue(e.target.value)}
            autoFocus
            required
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={() => onDone(null)}>
            {t("core.common.cancel")}
          </button>
          <button className="btn primary" disabled={!value.trim()}>
            {opts.confirmLabel || t("core.common.confirm")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="toasts">
      {toasts.map((toastItem) => (
        <div key={toastItem.id} className={`toast ${toastItem.kind}`}>
          {toastItem.kind === "ok" ? <CircleCheck size={17} /> : <CircleAlert size={17} />}
          <span>{toastItem.text}</span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

function LoginScreen({
  onLoggedIn,
  toast,
}: {
  onLoggedIn: (user: VrcUser) => void;
  toast: (kind: "ok" | "erro", text: string) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [methods, setMethods] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (methods) {
        const method = methods.includes("totp")
          ? "totp"
          : methods.includes("emailOtp")
            ? "emailOtp"
            : "otp";
        const result = await api.verify2fa(code.trim(), method);
        if (result.user) onLoggedIn(result.user);
      } else {
        const result = await api.login(username.trim(), password);
        if (result.status === "2fa") {
          setMethods(result.methods || ["totp"]);
          toast("ok", t("core.login.twoFactorToast"));
        } else if (result.user) {
          onLoggedIn(result.user);
        }
      }
    } catch (err) {
      toast("erro", errMsg(err));
    }
    setBusy(false);
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <img className="brand-mark brand-mark-img big" src={appIcon} alt="VRC Super" />
        <h1>VRC Super</h1>
        <p className="muted">{t("core.login.tagline")}</p>

        {!methods ? (
          <>
            <label>
              {t("core.login.username")}
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
              />
            </label>
            <label>
              {t("core.login.password")}
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            <button className="btn primary" disabled={busy}>
              {busy ? <Loader2 className="spin" size={16} /> : <Play size={16} />}
              {t("core.login.signIn")}
            </button>
          </>
        ) : (
          <>
            <label>
              {methods.includes("emailOtp") && !methods.includes("totp")
                ? t("core.login.codeEmail")
                : t("core.login.codeApp")}
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                autoFocus
                required
              />
            </label>
            <button className="btn primary" disabled={busy}>
              {busy ? <Loader2 className="spin" size={16} /> : <Check size={16} />}
              {t("core.login.verify")}
            </button>
            <button type="button" className="btn ghost" onClick={() => setMethods(null)}>
              {t("core.common.back")}
            </button>
          </>
        )}

        <small className="muted">{t("core.login.sessionNote")}</small>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Notificações
// ---------------------------------------------------------------------------

function notificationText(n: VrcNotification): string {
  if (n.message) return n.message;
  switch (n.type) {
    case "friendRequest":
      return t("core.notifications.friendRequest");
    case "invite":
      return t("core.notifications.invite");
    case "requestInvite":
      return t("core.notifications.requestInvite");
    case "message":
      return t("core.notifications.message");
    default:
      return n.type || t("core.notifications.fallback");
  }
}

function NotificationsPanel(props: {
  /** Sidebar recolhida: o painel ancora logo à direita do trilho de ícones. */
  collapsed: boolean;
  notifications: VrcNotification[];
  onClose: () => void;
  onOpenProfile: (id: string) => void;
  refresh: () => Promise<void>;
  toast: (kind: "ok" | "erro", text: string) => void;
  findPerson: (id: string) => VrcUser | undefined;
  refreshFriends: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (id: string, fn: () => Promise<unknown>, okText: string) => {
    setBusy(id);
    try {
      await fn();
      props.toast("ok", okText);
      await props.refresh();
      await props.refreshFriends();
    } catch (err) {
      props.toast("erro", errMsg(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="notif-backdrop" onClick={props.onClose}>
      <section
        className={`notif-panel${props.collapsed ? " notif-panel-collapsed" : ""}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h3><Bell size={17} /> {t("core.sidebar.notifications")}</h3>
          <button className="icon-btn" onClick={props.onClose} aria-label={t("core.common.close")}>
            <X size={17} />
          </button>
        </header>
        {props.notifications.length === 0 ? (
          <p className="muted notif-empty">{t("core.notifications.empty")}</p>
        ) : (
          <div className="notif-list">
            {props.notifications.map((n) => {
              const senderId: string | undefined = n.senderUserId || n.senderId;
              const senderName: string = n.senderUsername || n.senderDisplayName || t("core.notifications.someone");
              const sender =
                (senderId && props.findPerson(senderId)) ||
                ({ id: senderId, displayName: senderName } as VrcUser);
              const acceptable = ["friendRequest", "invite", "requestInvite"].includes(n.type);
              return (
                <div key={n.id} className="notif-item">
                  <button
                    className="notif-sender"
                    disabled={!senderId}
                    onClick={() => senderId && props.onOpenProfile(senderId)}
                    title={senderId ? t("core.common.viewProfile", { name: senderName }) : undefined}
                  >
                    <PersonAvatar user={sender} size={44} showStatus={false} />
                  </button>
                  <div className="row-text">
                    <strong>{senderName}</strong>
                    <span className="muted">{notificationText(n)}</span>
                    {(n.created_at || n.createdAt) && (
                      <span className="muted small-text">{fmtDateTime(n.created_at || n.createdAt)}</span>
                    )}
                  </div>
                  <div className="notif-actions">
                    {acceptable && (
                      <button
                        className="btn small primary"
                        disabled={busy === n.id}
                        onClick={() =>
                          act(n.id, () => api.notificationAccept(n.id), t("core.notifications.accepted"))
                        }
                      >
                        {busy === n.id ? <Loader2 className="spin" size={14} /> : <Check size={14} />}
                        {t("core.common.accept")}
                      </button>
                    )}
                    <button
                      className="btn small ghost"
                      disabled={busy === n.id}
                      onClick={() => act(n.id, () => api.notificationHide(n.id), t("core.notifications.hidden"))}
                    >
                      <EyeOff size={14} /> {t("core.common.hide")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Paleta Ctrl+K
// ---------------------------------------------------------------------------

interface PaletteItem {
  id: string;
  label: string;
  hint: string;
  icon: React.ReactNode;
  run: () => void;
}

function CommandPalette({
  ctx,
  onClose,
  goTop,
  openSettings,
}: {
  ctx: AppContextValue;
  onClose: () => void;
  goTop: (r: Route) => void;
  openSettings: (tab?: SettingsTabId) => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const items: PaletteItem[] = useMemo(() => {
    const list: PaletteItem[] = [
      { id: "p-inicio", label: t("core.nav.home"), hint: t("core.palette.hintPage"), icon: <Home size={17} />, run: () => goTop({ page: "inicio" }) },
      {
        id: "p-perfil",
        label: t("core.nav.profile"),
        hint: t("core.palette.hintPage"),
        icon: <PersonAvatar user={ctx.user} size={26} showStatus={false} />,
        run: () => goTop({ page: "perfil", userId: ctx.user.id }),
      },
      { id: "p-amigos", label: t("core.nav.friends"), hint: t("core.palette.hintPage"), icon: <Users size={17} />, run: () => goTop({ page: "amigos" }) },
      { id: "p-avatares", label: t("core.nav.avatars"), hint: t("core.palette.hintPage"), icon: <Shirt size={17} />, run: () => goTop({ page: "avatares" }) },
      { id: "p-mundos", label: t("core.nav.worlds"), hint: t("core.palette.hintPage"), icon: <Globe size={17} />, run: () => goTop({ page: "mundos" }) },
      { id: "p-favoritos", label: t("core.nav.favorites"), hint: t("core.palette.hintPage"), icon: <Heart size={17} />, run: () => goTop({ page: "favoritos" }) },
      { id: "p-noticias", label: t("core.nav.news"), hint: t("core.palette.hintPage"), icon: <Newspaper size={17} />, run: () => goTop({ page: "noticias" }) },
      { id: "p-rv", label: t("core.nav.vr"), hint: t("core.palette.hintPage"), icon: <Glasses size={17} />, run: () => goTop({ page: "rv" }) },
      {
        id: "a-tema",
        label: ctx.resolvedTheme === "light" ? t("core.theme.useDark") : t("core.theme.useLight"),
        hint: t("core.palette.hintAction"),
        icon: ctx.resolvedTheme === "light" ? <Moon size={17} /> : <Sun size={17} />,
        run: () => ctx.setThemeMode(ctx.resolvedTheme === "light" ? "dark" : "light"),
      },
      { id: "p-alcom", label: t("core.nav.alcom"), hint: t("core.palette.hintPage"), icon: <Boxes size={17} />, run: () => goTop({ page: "alcom" }) },
      { id: "p-config", label: t("core.nav.settings"), hint: t("core.palette.hintPage"), icon: <SettingsIcon size={17} />, run: () => openSettings("conta") },
      {
        id: "p-config-alcom",
        label: t("core.palette.settingsAlcom"),
        hint: t("core.nav.settings"),
        icon: <Boxes size={17} />,
        run: () => openSettings("alcom"),
      },
      {
        id: "a-vrchat",
        label: t("core.palette.openVrchat"),
        hint: t("core.palette.hintAction"),
        icon: <Play size={17} />,
        run: () => api.launchVrchat().catch((e) => ctx.toast("erro", errMsg(e))),
      },
    ];
    for (const f of [...ctx.friendsOnline, ...ctx.friendsOffline]) {
      list.push({
        id: `friend-${f.id}`,
        label: f.displayName || f.id,
        hint: t("core.palette.hintFriend"),
        icon: <PersonAvatar user={f} size={26} />,
        run: () => ctx.openProfile(f.id),
      });
    }
    for (const a of [...ctx.avatars, ...ctx.favAvatars]) {
      list.push({
        id: `avatar-${a.id}`,
        label: a.name || a.id,
        hint: t("core.palette.hintAvatar"),
        icon: <Shirt size={17} />,
        run: () => ctx.openAvatar(a.id),
      });
    }
    for (const w of [...ctx.worlds, ...ctx.favWorlds]) {
      list.push({
        id: `world-${w.id}`,
        label: w.name || w.id,
        hint: t("core.palette.hintWorld"),
        icon: <Globe size={17} />,
        run: () => ctx.openWorld(w.id),
      });
    }
    for (const p of ctx.projects) {
      list.push({
        id: `project-${p.path}`,
        label: p.name,
        hint: t("core.palette.hintProject"),
        icon: <Gamepad2 size={17} />,
        run: () => ctx.openProject(p.path),
      });
    }
    // Deduplica (favoritos podem repetir meus itens)
    const seen = new Set<string>();
    return list.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)));
  }, [ctx, goTop, openSettings]);

  const q = query.trim().toLowerCase();
  const shown = (q ? items.filter((i) => i.label.toLowerCase().includes(q)) : items).slice(0, 30);

  const choose = (item: PaletteItem) => {
    onClose();
    item.run();
  };

  return (
    <div className="modal-backdrop palette-backdrop" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <label className="search palette-search">
          <Search size={17} />
          <input
            autoFocus
            placeholder={t("core.palette.placeholder")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, shown.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Home") {
                e.preventDefault();
                setActive(0);
              } else if (e.key === "End") {
                e.preventDefault();
                setActive(Math.max(0, shown.length - 1));
              } else if (e.key === "Enter" && shown[active]) {
                choose(shown[active]);
              }
            }}
          />
          <kbd>Esc</kbd>
        </label>
        <div className="palette-list">
          {shown.length === 0 && <p className="muted notif-empty">{t("core.palette.empty")}</p>}
          {shown.map((item, i) => (
            <button
              key={item.id}
              ref={i === active ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined}
              className={`palette-item${i === active ? " active" : ""}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(item)}
            >
              {item.icon}
              <span>{item.label}</span>
              <span className="muted">{item.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
