import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Boxes,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  Gamepad2,
  Globe,
  Heart,
  Home,
  Loader2,
  LogIn,
  Newspaper,
  Pin,
  Play,
  RefreshCw,
  Rss,
  Shirt,
  Users,
} from "lucide-react";
import { api, type NewsItem, type VrcWorld } from "../api";
import {
  Empty,
  LocationLine,
  PersonAvatar,
  PresenceBadge,
  RankBadge,
  SmartImg,
  UserChips,
  VrcPlusChip,
  statusColor,
  statusLabel,
  VrcImage,
  errMsg,
  extractUserTheme,
  groupFriendsByPresence,
  normalizeDashboardBlocks,
  pinnedWorldsOf,
  togglePinnedWorld,
  useApp,
  type PresenceKind,
} from "../lib";
import { fmtDate, fmtNumber, fmtRelative, t } from "../i18n";
import { AvatarCard } from "./AvatarsPage";
import { WorldCard } from "./WorldsPage";

export default function Dashboard() {
  const app = useApp();
  const user = app.user;
  const theme = extractUserTheme(user);
  const currentAvatar = app.avatars.find((a) => a.id === user.currentAvatar);
  const favTotal = app.favAvatars.length + app.favWorlds.length + app.favFriendIds.size;
  const presenceGroups = groupFriendsByPresence(app.friendsOnline, app.friendsOffline);
  const onlineFriends: { friend: (typeof app.friendsOnline)[number]; kind: PresenceKind }[] = [
    ...presenceGroups.jogando.map((friend) => ({ friend, kind: "jogando" as PresenceKind })),
    ...presenceGroups.web.map((friend) => ({ friend, kind: "web" as PresenceKind })),
  ];
  const blocks = normalizeDashboardBlocks(app.settings?.dashboardBlocks);
  const blockVisible = (id: string) =>
    blocks.some((b) => b.id === id && b.visible);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const inFlight = useRef(false);
  const lastUpdatedRef = useRef<number | null>(null);

  const launch = async () => {
    try {
      await api.launchVrchat();
      app.toast("ok", t("home.dashboard.openingVrchat"));
    } catch (err) {
      app.toast("erro", errMsg(err));
    }
  };

  // Manual e automático compartilham a trava: nunca duas rodadas juntas.
  const refreshAll = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    try {
      await app.refreshAll();
      const now = Date.now();
      lastUpdatedRef.current = now;
      setLastUpdated(now);
    } finally {
      inFlight.current = false;
      setRefreshing(false);
    }
  }, [app.refreshAll]);

  // Auto-refresh a cada 30s, só com a janela visível; ao voltar p/ a
  // aba, atualiza na hora se já passou do intervalo.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") void refreshAll();
    };
    const timer = setInterval(tick, 30000);
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      const last = lastUpdatedRef.current;
      if (last === null || Date.now() - last >= 30000) void refreshAll();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refreshAll]);

  const sections: Record<string, ReactNode> = {
    perfil: (
      <section
        className="card hero profile-themed"
        style={theme.style}
        role="button"
        tabIndex={0}
        onClick={() => app.openProfile(user.id)}
        onKeyDown={(e) => e.key === "Enter" && app.openProfile(user.id)}
      >
        {theme.banner && <SmartImg sources={[theme.banner]} alt="" className="hero-banner" fallbackLabel="" />}
        <PersonAvatar user={user} size={118} />
        <div className="hero-info">
          <h3>
            {user.displayName} <UserChips user={user} group />
          </h3>
          <div onClick={(e) => e.stopPropagation()}>
            <StatusChanger />
          </div>
          <p>
            <LocationLine user={user} showInstanceType />
          </p>
          <div className="stats">
            <button
              className="stat-card"
              onClick={(e) => {
                e.stopPropagation();
                app.navigate({ page: "amigos" });
              }}
            >
              <Users size={20} />
              <span>
                <strong>{fmtNumber(onlineFriends.length)}</strong>{" "}
                {t("home.dashboard.friendsOnlineStat", { count: onlineFriends.length })}
                <span className="muted">
                  {" "}
                  {t("home.dashboard.playingAndWeb", {
                    playing: fmtNumber(presenceGroups.jogando.length),
                    web: fmtNumber(presenceGroups.web.length),
                  })}
                </span>
              </span>
            </button>
            <button
              className="stat-card"
              onClick={(e) => {
                e.stopPropagation();
                app.navigate({ page: "avatares" });
              }}
            >
              <Shirt size={20} />
              <span>
                <strong>{fmtNumber(app.avatars.length)}</strong>{" "}
                {t("home.dashboard.avatarsStat", { count: app.avatars.length })}
              </span>
            </button>
            <button
              className="stat-card"
              onClick={(e) => {
                e.stopPropagation();
                app.navigate({ page: "mundos" });
              }}
            >
              <Globe size={20} />
              <span>
                <strong>{fmtNumber(app.worlds.length)}</strong>{" "}
                {t("home.dashboard.worldsStat", { count: app.worlds.length })}
              </span>
            </button>
            <button
              className="stat-card"
              onClick={(e) => {
                e.stopPropagation();
                app.navigate({ page: "favoritos" });
              }}
            >
              <Heart size={20} />
              <span>
                <strong>{fmtNumber(favTotal)}</strong>{" "}
                {t("home.dashboard.favoritesStat", { count: favTotal })}
              </span>
            </button>
            <button
              className="stat-card"
              onClick={(e) => {
                e.stopPropagation();
                app.navigate({ page: "alcom" });
              }}
            >
              <Boxes size={20} />
              <span>
                <strong>{fmtNumber(app.projects.length)}</strong>{" "}
                {t("home.dashboard.projectsStat", { count: app.projects.length })}
              </span>
            </button>
          </div>
          <span className="link" style={{ marginTop: 12 }}>
            {t("home.dashboard.seeMyProfile")} <ChevronRight size={14} />
          </span>
        </div>
        {currentAvatar && (
          <div className="hero-current" onClick={(e) => e.stopPropagation()}>
            <button className="hero-current-btn" onClick={() => app.openAvatar(currentAvatar.id)}>
              <VrcImage item={currentAvatar} className="hero-img" />
              <span className="muted">{t("home.dashboard.currentAvatar", { name: currentAvatar.name })}</span>
            </button>
          </div>
        )}
      </section>
    ),

    amigos: (
      <>
        <h3 className="section-title">
          <Users size={17} /> {t("home.dashboard.friendsOnlineTitle")}
          <span className="count">
            {t("home.dashboard.friendsOnlineCount", {
              count: fmtNumber(onlineFriends.length),
              playing: fmtNumber(presenceGroups.jogando.length),
              web: fmtNumber(presenceGroups.web.length),
            })}
          </span>
          <button className="link" onClick={() => app.navigate({ page: "amigos" })}>
            {t("home.common.seeAll")} <ChevronRight size={14} />
          </button>
        </h3>
        {onlineFriends.length === 0 ? (
          <Empty title={t("home.dashboard.noFriendsOnline")} hint={t("home.dashboard.noFriendsOnlineHint")} />
        ) : (
          <div className="home-row home-row-friends">
            {onlineFriends.slice(0, 12).map(({ friend, kind }) => (
              <button
                key={friend.id}
                className="card home-friend-card"
                style={{ height: 210, minHeight: 210 }}
                onClick={() => app.openProfile(friend.id)}
                title={t("home.dashboard.seeProfileOf", { name: friend.displayName })}
              >
                <span className="home-friend-top">
                  <PersonAvatar user={friend} size={52} />
                  <span className="home-friend-name">
                    <strong
                      style={{
                        lineHeight: 1.25,
                        display: "-webkit-box", WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                      }}
                    >
                      {friend.displayName}
                    </strong>
                    <span
                      style={{
                        display: "inline-flex", alignItems: "center", gap: 5,
                        flexWrap: "wrap", minHeight: 16,
                      }}
                    >
                      <span
                        style={{
                          display: "inline-flex", height: 14, alignItems: "center",
                          transform: "scale(0.85)", transformOrigin: "left center",
                          marginRight: -6,
                        }}
                      >
                        <VrcPlusChip user={friend} compact />
                      </span>
                      <RankBadge user={friend} />
                    </span>
                  </span>
                </span>
                <span
                  className="home-friend-meta"
                >
                  <PresenceBadge user={friend} fallback={kind} />
                  <span className="home-friend-location">
                    <LocationLine user={friend} showInstanceType />
                  </span>
                </span>
                <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0, width: "100%" }}>
                  <span
                    style={{
                      display: "inline-flex", alignItems: "center", gap: 7,
                      fontWeight: 600, fontSize: 13.5,
                    }}
                  >
                    <span className="dot" style={{ background: statusColor(friend.status) }} />
                    {statusLabel(friend.status)}
                  </span>
                  {friend.statusDescription && (
                    <span
                      className="muted"
                      title={friend.statusDescription}
                      style={{
                        fontSize: 13, lineHeight: 1.35, overflow: "hidden",
                        display: "-webkit-box", WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical", overflowWrap: "anywhere",
                      }}
                    >
                      {friend.statusDescription}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
      </>
    ),

    noticias: blockVisible("noticias") ? <DashboardNews /> : null,

    "mundos-fixados": <PinnedWorlds />,

    avatares: (
      <>
        <h3 className="section-title">
          <Shirt size={17} /> {t("home.dashboard.myAvatars")}
          <button className="link" onClick={() => app.navigate({ page: "avatares" })}>
            {t("home.common.seeAll")} <ChevronRight size={14} />
          </button>
        </h3>
        {app.avatars.length === 0 ? (
          <Empty title={t("home.dashboard.noAvatars")} />
        ) : (
          <div className="home-row home-row-media">
            {app.avatars.slice(0, 10).map((a) => (
              <div key={a.id} className="home-row-item">
                <AvatarCard avatar={a} />
              </div>
            ))}
          </div>
        )}
      </>
    ),

    mundos: (
      <>
        <h3 className="section-title">
          <Globe size={17} /> {t("home.dashboard.myWorlds")}
          <button className="link" onClick={() => app.navigate({ page: "mundos" })}>
            {t("home.common.seeAll")} <ChevronRight size={14} />
          </button>
        </h3>
        {app.worlds.length === 0 ? (
          <Empty title={t("home.dashboard.noWorlds")} />
        ) : (
          <div className="home-row home-row-media">
            {app.worlds.slice(0, 10).map((w) => (
              <div key={w.id} className="home-row-item">
                <WorldCard world={w} />
              </div>
            ))}
          </div>
        )}
      </>
    ),

    projetos: (
      <>
        <h3 className="section-title">
          <Boxes size={17} /> {t("home.dashboard.alcomProjects")}
          <button className="link" onClick={() => app.navigate({ page: "alcom" })}>
            {t("home.dashboard.openAlcom")} <ChevronRight size={14} />
          </button>
        </h3>
        {app.projects.length === 0 ? (
          <Empty title={t("home.dashboard.noProjects")} hint={t("home.dashboard.noProjectsHint")} />
        ) : (
          <div className="home-row home-row-projects">
            {app.projects.slice(0, 8).map((p) => (
              <button
                key={p.path}
                className="card home-project-card"
                onClick={() => app.openProject(p.path)}
                title={p.path}
              >
                <span className="home-project-top">
                  <Gamepad2 size={22} />
                  <strong>{p.name}</strong>
                  <ChevronRight size={16} />
                </span>
                <span className="muted">
                  {t("home.dashboard.projectMeta", {
                    count: p.packageCount,
                    version: p.unityVersion || "—",
                  })}
                </span>
                <span className="muted small-text">
                  {t("home.dashboard.projectModified", { date: fmtDate(p.modified) })}
                </span>
              </button>
            ))}
          </div>
        )}
      </>
    ),
  };

  return (
    <div className="page wide">
      <div className="page-head">
        <div>
          <h2>
            <Home size={26} /> {t("home.dashboard.title")}
          </h2>
          <p className="muted">{t("home.dashboard.subtitle")}</p>
        </div>
        <div className="head-actions">
          <RefreshIndicator lastUpdated={lastUpdated} refreshing={refreshing} />
          <button
            className="btn icon-only-btn"
            title={t("home.common.refreshAll")}
            aria-label={t("home.common.refreshAll")}
            disabled={refreshing}
            onClick={refreshAll}
          >
            <RefreshCw size={16} className={refreshing ? "spin" : ""} />
          </button>
          <button className="btn primary" onClick={launch}>
            <Play size={16} /> {t("home.dashboard.openVrchat")}
          </button>
        </div>
      </div>

      {blocks
        .filter((block) => block.visible)
        .map((block) => (
          <div key={block.id} className={`dashboard-block dashboard-block-${block.id}`}>
            {sections[block.id]}
          </div>
        ))}
    </div>
  );
}

/** Notícias da tela inicial: uma linha horizontal de cards (a página tem todas). */
function DashboardNews() {
  const app = useApp();
  const [items, setItems] = useState<NewsItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .newsFeed(false)
      .then((feed) => {
        if (!alive) return;
        setItems(feed?.items || []);
        setFailed(false);
      })
      .catch(() => {
        if (!alive) return;
        setItems([]);
        setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const open = (link: string) =>
    api.openUrl(link).catch((e) => app.toast("erro", errMsg(e)));

  return (
    <>
      <h3 className="section-title">
        <Newspaper size={17} /> {t("home.common.news")}
        <button className="link" onClick={() => app.navigate({ page: "noticias" })}>
          {t("home.common.seeAllFeminine")} <ChevronRight size={14} />
        </button>
      </h3>
      {items === null ? (
        <div className="home-row" aria-busy="true">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton home-news-skeleton" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Empty
          icon={<Rss size={28} />}
          title={t("home.common.noNews")}
          hint={failed ? t("home.dashboard.newsSourcesFailed") : t("home.common.newsEmptyHint")}
        />
      ) : (
        <div className="home-row home-row-news">
          {items.slice(0, 8).map((item, i) => (
            <button
              key={`${item.link}-${i}`}
              className="card home-news-card"
              onClick={() => open(item.link)}
              title={t("home.common.openItem", { title: item.title })}
            >
              <SmartImg sources={[item.image]} alt="" className="home-news-thumb" fallbackLabel="" />
              <span className="home-news-text">
                <strong className="home-news-title">{item.title}</strong>
                <span className="home-news-meta">
                  {item.date && (
                    <span>
                      <CalendarDays size={13} /> {fmtDate(item.date)}
                    </span>
                  )}
                  {item.source && (
                    <span>
                      <Rss size={13} /> {item.source}
                    </span>
                  )}
                  <ExternalLink size={13} />
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** Mundos fixados (até 4): entrar numa instância pública nova, ver ou desfixar. */
function PinnedWorlds() {
  const app = useApp();
  const pinnedIds = pinnedWorldsOf(app.settings);
  const known = new Map<string, VrcWorld>();
  for (const w of [...app.worlds, ...app.favWorlds]) known.set(w.id, w);
  // Detalhes buscados para fixados que não estão nas listas locais;
  // null = já tentamos e não veio (não refaz a busca em loop).
  const [fetched, setFetched] = useState<Record<string, VrcWorld | null>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const pinnedKey = pinnedIds.join(",");
  const knownKey = pinnedIds.filter((id) => known.has(id)).join(",");

  useEffect(() => {
    const missing = pinnedKey
      .split(",")
      .filter((id) => id && !knownKey.split(",").includes(id) && !(id in fetched));
    if (missing.length === 0) return;
    let alive = true;
    Promise.all(
      missing.map((id) =>
        api
          .worldDetails(id)
          .then((w) => [id, w] as const)
          .catch(() => [id, null] as const)
      )
    ).then((entries) => {
      if (alive) setFetched((prev) => ({ ...prev, ...Object.fromEntries(entries) }));
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinnedKey, knownKey, fetched]);

  // Mesmo padrão da página do mundo: instância pública nova com número
  // aleatório, aberta direto no VRChat.
  const enter = async (world: VrcWorld) => {
    setBusy(`enter:${world.id}`);
    try {
      const instance = `${Math.floor(10000 + Math.random() * 90000)}`;
      await api.launchWorld(world.id, instance);
      app.toast("ok", t("home.dashboard.openingWorld"));
    } catch (err) {
      app.toast("erro", errMsg(err));
    } finally {
      setBusy(null);
    }
  };

  const unpin = async (worldId: string) => {
    setBusy(`unpin:${worldId}`);
    try {
      await togglePinnedWorld(app, worldId);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <h3 className="section-title">
        <Pin size={17} /> {t("home.dashboard.pinnedWorldsTitle")}
        <span className="count">({fmtNumber(pinnedIds.length)}/4)</span>
        <button className="link" onClick={() => app.navigate({ page: "mundos" })}>
          {t("home.dashboard.seeWorlds")} <ChevronRight size={14} />
        </button>
      </h3>
      {pinnedIds.length === 0 ? (
        <Empty
          icon={<Pin size={28} />}
          title={t("home.dashboard.noPinnedWorlds")}
          hint={t("home.dashboard.noPinnedWorldsHint")}
        />
      ) : (
        <div className="home-row home-row-pinned">
          {pinnedIds.map((id) => {
            const world = known.get(id) || fetched[id] || null;
            if (!world) {
              const loading = !(id in fetched);
              return (
                <div key={id} className="card pinned-world-card" style={{ position: "relative" }}>
                  {loading ? (
                    <div className="skeleton pinned-world-skeleton" aria-busy="true" />
                  ) : (
                    <Empty title={t("home.dashboard.worldUnavailable")} hint={t("home.dashboard.worldLoadFailed")} />
                  )}
                  <PinCorner busy={busy === `unpin:${id}`} onClick={() => unpin(id)} />
                </div>
              );
            }
            return (
              <div key={id} className="card pinned-world-card" style={{ position: "relative" }}>
                <PinCorner
                  busy={busy === `unpin:${world.id}`}
                  label={t("home.dashboard.unpinWorld", { name: world.name })}
                  onClick={() => unpin(world.id)}
                />
                <button
                  className="pinned-world-main"
                  onClick={() => app.openWorld(world.id)}
                  title={t("home.dashboard.seeWorldNamed", { name: world.name })}
                >
                  <VrcImage item={world} className="pinned-world-img" />
                  <strong>{world.name}</strong>
                  {world.authorName && (
                    <span className="muted small-text">{t("home.common.byAuthor", { name: world.authorName })}</span>
                  )}
                </button>
                <div className="pinned-world-actions">
                  <button
                    className="btn small primary"
                    disabled={busy === `enter:${world.id}`}
                    onClick={() => enter(world)}
                  >
                    {busy === `enter:${world.id}` ? (
                      <Loader2 className="spin" size={14} />
                    ) : (
                      <LogIn size={14} />
                    )}
                    {t("home.common.enter")}
                  </button>
                  <button className="btn small" onClick={() => app.openWorld(world.id)}>
                    <Eye size={14} /> {t("home.dashboard.seeWorld")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}


/** Alfinete preenchido no canto do card fixado: clique desfixa. */
function PinCorner({
  busy,
  label,
  onClick,
}: {
  busy: boolean;
  label?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      title={t("home.dashboard.unpinFromHome")}
      aria-label={label || t("home.dashboard.unpinFromHome")}
      aria-pressed={true}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      style={{
        position: "absolute", top: 8, right: 8, zIndex: 4, display: "grid",
        placeItems: "center", width: 30, height: 30, borderRadius: "50%",
        background: "var(--accent)", color: "#fff", border: "none", cursor: "pointer",
        boxShadow: "0 4px 14px rgba(0,0,0,.35)",
      }}
    >
      {busy ? <Loader2 className="spin" size={15} /> : <Pin size={15} fill="currentColor" />}
    </button>
  );
}

const STATUS_OPTIONS: { value: string; labelKey: string }[] = [
  { value: "active", labelKey: "home.dashboard.statusActive" },
  { value: "join me", labelKey: "home.dashboard.statusJoinMe" },
  { value: "ask me", labelKey: "home.dashboard.statusAskMe" },
  { value: "busy", labelKey: "home.dashboard.statusBusy" },
  { value: "offline", labelKey: "home.dashboard.statusOffline" },
];

/** Chip de status do próprio usuário na home: clique abre o menu de troca. */
function StatusChanger() {
  const app = useApp();
  const user = app.user;
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(user.status || "offline");
  const [desc, setDesc] = useState(user.statusDescription || "");
  const [busy, setBusy] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) {
      setStatus(user.status || "offline");
      setDesc(user.statusDescription || "");
    }
  }, [open, user.status, user.statusDescription]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open]);

  const save = async (nextStatus: string, nextDesc: string, closeAfter: boolean) => {
    setBusy(true);
    try {
      const fresh: any = await api.updateProfile(user.id, {
        status: nextStatus,
        statusDescription: nextDesc,
      });
      setStatus(nextStatus);
      setDesc(nextDesc);
      if (fresh && fresh.id) await app.refreshUser(fresh);
      else await app.refreshUser();
      app.toast("ok", t("home.dashboard.statusUpdated"));
      if (closeAfter) setOpen(false);
    } catch (err) {
      app.toast("erro", t("home.dashboard.statusUpdateFailed", { error: errMsg(err) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <span ref={wrapRef} style={{ position: "relative", display: "inline-flex" }}>
      <button
        type="button"
        className="btn small ghost"
        style={{ padding: "4px 8px", gap: 7 }}
        title={t("home.dashboard.changeMyStatus")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          if (!open) {
            // fixed: o hero tem overflow:hidden e cortaria o menu.
            const r = wrapRef.current?.getBoundingClientRect();
            if (r) {
              setPos({
                left: Math.max(8, Math.min(r.left, window.innerWidth - 276)),
                top: Math.min(r.bottom + 6, window.innerHeight - 320),
              });
            }
          }
          setOpen((v) => !v);
        }}
      >
        <span className="dot" style={{ background: statusColor(status) }} />
        <strong>{statusLabel(status)}</strong>
        {desc && (
          <span
            className="muted"
            style={{
              maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            — {desc}
          </span>
        )}
        <ChevronDown size={14} />
      </button>
      {open && pos && (
        <span
          role="menu"
          style={{
            position: "fixed", top: pos.top, left: pos.left, zIndex: 200,
            width: 268, background: "var(--surface)", color: "var(--text)",
            border: "1px solid var(--border)", borderRadius: 12,
            boxShadow: "0 18px 44px rgba(0,0,0,.35)", padding: 6,
            display: "flex", flexDirection: "column", textAlign: "left",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="menuitemradio"
              aria-checked={status === opt.value}
              className="btn small ghost"
              style={{ justifyContent: "flex-start", gap: 8 }}
              disabled={busy}
              onClick={() => void save(opt.value, desc, false)}
            >
              <span className="dot" style={{ background: statusColor(opt.value) }} />
              {t(opt.labelKey)}
              {status === opt.value &&
                (busy ? (
                  <Loader2 className="spin" size={14} style={{ marginLeft: "auto" }} />
                ) : (
                  <Check size={14} style={{ marginLeft: "auto" }} />
                ))}
            </button>
          ))}
          <span style={{ height: 1, background: "var(--border)", margin: "5px 4px" }} />
          <label
            className="muted small-text"
            style={{ padding: "2px 10px 4px", fontWeight: 700 }}
            htmlFor="dashboard-status-desc"
          >
            {t("home.dashboard.statusMessage")}
          </label>
          <span style={{ display: "flex", gap: 6, padding: "0 4px 4px" }}>
            <input
              id="dashboard-status-desc"
              value={desc}
              maxLength={128}
              placeholder={t("home.dashboard.statusMessagePlaceholder")}
              disabled={busy}
              style={{
                flex: 1, minWidth: 0, background: "var(--bg-soft)",
                border: "1px solid var(--border)", borderRadius: 8, padding: "7px 9px",
              }}
              onChange={(e) => setDesc(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") void save(status, desc, true);
              }}
            />
            <button
              type="button"
              className="btn small primary"
              disabled={busy}
              onClick={() => void save(status, desc, true)}
            >
              {busy ? <Loader2 className="spin" size={14} /> : t("home.common.save")}
            </button>
          </span>
        </span>
      )}
    </span>
  );
}

/** Indicador discreto do auto-refresh ("atualizando… / atualizado há Xs"). */
function RefreshIndicator({
  lastUpdated,
  refreshing,
}: {
  lastUpdated: number | null;
  refreshing: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (lastUpdated === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [lastUpdated]);
  const label = refreshing
    ? t("home.dashboard.refreshing")
    : lastUpdated === null
      ? t("home.dashboard.refreshesEvery30s")
      : t("home.dashboard.updatedRelative", { relative: fmtRelative(lastUpdated) });
  void now; // mantém o tick de 1s p/ o tempo relativo andar
  return (
    <span className="dashboard-refresh-status muted small-text" aria-live="polite">
      {refreshing && <Loader2 size={13} className="spin" />}
      {label}
    </span>
  );
}
