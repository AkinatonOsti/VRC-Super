import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  CalendarDays,
  ExternalLink,
  Gauge,
  Globe,
  Hash,
  Heart,
  ImagePlus,
  Images,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Shirt,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from "lucide-react";
import { api, VrcAvatar, VrcUser } from "../api";
import { FavoriteHeart } from "../favoriteHeart";
import {
  AuthorLink,
  AvatarAlcomLinks,
  AvatarLinkedBadge,
  Empty,
  Modal,
  PlatformIcons,
  SkeletonGrid,
  Tabs,
  Toggle,
  VrcImage,
  errMsg,
  mergeUser,
  prettyTag,
  prettyTags,
  publicTags,
  releaseLabel,
  unityPlatforms,
  useApp,
} from "../lib";
import { t, fmtNumber, fmtDate } from "../i18n";

type Tab = "meus" | "favoritos" | "buscar";

// Contrato novo (backend em paralelo): tipado aqui para compilar antes e
// depois de o api.ts ganhar os membros; em runtime chama o próprio `api`.
interface GalleryImage {
  id?: string;
  url?: string;
  imageUrl?: string;
  thumbnailImageUrl?: string;
  [key: string]: unknown;
}
interface AvatarGallery {
  available: boolean;
  images: (GalleryImage | string)[];
  note?: string | null;
}
const extApi = api as unknown as typeof api & {
  avatarGallery: (id: string) => Promise<AvatarGallery>;
  uploadAvatarImage: (
    id: string,
    fileName: string,
    dataBase64: string,
    mime: string
  ) => Promise<unknown>;
  avatarGalleryAdd: (
    id: string,
    fileName: string,
    dataBase64: string,
    mime: string
  ) => Promise<unknown>;
  avatarGalleryRemove: (id: string, imageId: string) => Promise<unknown>;
};

/** Lê um arquivo de imagem como base64 puro (sem o prefixo data:). */
function fileToBase64(file: File): Promise<{ dataBase64: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(t("content.avatars.fileReadError")));
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const comma = dataUrl.indexOf(",");
      resolve({ dataBase64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl, dataUrl });
    };
    reader.readAsDataURL(file);
  });
}

export function AvatarCard({ avatar, onFavoriteChanged }: { avatar: VrcAvatar; onFavoriteChanged?: () => void | Promise<void> }) {
  const app = useApp();
  const platforms = unityPlatforms(avatar);
  const isCurrent = app.user.currentAvatar === avatar.id;
  const isFav = app.favAvatars.some((a) => a.id === avatar.id);
  return (
    <div
      className="card media clickable"
      role="button"
      tabIndex={0}
      onClick={() => app.openAvatar(avatar.id)}
      onKeyDown={(e) => e.key === "Enter" && app.openAvatar(avatar.id)}
    >
      <span className="media-img-wrap">
        <VrcImage item={avatar} className="card-img" />
        {isCurrent && (
          <span
            title={t("content.avatars.equipped")}
            aria-label={t("content.avatars.equipped")}
            style={{
              position: "absolute", top: 8, left: 8, zIndex: 3, display: "grid",
              placeItems: "center", width: 30, height: 30, borderRadius: "50%",
              background: "var(--accent)", color: "#fff",
              boxShadow: "0 4px 14px rgba(0,0,0,.35)",
            }}
          >
            <Shirt size={15} />
          </span>
        )}
      </span>
      <FavoriteHeart kind="avatar" id={avatar.id} isFav={isFav} onChanged={onFavoriteChanged} />
      <strong>{avatar.name}</strong>
      <AuthorLink authorId={avatar.authorId} authorName={avatar.authorName} />
      <div className="card-footer">
        <div className="card-platform-row">
          <PlatformIcons platforms={platforms} />
        </div>
        <div className="badges" style={{ margin: 0 }}>
          <span className={`badge-soft${avatar.releaseStatus === "public" ? " ok" : ""}`}>
            <Globe size={11} /> {releaseLabel(avatar.releaseStatus)}
          </span>
          <AvatarLinkedBadge avatarId={avatar.id} />
        </div>
        <span className="stat-line">
          <span>
            <CalendarDays size={13} /> {fmtDate(avatar.updated_at)}
          </span>
        </span>
      </div>
    </div>
  );
}

export default function AvatarsPage({ avatarId }: { avatarId?: string }) {
  if (avatarId) return <AvatarDetail avatarId={avatarId} />;
  return <AvatarList />;
}

function AvatarList() {
  const app = useApp();
  const [tab, setTab] = useState<Tab>("meus");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("updated");
  const [results, setResults] = useState<VrcAvatar[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [filter, setFilter] = useState("");

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      setResults((await api.searchAvatars(query.trim(), sort)) || []);
    } catch (err) {
      app.toast("erro", errMsg(err));
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const local = tab === "meus" ? app.avatars : app.favAvatars;
  const shownLocal = filter
    ? local.filter((a) => (a.name || "").toLowerCase().includes(filter.toLowerCase()))
    : local;

  return (
    <div className="page wide">
      <div className="page-head">
        <div>
          <h2><Shirt size={26} /> {t("content.avatars.title")}</h2>
          <p className="muted">{t("content.avatars.subtitle")}</p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={() => app.refreshAvatars()}>
            <RefreshCw size={16} /> {t("content.common.refresh")}
          </button>
        </div>
      </div>

      <div className="tabs-row">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "meus", label: (<><Shirt size={15} /> {t("content.avatars.tabMine", { count: fmtNumber(app.avatars.length) })}</>) },
            { id: "favoritos", label: (<><Heart size={15} /> {t("content.common.favoritesCount", { count: fmtNumber(app.favAvatars.length) })}</>) },
            { id: "buscar", label: (<><Search size={15} /> {t("content.common.search")}</>) },
          ]}
        />
      </div>

      {tab !== "buscar" ? (
        <>
          <div className="toolbar">
            <label className="search">
              <Search size={16} />
              <input
                placeholder={t("content.common.filterByName")}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </label>
          </div>
          {shownLocal.length === 0 ? (
            <Empty
              title={tab === "meus" ? t("content.avatars.emptyMineTitle") : t("content.avatars.emptyFavoritesTitle")}
              hint={
                tab === "meus"
                  ? t("content.avatars.emptyMineHint")
                  : t("content.avatars.emptyFavoritesHint")
              }
            />
          ) : (
            <div className="grid">
              {shownLocal.map((a) => (
                <AvatarCard key={a.id} avatar={a} />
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
                placeholder={t("content.avatars.searchPlaceholder")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={t("content.common.sortBy")}>
              <option value="updated">{t("content.common.updated")}</option>
              <option value="popularity">{t("content.common.popular")}</option>
            </select>
            <button className="btn primary" disabled={searching || !query.trim()}>
              {searching ? <Loader2 className="spin" size={16} /> : <Search size={16} />} {t("content.common.search")}
            </button>
          </form>
          {searching ? (
            <SkeletonGrid />
          ) : results === null ? (
            <Empty title={t("content.avatars.searchEmptyTitle")} hint={t("content.avatars.searchEmptyHint")} />
          ) : results.length === 0 ? (
            <Empty title={t("content.common.nothingFound")} hint={t("content.common.tryOtherTerm")} />
          ) : (
            <div className="grid">
              {results.map((a) => (
                <AvatarCard key={a.id} avatar={a} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Classificação de performance (simplificada, tolerante, sem inventar dados)
// ---------------------------------------------------------------------------

type PerfPlatform = "windows" | "android" | "ios";
type PerfRating = "excellent" | "good" | "medium" | "poor" | "veryPoor";

const PERF_PLATFORMS: { key: PerfPlatform; label: string; Icon: typeof Monitor }[] = [
  { key: "windows", label: "Windows", Icon: Monitor },
  { key: "android", label: "Android", Icon: Smartphone },
  { key: "ios", label: "iOS", Icon: Tablet },
];

const PERF_RATINGS: Record<PerfRating, { labelKey: string; en: string; color: string }> = {
  excellent: { labelKey: "content.avatars.performance.excellent", en: "Excellent", color: "#2ecc71" },
  good: { labelKey: "content.avatars.performance.good", en: "Good", color: "#8bc34a" },
  medium: { labelKey: "content.avatars.performance.medium", en: "Medium", color: "#f1c40f" },
  poor: { labelKey: "content.avatars.performance.poor", en: "Poor", color: "#e67e22" },
  veryPoor: { labelKey: "content.avatars.performance.veryPoor", en: "Very Poor", color: "#e74c3c" },
};

function canonicalPlatform(raw: unknown): PerfPlatform | null {
  if (typeof raw !== "string") return null;
  const p = raw.toLowerCase().replace(/[^a-z]/g, "");
  if (["standalonewindows", "windows", "pc", "win", "desktop"].includes(p)) return "windows";
  if (["android", "quest", "oculus", "metaquest", "standaloneandroid"].includes(p)) return "android";
  if (["ios", "iphone", "ipad", "apple"].includes(p)) return "ios";
  if (p.includes("windows")) return "windows";
  if (p.includes("android") || p.includes("quest")) return "android";
  if (p.includes("ios")) return "ios";
  return null;
}

function canonicalRating(raw: unknown): PerfRating | null {
  if (typeof raw !== "string") return null;
  const r = raw.toLowerCase().replace(/[^a-z]/g, "");
  if (r === "excellent" || r === "excelente") return "excellent";
  if (r === "good" || r === "bom") return "good";
  if (r === "medium" || r === "medio" || r === "médio") return "medium";
  if (r === "poor" || r === "ruim") return "poor";
  if (r === "verypoor" || r === "muitouruim") return "veryPoor";
  return null;
}

interface PerfRow {
  key: string;
  label: string;
  Icon: typeof Monitor;
  rating: PerfRating | null;
  /** Valor bruto desconhecido (mostrado como veio, sem traduzir/inventar). */
  raw: string | null;
}

/**
 * Extrai a performance de onde ela estiver: unityPackages[]
 * (performanceRating / performance.rating + platform), avatar.performance e
 * avatar.performanceRatings (objeto por plataforma, lista ou texto solto).
 * Plataformas só aparecem se presentes nos dados; sem nenhuma plataforma
 * conhecida, mostra Windows/Android com "Sem dados".
 */
function performanceRows(avatar: VrcAvatar): PerfRow[] {
  const present = new Set<PerfPlatform>();
  const ratings = new Map<PerfPlatform, { rating: PerfRating | null; raw: string | null }>();
  const unplatformed: { rating: PerfRating | null; raw: string | null }[] = [];

  const record = (platform: PerfPlatform | null, rawValue: unknown) => {
    if (platform) present.add(platform);
    if (rawValue === undefined || rawValue === null || rawValue === "") return;
    const rating = canonicalRating(rawValue);
    const raw = rating ? null : typeof rawValue === "string" ? rawValue : null;
    if (!rating && !raw) return;
    if (platform) {
      if (!ratings.has(platform)) ratings.set(platform, { rating, raw });
    } else {
      unplatformed.push({ rating, raw });
    }
  };

  const ratingOf = (obj: any): unknown =>
    obj?.performanceRating ?? obj?.performance?.rating ?? obj?.rating ?? obj?.value;

  for (const pkg of avatar.unityPackages || []) {
    if (pkg && typeof pkg === "object") record(canonicalPlatform(pkg.platform), ratingOf(pkg));
  }

  const absorb = (value: any) => {
    if (!value) return;
    if (typeof value === "string") {
      // "windows: Excellent" ou só "Excellent" (sem plataforma).
      const m = value.match(/^\s*([a-zA-Z ]+?)\s*[:=]\s*(.+)$/);
      if (m && canonicalPlatform(m[1])) record(canonicalPlatform(m[1]), m[2].trim());
      else record(null, value);
      return;
    }
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (typeof entry === "string") absorb(entry);
        else if (entry && typeof entry === "object") {
          record(canonicalPlatform(entry.platform ?? entry.os ?? entry.target), ratingOf(entry));
        }
      }
      return;
    }
    if (typeof value === "object") {
      if (ratingOf(value) !== undefined && (value.platform || value.os)) {
        record(canonicalPlatform(value.platform ?? value.os), ratingOf(value));
        return;
      }
      let sawPlatformKey = false;
      for (const [k, v] of Object.entries(value)) {
        const platform = canonicalPlatform(k);
        if (!platform) continue;
        sawPlatformKey = true;
        record(platform, v && typeof v === "object" ? ratingOf(v) : v);
      }
      if (!sawPlatformKey && ratingOf(value) !== undefined) record(null, ratingOf(value));
    }
  };
  absorb(avatar.performance);
  absorb(avatar.performanceRatings);
  absorb(avatar.performanceRating);

  const platforms: PerfPlatform[] =
    present.size > 0
      ? PERF_PLATFORMS.map((p) => p.key).filter((k) => present.has(k))
      : ["windows", "android"];

  // Rating sem plataforma: só atribui se houver uma única plataforma
  // presente; senão vira uma linha "Geral" (não inventa a plataforma).
  let general: { rating: PerfRating | null; raw: string | null } | null = null;
  if (unplatformed.length > 0) {
    if (present.size === 1 && !ratings.has(platforms[0])) ratings.set(platforms[0], unplatformed[0]);
    else if (present.size !== 1) general = unplatformed[0];
  }

  const rows: PerfRow[] = platforms.map((key) => {
    const meta = PERF_PLATFORMS.find((p) => p.key === key)!;
    const found = ratings.get(key);
    return { key, label: meta.label, Icon: meta.Icon, rating: found?.rating ?? null, raw: found?.raw ?? null };
  });
  if (general) {
    rows.push({ key: "geral", label: t("content.avatars.performance.general"), Icon: Gauge, rating: general.rating, raw: general.raw });
  }
  return rows;
}

function PerformanceCard({ avatar }: { avatar: VrcAvatar }) {
  const rows = performanceRows(avatar);
  return (
    <section className="card" style={{ marginTop: 16 }} aria-label={t("content.avatars.performance.title")}>
      <h3 style={{ margin: "0 0 10px", display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}>
        <Gauge size={17} /> {t("content.avatars.performance.title")}
      </h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {rows.map(({ key, label, Icon, rating, raw }) => {
          const meta = rating ? PERF_RATINGS[rating] : null;
          return (
            <div
              key={key}
              style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7, minWidth: 110, fontWeight: 600 }}>
                <Icon size={16} /> {label}
              </span>
              {meta ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <span className="dot" style={{ background: meta.color, width: 10, height: 10 }} />
                  <strong style={{ color: meta.color }}>{t(meta.labelKey)}</strong>
                  <span className="muted small-text">({meta.en})</span>
                </span>
              ) : raw ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                  <span className="dot" style={{ background: "var(--muted)", width: 10, height: 10 }} />
                  {raw}
                </span>
              ) : (
                <span className="muted small-text">{t("content.avatars.performance.noData")}</span>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function AvatarDetail({ avatarId }: { avatarId: string }) {
  const app = useApp();
  const known =
    app.avatars.find((a) => a.id === avatarId) || app.favAvatars.find((a) => a.id === avatarId) || null;
  const [avatar, setAvatar] = useState<VrcAvatar | null>(known);
  const [author, setAuthor] = useState<VrcUser | null>(null);
  const [loading, setLoading] = useState(!known);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [favLocal, setFavLocal] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    setAvatar(known);
    setAuthor(null);
    setEditing(false);
    setFavLocal(null);
    setLoading(!known);
    api
      .avatarDetails(avatarId)
      .then((a) => {
        if (!alive) return;
        setAvatar((prev) => mergeUser(prev || known, a));
        if (a.authorId) {
          api.userProfile(a.authorId).then((u) => alive && setAuthor(u)).catch(() => {});
        }
      })
      .catch((err) => alive && app.toast("erro", errMsg(err)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avatarId]);

  if (!avatar) {
    return (
      <div className="page">
        <button className="btn ghost back-btn" onClick={app.goBack}>
          <ArrowLeft size={16} /> {t("content.common.back")}
        </button>
        {loading ? (
          <div className="boot inline">
            <Loader2 className="spin" size={28} /> {t("content.avatars.loading")}
          </div>
        ) : (
          <Empty title={t("content.avatars.notFound")} />
        )}
      </div>
    );
  }

  const isOwn = avatar.authorId === app.user.id;
  const isCurrent = app.user.currentAvatar === avatar.id;
  const isFav = favLocal !== null ? favLocal : app.favAvatars.some((a) => a.id === avatar.id);
  const platforms = unityPlatforms(avatar);
  const pkgs: any[] = avatar.unityPackages || [];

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

  const remove = async () => {
    const yes = await app.confirm({
      title: t("content.avatars.deleteTitle"),
      message: t("content.common.deleteConfirmMessage", { name: avatar.name }),
      confirmLabel: t("content.avatars.deleteTitle"),
      danger: true,
    });
    if (!yes) return;
    await run(
      "delete",
      async () => {
        await api.deleteAvatar(avatar.id);
        await app.refreshAvatars();
        app.goBack();
      },
      t("content.avatars.deletedToast")
    );
  };

  /** Recarrega os detalhes (ex.: depois de trocar a imagem no modal). */
  const reloadAvatar = async () => {
    try {
      const fresh = await api.avatarDetails(avatar.id);
      setAvatar((prev) => mergeUser(prev, fresh));
    } catch {
      /* mantém o que já está na tela */
    }
    app.refreshAvatars();
  };

  return (
    <div className="page">
      <button className="btn ghost back-btn" onClick={app.goBack}>
        <ArrowLeft size={16} /> {t("content.common.back")}
      </button>

      <section className="card detail-head">
        <VrcImage item={avatar} className="detail-img" />
        <div className="detail-info">
          <h2>{avatar.name}</h2>
          <p className="author-line">
            {t("content.common.by")}{" "}
            <AuthorLink authorId={avatar.authorId} authorName={avatar.authorName} author={author} size={30} />
          </p>
          <div className="badges">
            <span className={`badge-soft${avatar.releaseStatus === "public" ? " ok" : ""}`}>
              <Globe size={11} /> {releaseLabel(avatar.releaseStatus)}
            </span>
            <PlatformIcons platforms={platforms} />
            <AvatarLinkedBadge avatarId={avatar.id} />
            {isCurrent && (
              <span className="badge-soft accent" title={t("content.avatars.equippedNow")}>
                <Shirt size={12} /> {t("content.avatars.equipped")}
              </span>
            )}
          </div>
          {avatar.description && <p className="bio">{avatar.description}</p>}
          <dl className="details">
            <div>
              <dt><Hash size={13} /> {t("content.common.version")}</dt>
              <dd>{avatar.version ?? "—"}</dd>
            </div>
            <div>
              <dt><CalendarDays size={13} /> {t("content.common.createdAt")}</dt>
              <dd>{fmtDate(avatar.created_at)}</dd>
            </div>
            <div>
              <dt><CalendarDays size={13} /> {t("content.common.updatedAt")}</dt>
              <dd>{fmtDate(avatar.updated_at)}</dd>
            </div>
            {avatar.assetUrl && (
              <div>
                <dt><Hash size={13} /> ID</dt>
                <dd className="mono">{avatar.id}</dd>
              </div>
            )}
          </dl>
          {prettyTags(avatar).length > 0 && (
            <div className="chips">
              {prettyTags(avatar).map((t) => (
                <span key={t} className="chip">
                  {t}
                </span>
              ))}
            </div>
          )}

          <div className="modal-actions">
            <button
              className="btn primary"
              disabled={busy === "equip" || isCurrent}
              onClick={() =>
                run(
                  "equip",
                  async () => {
                    await api.selectAvatar(avatar.id);
                    await app.refreshUser();
                  },
                  t("content.avatars.equippedToast")
                )
              }
            >
              {busy === "equip" ? <Loader2 className="spin" size={16} /> : <Shirt size={16} />}
              {isCurrent ? t("content.avatars.equipped") : t("content.avatars.equip")}
            </button>
            <FavoriteHeart
              kind="avatar"
              id={avatar.id}
              isFav={isFav}
              variant="inline"
              onChanged={() => {
                setFavLocal(null);
                app.refreshAvatars();
              }}
            />
            <button
              className="btn ghost"
              onClick={() =>
                api.openUrl(`https://vrchat.com/home/avatar/${avatar.id}`).catch((e) => app.toast("erro", errMsg(e)))
              }
            >
              <ExternalLink size={16} /> {t("content.common.openOnSite")}
            </button>
            {isOwn && (
              <>
                <button className="btn" onClick={() => setEditing(true)}>
                  <Pencil size={16} /> {t("content.common.edit")}
                </button>
                <button className="btn danger" disabled={busy === "delete"} onClick={remove}>
                  <Trash2 size={16} /> {t("content.common.delete")}
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      <PerformanceCard avatar={avatar} />

      <AvatarAlcomLinks avatar={avatar} />

      {editing && isOwn && (
        <EditAvatarModal
          avatar={avatar}
          onClose={() => setEditing(false)}
          onSaved={async (updated) => {
            setEditing(false);
            if (updated) setAvatar({ ...avatar, ...updated });
            await app.refreshAvatars();
          }}
          onImageChanged={reloadAvatar}
          onDeleted={async () => {
            setEditing(false);
            await app.refreshAvatars();
            app.goBack();
          }}
        />
      )}

      {pkgs.length > 0 && (
        <>
          <h3 className="section-title"><Shirt size={17} /> {t("content.avatars.unityPackages")}</h3>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("content.common.platform")}</th>
                  <th>Unity</th>
                  <th>{t("content.avatars.assetVersion")}</th>
                  <th>{t("content.avatars.performanceColumn")}</th>
                </tr>
              </thead>
              <tbody>
                {pkgs.map((p, i) => (
                  <tr key={p.id || i}>
                    <td>{p.platform === "standalonewindows" ? "PC" : p.platform === "android" ? "Quest" : p.platform || "—"}</td>
                    <td>{p.unityVersion || "—"}</td>
                    <td>{p.assetVersion ?? "—"}</td>
                    <td>{p.performance?.rating || p.performanceRating || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Editar avatar próprio (modal estilo site do VRChat: Visão geral / Galeria)
// ---------------------------------------------------------------------------

const STYLE_OPTIONS = [
  "",
  "Human",
  "Anime",
  "Furry",
  "Robot",
  "Animal",
  "Monster",
  "Creature",
  "Mech",
  "Chibi",
  "Realistic",
  "Cartoon",
  "Other",
];

const CONTENT_WARNINGS: { value: string; labelKey: string }[] = [
  { value: "sexually_suggestive", labelKey: "content.avatars.edit.warning.sexuallySuggestive" },
  { value: "adult_language_and_themes", labelKey: "content.avatars.edit.warning.adultLanguageAndThemes" },
  { value: "graphic_violence", labelKey: "content.avatars.edit.warning.graphicViolence" },
  { value: "extreme_horror", labelKey: "content.avatars.edit.warning.extremeHorror" },
  { value: "excessive_gore", labelKey: "content.avatars.edit.warning.excessiveGore" },
];

const STYLE_LABEL_KEYS: Record<string, string> = {
  Human: "content.avatars.edit.style.human",
  Anime: "content.avatars.edit.style.anime",
  Furry: "content.avatars.edit.style.furry",
  Robot: "content.avatars.edit.style.robot",
  Animal: "content.avatars.edit.style.animal",
  Monster: "content.avatars.edit.style.monster",
  Creature: "content.avatars.edit.style.creature",
  Mech: "content.avatars.edit.style.mech",
  Chibi: "content.avatars.edit.style.chibi",
  Realistic: "content.avatars.edit.style.realistic",
  Cartoon: "content.avatars.edit.style.cartoon",
  Other: "content.avatars.edit.style.other",
};

const WARNING_ALIASES: Record<string, string> = {
  sexuallysuggestive: "sexually_suggestive",
  adultlanguageandthemes: "adult_language_and_themes",
  adultlanguage: "adult_language_and_themes",
  adultthemes: "adult_language_and_themes",
  graphicviolence: "graphic_violence",
  extremehorror: "extreme_horror",
  excessivegore: "excessive_gore",
};

/** "content_warning_sexually_suggestive" -> "sexually_suggestive" (ou null). */
function canonicalWarning(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const stripped = raw
    .trim()
    .toLowerCase()
    .replace(/^(content[_-]?warning|content|warning)[_-]/, "");
  return WARNING_ALIASES[stripped.replace(/[^a-z]/g, "")] || null;
}

function isWarningTag(tag: string): boolean {
  return canonicalWarning(tag) !== null || /^content[_-]?warning[_-]/i.test(tag.trim());
}

interface ParsedWarnings {
  selected: string[];
  /** Valores desconhecidos vindos de campo próprio: preservados ao salvar. */
  unknown: string[];
  /** Tags de aviso desconhecidas: preservadas nas tags ao salvar. */
  unknownTags: string[];
  /** true se algum aviso veio das tags (aí as tags também são atualizadas). */
  fromTags: boolean;
  /** Prefixo usado pelos valores existentes ("content_warning_" ou ""). */
  prefix: string;
}

function parseWarnings(avatar: VrcAvatar): ParsedWarnings {
  const selected = new Set<string>();
  const unknown: string[] = [];
  const unknownTags: string[] = [];
  let fromTags = false;
  let prefix = "";

  const notePrefix = (raw: string) => {
    if (/^content[_-]?warning[_-]/i.test(raw.trim())) prefix = "content_warning_";
  };

  for (const field of [avatar.contentWarnings, avatar.content_warnings, avatar.warnings]) {
    if (!Array.isArray(field)) continue;
    for (const entry of field) {
      const raw =
        typeof entry === "string"
          ? entry
          : entry && typeof entry === "object"
            ? entry.value || entry.name || entry.type || entry.id
            : null;
      if (typeof raw !== "string" || !raw.trim()) continue;
      notePrefix(raw);
      const canonical = canonicalWarning(raw);
      if (canonical) selected.add(canonical);
      else if (!unknown.includes(raw)) unknown.push(raw);
    }
  }
  for (const tag of avatar.tags || []) {
    if (typeof tag !== "string" || !isWarningTag(tag)) continue;
    fromTags = true;
    notePrefix(tag);
    const canonical = canonicalWarning(tag);
    if (canonical) selected.add(canonical);
    else if (!unknownTags.includes(tag)) unknownTags.push(tag);
  }
  return { selected: [...selected], unknown, unknownTags, fromTags, prefix };
}

function styleValueOf(entry: unknown): string {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object") {
    const e = entry as Record<string, any>;
    return String(e.name || e.type || e.value || e.style || "");
  }
  return "";
}

function initialStyles(avatar: VrcAvatar): { primary: string; secondary: string; hasStylesArray: boolean } {
  const styles = Array.isArray(avatar.styles) ? avatar.styles.map(styleValueOf).filter(Boolean) : [];
  const nested = avatar.style && typeof avatar.style === "object" ? avatar.style : {};
  return {
    primary: String(avatar.primaryStyle ?? avatar.primary_style ?? nested.primary ?? styles[0] ?? ""),
    secondary: String(avatar.secondaryStyle ?? avatar.secondary_style ?? nested.secondary ?? styles[1] ?? ""),
    hasStylesArray: Array.isArray(avatar.styles),
  };
}

const ACK_KEYS = ["acknowledgements", "acknowledgment", "acknowledgments", "credits"] as const;

function EditAvatarModal({
  avatar,
  onClose,
  onSaved,
  onImageChanged,
  onDeleted,
}: {
  avatar: VrcAvatar;
  onClose: () => void;
  onSaved: (updated: VrcAvatar | null) => Promise<void>;
  onImageChanged: () => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const app = useApp();
  const [tab, setTab] = useState<"geral" | "galeria">("geral");
  const [busy, setBusy] = useState<string | null>(null);

  const initial = useRef({
    name: avatar.name || "",
    description: avatar.description || "",
    releaseStatus: avatar.releaseStatus || "private",
    styles: initialStyles(avatar),
    warnings: parseWarnings(avatar),
    tags: publicTags(avatar).filter((t) => !isWarningTag(t)),
    ackKey: ACK_KEYS.find((k) => k in avatar) || null,
  }).current;

  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [releaseStatus, setReleaseStatus] = useState(initial.releaseStatus);
  const [primaryStyle, setPrimaryStyle] = useState(initial.styles.primary);
  const [secondaryStyle, setSecondaryStyle] = useState(initial.styles.secondary);
  const [tags, setTags] = useState<string[]>(initial.tags.slice(0, 10));
  const [tagDraft, setTagDraft] = useState("");
  const [warnings, setWarnings] = useState<string[]>(initial.warnings.selected);
  const [acknowledgements, setAcknowledgements] = useState(
    initial.ackKey ? String(avatar[initial.ackKey] ?? "") : ""
  );
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const isPublic = releaseStatus === "public";
  const knownRelease = releaseStatus === "public" || releaseStatus === "private";
  const dirty =
    name !== initial.name ||
    description !== initial.description ||
    releaseStatus !== initial.releaseStatus ||
    primaryStyle !== initial.styles.primary ||
    secondaryStyle !== initial.styles.secondary ||
    tags.join("\n") !== initial.tags.slice(0, 10).join("\n") ||
    [...warnings].sort().join(",") !== [...initial.warnings.selected].sort().join(",") ||
    (initial.ackKey !== null && acknowledgements !== String(avatar[initial.ackKey] ?? ""));

  const cancel = async () => {
    if (dirty) {
      const yes = await app.confirm({
        title: t("content.avatars.edit.discardTitle"),
        message: t("content.avatars.edit.discardMessage"),
        confirmLabel: t("content.avatars.edit.discard"),
        danger: true,
      });
      if (!yes) return;
    }
    onClose();
  };

  const changeImage = async (file: File | undefined) => {
    if (!file) return;
    setBusy("image");
    try {
      const { dataBase64, dataUrl } = await fileToBase64(file);
      setImagePreview(dataUrl);
      await extApi.uploadAvatarImage(avatar.id, file.name, dataBase64, file.type || "image/png");
      app.toast("ok", t("content.avatars.edit.imageUpdatedToast"));
      await onImageChanged();
    } catch (err) {
      setImagePreview(null);
      app.toast("erro", t("content.avatars.edit.imageChangeError", { error: errMsg(err) }));
    } finally {
      setBusy(null);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  };

  const addTag = () => {
    const value = tagDraft.trim().replace(/\s+/g, "_");
    if (!value) return;
    if (tags.length >= 10) {
      app.toast("erro", t("content.avatars.edit.maxTags"));
      return;
    }
    if (tags.some((t) => t.toLowerCase() === value.toLowerCase())) {
      setTagDraft("");
      return;
    }
    setTags([...tags, value]);
    setTagDraft("");
  };

  const save = async () => {
    if (!name.trim()) {
      app.toast("erro", t("content.avatars.edit.nameEmpty"));
      return;
    }
    const fields: Record<string, unknown> = {};
    if (name !== initial.name) fields.name = name;
    if (description !== initial.description) fields.description = description;
    if (releaseStatus !== initial.releaseStatus) fields.releaseStatus = releaseStatus;
    if (primaryStyle !== initial.styles.primary) fields.primaryStyle = primaryStyle || null;
    if (secondaryStyle !== initial.styles.secondary) fields.secondaryStyle = secondaryStyle || null;
    if (
      initial.styles.hasStylesArray &&
      (primaryStyle !== initial.styles.primary || secondaryStyle !== initial.styles.secondary)
    ) {
      fields.styles = [primaryStyle, secondaryStyle].filter(Boolean);
    }

    const warningsChanged =
      [...warnings].sort().join(",") !== [...initial.warnings.selected].sort().join(",");
    if (warningsChanged) {
      const { prefix, unknown } = initial.warnings;
      fields.contentWarnings = [...warnings.map((w) => `${prefix}${w}`), ...unknown];
    }

    const tagsChanged = tags.join("\n") !== initial.tags.slice(0, 10).join("\n");
    if (tagsChanged || (warningsChanged && initial.warnings.fromTags)) {
      // Preserva tags de sistema/admin e avisos desconhecidos que já existiam.
      const hidden = (avatar.tags || []).filter(
        (t: string) => typeof t === "string" && (t.startsWith("system_") || t.startsWith("admin_"))
      );
      const warningTags = initial.warnings.fromTags
        ? [...warnings.map((w) => `content_warning_${w}`), ...initial.warnings.unknownTags]
        : [];
      fields.tags = [...hidden, ...tags, ...warningTags];
    }

    if (initial.ackKey && acknowledgements !== String(avatar[initial.ackKey] ?? "")) {
      fields.acknowledgements = acknowledgements;
      if (initial.ackKey !== "acknowledgements") fields[initial.ackKey] = acknowledgements;
    }

    if (Object.keys(fields).length === 0) {
      app.toast("ok", t("content.common.nothingChanged"));
      onClose();
      return;
    }
    setBusy("save");
    try {
      const updated = await api.updateAvatar(avatar.id, fields);
      app.toast("ok", t("content.avatars.edit.updatedToast"));
      await onSaved(updated || { ...avatar, ...fields });
    } catch (err) {
      app.toast("erro", errMsg(err));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const yes = await app.confirm({
      title: t("content.avatars.deleteTitle"),
      message: t("content.common.deleteConfirmMessage", { name: avatar.name }),
      confirmLabel: t("content.avatars.deleteTitle"),
      danger: true,
    });
    if (!yes) return;
    setBusy("delete");
    try {
      await api.deleteAvatar(avatar.id);
      app.toast("ok", t("content.avatars.deletedToast"));
      await onDeleted();
    } catch (err) {
      app.toast("erro", errMsg(err));
      setBusy(null);
    }
  };

  const styleSelect = (
    label: string,
    value: string,
    onChange: (v: string) => void
  ) => {
    const options = STYLE_OPTIONS.includes(value) ? STYLE_OPTIONS : [...STYLE_OPTIONS, value];
    return (
      <label className="field" style={{ flex: 1, minWidth: 150 }}>
        {label}
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map((opt) => (
            <option key={opt || "__none"} value={opt}>
              {opt === "" ? t("content.avatars.edit.styleNone") : STYLE_LABEL_KEYS[opt] ? t(STYLE_LABEL_KEYS[opt]) : opt}
            </option>
          ))}
        </select>
      </label>
    );
  };

  return (
    <Modal title={t("content.avatars.edit.title", { name: avatar.name })} onClose={cancel} wide>
      <div className="tabs-row">
        <Tabs<"geral" | "galeria">
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "geral", label: (<><Pencil size={15} /> {t("content.avatars.edit.tabOverview")}</>) },
            { id: "galeria", label: (<><Images size={15} /> {t("content.avatars.edit.tabGallery")}</>) },
          ]}
        />
      </div>

      {tab === "geral" ? (
        <div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
            {imagePreview ? (
              <img
                src={imagePreview}
                alt={avatar.name}
                style={{ width: 168, aspectRatio: "1/1", objectFit: "cover", borderRadius: 12 }}
              />
            ) : (
              <div style={{ width: 168, flex: "none" }}>
                <VrcImage item={avatar} className="detail-img" />
              </div>
            )}
            <div style={{ flex: 1, minWidth: 200 }}>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => changeImage(e.target.files?.[0])}
              />
              <button
                type="button"
                className="btn"
                disabled={busy === "image"}
                onClick={() => imageInputRef.current?.click()}
              >
                {busy === "image" ? <Loader2 className="spin" size={16} /> : <ImagePlus size={16} />}
                {t("content.avatars.edit.changeImage")}
              </button>
              <p className="muted small-text">
                {t("content.avatars.edit.imageHint")}
              </p>
            </div>
          </div>

          <label className="field">
            {t("content.common.name")}
            <input
              type="text"
              value={name}
              maxLength={128}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <span className="muted small-text" style={{ textAlign: "right" }}>{fmtNumber(name.length)}/128</span>
          </label>

          <label className="field">
            {t("content.common.description")}
            <textarea
              value={description}
              rows={4}
              maxLength={1024}
              onChange={(e) => setDescription(e.target.value)}
            />
            <span className="muted small-text" style={{ textAlign: "right" }}>{fmtNumber(description.length)}/1024</span>
          </label>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
              margin: "12px 0",
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 600 }} className="muted">{t("content.common.visibility")}</span>
            {knownRelease ? (
              <>
                <Toggle
                  checked={isPublic}
                  label={t("content.avatars.edit.publicAvatar")}
                  onChange={(v) => setReleaseStatus(v ? "public" : "private")}
                />
                <span>{isPublic ? t("content.common.public") : t("content.common.private")}</span>
                {!isPublic && (
                  <button type="button" className="btn small" onClick={() => setReleaseStatus("public")}>
                    <Globe size={14} /> {t("content.avatars.edit.makePublic")}
                  </button>
                )}
              </>
            ) : (
              <select value={releaseStatus} onChange={(e) => setReleaseStatus(e.target.value)}>
                <option value={releaseStatus}>{releaseStatus}</option>
                <option value="public">{t("content.common.public")}</option>
                <option value="private">{t("content.common.private")}</option>
              </select>
            )}
            {releaseStatus !== initial.releaseStatus && (
              <span className="muted small-text">{t("content.avatars.edit.appliesOnSave")}</span>
            )}
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            {styleSelect(t("content.avatars.edit.stylePrimary"), primaryStyle, setPrimaryStyle)}
            <button
              type="button"
              className="btn small"
              style={{ marginBottom: 14 }}
              title={t("content.avatars.edit.swapStyles")}
              aria-label={t("content.avatars.edit.swapStyles")}
              onClick={() => {
                setPrimaryStyle(secondaryStyle);
                setSecondaryStyle(primaryStyle);
              }}
            >
              <ArrowLeftRight size={15} /> {t("content.avatars.edit.swap")}
            </button>
            {styleSelect(t("content.avatars.edit.styleSecondary"), secondaryStyle, setSecondaryStyle)}
          </div>

          <div className="field" style={{ margin: "12px 0" }}>
            <span style={{ fontSize: 13, fontWeight: 600 }} className="muted">
              {t("content.avatars.edit.tagsCount", { count: fmtNumber(tags.length) })}
            </span>
            {tags.length > 0 && (
              <div className="chips" style={{ margin: "6px 0" }}>
                {tags.map((tag) => (
                  <span key={tag} className="chip" title={tag}>
                    {prettyTag(tag) || tag}
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 18, height: 18 }}
                      aria-label={t("content.avatars.edit.removeTag", { tag })}
                      onClick={() => setTags(tags.filter((x) => x !== tag))}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                type="text"
                value={tagDraft}
                placeholder={t("content.avatars.edit.newTagPlaceholder")}
                disabled={tags.length >= 10}
                style={{ flex: 1, minWidth: 160 }}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag();
                  }
                }}
              />
              <button
                type="button"
                className="btn small"
                disabled={!tagDraft.trim() || tags.length >= 10}
                onClick={addTag}
              >
                <Plus size={14} /> {t("content.avatars.edit.addTag")}
              </button>
            </div>
            {tags.length >= 10 && <span className="muted small-text">{t("content.avatars.edit.tagLimitReached")}</span>}
          </div>

          {initial.ackKey && (
            <label className="field">
              {t("content.avatars.edit.acknowledgements")}
              <textarea
                value={acknowledgements}
                rows={3}
                onChange={(e) => setAcknowledgements(e.target.value)}
              />
            </label>
          )}

          <fieldset
            style={{
              border: "1px solid var(--border)",
              borderRadius: 12,
              padding: "10px 14px 14px",
              margin: "12px 0",
            }}
          >
            <legend style={{ fontSize: 13, fontWeight: 600, padding: "0 6px" }} className="muted">
              <AlertTriangle size={13} /> {t("content.avatars.edit.contentWarnings")}
            </legend>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {CONTENT_WARNINGS.map(({ value, labelKey }) => (
                <label
                  key={value}
                  style={{ display: "flex", alignItems: "center", gap: 9, cursor: "pointer" }}
                >
                  <input
                    type="checkbox"
                    checked={warnings.includes(value)}
                    onChange={(e) =>
                      setWarnings(
                        e.target.checked ? [...warnings, value] : warnings.filter((w) => w !== value)
                      )
                    }
                  />
                  {t(labelKey)}
                </label>
              ))}
            </div>
            {initial.warnings.unknown.length + initial.warnings.unknownTags.length > 0 && (
              <p className="muted small-text" style={{ marginBottom: 0 }}>
                {t("content.avatars.edit.unknownWarningsKept", {
                  list: [...initial.warnings.unknown, ...initial.warnings.unknownTags].join(", "),
                })}
              </p>
            )}
          </fieldset>
        </div>
      ) : (
        <AvatarGalleryTab avatarId={avatar.id} />
      )}

      <div
        className="modal-actions"
        style={{ justifyContent: "space-between", borderTop: "1px solid var(--border)", paddingTop: 14 }}
      >
        <button type="button" className="btn danger" disabled={busy === "delete"} onClick={remove}>
          {busy === "delete" ? <Loader2 className="spin" size={16} /> : <Trash2 size={16} />} {t("content.common.delete")}
        </button>
        <span style={{ display: "inline-flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" className="btn ghost" onClick={cancel}>
            {t("content.common.cancel")}
          </button>
          <button type="button" className="btn primary" disabled={busy === "save"} onClick={save}>
            {busy === "save" ? <Loader2 className="spin" size={16} /> : <Save size={16} />} {t("content.common.save")}
          </button>
        </span>
      </div>
    </Modal>
  );
}

function galleryImageUrl(image: GalleryImage | string): string | null {
  if (typeof image === "string") return image;
  const url = image.url || image.imageUrl || image.thumbnailImageUrl;
  return typeof url === "string" && url ? url : null;
}

function galleryImageId(image: GalleryImage | string): string {
  if (typeof image === "string") return image;
  return String(image.id || galleryImageUrl(image) || "");
}

function AvatarGalleryTab({ avatarId }: { avatarId: string }) {
  const app = useApp();
  const [gallery, setGallery] = useState<AvatarGallery | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setError(null);
    try {
      setGallery(await extApi.avatarGallery(avatarId));
    } catch (err) {
      setGallery(null);
      setError(errMsg(err));
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avatarId]);

  const add = async (file: File | undefined) => {
    if (!file) return;
    setBusy("add");
    try {
      const { dataBase64 } = await fileToBase64(file);
      await extApi.avatarGalleryAdd(avatarId, file.name, dataBase64, file.type || "image/png");
      app.toast("ok", t("content.avatars.gallery.addedToast"));
      await load();
    } catch (err) {
      app.toast("erro", t("content.avatars.gallery.addError", { error: errMsg(err) }));
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const remove = async (image: GalleryImage | string) => {
    const imageId = galleryImageId(image);
    if (!imageId) return;
    const yes = await app.confirm({
      title: t("content.avatars.gallery.removeTitle"),
      message: t("content.avatars.gallery.removeMessage"),
      confirmLabel: t("content.common.remove"),
      danger: true,
    });
    if (!yes) return;
    setBusy(`remove:${imageId}`);
    try {
      await extApi.avatarGalleryRemove(avatarId, imageId);
      app.toast("ok", t("content.avatars.gallery.removedToast"));
      await load();
    } catch (err) {
      app.toast("erro", t("content.avatars.gallery.removeError", { error: errMsg(err) }));
    } finally {
      setBusy(null);
    }
  };

  if (gallery === null && !error) {
    return (
      <div className="boot inline">
        <Loader2 className="spin" size={24} /> {t("content.avatars.gallery.loading")}
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <p className="muted">
          {t("content.avatars.gallery.unavailable", { error })}
        </p>
        <button type="button" className="btn small" onClick={load}>
          <RefreshCw size={14} /> {t("content.avatars.gallery.retry")}
        </button>
      </div>
    );
  }

  const available = gallery?.available !== false;
  const images = gallery?.images || [];

  return (
    <div>
      {!available && (
        <p className="muted">
          {gallery?.note || t("content.avatars.gallery.readOnlyNote")}
        </p>
      )}
      {available && gallery?.note && <p className="muted small-text">{gallery.note}</p>}

      {images.length === 0 ? (
        <Empty
          icon={<Images size={28} />}
          title={t("content.avatars.gallery.emptyTitle")}
          hint={available ? t("content.avatars.gallery.emptyHint") : undefined}
        />
      ) : (
        <div
          style={{
            display: "grid",
            gap: 12,
            gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
          }}
        >
          {images.map((image, i) => {
            const url = galleryImageUrl(image);
            const imageId = galleryImageId(image);
            return (
              <div key={imageId || i} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {url ? (
                  <img
                    src={url}
                    alt={t("content.avatars.gallery.imageAlt", { count: fmtNumber(i + 1) })}
                    loading="lazy"
                    style={{ width: "100%", aspectRatio: "1/1", objectFit: "cover", borderRadius: 10 }}
                  />
                ) : (
                  <div
                    className="img-fallback"
                    style={{ width: "100%", aspectRatio: "1/1", borderRadius: 10 }}
                    role="img"
                    aria-label={t("content.avatars.gallery.imageAltNoPreview", { count: fmtNumber(i + 1) })}
                  >
                    <Images size={22} />
                  </div>
                )}
                {available && (
                  <button
                    type="button"
                    className="btn small danger"
                    disabled={busy === `remove:${imageId}`}
                    onClick={() => remove(image)}
                  >
                    {busy === `remove:${imageId}` ? (
                      <Loader2 className="spin" size={14} />
                    ) : (
                      <Trash2 size={14} />
                    )}{" "}
                    {t("content.common.remove")}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {available && (
        <div style={{ marginTop: 14 }}>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => add(e.target.files?.[0])}
          />
          <button
            type="button"
            className="btn"
            disabled={busy === "add"}
            onClick={() => inputRef.current?.click()}
          >
            {busy === "add" ? <Loader2 className="spin" size={16} /> : <ImagePlus size={16} />}
            {t("content.avatars.gallery.addImage")}
          </button>
        </div>
      )}
    </div>
  );
}
