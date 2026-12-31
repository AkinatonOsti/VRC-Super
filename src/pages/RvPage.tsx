import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  AppWindow,
  Check,
  Cpu,
  Download,
  ExternalLink,
  Glasses,
  Heart,
  Loader2,
  Monitor,
  PersonStanding,
  Play,
  Power,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Terminal,
  Usb,
  Wifi,
  Zap,
} from "lucide-react";
import { api, type LastVrDevice } from "../api";
import { Empty, errMsg, lastVrDeviceOf, useApp, withSettingsDefaults } from "../lib";
import { rvApi, VrLaunchTarget, VrServiceName, VrStatus } from "../rvApi";
import { t, fmtDate } from "../i18n";

/**
 * Aba RV (v8): no topo, o status do dispositivo (conectado ou último
 * dispositivo gravado nas configurações) com ilustração própria por
 * família de aparelho. Abaixo, só o essencial: ações rápidas, runtime
 * OpenXR, serviços (quando existem) e sistema — sem cards repetidos,
 * sem caminhos e sem textos longos.
 */
export default function RvPage() {
  const app = useApp();
  const [status, setStatus] = useState<VrStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const aliveRef = useRef(true);
  // Última gravação do dispositivo (chave + hora), para não regravar à toa.
  const savedRef = useRef<{ key: string; at: number }>({ key: "", at: 0 });

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const next = await rvApi.status();
        if (!aliveRef.current) return;
        setStatus(next);
        setError(null);
      } catch (err) {
        if (!aliveRef.current) return;
        if (!silent) {
          setError(errMsg(err));
          app.toast("erro", errMsg(err));
        }
      } finally {
        if (aliveRef.current && !silent) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    aliveRef.current = true;
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load(true);
    }, 30000);
    return () => {
      aliveRef.current = false;
      window.clearInterval(timer);
    };
  }, [load]);

  const device = useMemo(
    () => (status ? currentDevice(status) : null),
    [status]
  );
  const lastDevice = lastVrDeviceOf(app.settings);

  // Grava o dispositivo conectado como "último dispositivo" (e atualiza
  // o visto-em enquanto ele segue conectado, no máximo 1x por minuto).
  useEffect(() => {
    if (!device) return;
    const previous = lastVrDeviceOf(app.settings);
    const merged: LastVrDevice = {
      model:
        device.model ||
        (previous && previous.method === device.method ? previous.model : null),
      method: device.method,
      ip:
        device.ip ||
        (previous && previous.method === device.method ? previous.ip : null),
      lastSeenAt: new Date().toISOString(),
    };
    const key = `${merged.method}|${merged.model || ""}|${merged.ip || ""}`;
    const now = Date.now();
    if (savedRef.current.key === key && now - savedRef.current.at < 60000) {
      return;
    }
    savedRef.current = { key, at: now };
    let cancelled = false;
    (async () => {
      try {
        const base = app.settings || (await api.getSettings());
        if (cancelled) return;
        await app.saveSettings({ ...withSettingsDefaults(base), lastVrDevice: merged });
      } catch {
        /* o App já avisa; a trava de 1 min evita repetir o aviso */
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device?.method, device?.model, device?.ip, status]);

  const act = async (key: string, fn: () => Promise<string>) => {
    setBusy(key);
    try {
      const message = await fn();
      app.toast("ok", message);
      await load(true);
    } catch (err) {
      app.toast("erro", errMsg(err));
    } finally {
      setBusy(null);
    }
  };

  const launch = (target: VrLaunchTarget) =>
    act(`launch:${target}`, async () => (await rvApi.launch(target)).message);

  const service = async (name: VrServiceName, label: string, action: "start" | "stop") => {
    const yes = await app.confirm({
      title: t(
        action === "start" ? "system.rv.serviceStartTitle" : "system.rv.serviceStopTitle",
        { name: label }
      ),
      message: t(
        action === "start" ? "system.rv.serviceStartMessage" : "system.rv.serviceStopMessage",
        { name: label }
      ),
      confirmLabel: t(action === "start" ? "system.rv.start" : "system.rv.stop"),
      danger: action === "stop",
    });
    if (!yes) return;
    await act(`service:${name}:${action}`, async () =>
      (await rvApi.service(action, name)).message
    );
  };

  const useRuntime = async (name: string, manifestPath: string) => {
    const yes = await app.confirm({
      title: t("system.rv.switchRuntimeTitle"),
      message: t("system.rv.switchRuntimeMessage", { name }),
      confirmLabel: t("system.rv.useThis"),
    });
    if (!yes) return;
    await act(`runtime:${manifestPath}`, async () =>
      (await rvApi.setOpenXrRuntime(manifestPath)).message
    );
  };

  const showServices =
    status !== null &&
    status.os !== "windows" &&
    (status.monado.installed || status.monado.running ||
      status.wivrn.installed || status.wivrn.running);

  return (
    <div className="page wide">
      <style>{RV_STYLES}</style>
      <div className="page-head">
        <div>
          <h2>
            <Glasses size={26} /> {t("system.rv.title")}
          </h2>
        </div>
      </div>

      {!status && loading ? (
        <div className="card skeleton rv-hero-skeleton" aria-busy="true" />
      ) : !status ? (
        <>
          <Empty
            title={t("system.rv.loadErrorTitle")}
            hint={error || t("system.rv.loadErrorHint")}
            icon={<Glasses size={28} />}
          />
          <div className="empty-actions wrap-actions">
            <button className="btn primary" onClick={() => load()}>
              <RefreshCw size={16} /> {t("system.rv.retry")}
            </button>
          </div>
        </>
      ) : (
        <>
          <DeviceHero status={status} device={device} lastDevice={lastDevice} />

          <section className="card rv-section">
            <h3 className="rv-section-head">
              <Zap size={17} /> {t("system.rv.quickActions")}
              <span className="rv-section-badges">
                <StatusBadge
                  ok={status.steamVrRunning}
                  okLabel={t("system.rv.steamVrRunning")}
                  offLabel={t(status.steamVrInstalled ? "system.rv.steamVrClosed" : "system.rv.steamVrNotInstalled")}
                />
                <StatusBadge
                  ok={status.vrchatRunning}
                  okLabel={t("system.rv.vrchatRunning")}
                  offLabel={t("system.rv.vrchatClosed")}
                />
              </span>
            </h3>
            <div className="rv-actions wrap-actions">
              <button
                className="btn primary"
                disabled={busy === "launch:steamvr"}
                onClick={() => launch("steamvr")}
              >
                {busy === "launch:steamvr" ? (
                  <Loader2 className="spin" size={16} />
                ) : (
                  <Play size={16} />
                )}{" "}
                {t("system.rv.openSteamVr")}
              </button>
              <button
                className="btn"
                disabled={busy === "launch:vrchat-vr"}
                onClick={() => launch("vrchat-vr")}
              >
                {busy === "launch:vrchat-vr" ? (
                  <Loader2 className="spin" size={16} />
                ) : (
                  <Glasses size={16} />
                )}{" "}
                {t("system.rv.vrchatInVr")}
              </button>
              <button
                className="btn"
                disabled={busy === "launch:vrchat-desktop"}
                onClick={() => launch("vrchat-desktop")}
              >
                {busy === "launch:vrchat-desktop" ? (
                  <Loader2 className="spin" size={16} />
                ) : (
                  <Monitor size={16} />
                )}{" "}
                {t("system.rv.vrchatDesktop")}
              </button>
              <button className="btn ghost" disabled={loading} onClick={() => load()}>
                {loading ? <Loader2 className="spin" size={16} /> : <RefreshCw size={16} />}{" "}
                {t("system.rv.refresh")}
              </button>
            </div>
          </section>

          <RecommendedApps
            status={status}
            busy={busy}
            onLaunch={launch}
            onOpen={(url) => {
              api.openUrl(url).catch((err) => app.toast("erro", errMsg(err)));
            }}
          />

          <div className="rv-columns">
            <section className="card rv-section">
              <h3 className="rv-section-head">
                <Cpu size={17} /> {t("system.rv.openXrRuntime")}
                {status.openxr.activeRuntime?.name && (
                  <span className="badge-soft mini ok">
                    <Check size={11} /> {status.openxr.activeRuntime.name}
                  </span>
                )}
              </h3>
              {status.openxr.runtimes.length === 0 ? (
                <p className="muted">{t("system.rv.noOpenXrRuntime")}</p>
              ) : (
                <div className="rv-rows">
                  {status.openxr.runtimes.map((runtime) => (
                    <div key={runtime.manifestPath} className="rv-row-line">
                      <strong className="rv-runtime-name">
                        {runtime.name}
                        {runtime.version && (
                          <span className="muted small-text">{t("system.rv.openXrVersion", { version: runtime.version })}</span>
                        )}
                      </strong>
                      <button
                        className={`btn small${runtime.active ? "" : " primary"}`}
                        disabled={runtime.active || busy === `runtime:${runtime.manifestPath}`}
                        onClick={() => useRuntime(runtime.name, runtime.manifestPath)}
                      >
                        {busy === `runtime:${runtime.manifestPath}` ? (
                          <Loader2 className="spin" size={14} />
                        ) : runtime.active ? (
                          <Check size={14} />
                        ) : (
                          <Power size={14} />
                        )}{" "}
                        {t(runtime.active ? "system.rv.inUse" : "system.rv.useThis")}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="rv-stack">
              {showServices && (
                <section className="card rv-section">
                  <h3 className="rv-section-head">
                    <Wifi size={17} /> {t("system.rv.services")}
                  </h3>
                  <div className="rv-rows">
                    {(status.monado.installed || status.monado.running) && (
                      <ServiceRow
                        label="Monado"
                        running={status.monado.running}
                        busy={busy}
                        serviceKey="monado"
                        onStart={() => service("monado", "Monado", "start")}
                        onStop={() => service("monado", "Monado", "stop")}
                      />
                    )}
                    {(status.wivrn.installed || status.wivrn.running) && (
                      <ServiceRow
                        label="WiVRn"
                        running={status.wivrn.running}
                        busy={busy}
                        serviceKey="wivrn"
                        onStart={() => service("wivrn", "WiVRn", "start")}
                        onStop={() => service("wivrn", "WiVRn", "stop")}
                      />
                    )}
                  </div>
                </section>
              )}

              <section className="card rv-section">
                <h3 className="rv-section-head">
                  <Monitor size={17} /> {t("system.rv.systemSection")}
                </h3>
                <div className="rv-rows">
                  <div className="rv-row-line">
                    <span className="muted">GPU</span>
                    <strong>{status.gpu || t("system.rv.gpuNotDetected")}</strong>
                  </div>
                  <div className="rv-row-line">
                    <span className="muted">Steam</span>
                    <StatusBadge
                      ok={status.steamRunning}
                      okLabel={t("system.rv.running")}
                      offLabel={t("system.rv.closed")}
                    />
                  </div>
                  <div className="rv-row-line">
                    <span className="muted">{t("system.rv.systemSection")}</span>
                    <strong>{osLabel(status.os)}</strong>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dispositivo atual / último dispositivo
// ---------------------------------------------------------------------------

interface CurrentDevice {
  model: string | null;
  method: string;
  ip: string | null;
}

/** Dispositivo conectado agora, ou null. Steam Link conta sem USB. */
function currentDevice(status: VrStatus): CurrentDevice | null {
  const link = status.steamLink;
  if (link.connected) {
    return {
      model: link.headsetModel || link.clientName || status.headset.name || null,
      method: "Steam Link (sem fio)",
      ip: link.clientAddress || null,
    };
  }
  if (status.headset.detected) {
    return {
      model: status.headset.name || status.headset.product || null,
      method: methodLabel(status.headset.source),
      ip: null,
    };
  }
  return null;
}

/** Método gravado (valor canônico) -> rótulo no idioma ativo. */
function methodDisplay(method: string): string {
  if (method === "Steam Link (sem fio)" || method === "steam-link") {
    return t("system.rv.methodSteamLink");
  }
  if (method === "RV") return t("system.rv.title");
  return method;
}

function methodLabel(source: string | null): string {
  switch (source) {
    case "steam-link":
      return "Steam Link (sem fio)";
    case "usb":
      return "USB";
    case "wivrn":
      return "WiVRn";
    case "monado":
      return "Monado";
    default:
      return source || "RV";
  }
}


// ---------------------------------------------------------------------------
// Aplicativos recomendados
// ---------------------------------------------------------------------------

const RECOMMENDED_APPS = [
  {
    id: "standable",
    name: "Standable: Full Body Estimation",
    icon: <PersonStanding size={20} />,
    descKey: "system.rv.standableDesc",
    whyKey: "system.rv.standableWhy",
    noteKey: "system.rv.standableNote",
    platforms: ["windows"] as readonly ("windows" | "linux")[],
    steamUrl:
      "https://store.steampowered.com/app/2370570/Standable_Full_Body_Estimation/",
    githubUrl: null as string | null,
  },
  {
    id: "ovr-advanced-settings",
    name: "OVR Advanced Settings",
    icon: <SlidersHorizontal size={20} />,
    descKey: "system.rv.ovrDesc",
    whyKey: "system.rv.ovrWhy",
    noteKey: null as string | null,
    platforms: ["windows", "linux"] as readonly ("windows" | "linux")[],
    steamUrl:
      "https://store.steampowered.com/app/1009850/OVR_Advanced_Settings/",
    githubUrl:
      "https://github.com/openvr-advanced-settings/openvr-advancedsettings",
  },
] as const;

function RecommendedApps({
  status,
  busy,
  onLaunch,
  onOpen,
}: {
  status: VrStatus;
  busy: string | null;
  onLaunch: (target: VrLaunchTarget) => void;
  onOpen: (url: string) => void;
}) {
  return (
    <section className="card rv-section">
      <h3 className="rv-section-head">
        <Sparkles size={17} /> {t("system.rv.recommendedTitle")}
      </h3>
      <div className="rv-rec-grid">
        {RECOMMENDED_APPS.map((app) => {
          const installed =
            status.recommendedApps?.find((item) => item.id === app.id)
              ?.installed ?? false;
          const launching = busy === `launch:${app.id}`;
          return (
            <article key={app.id} className="rv-rec-card">
              <div className="rv-rec-head">
                <span className="rv-rec-icon">{app.icon}</span>
                <strong>{app.name}</strong>
                {installed && (
                  <span className="badge-soft mini ok rv-rec-installed">
                    <Check size={11} /> {t("system.rv.installed")}
                  </span>
                )}
              </div>
              <div className="rv-rec-platforms">
                <span className="muted small-text">
                  {t("system.rv.availableOn")}
                </span>
                {app.platforms.map((platform) => {
                  const unsupported = !app.platforms.includes(
                    status.os as "windows" | "linux",
                  );
                  const onlyWindows =
                    app.platforms.length === 1 && platform === "windows";
                  return (
                    <span
                      key={platform}
                      className={`badge-soft mini${unsupported ? " warn-badge" : ""}`}
                      title={
                        unsupported && status.os === "linux"
                          ? t("system.rv.notOnLinux")
                          : undefined
                      }
                    >
                      {platform === "windows" ? (
                        <AppWindow size={11} />
                      ) : (
                        <Terminal size={11} />
                      )}{" "}
                      {onlyWindows
                        ? t("system.rv.windowsOnly")
                        : platform === "windows"
                          ? "Windows"
                          : "Linux"}
                      {unsupported && <AlertTriangle size={11} />}
                    </span>
                  );
                })}
                {!app.platforms.includes(
                  status.os as "windows" | "linux",
                ) &&
                  status.os === "linux" && (
                    <span className="muted small-text">
                      {t("system.rv.notOnLinux")}
                    </span>
                  )}
              </div>
              <p>{t(app.descKey)}</p>
              <p className="muted">{t(app.whyKey)}</p>
              {app.noteKey && (
                <p className="muted small-text">{t(app.noteKey)}</p>
              )}
              <div className="rv-actions wrap-actions rv-rec-actions">
                {installed && (
                  <button
                    className="btn small primary"
                    disabled={launching}
                    onClick={() => onLaunch(app.id)}
                  >
                    {launching ? (
                      <Loader2 className="spin" size={14} />
                    ) : (
                      <Play size={14} />
                    )}{" "}
                    {t("system.rv.openApp")}
                  </button>
                )}
                {app.githubUrl ? (
                  <>
                    <button
                      className="btn small"
                      onClick={() => onOpen(app.steamUrl)}
                    >
                      <Heart size={14} /> {t("system.rv.supportOnSteam")}
                    </button>
                    <button
                      className="btn small"
                      onClick={() => onOpen(app.githubUrl!)}
                    >
                      <Download size={14} /> {t("system.rv.freeOnGithub")}
                    </button>
                  </>
                ) : (
                  <button
                    className="btn small"
                    onClick={() => onOpen(app.steamUrl)}
                  >
                    <ExternalLink size={14} /> {t("system.rv.viewOnSteam")}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function DeviceHero({
  status,
  device,
  lastDevice,
}: {
  status: VrStatus;
  device: CurrentDevice | null;
  lastDevice: LastVrDevice | null;
}) {
  const connected = device !== null;
  const shown = device || lastDevice;
  const waiting = !connected && status.steamVrRunning;
  const model = shown?.model || null;
  const method = shown?.method || null;
  const ip = shown?.ip || null;
  const seenAt = !connected && lastDevice ? formatSeenAt(lastDevice.lastSeenAt) : null;

  return (
    <section className={`card rv-hero${connected ? " connected" : ""}`}>
      <DeviceIllustration model={model} connected={connected} />
      <div className="rv-hero-info">
        <span className={`badge-soft rv-hero-status${connected ? " ok" : ""}`}>
          <span
            className="dot"
            style={{ background: connected ? "var(--ok)" : "var(--muted)" }}
          />
          {t(
            connected
              ? "system.rv.connected"
              : waiting
                ? "system.rv.waitingDevice"
                : "system.rv.disconnected"
          )}
        </span>
        <h3 className="rv-hero-model">
          {model || t(shown ? "system.rv.headsetFallback" : "system.rv.noDevice")}
        </h3>
        <div className="rv-hero-meta">
          {!connected && lastDevice && (
            <span className="chip">{t("system.rv.lastDevice")}</span>
          )}
          {method && (
            <span className="chip">
              {method.includes("USB") ? <Usb size={12} /> : <Wifi size={12} />}{" "}
              {methodDisplay(method)}
            </span>
          )}
          {ip && <span className="chip mono">{ip}</span>}
          {seenAt && (
            <span className="muted small-text">
              {t("system.rv.seenAt", { date: seenAt })}
            </span>
          )}
        </div>
        {!shown && (
          <p className="muted">
            {t("system.rv.connectHint")}
          </p>
        )}
      </div>
    </section>
  );
}

function formatSeenAt(iso: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return fmtDate(date, true);
}

// ---------------------------------------------------------------------------
// Ilustração do dispositivo (SVG próprio, por família — sem fotos externas)
// ---------------------------------------------------------------------------

type DeviceFamily = "quest" | "index" | "vive" | "pico" | "generico";

function deviceFamily(model: string | null): DeviceFamily {
  const name = (model || "").toLowerCase();
  if (/quest|oculus|meta/.test(name)) return "quest";
  if (/index|valve/.test(name)) return "index";
  if (/vive|htc/.test(name)) return "vive";
  if (/pico/.test(name)) return "pico";
  return "generico";
}

function DeviceIllustration({
  model,
  connected,
}: {
  model: string | null;
  connected: boolean;
}) {
  const family = deviceFamily(model);
  const label = model || t("system.rv.headsetAria");
  return (
    <svg
      className={`rv-device-art${connected ? "" : " dim"}`}
      viewBox="0 0 320 200"
      role="img"
      aria-label={label}
    >
      <defs>
        <linearGradient id="rv-art-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.25" />
        </linearGradient>
        <linearGradient id="rv-art-lens" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b2436" />
          <stop offset="100%" stopColor="#0b0f18" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="312" height="192" rx="18" fill="url(#rv-art-bg)" />
      <ellipse cx="160" cy="168" rx="96" ry="12" fill="#000" opacity="0.25" />
      {family === "quest" && <QuestArt />}
      {family === "index" && <IndexArt />}
      {family === "vive" && <ViveArt />}
      {family === "pico" && <PicoArt />}
      {family === "generico" && <GenericArt />}
      {connected && (
        <g>
          <circle cx="282" cy="34" r="11" fill="#2ecc71" />
          <path
            d="M276.5 34.5l4 4 7-8"
            fill="none"
            stroke="#0b0f18"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
}

/** Standalone branco arredondado, câmeras nos cantos. */
function QuestArt() {
  return (
    <g>
      <path d="M84 74c14-30 46-44 76-44s62 14 76 44" fill="none" stroke="#cfd6e4" strokeWidth="13" strokeLinecap="round" />
      <rect x="58" y="66" width="204" height="92" rx="42" fill="#eef1f8" />
      <rect x="58" y="66" width="204" height="92" rx="42" fill="none" stroke="#b9c2d6" strokeWidth="2" />
      <path d="M84 158c22 12 48 16 76 16s54-4 76-16" fill="none" stroke="#d7deeb" strokeWidth="10" strokeLinecap="round" />
      <circle cx="82" cy="88" r="6" fill="#2a3247" />
      <circle cx="238" cy="88" r="6" fill="#2a3247" />
      <circle cx="82" cy="136" r="6" fill="#2a3247" />
      <circle cx="238" cy="136" r="6" fill="#2a3247" />
      <rect x="128" y="98" width="64" height="12" rx="6" fill="#c6cfe0" />
    </g>
  );
}

/** Visor escuro angular, faixa frontal e câmeras duplas. */
function IndexArt() {
  return (
    <g>
      <path d="M78 70c16-34 48-48 82-48s66 14 82 48" fill="none" stroke="#232a3a" strokeWidth="15" strokeLinecap="round" />
      <path d="M52 82l26-14h164l26 14-8 66c-2 14-12 22-26 22H86c-14 0-24-8-26-22z" fill="#161c29" />
      <path d="M52 82l26-14h164l26 14-3 24H55z" fill="#202839" />
      <circle cx="112" cy="132" r="13" fill="url(#rv-art-lens)" stroke="#39445c" strokeWidth="2" />
      <circle cx="208" cy="132" r="13" fill="url(#rv-art-lens)" stroke="#39445c" strokeWidth="2" />
      <circle cx="112" cy="132" r="5" fill="#4aa3ff" opacity="0.8" />
      <circle cx="208" cy="132" r="5" fill="#4aa3ff" opacity="0.8" />
      <rect x="146" y="84" width="28" height="7" rx="3.5" fill="#39445c" />
    </g>
  );
}

/** Visor escuro com sensores triangulares e alça superior. */
function ViveArt() {
  return (
    <g>
      <path d="M160 26v44" stroke="#2a3247" strokeWidth="14" strokeLinecap="round" />
      <path d="M76 78c18-30 50-42 84-42s66 12 84 42" fill="none" stroke="#2a3247" strokeWidth="12" strokeLinecap="round" />
      <rect x="56" y="68" width="208" height="94" rx="30" fill="#1a2130" />
      <rect x="56" y="68" width="208" height="94" rx="30" fill="none" stroke="#39445c" strokeWidth="2" />
      {[
        [86, 92], [128, 84], [192, 84], [234, 92],
        [96, 138], [160, 146], [224, 138],
      ].map(([x, y]) => (
        <path
          key={`${x}-${y}`}
          d={`M${x} ${y - 7}l7 12H${x - 7}z`}
          fill="#4aa3ff"
          opacity="0.55"
        />
      ))}
      <circle cx="160" cy="112" r="10" fill="url(#rv-art-lens)" stroke="#39445c" strokeWidth="2" />
    </g>
  );
}

/** Standalone fino, faixa preta frontal sobre corpo claro. */
function PicoArt() {
  return (
    <g>
      <path d="M86 72c14-28 44-42 74-42s60 14 74 42" fill="none" stroke="#cfd6e4" strokeWidth="12" strokeLinecap="round" />
      <rect x="54" y="64" width="212" height="88" rx="38" fill="#e8ecf5" />
      <rect x="54" y="64" width="212" height="88" rx="38" fill="none" stroke="#b9c2d6" strokeWidth="2" />
      <path d="M54 102c0-21 17-38 38-38h136c21 0 38 17 38 38v6H54z" fill="#141a28" />
      <circle cx="104" cy="86" r="7" fill="#39445c" />
      <circle cx="216" cy="86" r="7" fill="#39445c" />
      <circle cx="104" cy="86" r="3" fill="#22d3ee" />
      <circle cx="216" cy="86" r="3" fill="#22d3ee" />
      <rect x="134" y="126" width="52" height="10" rx="5" fill="#c6cfe0" />
    </g>
  );
}

/** Headset genérico em degradê do app. */
function GenericArt() {
  return (
    <g>
      <path d="M82 74c15-31 47-45 78-45s63 14 78 45" fill="none" stroke="#39445c" strokeWidth="13" strokeLinecap="round" />
      <rect x="56" y="66" width="208" height="94" rx="36" fill="#1c2436" />
      <rect x="56" y="66" width="208" height="94" rx="36" fill="none" stroke="#7c3aed" strokeWidth="2.5" />
      <rect x="78" y="88" width="164" height="40" rx="20" fill="url(#rv-art-lens)" />
      <circle cx="122" cy="108" r="11" fill="#22d3ee" opacity="0.75" />
      <circle cx="198" cy="108" r="11" fill="#7c3aed" opacity="0.9" />
      <rect x="140" y="140" width="40" height="8" rx="4" fill="#39445c" />
    </g>
  );
}

// ---------------------------------------------------------------------------
// Pedaços compactos
// ---------------------------------------------------------------------------

function osLabel(os: string): string {
  switch (os) {
    case "linux":
      return "Linux";
    case "windows":
      return "Windows";
    case "macos":
      return "macOS";
    default:
      return os;
  }
}

function StatusBadge({
  ok,
  okLabel,
  offLabel,
}: {
  ok: boolean;
  okLabel: string;
  offLabel: string;
}) {
  return (
    <span className={`badge-soft mini${ok ? " ok" : ""}`}>
      <span
        className="dot"
        style={{ background: ok ? "var(--ok)" : "var(--muted)" }}
      />
      {ok ? okLabel : offLabel}
    </span>
  );
}

function ServiceRow(props: {
  label: string;
  running: boolean;
  busy: string | null;
  serviceKey: VrServiceName;
  onStart: () => void;
  onStop: () => void;
}) {
  const starting = props.busy === `service:${props.serviceKey}:start`;
  const stopping = props.busy === `service:${props.serviceKey}:stop`;
  return (
    <div className="rv-row-line">
      <strong>{props.label}</strong>
      <span className="rv-service-actions">
        <StatusBadge ok={props.running} okLabel={t("system.rv.running")} offLabel={t("system.rv.stopped")} />
        {props.running ? (
          <button
            className="btn small danger"
            disabled={stopping}
            title={t("system.rv.serviceStopTitle", { name: props.label })}
            onClick={props.onStop}
          >
            {stopping ? <Loader2 className="spin" size={14} /> : <Square size={14} />}{" "}
            {t("system.rv.stop")}
          </button>
        ) : (
          <button
            className="btn small primary"
            disabled={starting}
            title={t("system.rv.serviceStartTitle", { name: props.label })}
            onClick={props.onStart}
          >
            {starting ? <Loader2 className="spin" size={14} /> : <Play size={14} />}{" "}
            {t("system.rv.start")}
          </button>
        )}
      </span>
    </div>
  );
}

// Estilos só desta aba (prefixo rv-), sem tocar no styles.css compartilhado.
const RV_STYLES = `
.rv-hero {
  display: flex; align-items: center; gap: 22px; flex-wrap: wrap;
  padding: 18px; margin-bottom: 14px;
}
.rv-hero.connected {
  border-color: color-mix(in srgb, var(--ok) 50%, var(--border));
}
.rv-device-art {
  width: min(320px, 100%); height: auto; flex: none;
  border-radius: 14px; display: block;
}
.rv-device-art.dim { filter: saturate(.55); opacity: .82; }
.rv-hero-info {
  display: flex; flex-direction: column; align-items: flex-start; gap: 9px;
  min-width: min(280px, 100%); flex: 1;
}
.rv-hero-info p { margin: 0; }
.rv-hero-status { display: inline-flex; align-items: center; gap: 7px; }
.rv-hero-model { font-size: 26px; letter-spacing: -.02em; overflow-wrap: anywhere; }
.rv-hero-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.rv-hero-skeleton { min-height: 220px; margin-bottom: 14px; }
.rv-section { display: flex; flex-direction: column; gap: 12px; margin-bottom: 14px; }
.rv-section p { margin: 0; }
.rv-section-head {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 16px;
}
.rv-section-head svg { color: var(--accent); }
.rv-section-badges { margin-left: auto; display: inline-flex; gap: 7px; flex-wrap: wrap; }
.rv-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.rv-columns {
  display: grid; gap: 14px; align-items: start;
  grid-template-columns: repeat(auto-fit, minmax(min(360px, 100%), 1fr));
}
.rv-columns .rv-section { margin-bottom: 0; }
.rv-stack { display: flex; flex-direction: column; gap: 14px; }
.rv-rows { display: flex; flex-direction: column; gap: 10px; }
.rv-row-line {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px; flex-wrap: wrap;
}
.rv-row-line strong { overflow-wrap: anywhere; text-align: right; }
.rv-runtime-name { text-align: left !important; }
.rv-service-actions { display: inline-flex; align-items: center; gap: 8px; }
.rv-rec-grid {
  display: grid; gap: 12px; align-items: stretch;
  grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr));
}
.rv-rec-card {
  display: flex; flex-direction: column; gap: 8px;
  border: 1px solid var(--border); border-radius: 12px; padding: 14px;
}
.rv-rec-card p { margin: 0; }
.rv-rec-head { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
.rv-rec-icon {
  display: inline-flex; align-items: center; justify-content: center;
  width: 36px; height: 36px; border-radius: 10px; flex: none;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 14%, transparent);
}
.rv-rec-installed { margin-left: auto; }
.rv-rec-platforms { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.rv-rec-actions { margin-top: auto; padding-top: 4px; }
@media (max-width: 640px) {
  .rv-hero { flex-direction: column; align-items: stretch; }
  .rv-device-art { width: 100%; }
}
`;
