import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArrowLeft,
  ArrowUpDown,
  CalendarClock,
  CalendarPlus,
  ArrowUpCircle,
  BookOpen,
  Database,
  FileText,
  FolderGit2,
  Gamepad2,
  Glasses,
  Link2,
  Monitor,
  MonitorSmartphone,
  MoreHorizontal,
  RotateCcw,
  Sparkles,
  Star,
  Boxes,
  Copy,
  ExternalLink,
  FolderOpen,
  Import,
  Loader2,
  Package,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings as SettingsIcon,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import {
  api,
  AvatarLink,
  CacheInfo,
  PackageVersion,
  ProjectDetail,
  ProjectSummary,
  RepoPackage,
  Repository,
  Settings,
  UnityInstall,
} from "../api";
import {
  Empty,
  Modal,
  SmartImg,
  Tabs,
  Toggle,
  avatarLinksOf,
  errMsg,
  fmtBytes,
  versionGreater,
  withSettingsDefaults,
  useApp,
} from "../lib";
import { t, fmtNumber, fmtDate } from "../i18n";

type Tab = "projetos" | "pacotes" | "repositorios";

/** Abre Configurações já na aba ALCOM (App escuta este evento). */
export function openAlcomSettings() {
  window.dispatchEvent(new CustomEvent("vrchub:open-settings", { detail: { tab: "alcom" } }));
}

// Datas do backend são epoch em segundos; fmtDate (i18n) espera ms/Date.
const fmtEpochDate = (secs: number | null | undefined) =>
  fmtDate(secs == null ? null : secs * 1000);
const fmtEpochDateTime = (secs: number | null | undefined) =>
  fmtDate(secs == null ? null : secs * 1000, true);
/** count p/ plural + formatted p/ exibição localizada. */
const countParams = (count: number) => ({ count, formatted: fmtNumber(count) });

export default function AlcomPage({ projectPath }: { projectPath?: string }) {
  const app = useApp();
  const [tab, setTab] = useState<Tab>("projetos");
  const [repositories, setRepositories] = useState<Repository[] | null>(null);
  const [repoErrors, setRepoErrors] = useState<{ url: string; error: string }[]>([]);
  const [reposLoading, setReposLoading] = useState(false);
  const [selected, setSelected] = useState<string | null>(projectPath || null);
  const [details, setDetails] = useState<Record<string, ProjectDetail>>({});
  const [unityInstalls, setUnityInstalls] = useState<UnityInstall[]>([]);

  useEffect(() => {
    if (projectPath) {
      setSelected(projectPath);
      setTab("projetos");
    }
  }, [projectPath]);

  // openAlcomProject (lib) também dispara este evento; selecionar o mesmo
  // projeto de novo é idempotente e cobre o caso "já estou no ALCOM".
  useEffect(() => {
    const onOpen = (e: Event) => {
      const path = (e as CustomEvent<{ path?: string }>).detail?.path;
      if (path) {
        setSelected(path);
        setTab("projetos");
      }
    };
    window.addEventListener("vrchub:open-alcom-project", onOpen);
    return () => window.removeEventListener("vrchub:open-alcom-project", onOpen);
  }, []);

  const loadRepos = useCallback(
    async (force: boolean) => {
      setReposLoading(true);
      try {
        const res = await api.alcomRepositories(force);
        setRepositories(res.repositories || []);
        setRepoErrors(res.errors || []);
      } catch (err) {
        app.toast("erro", errMsg(err));
        setRepositories([]);
      } finally {
        setReposLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    loadRepos(false);
    api.alcomUnityInstalls().then(setUnityInstalls).catch(() => setUnityInstalls([]));
  }, [loadRepos]);

  // Detalhes de todos os projetos (para badge de atualizações) — arquivos locais.
  useEffect(() => {
    let alive = true;
    (async () => {
      const entries = await Promise.all(
        app.projects.map(async (p) => {
          try {
            return [p.path, await api.alcomProjectDetail(p.path)] as const;
          } catch {
            return null;
          }
        })
      );
      if (!alive) return;
      const map: Record<string, ProjectDetail> = {};
      for (const e of entries) if (e) map[e[0]] = e[1];
      setDetails(map);
    })();
    return () => {
      alive = false;
    };
  }, [app.projects]);

  /** Mapa nome do pacote -> pacote do repositório (só repos ativados, maior versão). */
  const latestByName = useMemo(() => {
    const map = new Map<string, RepoPackage>();
    for (const repo of repositories || []) {
      if (!repo.enabled) continue;
      for (const pkg of repo.packages || []) {
        const cur = map.get(pkg.name);
        if (!cur || versionGreater(pkg.latestVersion, cur.latestVersion)) map.set(pkg.name, pkg);
      }
    }
    return map;
  }, [repositories]);

  const updatesFor = useCallback(
    (detail?: ProjectDetail): number => {
      if (!detail) return 0;
      let n = 0;
      for (const inst of detail.installed) {
        const latest = latestByName.get(inst.name);
        if (latest && inst.version && versionGreater(latest.latestVersion, inst.version)) n++;
      }
      return n;
    },
    [latestByName]
  );

  const refreshDetail = useCallback(async (path: string) => {
    try {
      const d = await api.alcomProjectDetail(path);
      setDetails((prev) => ({ ...prev, [path]: d }));
      return d;
    } catch {
      return null;
    }
  }, []);

  return (
    <div className="page wide">
      <div className="page-head">
        <div>
          <h2><Boxes size={26} /> ALCOM</h2>
          <p className="muted">{t("system.alcom.subtitle")}</p>
        </div>
        <div className="head-actions wrap-actions">
          <button
            className="btn ghost"
            onClick={() => api.alcomOpenExternal().catch((e) => app.toast("erro", errMsg(e)))}
          >
            <ExternalLink size={16} /> {t("system.alcom.openExternal")}
          </button>
          <button
            className="btn"
            onClick={async () => {
              await app.refreshProjects();
              loadRepos(false);
            }}
          >
            <RefreshCw size={16} /> {t("system.alcom.refresh")}
          </button>
        </div>
      </div>

      <div className="tabs-row">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "projetos", label: (<><Boxes size={15} /> {t("system.alcom.tabProjects", { formatted: fmtNumber(app.projects.length) })}</>) },
            { id: "pacotes", label: (<><Package size={15} /> {t("system.alcom.tabPackages")}</>) },
            { id: "repositorios", label: (<><FolderGit2 size={15} /> {t("system.alcom.tabRepositories")}</>) },
          ]}
        />
      </div>

      {tab === "projetos" && (
        <ProjectsTab
          latestByName={latestByName}
          repositories={repositories}
          reposLoading={reposLoading}
          details={details}
          updatesFor={updatesFor}
          selected={selected}
          setSelected={setSelected}
          refreshDetail={refreshDetail}
          unityInstalls={unityInstalls}
        />
      )}
      {tab === "pacotes" && <PackagesTab details={details} />}
      {tab === "repositorios" && (
        <RepositoriesTab
          repositories={repositories}
          errors={repoErrors}
          loading={reposLoading}
          reload={loadRepos}
          setRepositories={setRepositories}
        />
      )}
    </div>
  );
}


// ---------------------------------------------------------------------------
// Helpers compartilhados (vínculos, links de pacote, linha de repositório)
// ---------------------------------------------------------------------------

interface LinkedAvatar {
  avatarId: string;
  link: AvatarLink;
}

/** Reverse-lookup: avatares vinculados a um projeto (settings.avatarLinks). */
function linkedAvatarsFor(settings: Settings | null | undefined, projectPath: string): LinkedAvatar[] {
  const out: LinkedAvatar[] = [];
  for (const [avatarId, links] of Object.entries(avatarLinksOf(settings))) {
    for (const link of links) {
      if (link.projectPath === projectPath) out.push({ avatarId, link });
    }
  }
  return out;
}

/** Ícone da plataforma do vínculo (PC/Android/Quest/iOS/…). */
function PlatformIcon({ platform, size = 14 }: { platform: string; size?: number }) {
  const p = platform.toLowerCase();
  if (p.includes("quest") || p.includes("oculus")) return <Glasses size={size} />;
  if (p.includes("android") || p.includes("ios") || p.includes("iphone")) return <Smartphone size={size} />;
  if (p === "pc" || p.includes("windows") || p.includes("standalone")) return <Monitor size={size} />;
  return <MonitorSmartphone size={size} />;
}

/** Host de uma URL de repositório (para mostrar a origem sem a URL inteira). */
function repoHost(url: string): string {
  try {
    return new URL(url).host || url;
  } catch {
    return url;
  }
}

function openExternal(app: ReturnType<typeof useApp>, url: string | null | undefined) {
  if (url) api.openUrl(url).catch((e) => app.toast("erro", errMsg(e)));
}

/** Links changelog / documentação / site de um pacote, quando existirem. */
function PackageLinks(props: {
  changelogUrl?: string | null;
  documentationUrl?: string | null;
  homepage?: string | null;
}) {
  const app = useApp();
  if (!props.changelogUrl && !props.documentationUrl && !props.homepage) return null;
  return (
    <span className="package-links wrap-actions">
      {props.changelogUrl && (
        <button className="link" onClick={() => openExternal(app, props.changelogUrl)}>
          <FileText size={12} /> {t("system.alcom.linkChangelog")}
        </button>
      )}
      {props.documentationUrl && (
        <button className="link" onClick={() => openExternal(app, props.documentationUrl)}>
          <BookOpen size={12} /> {t("system.alcom.linkDocumentation")}
        </button>
      )}
      {props.homepage && (
        <button className="link" onClick={() => openExternal(app, props.homepage)}>
          {t("system.alcom.linkSite")} <ExternalLink size={12} />
        </button>
      )}
    </span>
  );
}

/**
 * Linha de repositório com os três estados: catálogo recomendado ainda não
 * adicionado (Adicionar), adicionado (ativar/desativar + Remover).
 */
function RepositoryRow(props: {
  repo: Repository;
  reload: (force: boolean) => Promise<void>;
  setRepositories?: (r: Repository[]) => void;
  repositories?: Repository[] | null;
}) {
  const app = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const { repo } = props;
  const added = repo.added !== false;

  const act = async (key: string, fn: () => Promise<void>, okText?: string) => {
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

  const toggle = (enabled: boolean) => {
    if (props.repositories && props.setRepositories) {
      props.setRepositories(props.repositories.map((r) => (r.url === repo.url ? { ...r, enabled } : r)));
    }
    act("toggle", async () => {
      await api.alcomSetRepositoryEnabled(repo.url, enabled);
      await props.reload(false);
    });
  };

  return (
    <div className={`row repo-row${added && !repo.enabled ? " dim" : ""}`}>
      <Package size={20} />
      <div className="row-text">
        <strong>
          {repo.name || repo.url}
          {repo.author && <span className="muted"> · {repo.author}</span>}
          {repo.recommended && <span className="badge-soft mini">{t("system.alcom.repoRecommended")}</span>}
          {!added && <span className="badge-soft mini warn-badge">{t("system.alcom.repoNotAdded")}</span>}
        </strong>
        <span className="muted mono">{repo.url}</span>
        <span className="muted small-text">
          {added
            ? t("system.alcom.repoPackageCount", countParams(repo.packageCount ?? repo.packages?.length ?? 0)) +
              (repo.lastRefreshed
                ? t("system.alcom.repoUpdatedAt", { date: fmtEpochDateTime(repo.lastRefreshed) })
                : t("system.alcom.repoNeverUpdated"))
            : t("system.alcom.repoCatalogHint")}
          {repo.error ? t("system.alcom.repoError", { error: repo.error }) : ""}
        </span>
      </div>
      {!added ? (
        <button
          className="btn small primary"
          disabled={busy === "add"}
          onClick={() =>
            act(
              "add",
              async () => {
                await api.alcomAddRepository(repo.url);
                await props.reload(true);
              },
              t("system.alcom.repoAdded")
            )
          }
        >
          {busy === "add" ? <Loader2 className="spin" size={14} /> : <Plus size={14} />} {t("system.alcom.add")}
        </button>
      ) : (
        <span className="repo-row-actions wrap-actions">
          <span className="muted small-text">{t(repo.enabled ? "system.alcom.enabled" : "system.alcom.disabled")}</span>
          <Toggle
            checked={repo.enabled}
            disabled={busy === "toggle"}
            label={t(repo.enabled ? "system.alcom.toggleDisable" : "system.alcom.toggleEnable", { name: repo.name || repo.url })}
            onChange={toggle}
          />
          <button
            className="btn small danger"
            disabled={busy === "remove"}
            onClick={async () => {
              const yes = await app.confirm({
                title: t("system.alcom.removeRepoTitle"),
                message: t(
                  repo.recommended
                    ? "system.alcom.removeRepoRecommendedMessage"
                    : "system.alcom.removeRepoMessage",
                  { name: repo.name || repo.url }
                ),
                confirmLabel: t("system.alcom.remove"),
                danger: true,
              });
              if (!yes) return;
              await act(
                "remove",
                async () => {
                  await api.alcomRemoveRepository(repo.url);
                  await props.reload(false);
                },
                t("system.alcom.repoRemoved")
              );
            }}
          >
            {busy === "remove" ? <Loader2 className="spin" size={14} /> : <Trash2 size={14} />} {t("system.alcom.remove")}
          </button>
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Projetos
// ---------------------------------------------------------------------------

function ProjectsTab(props: {
  latestByName: Map<string, RepoPackage>;
  repositories: Repository[] | null;
  reposLoading: boolean;
  details: Record<string, ProjectDetail>;
  updatesFor: (d?: ProjectDetail) => number;
  selected: string | null;
  setSelected: (p: string | null) => void;
  refreshDetail: (path: string) => Promise<ProjectDetail | null>;
  unityInstalls: UnityInstall[];
}) {
  const app = useApp();
  const [filter, setFilter] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  // Fecha o menu ⋯ ao clicar fora dele.
  useEffect(() => {
    if (!menuFor) return;
    const onClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(".project-menu-wrap")) setMenuFor(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuFor(null);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuFor]);

  const selectedProject = app.projects.find((p) => p.path === props.selected) || null;
  if (selectedProject) {
    return (
      <ProjectDetailView
        project={selectedProject}
        detail={props.details[selectedProject.path] || null}
        latestByName={props.latestByName}
        repositories={props.repositories}
        reposLoading={props.reposLoading}
        updates={props.updatesFor(props.details[selectedProject.path])}
        onBack={() => props.setSelected(null)}
        refreshDetail={props.refreshDetail}
        unityInstalls={props.unityInstalls}
        onRenamed={(newPath) => props.setSelected(newPath)}
      />
    );
  }

  const favorites = new Set(app.settings?.favoriteProjects || []);
  const isFavorite = (p: ProjectSummary) => !!p.favorite || favorites.has(p.path);
  const q = filter.trim().toLowerCase();
  const shown = app.projects
    .filter((p) => {
      if (!q) return true;
      if (p.name.toLowerCase().includes(q)) return true;
      return linkedAvatarsFor(app.settings, p.path).some((l) =>
        (l.link.avatarName || "").toLowerCase().includes(q)
      );
    })
    .slice()
    .sort((a, b) => Number(isFavorite(b)) - Number(isFavorite(a)));

  const act = async (key: string, fn: () => Promise<void>, okText?: string) => {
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

  const toggleFavorite = async (p: ProjectSummary) => {
    if (!app.settings) return;
    const fav = isFavorite(p);
    const next = fav
      ? (app.settings.favoriteProjects || []).filter((x) => x !== p.path)
      : [...(app.settings.favoriteProjects || []), p.path];
    await act(`fav:${p.path}`, async () => {
      await app.saveSettings({ ...withSettingsDefaults(app.settings as Settings), favoriteProjects: next });
      await app.refreshProjects();
    });
  };

  const backup = (p: ProjectSummary) =>
    act(`backup:${p.path}`, async () => {
      const res = await api.alcomBackupProject(p.path);
      app.toast("ok", t("system.alcom.backupCreated", { path: res.backupPath }));
    });

  const duplicate = async (p: ProjectSummary) => {
    const name = await app.promptText({
      title: t("system.alcom.copyProject"),
      label: t("system.alcom.copyNameLabel"),
      initial: t("system.alcom.copyNameInitial", { name: p.name }),
      confirmLabel: t("system.alcom.copy"),
    });
    if (!name) return;
    await act(
      `dup:${p.path}`,
      async () => {
        await api.alcomDuplicateProject(p.path, name);
        await app.refreshProjects();
      },
      t("system.alcom.projectCopied")
    );
  };

  const rename = async (p: ProjectSummary) => {
    const name = await app.promptText({
      title: t("system.alcom.renameProject"),
      label: t("system.alcom.newNameLabel"),
      initial: p.name,
      confirmLabel: t("system.alcom.rename"),
    });
    if (!name || name === p.name) return;
    await act(
      `ren:${p.path}`,
      async () => {
        await api.alcomRenameProject(p.path, name);
        await app.refreshProjects();
      },
      t("system.alcom.projectRenamed")
    );
  };

  const remove = async (p: ProjectSummary) => {
    const yes = await app.confirm({
      title: t("system.alcom.deleteProjectTitle"),
      message: t("system.alcom.deleteProjectMessage", { name: p.name, path: p.path }),
      confirmLabel: t("system.alcom.deleteFromDisk"),
      danger: true,
    });
    if (!yes) return;
    await act(
      `del:${p.path}`,
      async () => {
        await api.alcomDeleteProject(p.path);
        await app.refreshProjects();
      },
      t("system.alcom.projectDeleted")
    );
  };

  return (
    <>
      <div className="toolbar wrap-actions">
        <label className="search">
          <Search size={16} />
          <input
            placeholder={t("system.alcom.projectsFilterPlaceholder")}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
        <button className="btn primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> {t("system.alcom.newProject")}
        </button>
      </div>

      {shown.length === 0 ? (
        <>
          <Empty
            title={t("system.alcom.noProjectsTitle")}
            hint={t("system.alcom.noProjectsHint")}
          />
          <div className="empty-actions wrap-actions">
            <button className="btn" onClick={openAlcomSettings}>
              <SettingsIcon size={16} /> {t("system.alcom.openAlcomSettings")}
            </button>
          </div>
        </>
      ) : (
        <div className="grid projects-grid">
          {shown.map((p) => {
            const updates = props.updatesFor(props.details[p.path]);
            const linked = linkedAvatarsFor(app.settings, p.path);
            const first = linked[0]?.link;
            const fav = isFavorite(p);
            return (
              <div
                key={p.path}
                className="card media clickable project-card"
                onClick={() => props.setSelected(p.path)}
              >
                <SmartImg
                  sources={[first?.avatarImage]}
                  alt={first?.avatarName || p.name}
                  className="card-img wide project-card-img"
                  fallbackLabel={(first?.avatarName || p.name).slice(0, 1).toUpperCase()}
                />
                <div className="project-card-head">
                  <button
                    className={`icon-btn fav-star-btn${fav ? " active" : ""}`}
                    title={t(fav ? "system.alcom.unfavorite" : "system.alcom.favoriteProject")}
                    aria-label={t(fav ? "system.alcom.unfavorite" : "system.alcom.favoriteProject")}
                    aria-pressed={fav}
                    disabled={busy === `fav:${p.path}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(p);
                    }}
                  >
                    <Star size={17} fill={fav ? "currentColor" : "none"} />
                  </button>
                  <strong title={p.name}>{p.name}</strong>
                  <span className="project-menu-wrap" onClick={(e) => e.stopPropagation()}>
                    <button
                      className="icon-btn"
                      title={t("system.alcom.moreActions")}
                      aria-label={t("system.alcom.moreActionsFor", { name: p.name })}
                      aria-haspopup="menu"
                      aria-expanded={menuFor === p.path}
                      onClick={() => setMenuFor(menuFor === p.path ? null : p.path)}
                    >
                      <MoreHorizontal size={18} />
                    </button>
                    {menuFor === p.path && (
                      <span className="project-menu" role="menu">
                        <button
                          role="menuitem"
                          disabled={busy === `backup:${p.path}`}
                          onClick={() => {
                            setMenuFor(null);
                            backup(p);
                          }}
                        >
                          {busy === `backup:${p.path}` ? (
                            <Loader2 className="spin" size={15} />
                          ) : (
                            <Archive size={15} />
                          )}{" "}
                          {t("system.alcom.backup")}
                        </button>
                        <button
                          role="menuitem"
                          onClick={() => {
                            setMenuFor(null);
                            act(`folder:${p.path}`, () => api.alcomOpenFolder(p.path).then(() => {}));
                          }}
                        >
                          <FolderOpen size={15} /> {t("system.alcom.openFolder")}
                        </button>
                        <button
                          role="menuitem"
                          onClick={() => {
                            setMenuFor(null);
                            duplicate(p);
                          }}
                        >
                          <Copy size={15} /> {t("system.alcom.copyProject")}
                        </button>
                        <button
                          role="menuitem"
                          onClick={() => {
                            setMenuFor(null);
                            rename(p);
                          }}
                        >
                          <Pencil size={15} /> {t("system.alcom.rename")}
                        </button>
                      </span>
                    )}
                  </span>
                </div>
                <div className="project-card-meta">
                  {updates > 0 && (
                    <span className="project-meta-row">
                      <span className="badge-soft warn-badge project-updates-badge">
                        <ArrowUpCircle size={12} /> {t("system.alcom.updates", countParams(updates))}
                      </span>
                    </span>
                  )}
                  <span className="project-meta-row project-avatar-name" title={first?.avatarName || undefined}>
                    <Link2 size={14} />
                    {first?.avatarName ? (
                      <span>{first.avatarName}</span>
                    ) : (
                      <span className="muted">{t("system.alcom.noLinkedAvatar")}</span>
                    )}
                  </span>
                  <span className="project-meta-row project-meta-platform">
                    {linked.length > 0 ? (
                      <PlatformIcon platform={linked[0].link.platform} />
                    ) : (
                      <MonitorSmartphone size={14} />
                    )}
                    {linked.length > 0 ? (
                      <span className="chips project-platform-chips wrap-actions">
                        {[...new Set(linked.map((l) => l.link.platform))].map((platform) => (
                          <span key={platform} className="chip project-platform-chip">
                            <PlatformIcon platform={platform} size={12} /> {platform}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="muted">{t("system.alcom.noLinkedPlatform")}</span>
                    )}
                  </span>
                  <span className="project-meta-row muted">
                    <Gamepad2 size={14} />
                    <span>{t("system.alcom.unityVersion", { version: p.unityVersion || "—" })}</span>
                  </span>
                  <span className="project-meta-row muted">
                    <Package size={14} />
                    <span>{t("system.alcom.packageCount", countParams(p.packageCount))}</span>
                  </span>
                  <span className="project-meta-row muted">
                    <CalendarPlus size={14} />
                    <span>{t("system.alcom.createdAt", { date: fmtEpochDate(p.created) })}</span>
                  </span>
                  <span className="project-meta-row muted">
                    <CalendarClock size={14} />
                    <span>{t("system.alcom.modifiedAt", { date: fmtEpochDate(p.modified) })}</span>
                  </span>
                  <span className="project-meta-row muted project-card-path" title={p.path}>
                    <FolderOpen size={14} />
                    <span className="mono project-card-path-text">{p.path}</span>
                  </span>
                </div>
                <div className="card-actions project-card-actions wrap-actions" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="btn small primary"
                    disabled={busy === `unity:${p.path}`}
                    onClick={() =>
                      act(`unity:${p.path}`, () => api.alcomOpenUnity(p.path).then(() => {}), t("system.alcom.openingUnity"))
                    }
                  >
                    {busy === `unity:${p.path}` ? <Loader2 className="spin" size={14} /> : <Play size={14} />}{" "}
                    {t("system.alcom.open")}
                  </button>
                  <button className="btn small" onClick={() => props.setSelected(p.path)}>
                    <SettingsIcon size={14} /> {t("system.alcom.manage")}
                  </button>
                  <button
                    className="btn small danger"
                    disabled={busy === `del:${p.path}`}
                    onClick={() => remove(p)}
                  >
                    <Trash2 size={14} /> {t("system.alcom.delete")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {creating && (
        <CreateProjectModal
          unityInstalls={props.unityInstalls}
          onClose={() => setCreating(false)}
          onCreated={async (p) => {
            setCreating(false);
            await app.refreshProjects();
            props.setSelected(p.path);
          }}
        />
      )}
    </>
  );
}

// Contrato novo (backend em paralelo): pasta padrão de projetos, instalação
// dos pacotes oficiais e resumo de criação com setupError/setupPackages.
// Tipado aqui para compilar antes e depois de o api.ts ganhar os membros.
const alcomExtApi = api as unknown as typeof api & {
  alcomDefaultProjectsDir: () => Promise<string>;
  alcomInstallOfficialPackages: (path: string, kind: string) => Promise<unknown>;
};

type CreatedProject = ProjectSummary & {
  setupError?: string | null;
  setupPackages?: unknown;
};

/** Nomes legíveis de uma lista de pacotes (strings ou objetos), tolerante. */
function setupPackageNames(value: unknown): string[] {
  const list = Array.isArray(value)
    ? value
    : value && typeof value === "object"
      ? ((value as Record<string, any>).packages ??
        (value as Record<string, any>).installed ??
        (value as Record<string, any>).setupPackages)
      : null;
  if (!Array.isArray(list)) return typeof value === "string" && value ? [value] : [];
  return list
    .map((entry) =>
      typeof entry === "string"
        ? entry
        : entry && typeof entry === "object"
          ? String(entry.displayName || entry.name || "")
          : ""
    )
    .filter(Boolean);
}

function CreateProjectModal({
  onClose,
  onCreated,
  unityInstalls,
}: {
  onClose: () => void;
  onCreated: (p: ProjectSummary) => Promise<void>;
  unityInstalls: UnityInstall[];
}) {
  const app = useApp();
  const [name, setName] = useState("");
  const [parent, setParent] = useState(app.settings?.scanFolders[0] || "");
  const [kind, setKind] = useState("avatars");
  // "" = automático (editor padrão, senão o detectado mais recente);
  // "editor:<path>" = editor detectado; "version:<v>" = versão conhecida.
  const [unityChoice, setUnityChoice] = useState("");
  const [busy, setBusy] = useState<"creating" | "retry" | null>(null);
  const [created, setCreated] = useState<{ project: CreatedProject; setupError: string } | null>(
    null
  );
  const parentTouched = useRef(false);

  // Pré-preenche a pasta destino com a padrão do ALCOM, sem sobrescrever
  // o que a pessoa já digitou. Sem resposta: ~/ALCOM/Projects.
  useEffect(() => {
    let alive = true;
    alcomExtApi
      .alcomDefaultProjectsDir()
      .then((dir) => {
        if (alive && dir && !parentTouched.current) setParent(dir);
      })
      .catch(() => {
        if (alive && !parentTouched.current) {
          setParent((prev) => prev || "~/ALCOM/Projects");
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  const previewParent = parent.trim() || "~/ALCOM/Projects";
  const previewPath = `${previewParent.replace(/[\\/]+$/, "")}/${name.trim() || t("system.alcom.projectNamePlaceholder")}`;

  const KNOWN_UNITY_VERSIONS = ["2022.3.22f1"];
  const defaultUnityPath = app.settings?.defaultUnity || null;
  const defaultUnityInstall = defaultUnityPath
    ? unityInstalls.find((u) => u.path === defaultUnityPath)
    : undefined;
  const latestDetected = unityInstalls.reduce<UnityInstall | undefined>(
    (best, u) => (!best || versionGreater(u.version, best.version) ? u : best),
    undefined
  );
  const autoInstall = defaultUnityInstall || latestDetected;
  const autoLabel = autoInstall
    ? t(
        defaultUnityInstall
          ? "system.alcom.autoUnityDefault"
          : "system.alcom.autoUnityLatestDetected",
        { version: autoInstall.version }
      )
    : defaultUnityPath
      ? t("system.alcom.autoUnityDefaultPath", { path: defaultUnityPath })
      : t("system.alcom.autoUnityKnown", { version: KNOWN_UNITY_VERSIONS[0] });
  const knownNotDetected = KNOWN_UNITY_VERSIONS.filter(
    (v) => !unityInstalls.some((u) => u.version === v)
  );

  /** Resolve a escolha em unityVersion/editorPath p/ o backend. */
  const resolveUnity = (): { unityVersion?: string; editorPath?: string } => {
    if (unityChoice.startsWith("editor:")) {
      const path = unityChoice.slice("editor:".length);
      const install = unityInstalls.find((u) => u.path === path);
      return { unityVersion: install?.version, editorPath: path };
    }
    if (unityChoice.startsWith("version:")) {
      return { unityVersion: unityChoice.slice("version:".length) };
    }
    if (autoInstall) return { unityVersion: autoInstall.version, editorPath: autoInstall.path };
    if (defaultUnityPath) return { editorPath: defaultUnityPath };
    return { unityVersion: KNOWN_UNITY_VERSIONS[0] };
  };

  const officialPackagesNote = t(
    kind === "avatars"
      ? "system.alcom.officialNoteAvatars"
      : kind === "worlds"
        ? "system.alcom.officialNoteWorlds"
        : "system.alcom.officialNoteBase"
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("creating");
    try {
      const { unityVersion, editorPath } = resolveUnity();
      // Backend (paralelo) estende a assinatura com unityVersion/editorPath
      // opcionais; cast p/ compilar antes e depois dessa extensão.
      const createProject = api.alcomCreateProject as unknown as (
        name: string,
        parent: string,
        kind: string,
        unityVersion?: string,
        editorPath?: string
      ) => Promise<ProjectSummary>;
      const project = (await createProject(
        name.trim(),
        parent.trim(),
        kind,
        unityVersion,
        editorPath
      )) as CreatedProject;
      const packages = setupPackageNames(project.setupPackages);
      if (project.setupError) {
        // Projeto criado, mas os pacotes oficiais falharam: mantém o diálogo
        // aberto com o erro e a opção de tentar instalar de novo.
        setCreated({ project, setupError: String(project.setupError) });
        await app.refreshProjects();
        return;
      }
      app.toast(
        "ok",
        packages.length
          ? t("system.alcom.createdWithPackages", {
              name: project.name,
              packages: packages.join(", "),
            })
          : t("system.alcom.createdToast", { name: project.name })
      );
      await onCreated(project);
    } catch (err) {
      app.toast("erro", errMsg(err));
    } finally {
      setBusy(null);
    }
  };

  const retryOfficialPackages = async () => {
    if (!created) return;
    setBusy("retry");
    try {
      const result = await alcomExtApi.alcomInstallOfficialPackages(created.project.path, kind);
      // O backend pode resolver com setupError em vez de lançar.
      const resultError =
        result && typeof result === "object"
          ? (result as Record<string, any>).setupError
          : null;
      if (resultError) throw new Error(String(resultError));
      const packages = setupPackageNames(result);
      const fallback = setupPackageNames(created.project.setupPackages);
      const names = packages.length ? packages : fallback;
      app.toast(
        "ok",
        names.length
          ? t("system.alcom.officialInstalledWithNames", { packages: names.join(", ") })
          : t("system.alcom.officialInstalled")
      );
      await onCreated(created.project);
    } catch (err) {
      setCreated({ ...created, setupError: errMsg(err) });
      app.toast("erro", t("system.alcom.officialInstallFailed", { error: errMsg(err) }));
    } finally {
      setBusy(null);
    }
  };

  const locked = busy !== null || created !== null;

  return (
    <Modal title={t("system.alcom.newProject")} onClose={() => !busy && onClose()}>
      <form onSubmit={submit}>
        <label className="field">
          {t("system.alcom.projectName")}
          <input
            type="text"
            value={name}
            disabled={locked}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
        </label>
        <label className="field">
          {t("system.alcom.destinationFolder")}
          <input
            type="text"
            value={parent}
            disabled={locked}
            onChange={(e) => {
              parentTouched.current = true;
              setParent(e.target.value);
            }}
            placeholder="~/ALCOM/Projects"
            required
          />
        </label>
        <p className="muted small-text" style={{ margin: "0 0 4px" }}>
          {t("system.alcom.createdIn")} <span className="mono">{previewPath}</span>
        </p>
        <label className="field">
          {t("system.alcom.templateLabel")}
          <select value={kind} disabled={locked} onChange={(e) => setKind(e.target.value)}>
            <option value="avatars">{t("system.alcom.templateAvatar")}</option>
            <option value="worlds">{t("system.alcom.templateWorld")}</option>
            <option value="blank">{t("system.alcom.templateBlank")}</option>
          </select>
        </label>
        <label className="field">
          {t("system.alcom.unityVersionLabel")}
          <select
            value={unityChoice}
            disabled={locked}
            onChange={(e) => setUnityChoice(e.target.value)}
          >
            <option value="">{autoLabel}</option>
            {unityInstalls.length > 0 && (
              <optgroup label={t("system.alcom.detectedEditors")}>
                {unityInstalls.map((u) => (
                  <option key={u.path} value={`editor:${u.path}`}>
                    {t("system.alcom.unityVersion", { version: u.version })}
                    {u.version === KNOWN_UNITY_VERSIONS[0]
                      ? t("system.alcom.latestRecommendedSuffix")
                      : ""}
                    {u.path === defaultUnityPath ? t("system.alcom.defaultEditorSuffix") : ""}
                    {u.manual ? t("system.alcom.manualSuffix") : ""} · {u.path}
                  </option>
                ))}
              </optgroup>
            )}
            {knownNotDetected.length > 0 && (
              <optgroup label={t("system.alcom.knownVersions")}>
                {knownNotDetected.map((v) => (
                  <option key={v} value={`version:${v}`}>
                    {t("system.alcom.unityVersion", { version: v })}
                    {v === KNOWN_UNITY_VERSIONS[0]
                      ? t("system.alcom.latestRecommendedSuffix")
                      : ""}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        {unityInstalls.length === 0 && (
          <p className="muted small-text" style={{ margin: "0 0 4px" }}>
            <Gamepad2 size={13} /> {t("system.alcom.noUnityDetected")}
          </p>
        )}
        <p className="muted small-text" style={{ margin: "0 0 4px" }}>
          <Package size={13} />{" "}
            {t("system.alcom.officialPackagesAuto", { note: officialPackagesNote })}
        </p>

        {busy === "creating" && (
          <p className="muted" role="status" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Loader2 className="spin" size={16} /> {t("system.alcom.creatingProject")}
          </p>
        )}
        {busy === "retry" && (
          <p className="muted" role="status" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Loader2 className="spin" size={16} /> {t("system.alcom.installingOfficial")}
          </p>
        )}

        {created && (
          <div
            role="alert"
            style={{
              border: "1px solid color-mix(in srgb, var(--danger) 45%, var(--border))",
              borderRadius: 12,
              padding: "10px 14px",
              margin: "12px 0 4px",
            }}
          >
            <strong>
              {t("system.alcom.createdButOfficialFailed", { name: created.project.name })}
            </strong>
            <p className="muted small-text" style={{ margin: "6px 0 0" }}>
              {created.setupError}
            </p>
          </div>
        )}

        <div className="modal-actions wrap-actions">
          {created ? (
            <>
              <button
                type="button"
                className="btn ghost"
                disabled={busy !== null}
                onClick={() => onCreated(created.project)}
              >
                {t("system.alcom.openAnyway")}
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={busy !== null}
                onClick={retryOfficialPackages}
              >
                {busy === "retry" ? (
                  <Loader2 className="spin" size={16} />
                ) : (
                  <Package size={16} />
                )}{" "}
                {t("system.alcom.retryOfficial")}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn ghost" disabled={busy !== null} onClick={onClose}>
                {t("system.alcom.cancel")}
              </button>
              <button className="btn primary" disabled={busy !== null || !name.trim() || !parent.trim()}>
                {busy === "creating" ? <Loader2 className="spin" size={16} /> : <Plus size={16} />}{" "}
                {t("system.alcom.createProject")}
              </button>
            </>
          )}
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Detalhe do projeto
// ---------------------------------------------------------------------------

function ProjectDetailView(props: {
  project: ProjectSummary;
  detail: ProjectDetail | null;
  latestByName: Map<string, RepoPackage>;
  repositories: Repository[] | null;
  reposLoading: boolean;
  updates: number;
  onBack: () => void;
  refreshDetail: (path: string) => Promise<ProjectDetail | null>;
  unityInstalls: UnityInstall[];
  onRenamed: (newPath: string) => void;
}) {
  const app = useApp();
  const { project, detail } = props;
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [updateResult, setUpdateResult] = useState<string | null>(null);
  const [versionsFor, setVersionsFor] = useState<string | null>(null);
  const [versions, setVersions] = useState<Record<string, PackageVersion[]>>({});
  const [versionSel, setVersionSel] = useState<Record<string, string>>({});
  const linked = linkedAvatarsFor(app.settings, project.path);

  useEffect(() => {
    if (!detail) props.refreshDetail(project.path);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.path]);

  const act = async (key: string, fn: () => Promise<void>, okText?: string) => {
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

  const install = (pkg: RepoPackage) =>
    act(
      `install:${pkg.name}`,
      async () => {
        await api.alcomInstallPackage(project.path, pkg.name, pkg.latestVersion);
        await props.refreshDetail(project.path);
        await app.refreshProjects();
      },
      t("system.alcom.installedToast", {
        name: pkg.displayName || pkg.name,
        version: pkg.latestVersion,
      })
    );

  const reinstall = (name: string, version: string | null) =>
    act(
      `reinstall:${name}`,
      async () => {
        await api.alcomReinstallPackage(project.path, name, version);
        await props.refreshDetail(project.path);
        await app.refreshProjects();
      },
      version
        ? t("system.alcom.reinstalledVersionToast", { name, version })
        : t("system.alcom.reinstalledToast", { name })
    );

  const toggleVersions = async (name: string) => {
    if (versionsFor === name) {
      setVersionsFor(null);
      return;
    }
    setVersionsFor(name);
    if (!versions[name]) {
      await act(`versions:${name}`, async () => {
        const list = (await api.alcomPackageVersions(name)) || [];
        setVersions((prev) => ({ ...prev, [name]: list }));
        if (list[0]) setVersionSel((prev) => ({ ...prev, [name]: prev[name] || list[0].version }));
      });
    }
  };

  const installVersion = (name: string) => {
    const version = versionSel[name];
    if (!version) return;
    act(
      `install-version:${name}`,
      async () => {
        await api.alcomInstallPackage(project.path, name, version);
        await props.refreshDetail(project.path);
        await app.refreshProjects();
      },
      t("system.alcom.installedToast", { name, version })
    );
  };

  const updateAll = () =>
    act("update-all", async () => {
      const res = await api.alcomUpdateAll(project.path);
      const lines: string[] = [];
      if (res.updated?.length) {
        lines.push(...res.updated.map((u) => `${u.name}: ${u.from} → ${u.to}`));
      } else {
        lines.push(t("system.alcom.updateAllNothing"));
      }
      if (res.errors?.length) lines.push(...res.errors.map((e) => t("system.alcom.updateErrorLine", { error: e })));
      setUpdateResult(lines.join("\n"));
      app.toast(
        res.errors?.length ? "erro" : "ok",
        t("system.alcom.updateAllToast", { formatted: fmtNumber(res.updated?.length || 0) })
      );
      await props.refreshDetail(project.path);
      await app.refreshProjects();
    });

  const installedNames = new Set((detail?.installed || []).map((i) => i.name));
  const installedVersions = useMemo(
    () => new Map((detail?.installed || []).map((i) => [i.name, i.version] as const)),
    [detail]
  );
  const defaultUnity = app.settings?.defaultUnity || null;

  // Catálogo navegável "Adicionar pacote": pacotes dos repositórios
  // adicionados e ativados (já carregados na página, sem precisar buscar
  // antes), deduplicados por nome ficando a maior versão, ordenados pelo
  // nome de exibição. O campo de busca só filtra essa lista localmente.
  const browsePackages = useMemo(() => {
    const byName = new Map<string, RepoPackage>();
    for (const repo of props.repositories || []) {
      if (!repo.enabled || repo.added === false) continue;
      for (const pkg of repo.packages || []) {
        const cur = byName.get(pkg.name);
        if (!cur || versionGreater(pkg.latestVersion, cur.latestVersion)) {
          byName.set(pkg.name, pkg);
        }
      }
    }
    return [...byName.values()].sort((a, b) =>
      (a.displayName || a.name).localeCompare(b.displayName || b.name, app.language, {
        sensitivity: "base",
      })
    );
  }, [props.repositories, app.language]);

  /** URL do repositório -> "Nome · host" para mostrar a origem do pacote. */
  const repositoryLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const repo of props.repositories || []) {
      map.set(repo.url, repo.name ? `${repo.name} · ${repoHost(repo.url)}` : repoHost(repo.url));
    }
    return map;
  }, [props.repositories]);

  const filteredPackages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return browsePackages;
    return browsePackages.filter((pkg) => {
      const haystack = [
        pkg.name,
        pkg.displayName || "",
        pkg.description || "",
        pkg.author || "",
        repositoryLabels.get(pkg.repository) || pkg.repository,
      ]
        .join(" ")
        .toLowerCase();
      return q.split(/\s+/).every((word) => haystack.includes(word));
    });
  }, [browsePackages, query, repositoryLabels]);

  const browseLoading =
    props.repositories === null || (props.reposLoading && browsePackages.length === 0);

  return (
    <>
      <button className="btn ghost back-btn" onClick={props.onBack}>
        <ArrowLeft size={16} /> {t("system.alcom.allProjects")}
      </button>

      <section className="card">
        <div className="project-head">
          <div>
            <h3 className="project-detail-title">
              {project.name}
              {props.updates > 0 && (
                <span className="badge-soft warn-badge">
                  <ArrowUpCircle size={12} /> {t("system.alcom.updates", countParams(props.updates))}
                </span>
              )}
            </h3>
            <p className="muted mono project-detail-path">{project.path}</p>
            <div className="project-detail-meta">
              <span className="project-meta-row muted">
                <Gamepad2 size={14} />{" "}
                <span>{t("system.alcom.unityVersion", { version: project.unityVersion || "—" })}</span>
              </span>
              <span className="project-meta-row muted">
                <Package size={14} />{" "}
                <span>{t("system.alcom.packageCount", countParams(project.packageCount))}</span>
              </span>
              <span className="project-meta-row muted">
                <CalendarPlus size={14} />{" "}
                <span>{t("system.alcom.createdAt", { date: fmtEpochDate(project.created) })}</span>
              </span>
              <span className="project-meta-row muted">
                <CalendarClock size={14} />{" "}
                <span>{t("system.alcom.modifiedAt", { date: fmtEpochDate(project.modified) })}</span>
              </span>
              {linked.length > 0 && (
                <span className="project-meta-row project-meta-platform">
                  <PlatformIcon platform={linked[0].link.platform} />
                  <span className="chips project-platform-chips wrap-actions">
                    {[...new Set(linked.map((l) => l.link.platform))].map((platform) => (
                      <span key={platform} className="chip project-platform-chip">
                        <PlatformIcon platform={platform} size={12} /> {platform}
                      </span>
                    ))}
                  </span>
                </span>
              )}
            </div>
          </div>
          <div className="head-actions wrap-actions">
            <button
              className="btn primary"
              disabled={busy === "unity"}
              onClick={() => act("unity", () => api.alcomOpenUnity(project.path).then(() => {}), t("system.alcom.openingUnity"))}
            >
              <Play size={16} /> {t("system.alcom.open")}
            </button>
            <button className="btn" onClick={() => act("folder", () => api.alcomOpenFolder(project.path).then(() => {}))}>
              <FolderOpen size={16} /> {t("system.alcom.openFolder")}
            </button>
            <button
              className="btn"
              disabled={busy === "backup"}
              onClick={() =>
                act("backup", async () => {
                  const res = await api.alcomBackupProject(project.path);
                  app.toast("ok", t("system.alcom.backupCreated", { path: res.backupPath }));
                })
              }
            >
              {busy === "backup" ? <Loader2 className="spin" size={16} /> : <Archive size={16} />} {t("system.alcom.backup")}
            </button>
            <button
              className="btn"
              onClick={async () => {
                const name = await app.promptText({
                  title: t("system.alcom.copyProject"),
                  label: t("system.alcom.copyNameLabel"),
                  initial: t("system.alcom.copyNameInitial", { name: project.name }),
                  confirmLabel: t("system.alcom.copy"),
                });
                if (!name) return;
                await act(
                  "dup",
                  async () => {
                    await api.alcomDuplicateProject(project.path, name);
                    await app.refreshProjects();
                  },
                  t("system.alcom.projectCopied")
                );
              }}
            >
              <Copy size={16} /> {t("system.alcom.copy")}
            </button>
            <button
              className="btn"
              onClick={async () => {
                const name = await app.promptText({
                  title: t("system.alcom.renameProject"),
                  label: t("system.alcom.newNameLabel"),
                  initial: project.name,
                  confirmLabel: t("system.alcom.rename"),
                });
                if (!name || name === project.name) return;
                await act(
                  "ren",
                  async () => {
                    const res = await api.alcomRenameProject(project.path, name);
                    await app.refreshProjects();
                    if (res?.path) props.onRenamed(res.path);
                  },
                  t("system.alcom.projectRenamed")
                );
              }}
            >
              <Pencil size={16} /> {t("system.alcom.rename")}
            </button>
            <button
              className="btn danger"
              onClick={async () => {
                const yes = await app.confirm({
                  title: t("system.alcom.deleteProjectTitle"),
                  message: t("system.alcom.deleteProjectMessage", {
                    name: project.name,
                    path: project.path,
                  }),
                  confirmLabel: t("system.alcom.deleteFromDisk"),
                  danger: true,
                });
                if (!yes) return;
                await act(
                  "del",
                  async () => {
                    await api.alcomDeleteProject(project.path);
                    await app.refreshProjects();
                    props.onBack();
                  },
                  t("system.alcom.projectDeleted")
                );
              }}
            >
              <Trash2 size={16} /> {t("system.alcom.delete")}
            </button>
          </div>
        </div>

        {linked.length > 0 && (
          <div className="linked-avatars">
            <span className="muted small-text">
              <Link2 size={13} /> {t("system.alcom.linkedAvatars")}
            </span>
            <div className="list">
              {linked.map(({ avatarId, link }) => (
                <div key={`${avatarId}:${link.platform}`} className="row linked-avatar-row">
                  <SmartImg
                    sources={[link.avatarImage]}
                    alt={link.avatarName || t("system.alcom.avatarAlt")}
                    className="linked-avatar-img"
                    fallbackLabel={(link.avatarName || "?").slice(0, 1).toUpperCase()}
                  />
                  <div className="row-text">
                    <strong>{link.avatarName || t("system.alcom.linkedAvatarFallback")}</strong>
                    <span className="chips project-platform-chips wrap-actions">
                      <span className="chip">{link.platform}</span>
                    </span>
                  </div>
                  <button className="btn small" onClick={() => app.openAvatar(avatarId)}>
                    {t("system.alcom.viewAvatar")}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="form-row unity-row">
          <label className="field">
            {t("system.alcom.projectUnityEditorLabel")}
            <select
              value={project.preferredUnity || ""}
              onChange={(e) => {
                const v = e.target.value || null;
                act(
                  "set-unity",
                  async () => {
                    await api.alcomSetProjectUnity(project.path, v);
                    await app.refreshProjects();
                  },
                  t(v ? "system.alcom.unitySaved" : "system.alcom.unityBackToDefault")
                );
              }}
            >
              <option value="">
                {defaultUnity
                  ? t("system.alcom.defaultUnityOption", { path: defaultUnity })
                  : t("system.alcom.defaultUnityAutoOption")}
              </option>
              {props.unityInstalls.map((u) => (
                <option key={u.path} value={u.path}>
                  {t("system.alcom.unityVersion", { version: u.version })}
                  {u.manual ? t("system.alcom.manualParenSuffix") : ""} — {u.path}
                </option>
              ))}
              {project.preferredUnity &&
                !props.unityInstalls.some((u) => u.path === project.preferredUnity) && (
                  <option value={project.preferredUnity}>{project.preferredUnity}</option>
                )}
            </select>
            <span className="muted small-text">
              {t(
                project.preferredUnity
                  ? "system.alcom.projectUsesEditor"
                  : "system.alcom.noOverrideHint"
              )}{" "}
              <button type="button" className="link" onClick={openAlcomSettings}>
                {t("system.alcom.openAlcomSettings")}
              </button>
            </span>
          </label>
        </div>
        {updateResult && <pre className="result-box">{updateResult}</pre>}
      </section>

      <h3 className="section-title installed-packages-head wrap-actions">
        <Package size={17} /> {t("system.alcom.installedPackages")}
        <button className="btn small update-all-btn" disabled={busy === "update-all"} onClick={updateAll}>
          {busy === "update-all" ? <Loader2 className="spin" size={14} /> : <ArrowUpCircle size={14} />}
          {t("system.alcom.updateAll")}
        </button>
      </h3>
      {!detail ? (
        <div className="boot inline">
          <Loader2 className="spin" size={24} /> {t("system.alcom.readingProject")}
        </div>
      ) : detail.installed.length === 0 ? (
        <Empty title={t("system.alcom.noVpmPackages")} hint={t("system.alcom.noVpmPackagesHint")} />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t("system.alcom.tablePackage")}</th>
                <th>{t("system.alcom.tableVersion")}</th>
                <th>{t("system.alcom.latestAvailable")}</th>
                <th>{t("system.alcom.authorLicense")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {detail.installed.map((inst) => {
                const latest = props.latestByName.get(inst.name);
                const hasUpdate =
                  !!latest && !!inst.version && versionGreater(latest.latestVersion, inst.version);
                const pkgVersions = versions[inst.name] || [];
                const selVersion = versionSel[inst.name] || pkgVersions[0]?.version || "";
                const selInfo = pkgVersions.find((v) => v.version === selVersion);
                return (
                  <Fragment key={inst.name}>
                    <tr>
                      <td>
                        <strong>{inst.displayName || latest?.displayName || inst.name}</strong>
                        <div className="muted mono">{inst.name}</div>
                        {(inst.description || latest?.description) && (
                          <div className="muted small-text">{inst.description || latest?.description}</div>
                        )}
                        {latest && (
                          <PackageLinks
                            changelogUrl={latest.changelogUrl}
                            documentationUrl={latest.documentationUrl}
                            homepage={latest.homepage}
                          />
                        )}
                      </td>
                      <td>{inst.version || "—"}</td>
                      <td>
                        {latest ? (
                          hasUpdate ? (
                            <span className="warn">{latest.latestVersion}</span>
                          ) : (
                            latest.latestVersion
                          )
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="muted">
                        {[latest?.author, latest?.license].filter(Boolean).join(" · ") || "—"}
                      </td>
                      <td className="actions package-actions">
                        {/* Ações agrupadas: principais (com texto) e ícones
                            (mudar versão/remover) quebram juntos, sem um
                            botão órfão sozinho na segunda linha. */}
                        <div className="package-actions-row wrap-actions">
                          <span
                            style={{
                              display: "inline-flex",
                              gap: 7,
                              flexWrap: "wrap",
                              alignItems: "center",
                              justifyContent: "flex-end",
                            }}
                          >
                            {hasUpdate && latest && (
                              <button
                                className="btn small primary"
                                style={{ margin: 0 }}
                                disabled={busy === `install:${inst.name}`}
                                onClick={() => install(latest)}
                              >
                                {busy === `install:${inst.name}` ? (
                                  <Loader2 className="spin" size={14} />
                                ) : (
                                  <ArrowUpCircle size={14} />
                                )}{" "}
                                {t("system.alcom.update")}
                              </button>
                            )}
                            <button
                              className="btn small"
                              style={{ margin: 0 }}
                              disabled={busy === `reinstall:${inst.name}`}
                              onClick={() => reinstall(inst.name, inst.version)}
                            >
                              {busy === `reinstall:${inst.name}` ? (
                                <Loader2 className="spin" size={14} />
                              ) : (
                                <RotateCcw size={14} />
                              )}{" "}
                              {t("system.alcom.reinstall")}
                            </button>
                          </span>
                          <span
                            style={{
                              display: "inline-flex",
                              gap: 7,
                              flexWrap: "nowrap",
                              alignItems: "center",
                            }}
                          >
                            <button
                              className="btn small"
                              style={{ padding: "6px 8px", minWidth: 34, margin: 0 }}
                              title={t("system.alcom.changeVersion")}
                              aria-label={t("system.alcom.changeVersionOf", { name: inst.displayName || inst.name })}
                              aria-pressed={versionsFor === inst.name}
                              disabled={busy === `versions:${inst.name}`}
                              onClick={() => toggleVersions(inst.name)}
                            >
                              {busy === `versions:${inst.name}` ? (
                                <Loader2 className="spin" size={15} />
                              ) : (
                                <ArrowUpDown size={15} />
                              )}
                            </button>
                            <button
                              className="btn small danger"
                              style={{ padding: "6px 8px", minWidth: 34, margin: 0 }}
                              title={t("system.alcom.removePackage")}
                              aria-label={t("system.alcom.removePackage")}
                              disabled={busy === `remove:${inst.name}`}
                              onClick={async () => {
                                const yes = await app.confirm({
                                  title: t("system.alcom.removePackage"),
                                  message: t("system.alcom.removePackageMessage", {
                                    name: inst.displayName || inst.name,
                                  }),
                                  confirmLabel: t("system.alcom.remove"),
                                  danger: true,
                                });
                                if (!yes) return;
                                await act(
                                  `remove:${inst.name}`,
                                  async () => {
                                    await api.alcomRemovePackage(project.path, inst.name);
                                    await props.refreshDetail(project.path);
                                    await app.refreshProjects();
                                  },
                                  t("system.alcom.packageRemoved")
                                );
                              }}
                            >
                              {busy === `remove:${inst.name}` ? (
                                <Loader2 className="spin" size={15} />
                              ) : (
                                <Trash2 size={15} />
                              )}
                            </button>
                          </span>
                        </div>
                      </td>
                    </tr>
                    {versionsFor === inst.name && (
                      <tr key={`${inst.name}:versions`} className="version-row">
                        <td colSpan={5}>
                          {busy === `versions:${inst.name}` ? (
                            <span className="muted">
                              <Loader2 className="spin" size={14} /> {t("system.alcom.fetchingVersions")}
                            </span>
                          ) : pkgVersions.length === 0 ? (
                            <span className="muted">
                              {t("system.alcom.noVersionsInRepos")}
                            </span>
                          ) : (
                            <span className="version-picker wrap-actions">
                              <select
                                value={selVersion}
                                aria-label={t("system.alcom.versionOf", { name: inst.name })}
                                onChange={(e) =>
                                  setVersionSel((prev) => ({ ...prev, [inst.name]: e.target.value }))
                                }
                              >
                                {pkgVersions.map((v) => (
                                  <option key={`${v.repository}:${v.version}`} value={v.version}>
                                    {v.version}
                                    {v.version === inst.version ? t("system.alcom.installedSuffix") : ""} — {v.repository}
                                  </option>
                                ))}
                              </select>
                              <button
                                className="btn small primary"
                                disabled={!selVersion || busy === `install-version:${inst.name}`}
                                onClick={() => installVersion(inst.name)}
                              >
                                {busy === `install-version:${inst.name}` ? (
                                  <Loader2 className="spin" size={14} />
                                ) : (
                                  <Plus size={14} />
                                )}{" "}
                                {t("system.alcom.installVersion")}
                              </button>
                              {selInfo && (
                                <PackageLinks
                                  changelogUrl={selInfo.changelogUrl}
                                  documentationUrl={selInfo.documentationUrl}
                                  homepage={selInfo.homepage}
                                />
                              )}
                            </span>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <h3 className="section-title">
        <Plus size={17} /> {t("system.alcom.addPackageTitle")}
        {!browseLoading && browsePackages.length > 0 && (
          <span className="count">
            {t("system.alcom.browseCount", {
              shown: fmtNumber(filteredPackages.length),
              total: fmtNumber(browsePackages.length),
            })}
          </span>
        )}
      </h3>
      <form
        className="toolbar wrap-actions"
        onSubmit={(e) => e.preventDefault()}
        role="search"
      >
        <label className="search grow">
          <Search size={16} />
          <input
            placeholder={t("system.alcom.filterPackagesPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t("system.alcom.filterPackagesLabel")}
          />
          {query && (
            <button
              type="button"
              className="icon-btn"
              title={t("system.alcom.clearFilter")}
              aria-label={t("system.alcom.clearFilter")}
              onClick={() => setQuery("")}
            >
              <X size={15} />
            </button>
          )}
        </label>
      </form>
      {browseLoading ? (
        <div className="boot inline">
          <Loader2 className="spin" size={24} /> {t("system.alcom.loadingRepoPackages")}
        </div>
      ) : browsePackages.length === 0 ? (
        <Empty
          title={t("system.alcom.noPackagesAvailable")}
          hint={t("system.alcom.noPackagesAvailableHint")}
        />
      ) : filteredPackages.length === 0 ? (
        <>
          <Empty
            title={t("system.alcom.nothingForFilter")}
            hint={t("system.alcom.nothingMatchesFilter", {
              formatted: fmtNumber(browsePackages.length),
              query: query.trim(),
            })}
          />
          <div className="empty-actions wrap-actions">
            <button className="btn" onClick={() => setQuery("")}>
              <X size={16} /> {t("system.alcom.clearFilter")}
            </button>
          </div>
        </>
      ) : (
        <PackageResults
          results={filteredPackages}
          installedNames={installedNames}
          installedVersions={installedVersions}
          repositoryLabels={repositoryLabels}
          busy={busy}
          onInstall={install}
          pageSize={60}
        />
      )}

    </>
  );
}

function PackageResults({
  results,
  installedNames,
  busy,
  onInstall,
  installLabel = t("system.alcom.install"),
  installedIn,
  installedVersions,
  repositoryLabels,
  pageSize,
}: {
  results: RepoPackage[];
  installedNames: Set<string>;
  busy: string | null;
  /** Sem onInstall = só navegação (aba Pacotes global): sem instalar. */
  onInstall?: (pkg: RepoPackage) => void;
  installLabel?: string;
  /** Nome do pacote -> projetos onde está instalado (contexto, aba global). */
  installedIn?: Map<string, string[]>;
  /** Nome do pacote -> versão instalada neste projeto (selo/botão). */
  installedVersions?: Map<string, string | null>;
  /** URL do repositório -> "Nome · host" (origem legível do pacote). */
  repositoryLabels?: Map<string, string>;
  /** Renderiza no máximo N por vez, com "Mostrar mais" (catálogo grande). */
  pageSize?: number;
}) {
  const app = useApp();
  const [versionsFor, setVersionsFor] = useState<string | null>(null);
  const [versions, setVersions] = useState<Record<string, PackageVersion[]>>({});
  const [loadingVersions, setLoadingVersions] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(pageSize ?? Number.MAX_SAFE_INTEGER);

  // Nova lista (filtro/projeto mudou): volta para a primeira página.
  useEffect(() => {
    setVisibleCount(pageSize ?? Number.MAX_SAFE_INTEGER);
  }, [results, pageSize]);

  const visible = results.slice(0, visibleCount);

  const toggleVersions = async (pkg: RepoPackage) => {
    const key = `${pkg.repository}:${pkg.name}`;
    if (versionsFor === key) {
      setVersionsFor(null);
      return;
    }
    setVersionsFor(key);
    if (!versions[pkg.name]) {
      setLoadingVersions(key);
      try {
        const list = (await api.alcomPackageVersions(pkg.name)) || [];
        setVersions((prev) => ({ ...prev, [pkg.name]: list }));
      } catch (err) {
        app.toast("erro", errMsg(err));
        setVersions((prev) => ({ ...prev, [pkg.name]: [] }));
      } finally {
        setLoadingVersions(null);
      }
    }
  };

  return (
    <>
    <div className="list">
      {visible.map((pkg) => {
        const key = `${pkg.repository}:${pkg.name}`;
        const where = installedIn?.get(pkg.name) || [];
        const installedHere = !!onInstall && installedNames.has(pkg.name);
        const installedVersion = installedVersions?.get(pkg.name) || null;
        const hasUpdate =
          installedHere &&
          !!installedVersion &&
          versionGreater(pkg.latestVersion, installedVersion);
        const sourceLabel = repositoryLabels?.get(pkg.repository) || pkg.repository;
        return (
          <div key={key} className="row package-row">
            <Package size={20} />
            <div className="row-text">
              <strong>
                {pkg.displayName || pkg.name} <span className="muted">v{pkg.latestVersion}</span>
                {where.length > 0 && (
                  <span className="badge-soft mini ok" title={where.join(", ")}>
                    {t("system.alcom.installedInProjects", countParams(where.length))}
                  </span>
                )}
                {installedHere && (
                  <span className="badge-soft mini ok">
                    {installedVersion
                      ? t("system.alcom.installedBadgeVersion", { version: installedVersion })
                      : t("system.alcom.installedBadge")}
                  </span>
                )}
                {hasUpdate && (
                  <span className="badge-soft mini warn-badge">
                    <ArrowUpCircle size={11} /> {t("system.alcom.updateAvailable")}
                  </span>
                )}
              </strong>
              <span className="muted mono">{pkg.name}</span>
              {pkg.description && <span className="muted small-text">{pkg.description}</span>}
              <span className="muted small-text" title={pkg.repository}>
                {[pkg.author, pkg.license, pkg.unity ? t("system.alcom.unityVersion", { version: pkg.unity }) : null, sourceLabel]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <PackageLinks
                changelogUrl={pkg.changelogUrl}
                documentationUrl={pkg.documentationUrl}
                homepage={pkg.homepage}
              />
              {versionsFor === key &&
                (loadingVersions === key ? (
                  <span className="muted small-text">
                    <Loader2 className="spin" size={13} /> {t("system.alcom.fetchingVersions")}
                  </span>
                ) : (versions[pkg.name] || []).length === 0 ? (
                  <span className="muted small-text">{t("system.alcom.noVersionsListed")}</span>
                ) : (
                  <span className="version-list">
                    {(versions[pkg.name] || []).map((v) => (
                      <span key={`${v.repository}:${v.version}`} className="version-list-item">
                        <span className="chip">{v.version}</span>
                        <span className="muted small-text">
                          {[v.repository, v.unity ? t("system.alcom.unityVersion", { version: v.unity }) : null].filter(Boolean).join(" · ")}
                        </span>
                        <PackageLinks
                          changelogUrl={v.changelogUrl}
                          documentationUrl={v.documentationUrl}
                          homepage={v.homepage}
                        />
                      </span>
                    ))}
                  </span>
                ))}
            </div>
            <span className="package-row-actions wrap-actions">
              <button className="btn small ghost" onClick={() => toggleVersions(pkg)}>
                {loadingVersions === key ? <Loader2 className="spin" size={14} /> : null}
                {t(versionsFor === key ? "system.alcom.hideVersions" : "system.alcom.versions")}
              </button>
              {onInstall && (
                <button
                  className="btn small primary"
                  disabled={busy === `install:${pkg.name}`}
                  onClick={() => onInstall(pkg)}
                >
                  {busy === `install:${pkg.name}` ? <Loader2 className="spin" size={14} /> : <Plus size={14} />}
                  {hasUpdate
                    ? t("system.alcom.update")
                    : installedHere
                      ? t("system.alcom.reinstall")
                      : installLabel}
                </button>
              )}
            </span>
          </div>
        );
      })}
    </div>
    {pageSize !== undefined && visible.length < results.length && (
      <div className="empty-actions wrap-actions">
        <span className="muted small-text">
          {t("system.alcom.showingPackages", {
            shown: fmtNumber(visible.length),
            total: fmtNumber(results.length),
          })}
        </span>
        <button
          className="btn"
          onClick={() => setVisibleCount((count) => count + pageSize)}
        >
          <Plus size={16} />{" "}
          {t("system.alcom.showMore", {
            formatted: fmtNumber(Math.min(pageSize, results.length - visible.length)),
          })}
        </button>
      </div>
    )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Pacotes (busca global — só navegação, sem instalar em projeto/avatar)
// ---------------------------------------------------------------------------

function PackagesTab(props: { details: Record<string, ProjectDetail> }) {
  const app = useApp();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<RepoPackage[] | null>(null);
  const [searching, setSearching] = useState(false);
  const searchedOnce = useRef(false);

  const search = useCallback(
    async (q: string) => {
      setSearching(true);
      try {
        setResults((await api.alcomSearchPackages(q.trim())) || []);
      } catch (err) {
        app.toast("erro", errMsg(err));
        setResults([]);
      } finally {
        setSearching(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    if (!searchedOnce.current) {
      searchedOnce.current = true;
      search("");
    }
  }, [search]);

  // Contexto apenas: em quais projetos cada pacote já está instalado.
  // Instalar/remover/atualizar acontece dentro do projeto (Gerenciar).
  const installedIn = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const detail of Object.values(props.details)) {
      for (const inst of detail.installed) {
        const list = map.get(inst.name) || [];
        if (!list.includes(detail.name)) list.push(detail.name);
        map.set(inst.name, list);
      }
    }
    return map;
  }, [props.details]);

  return (
    <>
      <p className="muted tab-intro">
        {t("system.alcom.packagesIntro")}{" "}
        <strong>{t("system.alcom.packagesIntroPath")}</strong>.
      </p>
      <form
        className="toolbar wrap-actions"
        onSubmit={(e) => {
          e.preventDefault();
          search(query);
        }}
      >
        <label className="search grow">
          <Search size={16} />
          <input
            placeholder={t("system.alcom.searchPackagesPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button className="btn primary" disabled={searching}>
          {searching ? <Loader2 className="spin" size={16} /> : <Search size={16} />} {t("system.alcom.search")}
        </button>
      </form>

      {searching && results === null ? (
        <div className="boot inline">
          <Loader2 className="spin" size={24} /> {t("system.alcom.loadingPackages")}
        </div>
      ) : results === null || results.length === 0 ? (
        <Empty
          title={t("system.alcom.noPackagesFound")}
          hint={t("system.alcom.noPackagesFoundHint")}
        />
      ) : (
        <PackageResults
          results={results}
          installedNames={new Set(installedIn.keys())}
          busy={null}
          installedIn={installedIn}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Repositórios
// ---------------------------------------------------------------------------

function RepositoriesTab(props: {
  repositories: Repository[] | null;
  errors: { url: string; error: string }[];
  loading: boolean;
  reload: (force: boolean) => Promise<void>;
  setRepositories: (r: Repository[]) => void;
}) {
  const app = useApp();
  const [newUrl, setNewUrl] = useState("");
  const [adding, setAdding] = useState(false);

  const recommended = (props.repositories || []).filter((r) => r.recommended);
  const custom = (props.repositories || []).filter((r) => !r.recommended);
  const row = (repo: Repository) => (
    <RepositoryRow
      key={repo.url}
      repo={repo}
      reload={props.reload}
      repositories={props.repositories}
      setRepositories={props.setRepositories}
    />
  );

  return (
    <>
      <div className="toolbar wrap-actions">
        <p className="muted tab-intro grow">
          {t("system.alcom.reposIntro")}
        </p>
        <button className="btn" disabled={props.loading} onClick={() => props.reload(true)}>
          {props.loading ? <Loader2 className="spin" size={16} /> : <RefreshCw size={16} />} {t("system.alcom.refreshAll")}
        </button>
      </div>

      {props.errors.length > 0 && (
        <div className="notice error">
          {props.errors.map((e) => (
            <div key={e.url}>
              <span className="mono">{e.url}</span>: {e.error}
            </div>
          ))}
        </div>
      )}

      <h3 className="section-title">
        <Sparkles size={17} /> {t("system.alcom.recommended")}
        <span className="count">
          {t("system.alcom.recommendedAddedCount", {
            added: fmtNumber(recommended.filter((r) => r.added !== false).length),
            total: fmtNumber(recommended.length),
          })}
        </span>
      </h3>
      {props.repositories === null ? (
        <div className="boot inline">
          <Loader2 className="spin" size={24} /> {t("system.alcom.loadingRepos")}
        </div>
      ) : recommended.length === 0 ? (
        <Empty title={t("system.alcom.noRecommended")} hint={t("system.alcom.noRecommendedHint")} />
      ) : (
        <div className="list">{recommended.map(row)}</div>
      )}

      <h3 className="section-title">
        <FolderGit2 size={17} /> {t("system.alcom.myRepos")}
      </h3>
      <form
        className="inline-form wrap-actions"
        onSubmit={async (e) => {
          e.preventDefault();
          const url = newUrl.trim();
          if (!url) return;
          setAdding(true);
          try {
            await api.alcomAddRepository(url);
            setNewUrl("");
            await props.reload(true);
            app.toast("ok", t("system.alcom.repoAdded"));
          } catch (err) {
            app.toast("erro", errMsg(err));
          } finally {
            setAdding(false);
          }
        }}
      >
        <input
          type="text"
          placeholder={t("system.alcom.repoUrlPlaceholder")}
          value={newUrl}
          onChange={(e) => setNewUrl(e.target.value)}
        />
        <button className="btn primary" disabled={adding || !newUrl.trim()}>
          {adding ? <Loader2 className="spin" size={16} /> : <Plus size={16} />} {t("system.alcom.add")}
        </button>
      </form>
      {custom.length === 0 ? (
        <Empty title={t("system.alcom.noCustomRepos")} hint={t("system.alcom.noCustomReposHint")} />
      ) : (
        <div className="list">{custom.map(row)}</div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Configurações do ALCOM (aba ALCOM das Configurações do app;
// exportado p/ SettingsPage importar)
// ---------------------------------------------------------------------------

export function AlcomSettingsTab(props: {
  unityInstalls?: UnityInstall[];
  setUnityInstalls?: (u: UnityInstall[]) => void;
} = {}) {
  const [localUnityInstalls, setLocalUnityInstalls] = useState<UnityInstall[]>([]);
  const unityInstalls = props.unityInstalls ?? localUnityInstalls;
  const setUnityInstalls = props.setUnityInstalls ?? setLocalUnityInstalls;
  const app = useApp();
  const settings = app.settings;
  const [newFolder, setNewFolder] = useState("");
  const [manualEditor, setManualEditor] = useState("");
  const [cache, setCache] = useState<CacheInfo | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const reloadUnityInstalls = async () => {
    try {
      setUnityInstalls((await api.alcomUnityInstalls()) || []);
    } catch {
      /* mantém a lista atual */
    }
  };

  useEffect(() => {
    api.alcomCacheInfo().then(setCache).catch(() => setCache(null));
    if (unityInstalls.length === 0) {
      api.alcomUnityInstalls().then(setUnityInstalls).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!settings) {
    return (
      <div className="boot inline">
        <Loader2 className="spin" size={24} /> {t("system.alcom.loadingSettings")}
      </div>
    );
  }

  const act = async (key: string, fn: () => Promise<void>, okText?: string) => {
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

  const save = async (patch: Partial<typeof settings>) => {
    await app.saveSettings({ ...withSettingsDefaults(settings), ...patch });
  };

  return (
    <div className="settings-stack">
      <section className="card settings-card">
        <h3>
          <FolderOpen size={16} /> {t("system.alcom.projectFolders")}
        </h3>
        <p className="muted">
          {t("system.alcom.projectFoldersHint")}
        </p>
        <div className="list">
          {settings.scanFolders.length === 0 && <p className="muted">{t("system.alcom.noFolders")}</p>}
          {settings.scanFolders.map((folder) => (
            <div key={folder} className="row">
              <FolderOpen size={18} />
              <span className="row-text mono">{folder}</span>
              <button
                className="icon-btn"
                title={t("system.alcom.openFolder")}
                onClick={() => api.alcomOpenFolder(folder).catch((e) => app.toast("erro", errMsg(e)))}
              >
                <ExternalLink size={16} />
              </button>
              <button
                className="icon-btn danger-text"
                title={t("system.alcom.removeFolder")}
                onClick={() =>
                  act(`folder:${folder}`, async () => {
                    await save({ scanFolders: settings.scanFolders.filter((f) => f !== folder) });
                    await app.refreshProjects();
                  })
                }
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
        <form
          className="inline-form wrap-actions"
          onSubmit={(e) => {
            e.preventDefault();
            const folder = newFolder.trim();
            if (!folder || settings.scanFolders.includes(folder)) return;
            act("add-folder", async () => {
              await save({ scanFolders: [...settings.scanFolders, folder] });
              setNewFolder("");
              await app.refreshProjects();
            }, t("system.alcom.folderAdded"));
          }}
        >
          <input
            type="text"
            placeholder={t("system.alcom.folderPlaceholder")}
            value={newFolder}
            onChange={(e) => setNewFolder(e.target.value)}
          />
          <button className="btn primary" disabled={busy === "add-folder" || !newFolder.trim()}>
            <Plus size={16} /> {t("system.alcom.addFolder")}
          </button>
        </form>
      </section>

      <section className="card settings-card">
        <h3>
          <SettingsIcon size={16} /> {t("system.alcom.unityEditors")}
        </h3>
        <p className="muted">
          {t("system.alcom.unityEditorsHint")} <strong>{t("system.alcom.manage")}</strong>.
        </p>
        {unityInstalls.length === 0 ? (
          <p className="muted">{t("system.alcom.noUnityDetectedSettings")}</p>
        ) : (
          <div className="list">
            {unityInstalls.map((u) => {
              const manual = !!u.manual || (settings.manualUnityEditors || []).includes(u.path);
              return (
                <div key={u.path} className="row">
                  <Boxes size={18} />
                  <div className="row-text">
                    <strong>
                      {t("system.alcom.unityVersion", { version: u.version })}
                      {manual && <span className="badge-soft mini">{t("system.alcom.manualBadge")}</span>}
                      {settings.defaultUnity === u.path && (
                        <span className="badge-soft mini accent">{t("system.alcom.defaultBadge")}</span>
                      )}
                    </strong>
                    <span className="muted mono">{u.path}</span>
                  </div>
                  {manual && (
                    <button
                      className="btn small danger"
                      disabled={busy === `remove-editor:${u.path}`}
                      onClick={() =>
                        act(
                          `remove-editor:${u.path}`,
                          async () => {
                            await save({
                              manualUnityEditors: (settings.manualUnityEditors || []).filter(
                                (x) => x !== u.path
                              ),
                              defaultUnity:
                                settings.defaultUnity === u.path ? null : settings.defaultUnity,
                            });
                            await reloadUnityInstalls();
                          },
                          t("system.alcom.manualEditorRemoved")
                        )
                      }
                    >
                      <Trash2 size={14} /> {t("system.alcom.remove")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <label className="field">
          {t("system.alcom.defaultEditor")}
          <select
            value={settings.defaultUnity || ""}
            disabled={busy === "default-unity"}
            onChange={(e) => {
              const v = e.target.value || null;
              act(
                "default-unity",
                async () => {
                  await save({ defaultUnity: v });
                },
                t(v ? "system.alcom.defaultEditorSaved" : "system.alcom.defaultEditorAuto")
              );
            }}
          >
            <option value="">{t("system.alcom.autoByProjectVersion")}</option>
            {unityInstalls.map((u) => (
              <option key={u.path} value={u.path}>
                {t("system.alcom.unityVersion", { version: u.version })}
                {u.manual ? t("system.alcom.manualParenSuffix") : ""} — {u.path}
              </option>
            ))}
            {settings.defaultUnity &&
              !unityInstalls.some((u) => u.path === settings.defaultUnity) && (
                <option value={settings.defaultUnity}>{settings.defaultUnity}</option>
              )}
          </select>
        </label>

        <form
          className="inline-form wrap-actions"
          onSubmit={(e) => {
            e.preventDefault();
            const path = manualEditor.trim();
            if (!path) return;
            if ((settings.manualUnityEditors || []).includes(path)) {
              app.toast("erro", t("system.alcom.editorAlreadyListed"));
              return;
            }
            act(
              "add-editor",
              async () => {
                await save({
                  manualUnityEditors: [...(settings.manualUnityEditors || []), path],
                });
                setManualEditor("");
                await reloadUnityInstalls();
              },
              t("system.alcom.manualEditorAdded")
            );
          }}
        >
          <input
            type="text"
            placeholder={t("system.alcom.unityExePlaceholder")}
            value={manualEditor}
            onChange={(e) => setManualEditor(e.target.value)}
          />
          <button className="btn primary" disabled={busy === "add-editor" || !manualEditor.trim()}>
            {busy === "add-editor" ? <Loader2 className="spin" size={16} /> : <Plus size={16} />}{" "}
            {t("system.alcom.addEditor")}
          </button>
        </form>
        {settings.unityPath && (
          <p className="muted small-text">
            {t("system.alcom.oldUnityPathBefore")}{" "}
            <span className="mono">{settings.unityPath}</span>{" "}
            {t("system.alcom.oldUnityPathAfter")}
          </p>
        )}
      </section>

      <section className="card settings-card">
        <h3>
          <Import size={16} /> {t("system.alcom.importTitle")}
        </h3>
        <p className="muted">
          {t("system.alcom.importHint")}
        </p>
        <button
          className="btn primary"
          disabled={busy === "import"}
          onClick={() =>
            act("import", async () => {
              const res = await api.alcomImportExternal();
              app.toast(
                "ok",
                t("system.alcom.importDone", {
                  folders: fmtNumber(res.foldersAdded),
                  repos: fmtNumber(res.reposAdded),
                })
              );
              await app.refreshProjects();
            })
          }
        >
          {busy === "import" ? <Loader2 className="spin" size={16} /> : <Import size={16} />}
          {t("system.alcom.importButton")}
        </button>
      </section>

      <section className="card settings-card">
        <h3><Database size={16} /> {t("system.alcom.cacheTitle")}</h3>
        {cache ? (
          <p className="muted">
            <span className="mono">{cache.cacheDir}</span>
            <br />
            {t("system.alcom.cacheInfo", {
              size: fmtBytes(cache.totalBytes),
              formatted: fmtNumber(cache.fileCount),
            })}
          </p>
        ) : (
          <p className="muted">{t("system.alcom.cacheUnreadable")}</p>
        )}
        <button
          className="btn danger"
          disabled={busy === "cache"}
          onClick={async () => {
            const yes = await app.confirm({
              title: t("system.alcom.clearCache"),
              message: t("system.alcom.clearCacheMessage"),
              confirmLabel: t("system.alcom.clearCache"),
              danger: true,
            });
            if (!yes) return;
            await act(
              "cache",
              async () => {
                const res = await api.alcomClearCache();
                app.toast("ok", t("system.alcom.cacheCleared", { formatted: fmtNumber(res.removed) }));
                setCache(await api.alcomCacheInfo().catch(() => null));
              }
            );
          }}
        >
          {busy === "cache" ? <Loader2 className="spin" size={16} /> : <Trash2 size={16} />} {t("system.alcom.clearCache")}
        </button>
      </section>
    </div>
  );
}
