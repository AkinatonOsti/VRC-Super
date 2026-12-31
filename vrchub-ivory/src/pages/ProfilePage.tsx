import { useEffect, useState } from "react";
import {
  ArrowLeft,
  AtSign,
  Award,
  CalendarDays,
  ChevronDown,
  Clock,
  ExternalLink,
  Eye,
  Github,
  Globe,
  Heart,
  Instagram,
  Languages,
  Link2,
  Loader2,
  LogIn,
  MapPin,
  MessageCircle,
  MonitorSmartphone,
  NotebookPen,
  Pencil,
  Save,
  Shirt,
  Twitch,
  Twitter,
  User,
  UserMinus,
  UserPlus,
  Users,
  X,
  Youtube,
} from "lucide-react";
import { api, VrcAvatar, VrcGroup, VrcUser, VrcWorld } from "../api";
import { FavoriteHeart } from "../favoriteHeart";
import {
  AuthorLink,
  AvatarLinkedBadge,
  Empty,
  PersonAvatar,
  PlatformBadge,
  PlatformIcons,
  SkeletonGrid,
  SmartImg,
  StatusPill,
  Tabs,
  UserChips,
  VrcImage,
  bioLinksOf,
  bioOf,
  errMsg,
  extApi,
  extractUserTheme,
  imageCandidates,
  imageOf,
  instanceTypeLabel,
  isJoinable,
  languagesOf,
  locationLabel,
  mergeBadges,
  mergeUser,
  platformLabel,
  prettyTags,
  regionLabel,
  trustRank,
  unityPlatforms,
  useApp,
  useWorldInfo,
  type NormalizedBadge,
} from "../lib";
import { t, fmtNumber, fmtDate } from "../i18n";

type Tab = "avatares" | "mundos" | "sobre";

function socialIcon(link: string) {
  const l = link.toLowerCase();
  if (l.includes("twitter.com") || l.includes("x.com")) return <Twitter size={14} />;
  if (l.includes("instagram.com")) return <Instagram size={14} />;
  if (l.includes("youtube.com") || l.includes("youtu.be")) return <Youtube size={14} />;
  if (l.includes("twitch.tv")) return <Twitch size={14} />;
  if (l.includes("github.com")) return <Github size={14} />;
  if (l.includes("discord")) return <MessageCircle size={14} />;
  if (l.includes("vrchat.com")) return <Globe size={14} />;
  return <Link2 size={14} />;
}
/** Chip de link da bio: rótulo é só o domínio; URL completa no title. */
function socialLabel(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return link;
  }
}

// ---------------------------------------------------------------------------
// Cor do perfil a partir da foto: média ponderada dos pixels saturados
// de uma redução 32x32. A imagem vem via api.fetchImageDataUrl (backend)
// p/ não esbarrar em CORS/taint do canvas; cache por URL.
// ---------------------------------------------------------------------------
const photoColorCache = new Map<string, Promise<string | null>>();

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Realça saturação/luminosidade p/ a cor funcionar como accent. */
function vividHex(r: number, g: number, b: number): string {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1) || 1);
  const s2 = Math.min(0.85, Math.max(sat, 0.45));
  const l2 = Math.min(0.62, Math.max(0.38, l));
  const c = (1 - Math.abs(2 * l2 - 1)) * s2;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l2 - c / 2;
  const [rr, gg, bb] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x]
    : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbToHex((rr + m) * 255, (gg + m) * 255, (bb + m) * 255);
}

function dominantColorFromDataUrl(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 32, 32);
        const { data } = ctx.getImageData(0, 0, 32, 32);
        let r = 0, g = 0, b = 0, w = 0;
        let pr = 0, pg = 0, pb = 0, pn = 0;
        for (let i = 0; i < data.length; i += 4) {
          const [prr, pgg, pbb, alpha] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
          if (alpha < 128) continue;
          pr += prr; pg += pgg; pb += pbb; pn++;
          const max = Math.max(prr, pgg, pbb), min = Math.min(prr, pgg, pbb);
          const sat = max === 0 ? 0 : (max - min) / max;
          if (sat < 0.18 || max < 24 || min > 242) continue;
          const weight = sat * sat;
          r += prr * weight; g += pgg * weight; b += pbb * weight; w += weight;
        }
        if (w > 0) return resolve(vividHex(r / w, g / w, b / w));
        if (pn > 0) return resolve(vividHex(pr / pn, pg / pn, pb / pn));
        resolve(null);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function profilePhotoColor(url: string): Promise<string | null> {
  let cached = photoColorCache.get(url);
  if (!cached) {
    cached = (async () => {
      const fetchDataUrl = (api as any).fetchImageDataUrl as
        | ((u: string) => Promise<string>)
        | undefined;
      if (fetchDataUrl) {
        try {
          const dataUrl = await fetchDataUrl(url);
          if (typeof dataUrl === "string" && dataUrl) {
            const color = await dominantColorFromDataUrl(dataUrl);
            if (color) return color;
          }
        } catch {
          /* cai p/ tentativa direta abaixo */
        }
      }
      return dominantColorFromDataUrl(url);
    })();
    photoColorCache.set(url, cached);
    cached.then((color) => { if (!color) photoColorCache.delete(url); });
  }
  return cached;
}

type ProfileFields = { status: string; statusDescription: string; bio: string };

/**
 * Merge fresco do próprio perfil: userProfile + currentUser, sempre os
 * dois, preferindo campos não vazios. A bio do userProfile vence quando
 * presente; status/descrição vêm do currentUser quando presentes.
 */
function mergeFreshSelf(
  base: VrcUser | null,
  fromProfile: VrcUser | null,
  fromCurrent: VrcUser | null
): VrcUser | null {
  if (!fromProfile && !fromCurrent) return base;
  let merged = mergeUser(base, fromProfile);
  merged = mergeUser(merged, fromCurrent);
  const profileBio = bioOf(fromProfile);
  if (profileBio) merged.bio = profileBio;
  return merged;
}

async function fetchFreshSelf(
  userId: string,
  base: VrcUser | null
): Promise<VrcUser | null> {
  const [profileRes, currentRes] = await Promise.allSettled([
    api.userProfile(userId),
    api.currentUser(),
  ]);
  const fromProfile = profileRes.status === "fulfilled" ? profileRes.value : null;
  const fromCurrent = currentRes.status === "fulfilled" ? currentRes.value : null;
  if (!fromProfile && !fromCurrent) {
    throw profileRes.status === "rejected"
      ? profileRes.reason
      : currentRes.status === "rejected"
        ? currentRes.reason
        : new Error(t("content.profile.loadError"));
  }
  return mergeFreshSelf(base, fromProfile, fromCurrent);
}

export default function ProfilePage({ userId }: { userId: string }) {
  const app = useApp();
  const isSelf = userId === app.user.id;
  const known = isSelf ? app.user : app.findPerson(userId);
  const [profile, setProfile] = useState<VrcUser | null>(known || null);
  const [groups, setGroups] = useState<VrcGroup[] | null>(null);
  const [avatars, setAvatars] = useState<VrcAvatar[] | null>(null);
  const [worlds, setWorlds] = useState<VrcWorld[] | null>(null);
  const [badges, setBadges] = useState<any[] | null>(null);
  const [currentAvatar, setCurrentAvatar] = useState<VrcAvatar | null>(null);
  const [tab, setTab] = useState<Tab>("avatares");
  const [loading, setLoading] = useState(!known);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [favLocal, setFavLocal] = useState<boolean | null>(null);
  const [bioExpanded, setBioExpanded] = useState(false);
  // true depois que o GET /users/{id} fresco respondeu (p/ não mostrar
  // "Sem bio" enquanto a bio ainda está carregando).
  const [freshLoaded, setFreshLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(!known);
    setError(null);
    setTab("avatares");
    setEditing(false);
    setFavLocal(null);
    setBioExpanded(false);
    setFreshLoaded(false);
    setProfile(known || null);
    setGroups(null);
    setAvatars(null);
    setWorlds(null);
    setBadges(null);
    setCurrentAvatar(null);

    (async () => {
      try {
        // Perfil completo sempre. No próprio perfil, busca userProfile E
        // currentUser (um pode vir sem bio/foto/status) e mescla
        // preferindo campos não vazios dos dois lados.
        let merged: VrcUser;
        if (isSelf) {
          merged = (await fetchFreshSelf(userId, known || null)) as VrcUser;
        } else {
          merged = mergeUser(known || null, await api.userProfile(userId));
        }
        if (!alive) return;
        setProfile(merged);
        setFreshLoaded(true);
        if (merged.currentAvatar) {
          api
            .avatarDetails(merged.currentAvatar)
            .then((a) => alive && setCurrentAvatar((prev) => mergeUser(prev, a)))
            .catch(() => {});
        }
      } catch (err) {
        if (alive && !known) setError(errMsg(err));
        else if (alive) app.toast("erro", errMsg(err));
      } finally {
        if (alive) {
          setLoading(false);
          setFreshLoaded(true);
        }
      }
    })();

    api.userGroups(userId).then((g) => alive && setGroups(g || [])).catch(() => alive && setGroups([]));
    api.userAvatars(userId).then((a) => alive && setAvatars(a || [])).catch(() => alive && setAvatars([]));
    api.userWorlds(userId).then((w) => alive && setWorlds(w || [])).catch(() => alive && setWorlds([]));
    extApi
      .userBadges(userId)
      .then((b) => alive && Array.isArray(b) && setBadges(b))
      .catch(() => {});

    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const worldInfo = useWorldInfo(profile?.location, { instance: true });

  // Foto do perfil (userIcon > profilePicOverride > thumbnail do avatar
  // atual) define a cor principal do hero; tema/rank são fallback.
  const profilePhotoUrl = profile
    ? ([profile.userIcon, profile.profilePicOverride, profile.currentAvatarThumbnailImageUrl]
        .map((u) => imageOf({ userIcon: u } as Record<string, any>))
        .find(Boolean) as string | undefined) || null
    : null;
  const [photoColor, setPhotoColor] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setPhotoColor(null);
    if (!profilePhotoUrl) return;
    profilePhotoColor(profilePhotoUrl).then((color) => {
      if (alive) setPhotoColor(color);
    });
    return () => {
      alive = false;
    };
  }, [profilePhotoUrl]);

  if (loading && !profile) {
    return (
      <div className="page">
        <div className="boot inline">
          <Loader2 className="spin" size={28} /> {t("content.profile.loading")}
        </div>
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="page">
        <button className="btn ghost back-btn" onClick={app.goBack}>
          <ArrowLeft size={16} /> {t("content.common.back")}
        </button>
        <Empty title={t("content.profile.loadError")} hint={error || undefined} />
      </div>
    );
  }

  const theme = extractUserTheme(profile);
  // Cor da foto é a principal; campos reais do tema (botão/gradiente)
  // e o rank entram só como secundários/fallback.
  const themeStyle = photoColor
    ? ({
        ...theme.style,
        "--profile-photo": photoColor,
        "--profile-accent": photoColor,
        "--profile-accent-2": `color-mix(in srgb, ${photoColor} 55%, ${theme.accent})`,
        "--profile-gradient-top": photoColor,
        "--profile-bg": `color-mix(in srgb, ${photoColor} 18%, var(--bg-soft))`,
        "--profile-card": `color-mix(in srgb, ${photoColor} 10%, var(--surface))`,
        "--profile-border": `color-mix(in srgb, ${photoColor} 45%, var(--border))`,
      } as React.CSSProperties)
    : theme.style;
  const rank = trustRank(profile);
  const friend = app.isFriend(userId);
  const isFav = favLocal !== null ? favLocal : app.favFriendIds.has(userId);
  const joinable = isJoinable(profile.location);
  const friendCount =
    typeof profile.friendCount === "number"
      ? profile.friendCount
      : Array.isArray(profile.friends)
        ? profile.friends.length
        : null;
  const languages = languagesOf(profile);
  const bioLinks = bioLinksOf(profile);
  const pronouns = profile.pronouns || profile.pronoun || null;
  const bio: string = bioOf(profile);
  const allBadges = mergeBadges(profile.badges, badges);
  const bioLong = bio.length > 320;
  const favWorldsPreview = isSelf ? app.favWorlds : [];
  const favAvatarsPreview = isSelf ? app.favAvatars : [];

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
  const unfriend = async () => {
    const yes = await app.confirm({
      title: t("content.profile.unfriend"),
      message: t("content.profile.unfriendMessage", { name: profile.displayName }),
      confirmLabel: t("content.profile.unfriend"),
      danger: true,
    });
    if (!yes) return;
    await run(
      "unfriend",
      async () => {
        await api.unfriend(userId);
        await app.refreshFriends();
      },
      t("content.profile.unfriendedToast")
    );
  };
  const openExternal = (url: string) =>
    api.openUrl(url).catch((e) => app.toast("erro", errMsg(e)));

  return (
    <div className={`page wide profile-themed${photoColor ? " profile-photo-colored" : ""}`} style={themeStyle}>
      <button className="btn ghost back-btn" onClick={app.goBack}>
        <ArrowLeft size={16} /> {t("content.common.back")}
      </button>

      <section className="profile-shell">
        <div className="profile-banner-wrap">
          {theme.banner ? (
            <SmartImg sources={[theme.banner]} alt="" className="profile-banner-img" fallbackLabel="" />
          ) : (
            <div className="profile-banner-fallback" aria-hidden="true" />
          )}
          <div className="profile-banner-status">
            <StatusPill user={profile} />
          </div>
        </div>

        <div className="profile-head-body">
          <div className="profile-icon-frame">
            <PersonAvatar user={profile} size={124} />
          </div>
          <div className="profile-head-info">
            <h2>
              {profile.displayName || t("content.profile.noName")}
              <UserChips user={profile} group />
            </h2>
            <p className="muted" style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
              {profile.username && profile.username !== profile.displayName && (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <AtSign size={13} />
                  {profile.username}
                </span>
              )}
              {pronouns && <span className="profile-pronouns">{pronouns}</span>}
            </p>
            <div className="profile-meta">
              <span>
                <MonitorSmartphone size={14} />
                {platformLabel(profile.lastPlatform || profile.platform)}
              </span>
              {profile.dateJoined && (
                <span>
                  <CalendarDays size={14} /> {t("content.profile.joinedOn", { date: fmtDate(profile.dateJoined) })}
                </span>
              )}
              {profile.lastLogin && (
                <span>
                  <Clock size={14} /> {t("content.profile.lastLoginOn", { date: fmtDate(profile.lastLogin) })}
                </span>
              )}
              {friendCount !== null && (
                <span>
                  <Users size={14} /> {t("content.profile.friendsCount", { count: friendCount, countFmt: fmtNumber(friendCount) })}
                </span>
              )}
              {worldInfo.name && (
                <span>
                  <MapPin size={14} /> {worldInfo.name}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="modal-actions profile-actions">
          {joinable && !isSelf && (
            <button
              className="btn primary"
              disabled={busy === "join"}
              onClick={() =>
                run("join", () => api.joinInstance(profile.location).then(() => {}), t("content.common.joiningInstance"))
              }
            >
              {busy === "join" ? <Loader2 className="spin" size={16} /> : <LogIn size={16} />}
              {t("content.profile.joinInstance")}
            </button>
          )}
          {isSelf ? (
            <button className="btn" onClick={() => setEditing((v) => !v)}>
              {editing ? <X size={16} /> : <Pencil size={16} />}
              {editing ? t("content.profile.cancelEdit") : t("content.profile.editProfile")}
            </button>
          ) : (
            <>
              {!friend && (
                <button
                  className="btn primary"
                  disabled={busy === "add"}
                  onClick={() =>
                    run("add", () => api.sendFriendRequest(userId).then(() => {}), t("content.profile.friendRequestSentToast"))
                  }
                >
                  {busy === "add" ? <Loader2 className="spin" size={16} /> : <UserPlus size={16} />}
                  {t("content.profile.sendFriendRequest")}
                </button>
              )}
              {friend && (
                <button className="btn danger" disabled={busy === "unfriend"} onClick={unfriend}>
                  <UserMinus size={16} /> {t("content.profile.unfriend")}
                </button>
              )}
              <FavoriteHeart
                kind="friend"
                id={userId}
                isFav={isFav}
                variant="inline"
                onChanged={() => setFavLocal(null)}
              />
            </>
          )}
          <button className="btn ghost" onClick={() => openExternal(`https://vrchat.com/home/user/${userId}`)}>
            <ExternalLink size={16} /> {t("content.common.openOnSite")}
          </button>
        </div>

        {editing && isSelf && (
          <EditProfileForm
            profile={profile}
            onOptimistic={(fields) =>
              setProfile((prev) => (prev ? { ...prev, ...fields } : prev))
            }
            onRevert={(snapshot) => setProfile(snapshot)}
            onSaved={async (saved, fields) => {
              // Pai (sidebar/dashboard) atualizado com o retorno do save —
              // bio vazia incluída, sem ressuscitar a antiga.
              await app.refreshUser(saved);
              // Confirmação: refetch fresco dos dois endpoints. Os campos
              // editados só são sobrescritos por valor não vazio do
              // servidor ou, se ele confirmar vazio, pelo que foi enviado
              // (mergeUser sozinho ressuscitaria a bio antiga apagada).
              const fresh = await fetchFreshSelf(userId, null).catch(() => null);
              setProfile((prev) => {
                const base = prev ? { ...prev, ...fields } : prev;
                if (!fresh) return base;
                const merged = mergeUser(base, fresh);
                merged.bio = bioOf(fresh) || fields.bio;
                merged.statusDescription =
                  fresh.statusDescription || fields.statusDescription;
                merged.status = fresh.status || fields.status;
                return merged;
              });
              setEditing(false);
            }}
          />
        )}
      </section>

      <div className="profile-grid">
        <div className="profile-main">
          <section className="profile-card">
            <h3>
              <User size={16} /> {t("content.profile.aboutMe")}
            </h3>
            {bio ? (
              <>
                <p className={`bio about-bio${bioLong && !bioExpanded ? " clamp" : ""}`}>{bio}</p>
                {bioLong && (
                  <button className="link bio-expand" onClick={() => setBioExpanded((v) => !v)}>
                    {bioExpanded ? t("content.common.showLess") : t("content.profile.showMore")}
                    <ChevronDown
                      size={14}
                      style={{ transform: bioExpanded ? "rotate(180deg)" : undefined }}
                    />
                  </button>
                )}
              </>
            ) : (
              <p className="muted bio-empty" style={{ margin: 0 }}>
                {freshLoaded ? t("content.profile.noBio") : t("content.profile.loadingBio")}
              </p>
            )}

            {bioLinks.length > 0 && (
              <div className="social-row">
                {bioLinks.map((link) => (
                  <button key={link} className="social-btn" onClick={() => openExternal(link)} title={link}>
                    {socialIcon(link)}
                    <span>{socialLabel(link)}</span>
                    <ExternalLink size={12} />
                  </button>
                ))}
              </div>
            )}

            {languages.length > 0 && (
              <>
                <h3 style={{ marginTop: 18 }}>
                  <Languages size={16} /> {t("content.profile.languages")}
                </h3>
                <div className="lang-chips">
                  {languages.map((l) => (
                    <span key={l} className="chip">
                      <Globe size={12} /> {l}
                    </span>
                  ))}
                </div>
              </>
            )}

            {prettyTags(profile).length > 0 && (
              <div className="chips" style={{ marginBottom: 0 }}>
                {prettyTags(profile).map((t) => (
                  <span key={t} className="chip">
                    {t}
                  </span>
                ))}
              </div>
            )}
          </section>

          {!isSelf && <NoteCard userId={userId} name={profile.displayName || t("content.profile.thisPerson")} />}

          {(favWorldsPreview.length > 0 || favAvatarsPreview.length > 0) && (
            <section className="profile-card">
              <h3>
                <Heart size={16} /> {t("content.profile.favoriteCollections")}
              </h3>
              {favWorldsPreview.length > 0 && (
                <>
                  <p className="muted small-text" style={{ margin: "0 0 8px" }}>
                    <Globe size={13} /> {t("content.profile.favoriteWorldsCount", { count: fmtNumber(favWorldsPreview.length) })}
                  </p>
                  <div className="grid small-grid" style={{ marginBottom: 16 }}>
                    {favWorldsPreview.slice(0, 4).map((w) => (
                      <button key={w.id} className="card media" onClick={() => app.openWorld(w.id)}>
                        <VrcImage item={w} className="card-img wide" />
                        <strong>{w.name}</strong>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {favAvatarsPreview.length > 0 && (
                <>
                  <p className="muted small-text" style={{ margin: "0 0 8px" }}>
                    <Shirt size={13} /> {t("content.profile.favoriteAvatarsCount", { count: fmtNumber(favAvatarsPreview.length) })}
                  </p>
                  <div className="grid small-grid">
                    {favAvatarsPreview.slice(0, 4).map((a) => (
                      <button key={a.id} className="card media" onClick={() => app.openAvatar(a.id)}>
                        <VrcImage item={a} className="card-img" />
                        <strong>{a.name}</strong>
                      </button>
                    ))}
                  </div>
                </>
              )}
              <button
                className="link"
                style={{ marginTop: 12 }}
                onClick={() => app.navigate({ page: "favoritos" })}
              >
                {t("content.profile.seeAllFavorites")}
              </button>
            </section>
          )}
        </div>

        <aside className="profile-side">
          <CurrentLocationCard
            profile={profile}
            isSelf={isSelf}
            worldInfo={worldInfo}
            busy={busy}
            onJoin={() =>
              run("join", () => api.joinInstance(profile.location).then(() => {}), t("content.common.joiningInstance"))
            }
          />

          {(currentAvatar || profile.currentAvatarName || profile.currentAvatarImageUrl || profile.currentAvatar) && (
            <section className="side-card">
              <h3>
                <Shirt size={16} /> {isSelf ? t("content.profile.myAvatar") : t("content.profile.currentAvatar")}
              </h3>
              <div className="current-avatar-card">
                <SmartImg
                  className="current-avatar-img"
                  alt={currentAvatar?.name || profile.currentAvatarName || t("content.profile.currentAvatar")}
                  sources={[
                    currentAvatar?.thumbnailImageUrl,
                    currentAvatar?.imageUrl,
                    profile.currentAvatarThumbnailImageUrl,
                    profile.currentAvatarImageUrl,
                  ]}
                />
                <div className="current-avatar-info">
                  <strong>{currentAvatar?.name || profile.currentAvatarName || t("content.profile.currentAvatar")}</strong>
                  {(currentAvatar?.authorName || currentAvatar?.authorId) && (
                    <AuthorLink
                      authorId={currentAvatar.authorId}
                      authorName={currentAvatar.authorName}
                      size={22}
                    />
                  )}
                  <div className="card-platform-row">
                    <PlatformIcons
                      platforms={
                        currentAvatar
                          ? unityPlatforms(currentAvatar)
                          : [platformLabel(profile.lastPlatform || profile.platform)].filter(
                              (p) => p !== "—"
                            )
                      }
                    />
                  </div>
                  {(currentAvatar?.id || profile.currentAvatar) && (
                    <button
                      className="btn small"
                      onClick={() => app.openAvatar(currentAvatar?.id || profile.currentAvatar)}
                    >
                      <Shirt size={14} /> {t("content.profile.viewAvatar")}
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {allBadges.length > 0 && <CompactBadges badges={allBadges} />}
          {groups && groups.length > 0 && (
            <CompactGroups groups={groups} onOpen={(id) => openExternal(`https://vrchat.com/home/group/${id}`)} />
          )}
        </aside>
      </div>

      <div className="tabs-row" style={{ marginTop: 24 }}>
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            {
              id: "avatares",
              label: (
                <>
                  <Shirt size={15} /> {avatars ? t("content.profile.publicAvatarsCount", { count: fmtNumber(avatars.length) }) : t("content.profile.publicAvatars")}
                </>
              ),
            },
            {
              id: "mundos",
              label: (
                <>
                  <Globe size={15} /> {worlds ? t("content.profile.publicWorldsCount", { count: fmtNumber(worlds.length) }) : t("content.profile.publicWorlds")}
                </>
              ),
            },
            {
              id: "sobre",
              label: (
                <>
                  <User size={15} /> {t("content.profile.aboutTab")}
                </>
              ),
            },
          ]}
        />
      </div>

      {tab === "avatares" &&
        (avatars === null ? (
          <SkeletonGrid />
        ) : avatars.length === 0 ? (
          <Empty title={t("content.profile.emptyAvatarsTitle")} hint={t("content.profile.emptyAvatarsHint")} />
        ) : (
          <div className="grid">
            {avatars.map((a) => (
              <button key={a.id} className="card media" onClick={() => app.openAvatar(a.id)}>
                <span className="media-img-wrap">
                  <VrcImage item={a} className="card-img" />
                </span>
                <strong>{a.name}</strong>
                <div className="card-footer">
                  <div className="card-platform-row">
                    <PlatformIcons platforms={unityPlatforms(a)} />
                    <AvatarLinkedBadge avatarId={a.id} />
                  </div>
                  <span className="stat-line">
                    <span>
                      <CalendarDays size={13} /> {fmtDate(a.updated_at)}
                    </span>
                  </span>
                </div>
              </button>
            ))}
          </div>
        ))}

      {tab === "mundos" &&
        (worlds === null ? (
          <SkeletonGrid />
        ) : worlds.length === 0 ? (
          <Empty title={t("content.profile.emptyWorldsTitle")} hint={t("content.profile.emptyWorldsHint")} />
        ) : (
          <div className="grid">
            {worlds.map((w) => (
              <button key={w.id} className="card media" onClick={() => app.openWorld(w.id)}>
                <span className="media-img-wrap">
                  <VrcImage item={w} className="card-img wide" />
                </span>
                <strong>{w.name}</strong>
                <div className="card-footer">
                  <div className="card-platform-row">
                    <PlatformIcons platforms={unityPlatforms(w)} />
                  </div>
                <span className="stat-line">
                  {typeof w.visits === "number" && (
                    <span>
                      <Eye size={13} /> {t("content.common.visitsCount", { count: w.visits, countFmt: fmtNumber(w.visits) })}
                    </span>
                  )}
                  {w.capacity ? (
                    <span>
                      <Users size={13} /> {fmtNumber(w.capacity)}
                    </span>
                  ) : null}
                  {typeof w.favorites === "number" && (
                    <span>
                      <Heart size={13} /> {fmtNumber(w.favorites)}
                    </span>
                  )}
                </span>
                </div>
              </button>
            ))}
          </div>
        ))}

      {tab === "sobre" && (
        <section className="profile-card">
          <dl className="details">
            <div>
              <dt>{t("content.profile.rank")}</dt>
              <dd style={{ color: rank.color }}>{rank.label}</dd>
            </div>
            <div>
              <dt>
                <MonitorSmartphone size={13} /> {t("content.common.platform")}
              </dt>
              <dd>
                <PlatformBadge platform={profile.lastPlatform || profile.platform} />{" "}
                {platformLabel(profile.lastPlatform || profile.platform)}
              </dd>
            </div>
            <div>
              <dt>
                <CalendarDays size={13} /> {t("content.profile.joinedLabel")}
              </dt>
              <dd>{fmtDate(profile.dateJoined)}</dd>
            </div>
            <div>
              <dt>
                <Clock size={13} /> {t("content.profile.lastLoginLabel")}
              </dt>
              <dd>{fmtDate(profile.lastLogin)}</dd>
            </div>
            {friendCount !== null && (
              <div>
                <dt>
                  <Users size={13} /> {t("content.profile.friends")}
                </dt>
                <dd>{fmtNumber(friendCount)}</dd>
              </div>
            )}
            {pronouns && (
              <div>
                <dt>{t("content.profile.pronouns")}</dt>
                <dd>{pronouns}</dd>
              </div>
            )}
            {languages.length > 0 && (
              <div>
                <dt>
                  <Languages size={13} /> {t("content.profile.languages")}
                </dt>
                <dd>{languages.join(", ")}</dd>
              </div>
            )}
            {(profile.currentAvatarName || profile.currentAvatar) && (
              <div>
                <dt>
                  <Shirt size={13} /> {t("content.profile.currentAvatar")}
                </dt>
                <dd>{profile.currentAvatarName || profile.currentAvatar}</dd>
              </div>
            )}
            <div>
              <dt>
                <MapPin size={13} /> {t("content.profile.location")}
              </dt>
              <dd>{worldInfo.name || locationLabel(profile)}</dd>
            </div>
          </dl>
          <p className="muted">
            {t("content.profile.author")}{" "}
            <AuthorLink authorId={profile.id} authorName={profile.displayName} author={profile} />
          </p>
        </section>
      )}
    </div>
  );
}

function CurrentLocationCard({
  profile,
  isSelf,
  worldInfo,
  busy,
  onJoin,
}: {
  profile: VrcUser;
  isSelf: boolean;
  worldInfo: ReturnType<typeof useWorldInfo>;
  busy: string | null;
  onJoin: () => void;
}) {
  const app = useApp();
  const { world, instance, parsed, loading, name, instanceName } = worldInfo;
  const nUsers = instance?.nUsers ?? instance?.n_users ?? instance?.userCount;
  const capacity = instance?.capacity ?? world?.capacity;
  const region = regionLabel(instance?.region || parsed.region);
  const type = instance?.type || parsed.type;
  const thumbSources = [
    world?.thumbnailImageUrl, world?.imageUrl,
    instance?.world?.thumbnailImageUrl, instance?.world?.imageUrl,
    ...imageCandidates(world || {}),
  ];

  return (
    <section className="side-card">
      <h3>
        <MapPin size={16} /> {t("content.profile.currentLocation")}
      </h3>
      {parsed.worldId ? (
        <>
          <SmartImg sources={thumbSources} alt={name || t("content.profile.currentWorld")} className="location-card-img" />
          <div className="location-card-body">
            <strong>
              {name || (loading ? t("content.common.loadingWorld") : t("content.profile.unknownWorld"))}
              {loading && <Loader2 className="spin" size={14} style={{ marginLeft: 7 }} />}
            </strong>
            {instanceName && (
              <span className="instance-name-line muted">
                {instanceName.startsWith("#")
                  ? t("content.profile.instanceNumber", { number: instanceName })
                  : instanceName}
              </span>
            )}
            <span className="stat-line">
              {type && <span className="badge-soft mini">{instanceTypeLabel(type)}</span>}
              {region && <span className="badge-soft mini">{region}</span>}
              {typeof nUsers === "number" && (
                <span>
                  <Users size={13} />{" "}
                  {t("content.profile.peopleCount", {
                    count: nUsers,
                    countFmt: fmtNumber(nUsers) + (capacity ? `/${fmtNumber(capacity)}` : ""),
                  })}
                </span>
              )}
              {world && typeof world.visits === "number" && (
                <span>
                  <Eye size={13} /> {fmtNumber(world.visits)}
                </span>
              )}
            </span>
            {world?.authorName && (
              <AuthorLink authorId={world.authorId} authorName={world.authorName} size={22} />
            )}
            <span style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
              {!isSelf && isJoinable(profile.location) && (
                <button className="btn small primary" disabled={busy === "join"} onClick={onJoin}>
                  {busy === "join" ? <Loader2 className="spin" size={14} /> : <LogIn size={14} />}
                  {t("content.common.join")}
                </button>
              )}
              {parsed.worldId && (
                <button className="btn small" onClick={() => app.openWorld(parsed.worldId!)}>
                  <Globe size={14} /> {t("content.profile.viewWorld")}
                </button>
              )}
            </span>
          </div>
        </>
      ) : (
        <p className="muted" style={{ margin: 0 }}>
          {locationLabel(profile)}
          {profile.statusDescription ? ` — ${profile.statusDescription}` : ""}
        </p>
      )}
    </section>
  );
}

function CompactBadges({ badges }: { badges: NormalizedBadge[] }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? badges : badges.slice(0, 8);
  return (
    <section className="side-card">
      <h3>
        <Award size={16} /> {t("content.profile.achievements")}
        <span className="muted" style={{ fontWeight: 600, fontSize: 12.5 }}>
          ({fmtNumber(badges.length)})
        </span>
      </h3>
      <div className="compact-badges">
        {shown.map((b) => (
          <span key={b.id} className="compact-badge" title={b.description || b.name}>
            {b.image
              ? <SmartImg sources={[b.image]} alt="" className="smart-badge-img" fallbackLabel={b.name.slice(0, 1).toUpperCase()} />
              : <Award size={14} />}
            <span>{b.name}</span>
          </span>
        ))}
      </div>
      {badges.length > 8 && (
        <button className="link collapse-btn" onClick={() => setExpanded((v) => !v)}>
          {expanded ? t("content.common.showLess") : t("content.profile.showAllFeminine", { count: fmtNumber(badges.length) })}
          <ChevronDown size={14} style={{ transform: expanded ? "rotate(180deg)" : undefined }} />
        </button>
      )}
    </section>
  );
}

function CompactGroups({
  groups,
  onOpen,
}: {
  groups: VrcGroup[];
  onOpen: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? groups : groups.slice(0, 8);
  return (
    <section className="side-card">
      <h3>
        <Users size={16} /> {t("content.profile.groups")}
        <span className="muted" style={{ fontWeight: 600, fontSize: 12.5 }}>
          ({fmtNumber(groups.length)})
        </span>
      </h3>
      <div className="compact-badges">
        {shown.map((g) => (
          <button
            key={g.id || g.name}
            className="compact-badge"
            title={typeof g.memberCount === "number" ? t("content.profile.groupTitleMembers", { name: g.name, count: g.memberCount, countFmt: fmtNumber(g.memberCount) }) : g.name}
            onClick={() => g.id && onOpen(g.id)}
          >
            <SmartImg sources={imageCandidates(g)} alt="" className="smart-badge-img"
              fallbackLabel={(g.name || "?").slice(0, 1).toUpperCase()} />
            <span>{g.name}</span>
          </button>
        ))}
      </div>
      {groups.length > 8 && (
        <button className="link collapse-btn" onClick={() => setExpanded((v) => !v)}>
          {expanded ? t("content.common.showLess") : t("content.profile.showAllMasculine", { count: fmtNumber(groups.length) })}
          <ChevronDown size={14} style={{ transform: expanded ? "rotate(180deg)" : undefined }} />
        </button>
      )}
    </section>
  );
}

function NoteCard({ userId, name }: { userId: string; name: string }) {
  const app = useApp();
  const [note, setNote] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    extApi
      .getUserNote(userId)
      .then((n) => {
        if (!alive) return;
        setNote(n || null);
        setDraft(n || "");
        setLoaded(true);
      })
      .catch(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, [userId]);

  const save = async () => {
    setBusy(true);
    try {
      await extApi.setUserNote(userId, draft.trim());
      setNote(draft.trim() || null);
      setEditing(false);
      app.toast("ok", draft.trim() ? t("content.profile.noteSavedToast") : t("content.profile.noteRemovedToast"));
    } catch (err) {
      app.toast("erro", errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="profile-card">
      <h3>
        <NotebookPen size={16} /> {t("content.profile.myNote")}
      </h3>
      {!loaded ? (
        <p className="muted" style={{ margin: 0 }}>
          <Loader2 className="spin" size={14} /> {t("content.profile.loadingNote")}
        </p>
      ) : editing ? (
        <div className="note-editor">
          <label className="field" style={{ marginTop: 0 }}>
            {t("content.profile.noteAbout", { name })}
            <textarea
              value={draft}
              rows={4}
              autoFocus
              placeholder={t("content.profile.notePlaceholder")}
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn small primary" disabled={busy} onClick={save}>
              {busy ? <Loader2 className="spin" size={14} /> : <Save size={14} />} {t("content.profile.saveNote")}
            </button>
            <button
              className="btn small ghost"
              disabled={busy}
              onClick={() => {
                setDraft(note || "");
                setEditing(false);
              }}
            >
              {t("content.common.cancel")}
            </button>
          </span>
        </div>
      ) : note ? (
        <>
          <p className="note-view" style={{ margin: 0 }}>
            {note}
          </p>
          <button className="link" style={{ marginTop: 10 }} onClick={() => setEditing(true)}>
            <Pencil size={13} /> {t("content.profile.editNote")}
          </button>
        </>
      ) : (
        <button className="btn small" onClick={() => setEditing(true)}>
          <NotebookPen size={14} /> {t("content.profile.addNote")}
        </button>
      )}
    </section>
  );
}

function EditProfileForm({
  profile,
  onOptimistic,
  onRevert,
  onSaved,
}: {
  profile: VrcUser;
  onOptimistic: (fields: ProfileFields) => void;
  onRevert: (snapshot: VrcUser) => void;
  onSaved: (saved: VrcUser, fields: ProfileFields) => Promise<void>;
}) {
  const app = useApp();
  const [status, setStatus] = useState<string>(profile.status || "active");
  const [statusDescription, setStatusDescription] = useState<string>(profile.statusDescription || "");
  const [bio, setBio] = useState<string>(bioOf(profile));
  const [busy, setBusy] = useState(false);
  // O formulário só libera depois do fetch fresco: inicializar do prop
  // (que pode estar stale/sem bio) era a causa de "bio não salva" —
  // o diff contra o stale descartava o campo ou enviava valor velho.
  const [freshReady, setFreshReady] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchFreshSelf(profile.id, profile)
      .then((fresh) => {
        if (!alive || !fresh) return;
        setStatus(fresh.status || "active");
        setStatusDescription(fresh.statusDescription || "");
        setBio(bioOf(fresh));
      })
      .catch(() => {
        /* mantém os valores do prop; salvar continua possível */
      })
      .finally(() => {
        if (alive) setFreshReady(true);
      });
    return () => {
      alive = false;
    };
    // Só na abertura do formulário (montagem).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !freshReady) return;
    // Envia TODOS os campos sempre, inclusive bio/descrição vazias:
    // filtrar por "mudou vs. prop" perdia edição quando o prop estava
    // stale e impedia apagar a bio.
    const fields: ProfileFields = { status, statusDescription, bio };
    const snapshot = profile;
    setBusy(true);
    onOptimistic(fields);
    try {
      const returned = await api.updateProfile(profile.id, { ...fields });
      // Retorno pode omitir campos ou vir stale; nos editados vale o que
      // foi enviado (inclusive vazio) até o refetch de confirmação.
      const saved: VrcUser = { ...(returned || profile), ...fields };
      app.toast("ok", t("content.profile.updatedToast"));
      await onSaved(saved, fields);
    } catch (err) {
      onRevert(snapshot);
      app.toast("erro", errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const disabled = busy || !freshReady;
  return (
    <form className="edit-form" onSubmit={save}>
      {!freshReady && (
        <p className="muted small-text" style={{ margin: 0 }}>
          <Loader2 className="spin" size={14} /> {t("content.profile.loadingOwnData")}
        </p>
      )}
      <div className="form-row">
        <label className="field">
          {t("content.profile.status")}
          <select value={status} disabled={disabled} onChange={(e) => setStatus(e.target.value)}>
            <option value="join me">{t("content.profile.statusJoinMe")}</option>
            <option value="active">{t("content.profile.statusActive")}</option>
            <option value="ask me">{t("content.profile.statusAskMe")}</option>
            <option value="busy">{t("content.profile.statusBusy")}</option>
          </select>
        </label>
        <label className="field">
          {t("content.profile.statusDescription")}
          <input
            type="text"
            value={statusDescription}
            maxLength={64}
            disabled={disabled}
            onChange={(e) => setStatusDescription(e.target.value)}
            placeholder={t("content.profile.statusDescriptionPlaceholder")}
          />
        </label>
      </div>
      <label className="field">
        {t("content.profile.bio")}
        <textarea value={bio} rows={5} disabled={disabled} onChange={(e) => setBio(e.target.value)} />
      </label>
      <button className="btn primary" disabled={disabled}>
        {busy ? <Loader2 className="spin" size={16} /> : <Save size={16} />} {t("content.profile.saveProfile")}
      </button>
    </form>
  );
}
