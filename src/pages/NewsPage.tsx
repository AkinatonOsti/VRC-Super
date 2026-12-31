import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  ExternalLink,
  Newspaper,
  RefreshCw,
  Rss,
  Server,
  TriangleAlert,
} from "lucide-react";
import { api } from "../api";
import { Empty, SmartImg, errMsg, extApi, useApp, type NewsFeed } from "../lib";
import { fmtDate, t } from "../i18n";

function statusKind(indicator?: string): "ok" | "warn" | "bad" | "unknown" {
  const i = (indicator || "").toLowerCase();
  if (i === "none" || i === "operational" || i === "ok") return "ok";
  if (i === "minor" || i === "degraded" || i === "maintenance") return "warn";
  if (i === "major" || i === "critical" || i === "outage") return "bad";
  return "unknown";
}
function componentKind(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("operational")) return "ok";
  if (s.includes("degraded") || s.includes("partial") || s.includes("maintenance")) return "warn-badge";
  if (s.includes("outage") || s.includes("major")) return "";
  return "";
}

export default function NewsPage() {
  const app = useApp();
  const [feed, setFeed] = useState<NewsFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);

  const load = useCallback(
    async (force: boolean) => {
      if (force) setRefreshing(true);
      else setLoading(true);
      try {
        const data = await extApi.newsFeed(force);
        setFeed(data);
        setFatal(null);
      } catch (err) {
        setFatal(errMsg(err));
        if (force) app.toast("erro", errMsg(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [app]
  );

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const open = (link: string) =>
    api.openUrl(link).catch((e) => app.toast("erro", errMsg(e)));

  const status = feed?.status;
  const kind = statusKind(status?.indicator);
  const degraded = (status?.components || []).filter(
    (c) => !c.status.toLowerCase().includes("operational")
  );
  const items = feed?.items || [];
  const errors = [...(feed?.errors || []), ...(fatal ? [fatal] : [])];

  return (
    <div className="page wide">
      <div className="page-head">
        <div>
          <h2>
            <Newspaper size={26} /> {t("home.common.news")}
          </h2>
          <p className="muted">{t("home.news.subtitle")}</p>
        </div>
        <div className="head-actions">
          <button className="btn" disabled={refreshing || loading} onClick={() => load(true)}>
            <RefreshCw size={16} className={refreshing ? "spin" : ""} /> {t("home.common.refresh")}
          </button>
        </div>
      </div>

      {loading && !feed ? (
        <>
          <div className="card skeleton" style={{ minHeight: 92, marginBottom: 18 }} aria-busy="true" />
          <div className="news-grid" aria-busy="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="card skeleton news-skeleton" />
            ))}
          </div>
        </>
      ) : (
        <>
          <section className={`status-banner ${status ? kind : "unknown"}`}>
            <span className="status-ico">
              {kind === "ok" && status ? (
                <CircleCheck size={22} />
              ) : kind === "bad" ? (
                <CircleAlert size={22} />
              ) : kind === "warn" ? (
                <TriangleAlert size={22} />
              ) : (
                <Activity size={22} />
              )}
            </span>
            <div>
              <strong>
                {status
                  ? kind === "ok"
                    ? t("home.news.serversOperational")
                    : status.description || t("home.news.serverStatus")
                  : t("home.news.serverStatusUnavailable")}
              </strong>
              <p className="muted" style={{ margin: "3px 0 0" }}>
                {status
                  ? degraded.length
                    ? t("home.news.componentsWithProblem", { count: degraded.length })
                    : status.description || t("home.news.noIncidents")
                  : t("home.news.statusCheckFailed")}
              </p>
              {status && status.components.length > 0 && (
                <div className="status-components">
                  {(degraded.length ? degraded : status.components.slice(0, 8)).map((c) => (
                    <span key={c.name} className={`badge-soft ${componentKind(c.status)}`}>
                      <Server size={11} /> {c.name}: {c.status}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {items.length === 0 ? (
            <Empty
              icon={<Rss size={28} />}
              title={t("home.common.noNews")}
              hint={errors.length ? t("home.news.sourcesFailedRetry") : t("home.common.newsEmptyHint")}
            />
          ) : (
            <div className="news-grid">
              {items.map((item, i) => (
                <article
                  key={`${item.link}-${i}`}
                  className="card news-card clickable"
                  role="button"
                  tabIndex={0}
                  style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}
                  onClick={() => open(item.link)}
                  onKeyDown={(e) => e.key === "Enter" && open(item.link)}
                  title={t("home.common.openItem", { title: item.title })}
                >
                  <span className="news-img-wrap">
                    <SmartImg sources={[item.image]} alt="" fallbackLabel="" />
                    {item.source && (
                      <span className="badge-soft news-source">
                        <Rss size={11} /> {item.source}
                      </span>
                    )}
                  </span>
                  <span className="news-body">
                    <h3>{item.title}</h3>
                    {item.summary && <p className="news-summary">{item.summary}</p>}
                    <span className="news-meta">
                      {item.date && (
                        <span>
                          <CalendarDays size={13} /> {fmtDate(item.date)}
                        </span>
                      )}
                      <span>
                        <ExternalLink size={13} /> {t("home.news.readOnSite")}
                      </span>
                    </span>
                  </span>
                </article>
              ))}
            </div>
          )}

          {errors.length > 0 && (
            <div className="notice error" style={{ marginTop: 18 }}>
              <strong>{t("home.news.someSourcesFailed")}</strong>
              <ul className="error-list">
                {errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
