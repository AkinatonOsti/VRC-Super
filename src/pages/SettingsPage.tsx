import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Boxes,
  ChevronRight,
  Globe,
  GripVertical,
  Info,
  LayoutDashboard,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Power,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  Sun,
  User,
} from "lucide-react";
import {
  DASHBOARD_BLOCK_LABELS,
  PersonAvatar,
  Tabs,
  StatusPill,
  Toggle,
  UserChips,
  normalizeDashboardBlocks,
  useApp,
  withSettingsDefaults,
  withTheme,
  type DashboardBlock,
  type ThemeMode,
} from "../lib";
import { AlcomSettingsTab } from "./AlcomPage";
import { enable as autostartEnable, disable as autostartDisable, isEnabled as autostartIsEnabled } from "@tauri-apps/plugin-autostart";
import { UpdateModal, checkForUpdate, currentAppVersion, type Update } from "../updater";
import { isTauri } from "../api";
import { t, LANGUAGES } from "../i18n";

export type SettingsTabId = "conta" | "aparencia" | "vrchat" | "alcom" | "sobre";

const ACCENTS = ["#7c3aed", "#2563eb", "#0891b2", "#059669", "#d97706", "#dc2626", "#db2777", "#9333ea"];

const THEME_OPTIONS: { id: ThemeMode; labelKey: string; hintKey: string; icon: React.ReactNode }[] = [
  { id: "system", labelKey: "system.settings.themeSystem", hintKey: "system.settings.themeSystemHint", icon: <Monitor size={22} /> },
  { id: "light", labelKey: "system.settings.themeLight", hintKey: "system.settings.themeLightHint", icon: <Sun size={22} /> },
  { id: "dark", labelKey: "system.settings.themeDark", hintKey: "system.settings.themeDarkHint", icon: <Moon size={22} /> },
];

const BLOCK_LABEL_KEYS: Record<string, string> = {
  perfil: "system.settings.blockPerfil",
  amigos: "system.settings.blockAmigos",
  noticias: "system.settings.blockNoticias",
  "mundos-fixados": "system.settings.blockMundosFixados",
  avatares: "system.settings.blockAvatares",
  mundos: "system.settings.blockMundos",
  projetos: "system.settings.blockProjetos",
};

export default function SettingsPage(props: {
  /** Aba controlada pelo App (ex.: Ctrl+K "Configurações do ALCOM"). */
  tab?: SettingsTabId;
  onTabChange?: (tab: SettingsTabId) => void;
}) {
  const app = useApp();
  const [localTab, setLocalTab] = useState<SettingsTabId>("conta");
  const tab = props.tab ?? localTab;
  const setTab = (next: SettingsTabId) => {
    setLocalTab(next);
    props.onTabChange?.(next);
  };
  const settings = app.settings;
  const [contact, setContact] = useState(settings?.contact || "");
  const [accentLocal, setAccentLocal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [blocksBusy, setBlocksBusy] = useState(false);
  // Ordem otimista dos blocos (DnD/setas) até o saveSettings confirmar.
  const [localBlocks, setLocalBlocks] = useState<DashboardBlock[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [autostart, setAutostart] = useState<boolean | null>(null);
  const [autostartBusy, setAutostartBusy] = useState(false);
  const [appVersion, setAppVersion] = useState("");
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [pendingUpdate, setPendingUpdate] = useState<Update | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; before: boolean } | null>(null);
  const dragIdRef = useRef<string | null>(null);

  // Settings recarregadas (save confirmado ou mudança externa): volta
  // a valer a ordem salva.
  useEffect(() => {
    setLocalBlocks(null);
  }, [settings?.dashboardBlocks]);

  useEffect(() => {
    setContact(settings?.contact || "");
  }, [settings?.contact]);

  // Estado real do autostart (vem do sistema, não das configurações).
  useEffect(() => {
    if (!isTauri) return;
    autostartIsEnabled().then(setAutostart).catch(() => setAutostart(null));
    void currentAppVersion().then(setAppVersion);
  }, []);

  if (!settings) {
    return (
      <div className="page narrow">
        <div className="boot inline">
          <Loader2 className="spin" size={26} /> {t("system.settings.loading")}
        </div>
      </div>
    );
  }

  const setAccent = async (accent: string) => {
    document.documentElement.style.setProperty("--accent", accent);
    try {
      await app.saveSettings(withTheme({ ...withSettingsDefaults(settings), accent }, app.themeMode));
    } catch {
      /* toast já mostrado pelo App */
    }
  };

  const saveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await app.saveSettings(withTheme({ ...withSettingsDefaults(settings), contact: contact.trim() }, app.themeMode));
      app.toast("ok", t("system.settings.contactSaved"));
    } catch {
      /* toast já mostrado pelo App */
    } finally {
      setBusy(false);
    }
  };

  const dashboardBlocks = localBlocks ?? normalizeDashboardBlocks(settings.dashboardBlocks);

  const saveDashboardBlocks = async (next: DashboardBlock[]) => {
    setLocalBlocks(next);
    setBlocksBusy(true);
    try {
      await app.saveSettings(
        withTheme(
          { ...withSettingsDefaults(settings), dashboardBlocks: next },
          app.themeMode
        )
      );
    } catch {
      setLocalBlocks(null); // reverte p/ a ordem salva
      /* toast já mostrado pelo App */
    } finally {
      setBlocksBusy(false);
    }
  };

  const moveDashboardBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= dashboardBlocks.length) return;
    const next = [...dashboardBlocks];
    [next[index], next[target]] = [next[target], next[index]];
    void saveDashboardBlocks(next);
  };

  // Arrastar e soltar (HTML5) pela alça; as setas continuam como alternativa.
  const dropDashboardBlock = (targetId: string, before: boolean) => {
    const sourceId = dragIdRef.current;
    setDragId(null);
    dragIdRef.current = null;
    setDropTarget(null);
    if (!sourceId || sourceId === targetId) return;
    const next = [...dashboardBlocks];
    const from = next.findIndex((b) => b.id === sourceId);
    if (from < 0) return;
    const [moved] = next.splice(from, 1);
    let to = next.findIndex((b) => b.id === targetId);
    if (to < 0) return;
    if (!before) to += 1;
    next.splice(to, 0, moved);
    if (next.every((b, i) => b.id === dashboardBlocks[i]?.id)) return;
    void saveDashboardBlocks(next);
  };

  const saveFlag = async (patch: Partial<typeof settings>) => {
    try {
      await app.saveSettings(withTheme({ ...withSettingsDefaults(settings), ...patch }, app.themeMode));
    } catch {
      /* toast já mostrado pelo App */
    }
  };

  const toggleAutostart = async (v: boolean) => {
    setAutostartBusy(true);
    try {
      if (v) await autostartEnable();
      else await autostartDisable();
      setAutostart(await autostartIsEnabled());
      app.toast("ok", t(v ? "system.settings.autostartOn" : "system.settings.autostartOff"));
    } catch (err) {
      app.toast("erro", t("system.settings.autostartError", { error: err instanceof Error ? err.message : String(err) }));
      autostartIsEnabled().then(setAutostart).catch(() => setAutostart(null));
    } finally {
      setAutostartBusy(false);
    }
  };

  const manualCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const update = await checkForUpdate();
      if (update) setPendingUpdate(update);
      else app.toast("ok", t("system.updates.upToDate", { version: appVersion }));
    } catch (err) {
      app.toast("erro", t("system.updates.checkError", { error: err instanceof Error ? err.message : String(err) }));
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <div className="page settings-page">
      <div className="page-head">
        <div>
          <h2>
            <SettingsIcon size={26} /> {t("system.settings.title")}
          </h2>
          <p className="muted">{t("system.settings.subtitle")}</p>
        </div>
      </div>

      <div className="tabs-row settings-tabs-row">
        <Tabs<SettingsTabId>
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "conta", label: (<><User size={15} /> {t("system.settings.tabAccount")}</>) },
            { id: "aparencia", label: (<><Palette size={15} /> {t("system.settings.tabAppearance")}</>) },
            { id: "vrchat", label: (<><Globe size={15} /> {t("system.settings.tabVrchat")}</>) },
            { id: "alcom", label: (<><Boxes size={15} /> {t("system.settings.tabAlcom")}</>) },
            { id: "sobre", label: (<><Info size={15} /> {t("system.settings.tabAbout")}</>) },
          ]}
        />
      </div>

      {tab === "conta" && (
      <section className="card settings-card settings-tab-panel">
        <h3>
          <User size={16} /> {t("system.settings.tabAccount")}
        </h3>
        <button className="row" onClick={() => app.openProfile(app.user.id)}>
          <PersonAvatar user={app.user} size={52} />
          <div className="row-text">
            <strong>
              {app.user.displayName} <UserChips user={app.user} />
            </strong>
            <StatusPill user={app.user} />
          </div>
          <ChevronRight size={16} />
        </button>
        <div className="modal-actions wrap-actions">
          <button className="btn" onClick={() => app.openProfile(app.user.id)}>
            <User size={15} /> {t("system.settings.myProfile")}
          </button>
          <button className="btn danger" onClick={() => app.logout()}>
            <LogOut size={16} /> {t("system.settings.logout")}
          </button>
        </div>
        <div className="row" style={{ marginTop: 18 }}>
          <div className="row-text">
            <strong><Power size={15} /> {t("system.settings.autostart")}</strong>
            <span className="muted small-text">{t("system.settings.autostartHint")}</span>
          </div>
          <Toggle
            checked={!!autostart}
            disabled={autostartBusy || autostart === null}
            label={t("system.settings.autostart")}
            onChange={(v) => void toggleAutostart(v)}
          />
        </div>
        <div className="row">
          <div className="row-text">
            <strong>{t("system.settings.keepLoginSaved")}</strong>
            <span className="muted small-text">{t("system.settings.keepLoginSavedHint")}</span>
          </div>
          <Toggle
            checked={settings.keepLoginSaved ?? true}
            label={t("system.settings.keepLoginSaved")}
            onChange={(v) => void saveFlag({ keepLoginSaved: v })}
          />
        </div>
      </section>
      )}

      {tab === "aparencia" && (
      <section className="card settings-card settings-tab-panel">
        <h3>
          <Palette size={16} /> {t("system.settings.tabAppearance")}
        </h3>
        <p className="muted" style={{ margin: 0 }}>
          {t("system.settings.themeNow", {
            theme: t(
              app.resolvedTheme === "light"
                ? "system.settings.themeLightLower"
                : "system.settings.themeDarkLower"
            ),
          })}
        </p>
        <div className="theme-options" role="radiogroup" aria-label={t("system.settings.themeLabel")}>
          {THEME_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              role="radio"
              aria-checked={app.themeMode === opt.id}
              className={`theme-option${app.themeMode === opt.id ? " active" : ""}`}
              onClick={() => app.setThemeMode(opt.id)}
            >
              {opt.icon}
              {t(opt.labelKey)}
              <small>{t(opt.hintKey)}</small>
            </button>
          ))}
        </div>
        <label className="field" style={{ marginTop: 18 }}>
          {t("system.settings.language")}
          <select
            value={app.languageSetting}
            onChange={(e) => void app.setLanguage(e.target.value)}
          >
            <option value="system">{t("system.settings.languageSystem")}</option>
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeName}
              </option>
            ))}
          </select>
        </label>
        <p className="muted" style={{ marginTop: 18 }}>
          {t("system.settings.accentLabel")}
        </p>
        <div className="swatches">
          {ACCENTS.map((c) => (
            <button
              key={c}
              className={`swatch${settings.accent === c ? " active" : ""}`}
              style={{ background: c }}
              onClick={() => setAccent(c)}
              aria-label={t("system.settings.accentColor", { color: c })}
            />
          ))}
          <input
            type="color"
            value={accentLocal || settings.accent}
            onChange={(e) => {
              setAccentLocal(e.target.value);
              document.documentElement.style.setProperty("--accent", e.target.value);
            }}
            onBlur={() => {
              if (accentLocal && accentLocal !== settings.accent) setAccent(accentLocal);
              setAccentLocal(null);
            }}
            aria-label={t("system.settings.customColor")}
          />
        </div>
        <div className="row" style={{ marginTop: 18 }}>
          <div className="row-text">
            <strong>{t("system.settings.sidebarCollapsed")}</strong>
            <span className="muted small-text">{t("system.settings.sidebarCollapsedHint")}</span>
          </div>
          <span className="muted small-text">{t(settings.sidebarCollapsed ? "system.settings.collapsed" : "system.settings.expanded")}</span>
          <Toggle
            checked={!!settings.sidebarCollapsed}
            label={t("system.settings.sidebarCollapsed")}
            onChange={async (v) => {
              try {
                await app.saveSettings(
                  withTheme({ ...withSettingsDefaults(settings), sidebarCollapsed: v }, app.themeMode)
                );
              } catch {
                /* toast já mostrado pelo App */
              }
            }}
          />
        </div>

        <h3 style={{ marginTop: 26 }}>
          <LayoutDashboard size={16} /> {t("system.settings.homeBlocks")}
        </h3>
        <p className="muted" style={{ margin: 0 }}>
          {t("system.settings.homeBlocksHint")}
        </p>
        <div className="list settings-blocks-list">
          {dashboardBlocks.map((block, index) => {
            const label = BLOCK_LABEL_KEYS[block.id]
              ? t(BLOCK_LABEL_KEYS[block.id])
              : DASHBOARD_BLOCK_LABELS[block.id] || block.id;
            return (
              <div
                key={block.id}
                className={`row settings-block-row${block.visible ? "" : " dim"}${
                  dragId === block.id ? " dragging" : ""
                }${
                  dropTarget?.id === block.id
                    ? dropTarget.before
                      ? " drop-before"
                      : " drop-after"
                    : ""
                }`}
                onDragOver={(e) => {
                  if (!dragIdRef.current || dragIdRef.current === block.id) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  const rect = e.currentTarget.getBoundingClientRect();
                  const before = e.clientY < rect.top + rect.height / 2;
                  setDropTarget((prev) =>
                    prev?.id === block.id && prev.before === before
                      ? prev
                      : { id: block.id, before }
                  );
                }}
                onDragLeave={() =>
                  setDropTarget((prev) => (prev?.id === block.id ? null : prev))
                }
                onDrop={(e) => {
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  dropDashboardBlock(block.id, e.clientY < rect.top + rect.height / 2);
                }}
              >
                <span
                  className="settings-block-handle"
                  draggable={!blocksBusy}
                  title={t("system.settings.dragBlock", { label })}
                  aria-label={t("system.settings.dragBlock", { label })}
                  role="button"
                  onDragStart={(e) => {
                    dragIdRef.current = block.id;
                    setDragId(block.id);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", block.id);
                    const row = e.currentTarget.closest(".settings-block-row");
                    if (row) e.dataTransfer.setDragImage(row, 24, 24);
                  }}
                  onDragEnd={() => {
                    dragIdRef.current = null;
                    setDragId(null);
                    setDropTarget(null);
                  }}
                >
                  <GripVertical size={17} />
                </span>
                <div className="row-text">
                  <strong>{label}</strong>
                  <span className="muted small-text">
                    {t(block.visible ? "system.settings.blockVisible" : "system.settings.blockHidden")}
                  </span>
                </div>
                <span className="settings-block-actions">
                  <button
                    type="button"
                    className="icon-btn"
                    title={t("system.settings.moveBlockUp", { label })}
                    aria-label={t("system.settings.moveBlockUp", { label })}
                    disabled={blocksBusy || index === 0}
                    onClick={() => moveDashboardBlock(index, -1)}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title={t("system.settings.moveBlockDown", { label })}
                    aria-label={t("system.settings.moveBlockDown", { label })}
                    disabled={blocksBusy || index === dashboardBlocks.length - 1}
                    onClick={() => moveDashboardBlock(index, 1)}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <Toggle
                    checked={block.visible}
                    disabled={blocksBusy}
                    label={t("system.settings.showBlock", { label })}
                    onChange={(visible) =>
                      void saveDashboardBlocks(
                        dashboardBlocks.map((b) =>
                          b.id === block.id ? { ...b, visible } : b
                        )
                      )
                    }
                  />
                </span>
              </div>
            );
          })}
        </div>
      </section>
      )}

      {tab === "vrchat" && (
      <section className="card settings-card settings-tab-panel">
        <h3>
          <Globe size={16} /> {t("system.settings.tabVrchat")}
        </h3>
        <form onSubmit={saveContact}>
          <label className="field">
            {t("system.settings.contactLabel")}
            <input
              type="text"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder={t("system.settings.contactPlaceholder")}
            />
          </label>
          <p className="muted small-text">
            {t("system.settings.contactHint")}
          </p>
          <button className="btn primary" disabled={busy}>
            {busy ? <Loader2 className="spin" size={16} /> : <Save size={16} />} {t("system.settings.save")}
          </button>
        </form>
      </section>
      )}

      {tab === "alcom" && (
        <div className="settings-tab-panel settings-tab-panel-alcom">
          <AlcomSettingsTab />
        </div>
      )}

      {tab === "sobre" && (
      <section className="card settings-card settings-tab-panel about-panel">
        <h3>
          <Info size={16} /> {t("system.settings.tabAbout")}
        </h3>
        <p className="about-created-by">{t("system.settings.createdBy", { name: "Akaos" })}</p>
        <h3 style={{ marginTop: 22 }}>
          <RefreshCw size={16} /> {t("system.updates.title")}
        </h3>
        <p className="muted" style={{ margin: 0 }}>
          {t("system.updates.currentVersion", { version: appVersion || "—" })}
        </p>
        <div className="row" style={{ marginTop: 12 }}>
          <div className="row-text">
            <strong>{t("system.updates.autoCheck")}</strong>
            <span className="muted small-text">{t("system.updates.autoCheckHint")}</span>
          </div>
          <Toggle
            checked={settings.autoUpdateCheck ?? true}
            label={t("system.updates.autoCheck")}
            onChange={(v) => void saveFlag({ autoUpdateCheck: v })}
          />
        </div>
        <div className="modal-actions wrap-actions">
          <button className="btn" onClick={() => void manualCheckUpdate()} disabled={checkingUpdate}>
            {checkingUpdate ? <Loader2 className="spin" size={16} /> : <RefreshCw size={16} />}{" "}
            {t("system.updates.checkNow")}
          </button>
        </div>
        <ul className="about-credits">
          <li><strong>{t("system.settings.creditVrchatApi")}</strong> — VRChat/community (vrchatapi)</li>
          <li><strong>{t("system.settings.creditVrchatBlog")}</strong> — VRChat</li>
          <li><strong>SteamVR/Steam Link</strong> — Valve</li>
          <li><strong>OpenXR</strong> — Khronos Group</li>
          <li><strong>Monado</strong> — Monado contributors</li>
          <li><strong>WiVRn</strong> — WiVRn contributors</li>
          <li><strong>ALCOM</strong> — vrc-get/ALCOM contributors</li>
          <li><strong>lilToon</strong> — lilxyzw</li>
          <li><strong>VRCFury</strong> — VRCFury team</li>
          <li><strong>Modular Avatar</strong> — bd_</li>
          <li><strong>AAO</strong> — anatawa12</li>
          <li><strong>d4rkAvatarOptimizer</strong> — d4rkpl4y3r</li>
          <li><strong>GoGoLoco</strong> — Spokeek</li>
          <li><strong>VRChat Official/Curated</strong> — VRChat</li>
          <li><strong>Tauri</strong> — Tauri Programme</li>
          <li><strong>React</strong> — Meta</li>
          <li><strong>Lucide</strong> — Lucide contributors</li>
          <li><strong>Vite</strong> — Vite contributors</li>
          <li><strong>TypeScript</strong> — Microsoft</li>
          <li><strong>Rust</strong> — Rust Foundation</li>
          <li><strong>reqwest</strong> — Sean McArthur</li>
          <li><strong>tokio</strong> — Tokio contributors</li>
          <li><strong>serde</strong> — David Tolnay</li>
          <li><strong>serde_json</strong> — David Tolnay</li>
          <li><strong>zip</strong> — zip-rs contributors</li>
        </ul>
      </section>
      )}
      {pendingUpdate && (
        <UpdateModal update={pendingUpdate} onClose={() => setPendingUpdate(null)} toast={app.toast} />
      )}
    </div>
  );
}
