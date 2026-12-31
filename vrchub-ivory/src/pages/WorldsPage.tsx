import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Compass,
  Sparkles,
  Shirt,
  Gamepad2,
  Coffee,
  ChevronRight,
  ChevronLeft,
  Activity,
  CalendarDays,
  ExternalLink,
  Eye,
  Flame,
  Globe,
  Hash,
  Heart,
  Loader2,
  LogIn,
  MapPin,
  Pencil,
  Pin,
  PinOff,
  Play,
  RefreshCw,
  Save,
  Search,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import { api, VrcUser, VrcWorld } from "../api";
import { FavoriteHeart } from "../favoriteHeart";
import {
  AuthorLink,
  Empty,
  PlatformIcons,
  cleanInstanceName,
  groupIdOfInstance,
  instanceNumberOf,
  useGroupName,
  SkeletonGrid,
  Tabs,
  VrcImage,
  errMsg,
  extApi,
  instanceTypeLabel,
  mergeUser,
  pinnedWorldsOf,
  prettyTags,
  publicTags,
  togglePinnedWorld,
  regionLabel,
  releaseLabel,
  unityPlatforms,
  useApp,
  type WorldInstance,
} from "../lib";
import { t, fmtNumber, fmtDate } from "../i18n";

type Tab = "descobrir" | "meus" | "favoritos";
type InstanceType = "public" | "friends+" | "friends" | "invite";

export function WorldCard({ world, onFavoriteChanged }: { world: VrcWorld; onFavoriteChanged?: () => void | Promise<void> }) {
  const app = useApp();
  const isFav = app.favWorlds.some((w) => w.id === world.id);
  const isPinned = pinnedWorldsOf(app.settings).includes(world.id);
  return (
    <div
      className="card media clickable"
      role="button"
      tabIndex={0}
      onClick={() => app.openWorld(world.id)}
      onKeyDown={(e) => e.key === "Enter" && app.openWorld(world.id)}
    >
      <span className="media-img-wrap">
        <VrcImage item={world} className="card-img wide" />
        <button
          type="button"
          className={`pin-corner${isPinned ? " active" : ""}`}
          title={isPinned ? t("content.worlds.unpinTitle") : t("content.worlds.pinTitle")}
          aria-label={isPinned ? t("content.worlds.unpinAria", { name: world.name }) : t("content.worlds.pinAria", { name: world.name })}
          aria-pressed={isPinned}
          onClick={(e) => {
            e.stopPropagation();
            void togglePinnedWorld(app, world.id);
          }}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {isPinned ? <PinOff size={15} /> : <Pin size={15} />}
        </button>
      </span>
      <FavoriteHeart kind="world" id={world.id} isFav={isFav} onChanged={onFavoriteChanged} />
      <strong>{world.name}</strong>
      <AuthorLink authorId={world.authorId} authorName={world.authorName} />
      <div className="card-footer">
        <div className="card-platform-row">
          <PlatformIcons platforms={unityPlatforms(world)} />
          {typeof world.occupants === "number" && world.occupants > 0 && (
            <span className="badge-soft">
              <Users size={11} /> {t("content.worlds.nowCount", { count: fmtNumber(world.occupants) })}
            </span>
          )}
        </div>
        {world.releaseStatus && (
          <div className="badges" style={{ margin: 0 }}>
            <span className={`badge-soft${world.releaseStatus === "public" ? " ok" : ""}`}>
              <Globe size={11} /> {releaseLabel(world.releaseStatus)}
            </span>
          </div>
        )}
        <span className="stat-line">
          {typeof world.visits === "number" && (
            <span><Eye size={13} /> {t("content.common.visitsCount", { count: world.visits, countFmt: fmtNumber(world.visits) })}</span>
          )}
          {typeof world.favorites === "number" && (
            <span><Heart size={13} /> {fmtNumber(world.favorites)}</span>
          )}
          {world.capacity ? (
            <span><Users size={13} /> {fmtNumber(world.capacity)}</span>
          ) : null}
          {(world.heat ?? world.popularity) != null && (
            <span><Flame size={13} /> {fmtNumber(world.heat ?? world.popularity)}</span>
          )}
        </span>
      </div>
    </div>
  );
}

export default function WorldsPage({ worldId }: { worldId?: string }) {
  if (worldId) return <WorldDetail worldId={worldId} />;
  return <WorldList />;
}

function WorldList() {
  const app = useApp();
  // Descobrir mundos é a primeira aba e a que abre por padrão: mundos
  // públicos populares, com a busca integrada (sem aba duplicada).
  const [tab, setTab] = useState<Tab>("descobrir");
  const [query, setQuery] = useState("");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [sort, setSort] = useState("popularity");
  const [results, setResults] = useState<VrcWorld[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  // Recarrega as fileiras de categorias (busca vazia / botão Atualizar).
  const [discoverRefresh, setDiscoverRefresh] = useState(0);

  // Busca integrada: com termo, mostra a grade de resultados; sem
  // termo, a aba mostra as fileiras de categorias. "visits" ordena
  // localmente os resultados por visitas.
  const loadDiscover = async (term: string, sortBy: string) => {
    setSearching(true);
    setDiscoverError(null);
    try {
      const apiSort = sortBy === "visits" ? "popularity" : sortBy;
      const found = (await api.searchWorlds(term.trim(), apiSort)) || [];
      const list = Array.isArray(found) ? [...found] : [];
      if (sortBy === "visits") {
        list.sort((a, b) => (b.visits || 0) - (a.visits || 0));
      }
      setResults(list);
      setSearchedQuery(term.trim());
    } catch (err) {
      setResults(null);
      setDiscoverError(errMsg(err));
    } finally {
      setSearching(false);
    }
  };

  const search = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim()) {
      setSearchedQuery("");
      setResults(null);
      setDiscoverError(null);
      setDiscoverRefresh((k) => k + 1);
      return;
    }
    loadDiscover(query, sort);
  };

  const clearSearch = () => {
    setQuery("");
    setSearchedQuery("");
    setResults(null);
    setDiscoverError(null);
  };

  const changeSort = (next: string) => {
    setSort(next);
    if (searchedQuery) loadDiscover(searchedQuery, next);
  };

  const local = tab === "meus" ? app.worlds : app.favWorlds;
  const shownLocal = filter
    ? local.filter((w) => (w.name || "").toLowerCase().includes(filter.toLowerCase()))
    : local;

  return (
    <div className="page wide">
      <div className="page-head">
        <div>
          <h2><Globe size={26} /> {t("content.worlds.title")}</h2>
          <p className="muted">{t("content.worlds.subtitle")}</p>
        </div>
        <div className="head-actions">
          <button
            className="btn"
            onClick={() => {
              if (tab !== "descobrir") app.refreshWorlds();
              else if (searchedQuery) loadDiscover(searchedQuery, sort);
              else setDiscoverRefresh((k) => k + 1);
            }}
          >
            <RefreshCw size={16} className={searching && tab === "descobrir" ? "spin" : ""} /> {t("content.common.refresh")}
          </button>
        </div>
      </div>

      <div className="tabs-row">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "descobrir", label: (<><Compass size={15} /> {t("content.worlds.tabDiscover")}</>) },
            { id: "meus", label: (<><Globe size={15} /> {t("content.worlds.tabMine", { count: fmtNumber(app.worlds.length) })}</>) },
            { id: "favoritos", label: (<><Heart size={15} /> {t("content.common.favoritesCount", { count: fmtNumber(app.favWorlds.length) })}</>) },
          ]}
        />
      </div>

      {tab !== "descobrir" ? (
        <>
          <div className="toolbar">
            <label className="search">
              <Search size={16} />
              <input placeholder={t("content.common.filterByName")} value={filter} onChange={(e) => setFilter(e.target.value)} />
            </label>
          </div>
          {shownLocal.length === 0 ? (
            <Empty
              title={tab === "meus" ? t("content.worlds.emptyMineTitle") : t("content.avatars.emptyFavoritesTitle")}
              hint={tab === "meus" ? t("content.worlds.emptyMineHint") : t("content.worlds.emptyFavoritesHint")}
            />
          ) : (
            <div className="grid">
              {shownLocal.map((w) => (
                <WorldCard key={w.id} world={w} />
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <form className="toolbar" onSubmit={search}>
            <label className="search grow">
              <Search size={16} />
              <input
                placeholder={t("content.worlds.searchPlaceholder")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select value={sort} onChange={(e) => changeSort(e.target.value)} aria-label={t("content.common.sortBy")}>
              <option value="popularity">{t("content.worlds.sortPopularity")}</option>
              <option value="heat">{t("content.worlds.sortHeat")}</option>
              <option value="visits">{t("content.worlds.sortVisits")}</option>
              <option value="favorites">{t("content.common.favorites")}</option>
              <option value="updated">{t("content.common.updated")}</option>
            </select>
            <button className="btn primary" disabled={searching}>
              {searching ? <Loader2 className="spin" size={16} /> : <Search size={16} />} {t("content.common.search")}
            </button>
            {searchedQuery && (
              <button type="button" className="btn ghost" disabled={searching} onClick={clearSearch}>
                {t("content.worlds.clear")}
              </button>
            )}
          </form>
          {!searchedQuery && !searching ? (
            <DiscoverCategories refreshKey={discoverRefresh} />
          ) : searching && results === null ? (
            <SkeletonGrid />
          ) : discoverError ? (
            <>
              <Empty
                icon={<Compass size={28} />}
                title={t("content.worlds.loadErrorTitle")}
                hint={discoverError}
              />
              <div className="empty-actions wrap-actions">
                <button
                  className="btn primary"
                  disabled={searching}
                  onClick={() => loadDiscover(searchedQuery, sort)}
                >
                  <RefreshCw size={16} className={searching ? "spin" : ""} /> {t("content.common.tryAgain")}
                </button>
              </div>
            </>
          ) : !results || results.length === 0 ? (
            <Empty
              icon={<Compass size={28} />}
              title={t("content.common.nothingFound")}
              hint={t("content.common.tryOtherTerm")}
            />
          ) : (
            <div className="grid">
              {results.map((w) => (
                <WorldCard key={w.id} world={w} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Descobrir mundos: fileiras horizontais por categoria (como no site).
// Categorias sazonais do site são curadoria interna, não exposta pela
// API — não são reproduzidas aqui.
// ---------------------------------------------------------------------------

const DISCOVER_CATEGORIES: { id: string; labelKey: string; icon: ReactNode }[] = [
  { id: "destaque", labelKey: "content.worlds.discover.featured", icon: <Star size={17} /> },
  { id: "populares", labelKey: "content.common.popular", icon: <Flame size={17} /> },
  { id: "ativos", labelKey: "content.worlds.discover.activeNow", icon: <Activity size={17} /> },
  { id: "novos", labelKey: "content.worlds.discover.newAndNotable", icon: <Sparkles size={17} /> },
  { id: "avatar", labelKey: "content.worlds.discover.avatarWorlds", icon: <Shirt size={17} /> },
  { id: "jogos", labelKey: "content.worlds.discover.games", icon: <Gamepad2 size={17} /> },
  { id: "relaxar", labelKey: "content.worlds.discover.relaxAndSocialize", icon: <Coffee size={17} /> },
];

function DiscoverCategories({ refreshKey }: { refreshKey: number }) {
  return (
    <div className="discover-categories">
      {DISCOVER_CATEGORIES.map((category) => (
        <DiscoverRow
          key={category.id}
          category={category.id}
          label={t(category.labelKey)}
          icon={category.icon}
          refreshKey={refreshKey}
        />
      ))}
    </div>
  );
}

/** Jogadores online no mundo (total, ou públicos + privados). */
function occupantsOf(world: VrcWorld): number | null {
  if (typeof world.occupants === "number") return world.occupants;
  const pub = typeof world.publicOccupants === "number" ? world.publicOccupants : null;
  const priv = typeof world.privateOccupants === "number" ? world.privateOccupants : null;
  if (pub === null && priv === null) return null;
  return (pub || 0) + (priv || 0);
}

function DiscoverCard({ world }: { world: VrcWorld }) {
  const app = useApp();
  const occupants = occupantsOf(world);
  return (
    <button
      type="button"
      className="card discover-card"
      onClick={() => app.openWorld(world.id)}
      title={world.name}
    >
      <VrcImage item={world} className="discover-thumb" />
      <strong className="discover-name">{world.name}</strong>
      <span className="discover-meta">
        <span className="discover-occupants">
          <Users size={13} />
          {occupants === null
            ? t("content.worlds.discover.onlineUnknown")
            : occupants === 0
              ? t("content.worlds.discover.nobodyNow")
              : t("content.worlds.discover.onlineCount", { count: fmtNumber(occupants) })}
        </span>
        {world.authorName && (
          <span className="muted discover-author">{t("content.common.byName", { name: world.authorName })}</span>
        )}
      </span>
    </button>
  );
}

function DiscoverRow({
  category,
  label,
  icon,
  refreshKey,
}: {
  category: string;
  label: string;
  icon: ReactNode;
  refreshKey: number;
}) {
  const [worlds, setWorlds] = useState<VrcWorld[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  // Cada categoria carrega sozinha: falha ou vazio numa não afeta as outras.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    api
      .discoverWorlds(category)
      .then((found) => {
        if (!alive) return;
        setWorlds(Array.isArray(found) ? found : []);
      })
      .catch((err) => {
        if (!alive) return;
        setWorlds(null);
        setError(errMsg(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [category, refreshKey, attempt]);

  const updateArrows = () => {
    const el = scrollRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    updateArrows();
    window.addEventListener("resize", updateArrows);
    return () => window.removeEventListener("resize", updateArrows);
  }, [worlds]);

  const scrollBy = (direction: 1 | -1) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(320, el.clientWidth * 0.8), behavior: "smooth" });
  };

  // Categoria vazia é omitida (ex.: tag sem resultados).
  if (!loading && !error && worlds !== null && worlds.length === 0) return null;

  return (
    <section className="discover-row">
      <div className="discover-row-head">
        <h3 className="section-title discover-title">
          {icon} {label}
        </h3>
        <span className="discover-arrows">
          <button
            type="button"
            className="btn small icon-only-btn"
            disabled={!canLeft}
            title={t("content.worlds.discover.scrollLeft", { label })}
            aria-label={t("content.worlds.discover.scrollLeft", { label })}
            onClick={() => scrollBy(-1)}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            className="btn small icon-only-btn"
            disabled={!canRight}
            title={t("content.worlds.discover.scrollRight", { label })}
            aria-label={t("content.worlds.discover.scrollRight", { label })}
            onClick={() => scrollBy(1)}
          >
            <ChevronRight size={16} />
          </button>
        </span>
      </div>
      {loading && worlds === null ? (
        <div className="discover-scroll" aria-busy="true">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="skeleton discover-skeleton" />
          ))}
        </div>
      ) : error ? (
        <div className="discover-error">
          <span className="muted">{t("content.worlds.discover.categoryLoadError")}</span>
          <button
            type="button"
            className="btn small"
            disabled={loading}
            onClick={() => setAttempt((k) => k + 1)}
          >
            <RefreshCw size={14} className={loading ? "spin" : ""} /> {t("content.common.tryAgain")}
          </button>
        </div>
      ) : (
        <div className="discover-scroll" ref={scrollRef} onScroll={updateArrows}>
          {(worlds || []).map((world) => (
            <DiscoverCard key={world.id} world={world} />
          ))}
        </div>
      )}
    </section>
  );
}

function makeInstance(type: InstanceType, myId: string): string {
  const n = Math.floor(10000 + Math.random() * 90000);
  switch (type) {
    case "friends+":
      return `${n}~hidden(${myId})`;
    case "friends":
      return `${n}~friends(${myId})`;
    case "invite":
      return `${n}~private(${myId})~canRequestInvite`;
    default:
      return `${n}`;
  }
}

function WorldDetail({ worldId }: { worldId: string }) {
  const app = useApp();
  const known = app.worlds.find((w) => w.id === worldId) || app.favWorlds.find((w) => w.id === worldId) || null;
  const [world, setWorld] = useState<VrcWorld | null>(known);
  const [author, setAuthor] = useState<VrcUser | null>(null);
  const [loading, setLoading] = useState(!known);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [favLocal, setFavLocal] = useState<boolean | null>(null);
  const [instanceType, setInstanceType] = useState<InstanceType>("public");

  useEffect(() => {
    let alive = true;
    setWorld(known);
    setAuthor(null);
    setEditing(false);
    setFavLocal(null);
    setLoading(!known);
    api
      .worldDetails(worldId)
      .then((w) => {
        if (!alive) return;
        setWorld((prev) => mergeUser(prev || known, w));
        if (w.authorId) api.userProfile(w.authorId).then((u) => alive && setAuthor(u)).catch(() => {});
      })
      .catch((err) => alive && app.toast("erro", errMsg(err)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId]);

  if (!world) {
    return (
      <div className="page">
        <button className="btn ghost back-btn" onClick={app.goBack}>
          <ArrowLeft size={16} /> {t("content.common.back")}
        </button>
        {loading ? (
          <div className="boot inline">
            <Loader2 className="spin" size={28} /> {t("content.common.loadingWorld")}
          </div>
        ) : (
          <Empty title={t("content.worlds.notFound")} />
        )}
      </div>
    );
  }

  const isOwn = world.authorId === app.user.id;
  const isFav = favLocal !== null ? favLocal : app.favWorlds.some((w) => w.id === world.id);
  const isPinned = pinnedWorldsOf(app.settings).includes(world.id);

  const run = async (key: string, fn: () => Promise<void>, okText?: string) => {
    setBusy(key);
    try {
      await fn();
      if (okText) app.toast("ok", okText);
    } catch (err) {
      app.toast("erro", errMsg(err));
    } finally {
      setBusy(null);
    }
  };

  const launch = (type: InstanceType) =>
    run(
      "launch",
      () => api.launchWorld(world.id, makeInstance(type, app.user.id)).then(() => {}),
      t("content.worlds.launchToast")
    );

  const remove = async () => {
    const yes = await app.confirm({
      title: t("content.worlds.deleteTitle"),
      message: t("content.common.deleteConfirmMessage", { name: world.name }),
      confirmLabel: t("content.worlds.deleteTitle"),
      danger: true,
    });
    if (!yes) return;
    await run(
      "delete",
      async () => {
        await api.deleteWorld(world.id);
        await app.refreshWorlds();
        app.goBack();
      },
      t("content.worlds.deletedToast")
    );
  };

  return (
    <div className="page">
      <button className="btn ghost back-btn" onClick={app.goBack}>
        <ArrowLeft size={16} /> {t("content.common.back")}
      </button>

      <section className="card detail-head">
        <VrcImage item={world} className="detail-img wide" />
        <div className="detail-info">
          <h2>{world.name}</h2>
          <p className="author-line">
            {t("content.common.by")} <AuthorLink authorId={world.authorId} authorName={world.authorName} author={author} size={30} />
          </p>
          <div className="badges">
            {world.releaseStatus && (
              <span className={`badge-soft${world.releaseStatus === "public" ? " ok" : ""}`}>
                <Globe size={11} /> {releaseLabel(world.releaseStatus)}
              </span>
            )}
            <PlatformIcons platforms={unityPlatforms(world)} />
          </div>
          {world.description && <p className="bio">{world.description}</p>}
          <div className="stat-tiles">
            {world.capacity != null && (
              <div className="stat-tile">
                <Users size={17} />
                <strong>{fmtNumber(world.capacity)}</strong>
                <span>{t("content.common.capacity")}</span>
              </div>
            )}
            {typeof world.visits === "number" && (
              <div className="stat-tile">
                <Eye size={17} />
                <strong>{fmtNumber(world.visits)}</strong>
                <span>{t("content.worlds.visitsLabel")}</span>
              </div>
            )}
            {typeof world.favorites === "number" && (
              <div className="stat-tile">
                <Heart size={17} />
                <strong>{fmtNumber(world.favorites)}</strong>
                <span>{t("content.common.favorites")}</span>
              </div>
            )}
            {(world.heat ?? world.popularity) != null && (
              <div className="stat-tile">
                <Flame size={17} />
                <strong>{fmtNumber(world.heat ?? world.popularity)}</strong>
                <span>{t("content.worlds.popularity")}</span>
              </div>
            )}
            {typeof world.occupants === "number" && (
              <div className="stat-tile">
                <Users size={17} />
                <strong>{fmtNumber(world.occupants)}</strong>
                <span>{t("content.worlds.onlineNow")}</span>
              </div>
            )}
            <div className="stat-tile">
              <CalendarDays size={17} />
              <strong className="date">{fmtDate(world.created_at)}</strong>
              <span>{t("content.common.createdAt")}</span>
            </div>
            <div className="stat-tile">
              <CalendarDays size={17} />
              <strong className="date">{fmtDate(world.updated_at)}</strong>
              <span>{t("content.common.updatedAt")}</span>
            </div>
            {world.version != null && (
              <div className="stat-tile">
                <Hash size={17} />
                <strong>{world.version}</strong>
                <span>{t("content.common.version")}</span>
              </div>
            )}
          </div>
          {prettyTags(world).length > 0 && (
            <div className="chips">
              {prettyTags(world).map((t) => (
                <span key={t} className="chip">
                  {t}
                </span>
              ))}
            </div>
          )}

          <div className="instance-box">
            <label className="field inline-field">
              {t("content.worlds.instanceType")}
              <select value={instanceType} onChange={(e) => setInstanceType(e.target.value as InstanceType)}>
                <option value="public">{t("content.worlds.instancePublic")}</option>
                <option value="friends+">{t("content.worlds.instanceFriendsPlus")}</option>
                <option value="friends">{t("content.worlds.instanceFriends")}</option>
                <option value="invite">{t("content.worlds.instanceInvite")}</option>
              </select>
            </label>
            <button className="btn primary" disabled={busy === "launch"} onClick={() => launch(instanceType)}>
              {busy === "launch" ? <Loader2 className="spin" size={16} /> : <Play size={16} />}
              {t("content.worlds.createInstanceAndJoin")}
            </button>
            <button className="btn" disabled={busy === "launch"} onClick={() => launch("public")}>
              {t("content.worlds.joinPublic")}
            </button>
          </div>

          <div className="modal-actions">
            <FavoriteHeart
              kind="world"
              id={world.id}
              isFav={isFav}
              variant="inline"
              onChanged={() => {
                setFavLocal(null);
                app.refreshWorlds();
              }}
            />
            <button
              className="btn"
              disabled={busy === "pin"}
              title={isPinned ? t("content.worlds.unpinTitle") : t("content.worlds.pinTitleLimit")}
              aria-pressed={isPinned}
              onClick={() =>
                run("pin", async () => {
                  await togglePinnedWorld(app, world.id);
                })
              }
            >
              {busy === "pin" ? (
                <Loader2 className="spin" size={16} />
              ) : isPinned ? (
                <PinOff size={16} />
              ) : (
                <Pin size={16} />
              )}
              {isPinned ? t("content.worlds.unpin") : t("content.worlds.pin")}
            </button>
            <button
              className="btn ghost"
              onClick={() =>
                api.openUrl(`https://vrchat.com/home/world/${world.id}`).catch((e) => app.toast("erro", errMsg(e)))
              }
            >
              <ExternalLink size={16} /> {t("content.common.openOnSite")}
            </button>
            {isOwn && (
              <>
                <button className="btn" onClick={() => setEditing((v) => !v)}>
                  <Pencil size={16} /> {editing ? t("content.common.cancel") : t("content.common.edit")}
                </button>
                <button className="btn danger" disabled={busy === "delete"} onClick={remove}>
                  <Trash2 size={16} /> {t("content.common.delete")}
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      <WorldInstances worldId={world.id} />

      {editing && isOwn && (
        <EditWorldForm
          world={world}
          onSaved={async (updated) => {
            setEditing(false);
            if (updated) setWorld({ ...world, ...updated });
            await app.refreshWorlds();
          }}
        />
      )}
    </div>
  );
}

/**
 * Linha limpa de instância: nome de exibição (displayName/name) ou nome
 * do grupo, senão `#número`; tipo, região, lotação e Entrar.
 * Nunca mostra o código bruto (`#63339~group(grp_...)~...`).
 */
function InstanceRow({
  inst,
  joining,
  onJoin,
}: {
  inst: WorldInstance;
  joining: boolean;
  onJoin: () => void;
}) {
  const displayName = cleanInstanceName(inst);
  const groupName = useGroupName(displayName ? null : groupIdOfInstance(inst));
  const number = instanceNumberOf(inst.instanceId || inst.location);
  const title = displayName || groupName || (number ? `#${number}` : t("content.worlds.instanceFallbackName"));
  const region = regionLabel(inst.region);
  return (
    <div className="row instance-row">
      <MapPin size={18} />
      <div className="row-text">
        <strong className="instance-name">{title}</strong>
        <span className="instance-meta">
          {inst.type && <span className="badge-soft mini">{instanceTypeLabel(inst.type)}</span>}
          {region && <span className="badge-soft mini">{region}</span>}
          {number && title !== `#${number}` && (
            <span className="muted instance-number">#{number}</span>
          )}
        </span>
      </div>
      <span className="instance-users">
        <Users size={14} />
        {fmtNumber(inst.userCount)}
        {inst.capacity ? `/${fmtNumber(inst.capacity)}` : ""}
      </span>
      <button
        className="btn small primary"
        disabled={!inst.location || joining}
        onClick={onJoin}
      >
        {joining ? <Loader2 className="spin" size={14} /> : <LogIn size={14} />}
        {t("content.common.join")}
      </button>
    </div>
  );
}

function WorldInstances({ worldId }: { worldId: string }) {
  const app = useApp();
  const [instances, setInstances] = useState<WorldInstance[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setInstances((await extApi.worldInstances(worldId)) || []);
    } catch (err) {
      setError(errMsg(err));
      setInstances(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId]);

  const join = async (inst: WorldInstance) => {
    if (!inst.location) return;
    setJoining(inst.location);
    try {
      await api.joinInstance(inst.location);
      app.toast("ok", t("content.common.joiningInstance"));
    } catch (err) {
      app.toast("erro", errMsg(err));
    } finally {
      setJoining(null);
    }
  };

  return (
    <section className="card world-instances">
      <div className="world-instances-head">
        <h3>
          <Users size={17} /> {t("content.worlds.instancesTitle")}
          {instances && <span className="muted" style={{ fontWeight: 600, fontSize: 13 }}>({fmtNumber(instances.length)})</span>}
        </h3>
        <button className="btn small" disabled={loading} onClick={load}>
          <RefreshCw size={14} className={loading ? "spin" : ""} /> {t("content.common.refresh")}
        </button>
      </div>
      {loading && !instances ? (
        <div className="list" aria-busy="true">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="row skeleton skeleton-row" />
          ))}
        </div>
      ) : error ? (
        <Empty
          title={t("content.worlds.instancesListError")}
          hint={error}
        />
      ) : !instances || instances.length === 0 ? (
        <Empty title={t("content.worlds.instancesEmptyTitle")} hint={t("content.worlds.instancesEmptyHint")} />
      ) : (
        <div className="list">
          {instances.map((inst, i) => (
            <InstanceRow
              key={`${inst.location || inst.instanceId}-${i}`}
              inst={inst}
              joining={joining === inst.location}
              onJoin={() => join(inst)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function EditWorldForm({
  world,
  onSaved,
}: {
  world: VrcWorld;
  onSaved: (updated: VrcWorld | null) => Promise<void>;
}) {
  const app = useApp();
  const [name, setName] = useState(world.name || "");
  const [description, setDescription] = useState(world.description || "");
  const [releaseStatus, setReleaseStatus] = useState(world.releaseStatus || "private");
  const [capacity, setCapacity] = useState<number>(world.capacity ?? 16);
  const [tags, setTags] = useState(publicTags(world).join(", "));
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const fields: Record<string, unknown> = {};
    if (name !== (world.name || "")) fields.name = name;
    if (description !== (world.description || "")) fields.description = description;
    if (releaseStatus !== (world.releaseStatus || "private")) fields.releaseStatus = releaseStatus;
    if (capacity !== (world.capacity ?? 16)) fields.capacity = capacity;
    const tagList = tags.split(",").map((t) => t.trim()).filter(Boolean);
    if (tagList.join(",") !== publicTags(world).join(",")) fields.tags = tagList;
    if (Object.keys(fields).length === 0) {
      app.toast("ok", t("content.common.nothingChanged"));
      return;
    }
    setBusy(true);
    try {
      const updated = await api.updateWorld(world.id, fields);
      app.toast("ok", t("content.worlds.updatedToast"));
      await onSaved(updated || { ...world, ...fields });
    } catch (err) {
      app.toast("erro", errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card edit-form" onSubmit={save}>
      <h3>{t("content.worlds.editTitle")}</h3>
      <label className="field">
        {t("content.common.name")}
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} required />
      </label>
      <label className="field">
        {t("content.common.description")}
        <textarea value={description} rows={4} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div className="form-row">
        <label className="field">
          {t("content.common.visibility")}
          <select value={releaseStatus} onChange={(e) => setReleaseStatus(e.target.value)}>
            <option value="public">{t("content.common.public")}</option>
            <option value="private">{t("content.common.private")}</option>
          </select>
        </label>
        <label className="field">
          {t("content.common.capacity")}
          <input
            type="number"
            min={1}
            max={80}
            value={capacity}
            onChange={(e) => setCapacity(parseInt(e.target.value, 10) || 0)}
          />
        </label>
      </div>
      <label className="field">
        {t("content.worlds.tagsLabel")}
        <input type="text" value={tags} onChange={(e) => setTags(e.target.value)} placeholder={t("content.worlds.tagsPlaceholder")} />
      </label>
      <button className="btn primary" disabled={busy}>
        {busy ? <Loader2 className="spin" size={16} /> : <Save size={16} />} {t("content.worlds.saveChanges")}
      </button>
    </form>
  );
}
