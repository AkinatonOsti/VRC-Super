import { useState } from "react";
import {
  Circle,
  Gamepad2,
  Globe,
  Loader2,
  RefreshCw,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { api, VrcUser } from "../api";
import { fmtNumber, t } from "../i18n";
import { FavoriteHeart } from "../favoriteHeart";
import {
  Empty,
  LocationLine,
  PersonAvatar,
  PlatformBadge,
  PresenceBadge,
  SkeletonGrid,
  StatusPill,
  Tabs,
  UserChips,
  errMsg,
  groupFriendsByPresence,
  presenceLabel,
  presenceOf,
  useApp,
  type PresenceKind,
} from "../lib";

type Tab = "amigos" | "buscar";
type Filter = "todos" | PresenceKind;

const PRESENCE_ORDER: PresenceKind[] = ["jogando", "web", "offline"];

export function PersonCard({
  person,
  presenceFallback,
}: {
  person: VrcUser;
  /** Presença assumida quando nenhum campo da API diz onde a pessoa está. */
  presenceFallback?: PresenceKind;
}) {
  const app = useApp();
  const isFav = app.favFriendIds.has(person.id);
  const presence = presenceOf(person) || presenceFallback;
  const offline = presence === "offline";
  return (
    <div
      className={`card person clickable${offline ? " dim" : ""}`}
      role="button"
      tabIndex={0}
      onClick={() => app.openProfile(person.id)}
      onKeyDown={(e) => e.key === "Enter" && app.openProfile(person.id)}
    >
      <div className="person-card-head">
        <PersonAvatar user={person} size={64} />
        <FavoriteHeart kind="friend" id={person.id} isFav={isFav} />
      </div>
      <strong>{person.displayName}</strong>
      <UserChips user={person} />
      <StatusPill user={person} />
      <div className="card-footer">
        <span className="card-platform-row" style={{ flexWrap: "wrap" }}>
          <PresenceBadge user={person} fallback={presenceFallback} />
          <LocationLine user={person} showInstanceType />
          <PlatformBadge platform={person.lastPlatform || person.platform} />
        </span>
      </div>
    </div>
  );
}

export default function FriendsPage() {
  const app = useApp();
  const [tab, setTab] = useState<Tab>("amigos");
  const [filter, setFilter] = useState<Filter>("todos");
  const [query, setQuery] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [results, setResults] = useState<VrcUser[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [sentTo, setSentTo] = useState<Set<string>>(new Set());

  const groups = groupFriendsByPresence(app.friendsOnline, app.friendsOffline);
  const matches = (f: VrcUser) =>
    !query || (f.displayName || "").toLowerCase().includes(query.toLowerCase());
  const shownGroups = PRESENCE_ORDER
    .filter((kind) => filter === "todos" || filter === kind)
    .map((kind) => ({ kind, friends: groups[kind].filter(matches) }))
    .filter((g) => g.friends.length > 0);
  const totalShown = shownGroups.reduce((sum, g) => sum + g.friends.length, 0);

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      setResults((await api.searchUsers(searchQuery.trim())) || []);
    } catch (err) {
      app.toast("erro", errMsg(err));
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const addFriend = async (person: VrcUser) => {
    try {
      await api.sendFriendRequest(person.id);
      setSentTo((prev) => new Set(prev).add(person.id));
      app.toast("ok", t("home.friends.requestSentToast", { name: person.displayName }));
    } catch (err) {
      app.toast("erro", errMsg(err));
    }
  };

  return (
    <div className="page wide">
      <div className="page-head">
        <div>
          <h2>
            <Users size={26} /> {t("home.common.friends")}
          </h2>
          <p className="muted">
            {t("home.friends.summary", {
              playing: fmtNumber(groups.jogando.length),
              web: fmtNumber(groups.web.length),
              offline: fmtNumber(groups.offline.length),
            })}
          </p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={() => app.refreshFriends()}>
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
              id: "amigos",
              label: (
                <>
                  <Users size={15} /> {t("home.friends.myFriends")}
                </>
              ),
            },
            {
              id: "buscar",
              label: (
                <>
                  <Search size={15} /> {t("home.friends.searchPeople")}
                </>
              ),
            },
          ]}
        />
      </div>

      {tab === "amigos" ? (
        <>
          <div className="toolbar">
            <label className="search">
              <Search size={16} />
              <input placeholder={t("home.friends.filterPlaceholder")} value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <div className="segmented">
              {(
                [
                  [
                    "todos",
                    t("home.friends.filterAll", {
                      count: fmtNumber(
                        groups.jogando.length + groups.web.length + groups.offline.length
                      ),
                    }),
                  ],
                  ["jogando", `${presenceLabel("jogando")} (${fmtNumber(groups.jogando.length)})`],
                  ["web", `${presenceLabel("web")} (${fmtNumber(groups.web.length)})`],
                  ["offline", `${presenceLabel("offline")} (${fmtNumber(groups.offline.length)})`],
                ] as [Filter, string][]
              ).map(([id, label]) => (
                <button key={id} className={filter === id ? "active" : ""} onClick={() => setFilter(id)}>
                  {id === "jogando" ? (
                    <Gamepad2 size={13} />
                  ) : id === "web" ? (
                    <Globe size={13} />
                  ) : (
                    <Circle
                      size={9}
                      fill={id === "offline" ? "#6b7280" : "currentColor"}
                    />
                  )}
                  {label}
                </button>
              ))}
            </div>
          </div>
          {totalShown === 0 ? (
            <Empty title={t("home.friends.nobodyHere")} hint={t("home.friends.noFriendMatchesFilter")} />
          ) : (
            shownGroups.map(({ kind, friends }) => (
              <section key={kind} className={`friend-group friend-group-${kind}`}>
                <h3 className="section-title friend-group-title">
                  {kind === "jogando" ? (
                    <Gamepad2 size={17} />
                  ) : kind === "web" ? (
                    <Globe size={17} />
                  ) : (
                    <Circle size={13} fill="#6b7280" />
                  )}
                  {presenceLabel(kind)}
                  <span className="count">({fmtNumber(friends.length)})</span>
                </h3>
                <div className="grid">
                  {friends.map((f) => (
                    <PersonCard key={f.id} person={f} presenceFallback={kind} />
                  ))}
                </div>
              </section>
            ))
          )}
        </>
      ) : (
        <>
          <form className="toolbar" onSubmit={search}>
            <label className="search grow">
              <Search size={16} />
              <input
                placeholder={t("home.friends.searchPlaceholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </label>
            <button className="btn primary" disabled={searching || !searchQuery.trim()}>
              {searching ? <Loader2 className="spin" size={16} /> : <Search size={16} />}{" "}
              {t("home.friends.search")}
            </button>
          </form>
          {searching ? (
            <SkeletonGrid />
          ) : results === null ? (
            <Empty title={t("home.friends.searchAnyone")} hint={t("home.friends.searchAnyoneHint")} />
          ) : results.length === 0 ? (
            <Empty title={t("home.friends.nobodyFound")} hint={t("home.common.tryOtherName")} />
          ) : (
            <div className="list">
              {results.map((p) => {
                const friend = app.isFriend(p.id);
                const self = p.id === app.user.id;
                return (
                  <div
                    key={p.id}
                    className="row clickable"
                    role="button"
                    tabIndex={0}
                    onClick={() => app.openProfile(p.id)}
                    onKeyDown={(e) => e.key === "Enter" && app.openProfile(p.id)}
                  >
                    <PersonAvatar user={p} size={52} />
                    <div className="row-text">
                      <strong>
                        {p.displayName} <UserChips user={p} />
                      </strong>
                      <span style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                        <StatusPill user={p} />
                        <PresenceBadge user={p} />
                        <LocationLine user={p} />
                        <PlatformBadge platform={p.lastPlatform || p.platform} />
                      </span>
                    </div>
                    {!friend && !self && (
                      <button
                        className="btn small"
                        disabled={sentTo.has(p.id)}
                        onClick={(e) => {
                          e.stopPropagation();
                          addFriend(p);
                        }}
                      >
                        <UserPlus size={14} /> {sentTo.has(p.id) ? t("home.friends.requestSent") : t("home.friends.add")}
                      </button>
                    )}
                    {friend && <span className="badge-soft ok">{t("home.friends.friendBadge")}</span>}
                    {self && <span className="badge-soft accent">{t("home.friends.youBadge")}</span>}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
