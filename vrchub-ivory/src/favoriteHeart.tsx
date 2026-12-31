import { useCallback, useEffect, useRef, useState } from "react";
import { Check, FolderHeart, Heart, Loader2, Plus, Trash2 } from "lucide-react";
import { api, type FavoriteKind } from "./api";
import { errMsg, useApp } from "./lib";
import { t } from "./i18n";

/**
 * Coração de favorito com menu (popover): adicionar/remover, escolher a
 * biblioteca ao favoritar e mover entre bibliotecas.
 *
 * O popover usa position:fixed calculado a partir do botão porque os cards
 * têm overflow:hidden (um absolute seria cortado nas bordas do card).
 */

export interface FavoriteLibrary {
  key: string;
  label: string;
  /** Identificador enviado ao backend (name, ex. "group_0", senão id). */
  identifier: string;
  keys: string[];
}

function prettify(name: string): string {
  const m = name.match(/^group_(\d+)$/i);
  if (m) return t("core.lib.groupNumber", { count: parseInt(m[1], 10) + 1 });
  return name.replace(/[_-]+/g, " ").trim() || name;
}

/** Bibliotecas + tags do item, a partir de api.favoriteGroups(kind). */
export function parseFavoriteLibraries(
  groups: Record<string, any>[] | null | undefined,
  kind: FavoriteKind,
  itemId?: string
): { libraries: FavoriteLibrary[]; current: FavoriteLibrary | null } {
  const libraries: FavoriteLibrary[] = [];
  let itemTags: string[] = [];
  for (const g of groups || []) {
    if (g.favoriteId && Array.isArray(g.tags)) {
      if (itemId && String(g.favoriteId) === itemId) itemTags = g.tags.map(String);
      continue;
    }
    const name = g.name || g.displayName || g.title || (g.type && g.type !== kind ? g.type : null);
    if (!name && !g.id) continue;
    const identifier = String(g.name || g.id || name);
    libraries.push({
      key: String(g.id || identifier),
      label: g.displayName || prettify(String(name || identifier)),
      identifier,
      keys: [g.name, g.displayName, g.title, g.id].filter(Boolean).map(String),
    });
  }
  const current =
    libraries.find((lib) => lib.keys.some((k) => itemTags.includes(k))) || null;
  return { libraries, current };
}

const STYLE_ID = "favorite-heart-style";
const CSS = `
.fav-heart-wrap { position: relative; display: inline-flex; }
.fav-heart-btn { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%;
  background: rgba(10,13,20,.55); color: #fff; backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
  border: none; cursor: pointer; transition: transform .15s, background .15s, color .15s; }
.fav-heart-btn:hover:not(:disabled) { transform: scale(1.08); }
.fav-heart-btn.is-fav { color: #ffd166; }
.fav-heart-btn:disabled { opacity: .6; cursor: wait; }
.fav-heart-corner { position: absolute; top: 20px; right: 20px; z-index: 4; }
.fav-heart-inline { width: auto; height: auto; border-radius: 10px; padding: 8px 14px; gap: 7px;
  display: inline-flex; align-items: center; font-weight: 600; font-size: 14px;
  background: var(--surface-2); color: var(--text); border: 1px solid var(--border); backdrop-filter: none; }
.fav-heart-inline:hover:not(:disabled) { transform: none; border-color: var(--accent); }
.fav-heart-inline.is-fav { color: #e5484d; }
.fav-heart-menu { position: fixed; z-index: 200; width: 248px; max-height: min(420px, 80vh); overflow-y: auto;
  background: var(--surface); color: var(--text); border: 1px solid var(--border); border-radius: 12px;
  box-shadow: 0 18px 44px rgba(0,0,0,.35); padding: 6px; text-align: left; cursor: default; }
.fav-heart-menu button.fav-heart-item { display: flex; align-items: center; gap: 8px; width: 100%;
  padding: 8px 10px; border-radius: 8px; font-size: 13.5px; font-weight: 550; color: var(--text);
  background: transparent; border: none; cursor: pointer; text-align: left; }
.fav-heart-menu button.fav-heart-item:hover:not(:disabled) { background: var(--surface-2); }
.fav-heart-menu button.fav-heart-item:disabled { opacity: .55; cursor: default; }
.fav-heart-menu .fav-heart-item .fav-heart-check { margin-left: auto; color: var(--accent); flex: none; }
.fav-heart-menu .fav-heart-head { padding: 7px 10px 3px; font-size: 11.5px; font-weight: 700;
  letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.fav-heart-menu .fav-heart-sep { height: 1px; background: var(--border); margin: 5px 4px; }
.fav-heart-menu .fav-heart-danger { color: var(--danger-text, #ffb3b5); }
.fav-heart-new { display: flex; gap: 6px; padding: 6px 4px 4px; }
.fav-heart-new input { flex: 1; min-width: 0; background: var(--bg-soft); border: 1px solid var(--border);
  border-radius: 8px; padding: 7px 9px; font-size: 13.5px; }
.fav-heart-new button { flex: none; padding: 7px 11px; border-radius: 8px; font-weight: 600; font-size: 13px;
  background: var(--accent); color: #fff; border: none; cursor: pointer; }
.fav-heart-new button:disabled { opacity: .55; cursor: default; }
`;

function ensureStyle() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const el = document.createElement("style");
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.appendChild(el);
}

export interface FavoriteHeartProps {
  kind: FavoriteKind;
  id: string;
  isFav: boolean;
  /** Chamado após qualquer mudança bem-sucedida (ex.: recarregar grupos). */
  onChanged?: () => void | Promise<void>;
  /** "corner" (padrão): botão redondo no canto do card. "inline": botão com rótulo, p/ detalhe. */
  variant?: "corner" | "inline";
  className?: string;
  /** Biblioteca atual conhecida (identifier); senão é detectada ao abrir. */
  currentGroup?: string | null;
}

export function FavoriteHeart({
  kind,
  id,
  isFav,
  onChanged,
  variant = "corner",
  className,
  currentGroup,
}: FavoriteHeartProps) {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const [libraries, setLibraries] = useState<FavoriteLibrary[] | null>(null);
  const [current, setCurrent] = useState<FavoriteLibrary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [newName, setNewName] = useState<string | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(ensureStyle, []);

  const close = useCallback(() => {
    setOpen(false);
    setNewName(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || btnRef.current?.contains(target)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onScrollResize = (e: Event) => {
      // Rolar dentro do próprio menu não fecha; rolar a página fecha.
      if (e.type === "scroll" && menuRef.current?.contains(e.target as Node)) return;
      close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onScrollResize);
    window.addEventListener("scroll", onScrollResize, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onScrollResize);
      window.removeEventListener("scroll", onScrollResize, true);
    };
  }, [open, close]);

  const refreshLists = useCallback(async () => {
    try {
      if (kind === "avatar") await app.refreshAvatars();
      else if (kind === "world") await app.refreshWorlds();
      else await app.refreshFriends();
    } catch {
      /* a lista recarrega no próximo refreshAll */
    }
    await onChanged?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, onChanged]);

  const openMenu = async () => {
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const width = 248;
      const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
      const below = window.innerHeight - rect.bottom;
      setPos(
        below < 340 && rect.top > below
          ? { left, bottom: window.innerHeight - rect.top + 6 }
          : { left, top: rect.bottom + 6 }
      );
    }
    setOpen(true);
    setLibraries(null);
    setLoadError(null);
    setCurrent(null);
    try {
      const groups = await api.favoriteGroups(kind);
      const parsed = parseFavoriteLibraries(groups as Record<string, any>[], kind, id);
      setLibraries(parsed.libraries);
      setCurrent(
        parsed.current ||
          (currentGroup
            ? parsed.libraries.find(
                (l) => l.identifier === currentGroup || l.keys.includes(currentGroup)
              ) || null
            : null)
      );
    } catch (err) {
      setLibraries([]);
      setLoadError(errMsg(err));
    }
  };

  /** Adiciona (group opcional) ou remove via toggleFavorite estendido. */
  const toggle = async (currentlyFav: boolean, group?: string): Promise<boolean> => {
    const fn = app.toggleFavorite as (
      k: FavoriteKind,
      i: string,
      fav: boolean,
      g?: string
    ) => Promise<boolean>;
    return fn(kind, id, currentlyFav, group);
  };

  const add = async (group?: string, label?: string) => {
    setBusy(group || "__add");
    try {
      const ok = await toggle(false, group);
      if (ok) {
        if (label) app.toast("ok", t("core.favorite.addedToLibrary", { label }));
        close();
        await refreshLists();
      }
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy("__remove");
    try {
      const ok = await toggle(true);
      if (ok) {
        close();
        await refreshLists();
      }
    } finally {
      setBusy(null);
    }
  };

  /** Move de biblioteca: remove + readiciona; restaura se readicionar falhar. */
  const move = async (target: FavoriteLibrary | null) => {
    if ((current?.key || null) === (target?.key || null)) {
      close();
      return;
    }
    setBusy(target?.key || "__none");
    try {
      await api.removeFavorite(kind, id);
      try {
        await api.addFavorite(kind, id, target?.identifier);
      } catch (addErr) {
        let restored = false;
        try {
          await api.addFavorite(kind, id, current?.identifier);
          restored = true;
        } catch {
          /* avisa abaixo */
        }
        app.toast(
          "erro",
          restored
            ? t("core.favorite.moveFailedKept", { error: errMsg(addErr) })
            : t("core.favorite.moveFailedLost", { error: errMsg(addErr) })
        );
        close();
        await refreshLists();
        return;
      }
      app.toast(
        "ok",
        target ? t("core.favorite.movedToLibrary", { label: target.label }) : t("core.favorite.movedToNone")
      );
      close();
      await refreshLists();
    } catch (err) {
      app.toast("erro", t("core.favorite.moveError", { error: errMsg(err) }));
    } finally {
      setBusy(null);
    }
  };

  /** Cria a biblioteca e já adiciona/move o item para ela. */
  const createAndUse = async () => {
    const name = (newName || "").trim();
    if (!name) return;
    setBusy("__create");
    try {
      const created: any = await api.createFavoriteGroup(kind, name);
      const identifier = String(created?.name || created?.id || name);
      const label = created?.displayName || name;
      setNewName(null);
      if (isFav) {
        await move({ key: identifier, label, identifier, keys: [identifier] });
      } else {
        await add(identifier, label);
      }
    } catch (err) {
      app.toast("erro", t("core.favorite.createLibraryError", { error: errMsg(err) }));
    } finally {
      setBusy(null);
    }
  };

  const itemBtn = (
    key: string,
    label: React.ReactNode,
    onClick: () => void,
    opts?: { checked?: boolean; danger?: boolean; disabled?: boolean }
  ) => (
    <button
      key={key}
      type="button"
      role="menuitem"
      className={`fav-heart-item${opts?.danger ? " fav-heart-danger" : ""}`}
      disabled={busy !== null || opts?.disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {busy === key ? <Loader2 className="spin" size={15} /> : null}
      {label}
      {opts?.checked && <Check size={15} className="fav-heart-check" />}
    </button>
  );

  return (
    <span
      className={`fav-heart-wrap${variant === "corner" ? " fav-heart-corner" : ""}${className ? ` ${className}` : ""}`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <button
        ref={btnRef}
        type="button"
        className={`fav-heart-btn${variant === "inline" ? " fav-heart-inline" : ""}${isFav ? " is-fav" : ""}`}
        title={isFav ? t("core.favorite.favoriteTitle") : t("core.favorite.favorite")}
        aria-label={isFav ? t("core.favorite.manage") : t("core.favorite.add")}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-pressed={isFav}
        disabled={busy !== null && !open}
        onClick={(e) => {
          e.stopPropagation();
          if (open) close();
          else void openMenu();
        }}
      >
        {busy !== null && !open ? (
          <Loader2 className="spin" size={15} />
        ) : (
          <Heart size={15} fill={isFav ? "currentColor" : "none"} />
        )}
        {variant === "inline" && <span>{isFav ? t("core.favorite.favoriteLabel") : t("core.favorite.favorite")}</span>}
      </button>

      {open && pos && (
        <div
          ref={menuRef}
          className="fav-heart-menu"
          role="menu"
          style={{ left: pos.left, top: pos.top, bottom: pos.bottom }}
          onClick={(e) => e.stopPropagation()}
        >
          {isFav ? (
            <>
              {itemBtn(
                "__remove",
                <>
                  <Trash2 size={15} /> {t("core.favorite.remove")}
                </>,
                () => void remove(),
                { danger: true }
              )}
              <div className="fav-heart-sep" />
              <div className="fav-heart-head">{t("core.favorite.moveHeading")}</div>
              {libraries === null ? (
                <div className="fav-heart-head" style={{ textTransform: "none", letterSpacing: 0 }}>
                  <Loader2 className="spin" size={14} /> {t("core.favorite.loadingLibraries")}
                </div>
              ) : (
                <>
                  {itemBtn(
                    "__none",
                    <>
                      <FolderHeart size={15} /> {t("core.favorite.noLibrary")}
                    </>,
                    () => void move(null),
                    { checked: !current && !loadError }
                  )}
                  {libraries.map((lib) =>
                    itemBtn(
                      lib.key,
                      <>
                        <FolderHeart size={15} /> {lib.label}
                      </>,
                      () => void move(lib),
                      { checked: current?.key === lib.key }
                    )
                  )}
                </>
              )}
            </>
          ) : (
            <>
              {itemBtn(
                "__add",
                <>
                  <Heart size={15} /> {t("core.favorite.add")}
                </>,
                () => void add()
              )}
              <div className="fav-heart-sep" />
              <div className="fav-heart-head">{t("core.favorite.addHeading")}</div>
              {libraries === null ? (
                <div className="fav-heart-head" style={{ textTransform: "none", letterSpacing: 0 }}>
                  <Loader2 className="spin" size={14} /> {t("core.favorite.loadingLibraries")}
                </div>
              ) : libraries.length === 0 ? (
                <div className="fav-heart-head" style={{ textTransform: "none", letterSpacing: 0 }}>
                  {t("core.favorite.noLibraries")}
                </div>
              ) : (
                libraries.map((lib) =>
                  itemBtn(
                    lib.identifier,
                    <>
                      <FolderHeart size={15} /> {lib.label}
                    </>,
                    () => void add(lib.identifier, lib.label)
                  )
                )
              )}
            </>
          )}

          {loadError && (
            <div className="fav-heart-head" style={{ textTransform: "none", letterSpacing: 0 }}>
              {t("core.favorite.librariesUnavailable", { error: loadError })}
            </div>
          )}

          <div className="fav-heart-sep" />
          {newName === null ? (
            itemBtn(
              "__new",
              <>
                <Plus size={15} /> {t("core.favorite.newLibrary")}
              </>,
              () => setNewName("")
            )
          ) : (
            <div className="fav-heart-new">
              <input
                autoFocus
                value={newName}
                placeholder={t("core.favorite.newLibraryPlaceholder")}
                aria-label={t("core.favorite.newLibraryAria")}
                disabled={busy !== null}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") void createAndUse();
                  if (e.key === "Escape") setNewName(null);
                }}
              />
              <button
                type="button"
                disabled={busy !== null || !newName.trim()}
                onClick={(e) => {
                  e.stopPropagation();
                  void createAndUse();
                }}
              >
                {busy === "__create" ? <Loader2 className="spin" size={14} /> : t("core.common.create")}
              </button>
            </div>
          )}
        </div>
      )}
    </span>
  );
}

export default FavoriteHeart;
