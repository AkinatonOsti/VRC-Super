import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  FolderHeart,
  Globe,
  Heart,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shirt,
  Star,
  Trash2,
  Users,
} from "lucide-react";
import { api, FavoriteKind } from "../api";
import { fmtNumber, t } from "../i18n";
import {
  Empty,
  LocationLine,
  PersonAvatar,
  SkeletonGrid,
  Tabs,
  UserChips,
  errMsg,
  groupFavorites,
  useApp,
} from "../lib";
import { AvatarCard } from "./AvatarsPage";
import { FavoriteHeart } from "../favoriteHeart";
import { WorldCard } from "./WorldsPage";

type Tab = "avatar" | "world" | "friend";

// Contrato novo (backend em paralelo): bibliotecas/grupos de favoritos.
// Tipado aqui para compilar antes e depois de o api.ts ganhar os membros;
// em runtime chama exatamente esses métodos do `api`.
const extApi = api as unknown as typeof api & {
  createFavoriteGroup: (kind: FavoriteKind, name: string) => Promise<unknown>;
  renameFavoriteGroup: (kind: FavoriteKind, group: string, name: string) => Promise<unknown>;
  deleteFavoriteGroup: (kind: FavoriteKind, group: string) => Promise<unknown>;
};

interface Library {
  /** Chave local estável (id da seção). */
  key: string;
  label: string;
  /** Identificador enviado ao backend (name, ex. "group_0", senão id). */
  identifier: string;
  /** Valores que um item pode trazer para pertencer a esta biblioteca. */
  keys: string[];
}

function prettifyLibraryName(name: string): string {
  const m = name.match(/^group_(\d+)$/i);
  if (m) return t("home.favorites.groupNumber", { count: parseInt(m[1], 10) + 1 });
  return name.replace(/[_-]+/g, " ").trim() || name;
}

/**
 * Bibliotecas a partir de api.favoriteGroups(kind). Entradas que são
 * favoritos (favoriteId + tags) não são bibliotecas: viram tags extras dos
 * itens, para o casamento item -> biblioteca funcionar.
 */
function parseLibraries(groups: Record<string, any>[] | null | undefined, kind?: Tab): {
  libraries: Library[];
  tagsById: Map<string, string[]>;
} {
  const tagsById = new Map<string, string[]>();
  const libraries: Library[] = [];
  for (const g of groups || []) {
    if (g.favoriteId && Array.isArray(g.tags)) {
      tagsById.set(String(g.favoriteId), g.tags.map(String));
      continue;
    }
    const name =
      g.name || g.displayName || g.title || (g.type && g.type !== kind ? g.type : null);
    if (!name && !g.id) continue;
    const identifier = String(g.name || g.id || name);
    libraries.push({
      key: String(g.id || identifier),
      label: g.displayName || prettifyLibraryName(String(name || identifier)),
      identifier,
      keys: [g.name, g.displayName, g.title, g.id].filter(Boolean).map(String),
    });
  }
  return { libraries, tagsById };
}

/** Biblioteca de um item, casando tags/campos de grupo (tolerante). */
function libraryOf(
  item: Record<string, any>,
  libraries: Library[],
  tagsById: Map<string, string[]>
): Library | null {
  const groupField = item.favoriteGroup ?? item.group ?? item.library;
  const fromObject =
    groupField && typeof groupField === "object"
      ? [groupField.name, groupField.displayName, groupField.id, groupField.title]
      : [groupField];
  const tags: string[] = [
    ...((item.tags as string[]) || []),
    ...(tagsById.get(String(item.id)) || []),
    ...fromObject,
    item.groupName,
    item.collection,
    item.favoriteGroupName,
    item.libraryName,
  ]
    .filter(Boolean)
    .map(String);
  return libraries.find((lib) => lib.keys.some((k) => tags.includes(k))) || null;
}

export default function FavoritesPage() {
  const app = useApp();
  const [tab, setTab] = useState<Tab>("avatar");
  const [groups, setGroups] = useState<Record<Tab, Record<string, any>[] | null>>({
    avatar: null,
    world: null,
    friend: null,
  });
  const [groupErrors, setGroupErrors] = useState<Record<Tab, string | null>>({
    avatar: null,
    world: null,
    friend: null,
  });
  const [activeLibrary, setActiveLibrary] = useState<string>("__all");
  const [query, setQuery] = useState("");
  const [libMenu, setLibMenu] = useState<null | "root" | "rename" | "delete">(null);
  const [busyLibrary, setBusyLibrary] = useState<string | null>(null);

  const loadGroups = useCallback(async (kind: FavoriteKind) => {
    try {
      const g = await api.favoriteGroups(kind);
      setGroups((prev) => ({ ...prev, [kind]: g || [] }));
      setGroupErrors((prev) => ({ ...prev, [kind]: null }));
    } catch (err) {
      setGroups((prev) => ({ ...prev, [kind]: [] }));
      setGroupErrors((prev) => ({ ...prev, [kind]: errMsg(err) }));
    }
  }, []);

  useEffect(() => {
    (["avatar", "world", "friend"] as FavoriteKind[]).forEach((kind) => loadGroups(kind));
  }, [loadGroups]);

  useEffect(() => {
    setActiveLibrary("__all");
    setQuery("");
    setLibMenu(null);
  }, [tab]);

  // Fecha o menu Bibliotecas ao clicar fora / Esc.
  useEffect(() => {
    if (!libMenu) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".fav-lib-menu-wrap")) setLibMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLibMenu(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [libMenu]);

  const favFriends = useMemo(
    () =>
      [...app.friendsOnline, ...app.friendsOffline].filter(
        (f) => app.favFriendIds.has(f.id) || f.isFavorite === true
      ),
    [app.friendsOnline, app.friendsOffline, app.favFriendIds]
  );

  const items: Record<string, any>[] =
    tab === "avatar" ? app.favAvatars : tab === "world" ? app.favWorlds : favFriends;

  const { libraries, tagsById } = useMemo(() => parseLibraries(groups[tab], tab), [groups, tab]);

  const assignment = useMemo(() => {
    const map = new Map<string, Library | null>();
    for (const item of items) map.set(String(item.id), libraryOf(item, libraries, tagsById));
    return map;
  }, [items, libraries, tagsById]);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? items.filter((i) => (i.name || i.displayName || "").toLowerCase().includes(q))
    : items;

  const countIn = (key: string) =>
    filtered.filter((item) => {
      const lib = assignment.get(String(item.id));
      return key === "__none" ? !lib : lib?.key === key;
    }).length;
  const unmatchedCount = countIn("__none");

  const sections = useMemo(
    () =>
      groupFavorites(
        filtered,
        groups[tab],
        tab === "avatar"
          ? t("home.favorites.favoriteAvatars")
          : tab === "world"
            ? t("home.favorites.favoriteWorlds")
            : t("home.favorites.favoriteFriends")
      ),
    [filtered, groups, tab]
  );

  const activeLib = libraries.find((l) => l.key === activeLibrary) || null;
  const shownItems =
    activeLibrary === "__all"
      ? null
      : filtered.filter((item) => {
          const lib = assignment.get(String(item.id));
          return activeLibrary === "__none" ? !lib : lib?.key === activeLibrary;
        });

  const refreshItems = useCallback(async () => {
    if (tab === "avatar") await app.refreshAvatars();
    else if (tab === "world") await app.refreshWorlds();
    else await app.refreshFriends();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const refresh = async () => {
    await Promise.allSettled([app.refreshAvatars(), app.refreshWorlds(), app.refreshFriends()]);
    await loadGroups(tab);
  };

  // -- Bibliotecas: criar / renomear / excluir ------------------------------

  const createLibrary = async () => {
    const name = await app.promptText({
      title: t("home.favorites.newLibrary"),
      label: t("home.favorites.libraryName"),
      placeholder: t("home.favorites.libraryNamePlaceholder"),
      confirmLabel: t("home.favorites.createLibrary"),
    });
    if (!name?.trim()) return;
    setBusyLibrary("create");
    try {
      await extApi.createFavoriteGroup(tab, name.trim());
      app.toast("ok", t("home.favorites.libraryCreated", { name: name.trim() }));
      await loadGroups(tab);
    } catch (err) {
      app.toast("erro", t("home.favorites.libraryCreateFailed", { error: errMsg(err) }));
    } finally {
      setBusyLibrary(null);
    }
  };

  const renameLibrary = async (lib: Library) => {
    const name = await app.promptText({
      title: t("home.favorites.renameLibrary"),
      label: t("home.favorites.newName"),
      initial: lib.label,
      confirmLabel: t("home.favorites.rename"),
    });
    if (!name?.trim() || name.trim() === lib.label) return;
    setBusyLibrary(`rename:${lib.key}`);
    try {
      await extApi.renameFavoriteGroup(tab, lib.identifier, name.trim());
      app.toast("ok", t("home.favorites.libraryRenamed", { name: name.trim() }));
      await loadGroups(tab);
    } catch (err) {
      app.toast("erro", t("home.favorites.libraryRenameFailed", { error: errMsg(err) }));
    } finally {
      setBusyLibrary(null);
    }
  };

  const deleteLibrary = async (lib: Library) => {
    const yes = await app.confirm({
      title: t("home.favorites.deleteLibrary"),
      message: t("home.favorites.deleteLibraryConfirm", { name: lib.label }),
      confirmLabel: t("home.favorites.deleteLibrary"),
      danger: true,
    });
    if (!yes) return;
    setBusyLibrary(`delete:${lib.key}`);
    try {
      await extApi.deleteFavoriteGroup(tab, lib.identifier);
      app.toast("ok", t("home.favorites.libraryDeleted", { name: lib.label }));
      if (activeLibrary === lib.key) setActiveLibrary("__all");
      await Promise.allSettled([loadGroups(tab), refreshItems()]);
    } catch (err) {
      app.toast("erro", t("home.favorites.libraryDeleteFailed", { error: errMsg(err) }));
    } finally {
      setBusyLibrary(null);
    }
  };

  const onFavoriteChanged = async () => {
    await Promise.allSettled([refreshItems(), loadGroups(tab)]);
  };

  const renderItems = (list: Record<string, any>[]) =>
    tab === "friend" ? (
      <div className="list">
        {list.map((f) => (
          <div
            key={f.id}
            className="row clickable"
            role="button"
            tabIndex={0}
            style={{ position: "relative", paddingRight: 64 }}
            onClick={() => app.openProfile(f.id)}
            onKeyDown={(e) => e.key === "Enter" && app.openProfile(f.id)}
          >
            <PersonAvatar user={f} size={52} />
            <div className="row-text">
              <strong>
                {f.displayName} <UserChips user={f} />
              </strong>
              <LocationLine user={f} showInstanceType />
            </div>
            <FavoriteHeart
              kind="friend"
              id={f.id}
              isFav
              onChanged={onFavoriteChanged}
              currentGroup={assignment.get(String(f.id))?.identifier ?? null}
            />
          </div>
        ))}
      </div>
    ) : (
      <div className="grid">
        {list.map((item) =>
          tab === "avatar" ? (
            <AvatarCard key={item.id} avatar={item} onFavoriteChanged={onFavoriteChanged} />
          ) : (
            <WorldCard key={item.id} world={item} onFavoriteChanged={onFavoriteChanged} />
          )
        )}
      </div>
    );

  const total = app.favAvatars.length + app.favWorlds.length + favFriends.length;
  const groupsLoaded = groups[tab] !== null;

  return (
    <div className="page wide">
      <div className="page-head">
        <div>
          <h2>
            <Heart size={26} /> {t("home.favorites.title")}
          </h2>
          <p className="muted">{t("home.favorites.summary", { count: total })}</p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={refresh}>
            <RefreshCw size={16} /> {t("home.common.refresh")}
          </button>
        </div>
      </div>

      <div className="tabs-row">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            {
              id: "avatar",
              label: (
                <>
                  <Shirt size={15} />{" "}
                  {t("home.favorites.tabAvatars", { count: fmtNumber(app.favAvatars.length) })}
                </>
              ),
            },
            {
              id: "world",
              label: (
                <>
                  <Globe size={15} />{" "}
                  {t("home.favorites.tabWorlds", { count: fmtNumber(app.favWorlds.length) })}
                </>
              ),
            },
            {
              id: "friend",
              label: (
                <>
                  <Users size={15} />{" "}
                  {t("home.favorites.tabFriends", { count: fmtNumber(favFriends.length) })}
                </>
              ),
            },
          ]}
        />
      </div>

      <div className="toolbar">
        <label className="search">
          <Search size={16} />
          <input
            placeholder={t("home.favorites.filterPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <span className="fav-lib-menu-wrap" style={{ position: "relative", display: "inline-flex" }}>
          <button
            className="btn"
            aria-haspopup="menu"
            aria-expanded={libMenu !== null}
            disabled={busyLibrary !== null}
            onClick={() => setLibMenu(libMenu ? null : "root")}
          >
            {busyLibrary !== null ? (
              <Loader2 className="spin" size={16} />
            ) : (
              <FolderHeart size={16} />
            )}
            {t("home.favorites.libraries")} <ChevronDown size={15} />
          </button>
          {libMenu && (
            <span
              role="menu"
              style={{
                position: "absolute", top: "calc(100% + 6px)", right: 0, zIndex: 60,
                width: 248, maxHeight: "min(420px, 80vh)", overflowY: "auto",
                background: "var(--surface)", color: "var(--text)",
                border: "1px solid var(--border)", borderRadius: 12,
                boxShadow: "0 18px 44px rgba(0,0,0,.35)", padding: 6,
                display: "flex", flexDirection: "column",
              }}
            >
              {libMenu === "root" ? (
                <>
                  <button
                    type="button" role="menuitem" className="btn small ghost"
                    style={{ justifyContent: "flex-start" }}
                    onClick={() => { setLibMenu(null); void createLibrary(); }}
                  >
                    <Plus size={15} /> {t("home.favorites.createLibrary")}
                  </button>
                  <button
                    type="button" role="menuitem" className="btn small ghost"
                    style={{ justifyContent: "flex-start" }}
                    disabled={libraries.length === 0}
                    onClick={() => setLibMenu("rename")}
                  >
                    <Pencil size={15} /> {t("home.favorites.renameLibraryEllipsis")}
                  </button>
                  <button
                    type="button" role="menuitem" className="btn small ghost"
                    style={{ justifyContent: "flex-start" }}
                    disabled={libraries.length === 0}
                    onClick={() => setLibMenu("delete")}
                  >
                    <Trash2 size={15} /> {t("home.favorites.deleteLibraryEllipsis")}
                  </button>
                  {libraries.length === 0 && (
                    <span className="muted small-text" style={{ padding: "4px 10px 6px" }}>
                      {t("home.favorites.noLibrariesInTab")}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <span className="muted small-text" style={{ padding: "6px 10px 2px", fontWeight: 700 }}>
                    {libMenu === "rename"
                      ? t("home.favorites.renameWhichLibrary")
                      : t("home.favorites.deleteWhichLibrary")}
                  </span>
                  {libraries.map((lib) => (
                    <button
                      key={lib.key}
                      type="button" role="menuitem" className="btn small ghost"
                      style={{ justifyContent: "flex-start" }}
                      onClick={() => {
                        setLibMenu(null);
                        if (libMenu === "rename") void renameLibrary(lib);
                        else void deleteLibrary(lib);
                      }}
                    >
                      {libMenu === "rename" ? <Pencil size={15} /> : <Trash2 size={15} />}
                      {lib.label}
                      <span className="muted">({fmtNumber(countIn(lib.key))})</span>
                    </button>
                  ))}
                  <button
                    type="button" role="menuitem" className="btn small ghost"
                    style={{ justifyContent: "flex-start" }}
                    onClick={() => setLibMenu("root")}
                  >
                    {t("home.favorites.back")}
                  </button>
                </>
              )}
            </span>
          )}
        </span>
      </div>

      {groupsLoaded && groupErrors[tab] && (
        <p className="muted small-text" style={{ marginTop: 0 }}>
          {t("home.favorites.librariesLoadFailed", { error: groupErrors[tab] ?? "" })}{" "}
          <button type="button" className="link" onClick={() => loadGroups(tab)}>
            {t("home.favorites.retry")}
          </button>
        </p>
      )}
      {groupsLoaded && !groupErrors[tab] && libraries.length === 0 && (
        <p className="muted small-text" style={{ marginTop: 0 }}>
          {t("home.favorites.noLibrariesReturned")}
        </p>
      )}

      {groupsLoaded && (libraries.length > 0 || unmatchedCount > 0) && (
        <div className="fav-group-chips" role="group" aria-label={t("home.favorites.libraries")}>
          <button
            className={`fav-group-chip${activeLibrary === "__all" ? " active" : ""}`}
            onClick={() => setActiveLibrary("__all")}
          >
            <FolderHeart size={14} /> {t("home.favorites.allLibraries")}
            <span className="count">{fmtNumber(filtered.length)}</span>
          </button>
          {libraries.map((lib) => (
            <button
              key={lib.key}
              className={`fav-group-chip${activeLibrary === lib.key ? " active" : ""}`}
              onClick={() => setActiveLibrary(lib.key)}
            >
              <Star size={13} /> {lib.label}
              <span className="count">{fmtNumber(countIn(lib.key))}</span>
            </button>
          ))}
          {unmatchedCount > 0 && libraries.length > 0 && (
            <button
              className={`fav-group-chip${activeLibrary === "__none" ? " active" : ""}`}
              onClick={() => setActiveLibrary("__none")}
            >
              {t("home.favorites.noLibrary")}
              <span className="count">{fmtNumber(unmatchedCount)}</span>
            </button>
          )}
        </div>
      )}

      {!groupsLoaded ? (
        <SkeletonGrid />
      ) : items.length === 0 ? (
        <Empty
          icon={<FolderHeart size={28} />}
          title={
            tab === "avatar"
              ? t("home.favorites.noFavoriteAvatars")
              : tab === "world"
                ? t("home.favorites.noFavoriteWorlds")
                : t("home.favorites.noFavoriteFriends")
          }
          hint={t("home.favorites.emptyHint")}
        />
      ) : filtered.length === 0 ? (
        <Empty title={t("home.favorites.nothingMatchesFilter")} hint={t("home.common.tryOtherName")} />
      ) : shownItems !== null ? (
        shownItems.length === 0 ? (
          <Empty
            icon={<FolderHeart size={28} />}
            title={t("home.favorites.emptyLibrary")}
            hint={t("home.favorites.emptyLibraryHint")}
          />
        ) : (
          <>
            <h3 className="section-title">
              <FolderHeart size={17} /> {activeLib ? activeLib.label : t("home.favorites.noLibrary")}
              <span className="count">({fmtNumber(shownItems.length)})</span>
            </h3>
            {renderItems(shownItems)}
          </>
        )
      ) : (
        sections.map((section) => (
          <section key={section.id}>
            <h3 className="section-title">
              <FolderHeart size={17} /> {section.label}
              <span className="count">({fmtNumber(section.items.length)})</span>
            </h3>
            {renderItems(section.items)}
          </section>
        ))
      )}
    </div>
  );
}
