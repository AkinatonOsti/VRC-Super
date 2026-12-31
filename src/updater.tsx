import { useState } from "react";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { getVersion } from "@tauri-apps/api/app";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { Modal } from "./lib";
import { t } from "./i18n";
import { isTauri } from "./api";

/** Intervalo da verificação automática de atualizações: 12 horas. */
export const UPDATE_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;

export { type Update };

/**
 * Consulta o GitHub Releases (endpoint do tauri.conf.json).
 * Retorna a atualização disponível ou null (já está na última).
 * Lança em erro de rede/configuração — quem chama decide se mostra
 * (verificação automática: silêncio; manual: erro honesto).
 */
export async function checkForUpdate(): Promise<Update | null> {
  if (!isTauri) return null;
  const update = await check();
  return update ?? null;
}

/** Versão atual do app (tauri.conf.json), ou "" fora do Tauri. */
export async function currentAppVersion(): Promise<string> {
  if (!isTauri) return "";
  try {
    return await getVersion();
  } catch {
    return "";
  }
}

/**
 * Modal "atualização disponível": versão, notas da release,
 * Atualizar agora (baixa/instala com progresso e reinicia) ou Depois.
 */
export function UpdateModal(props: {
  update: Update;
  onClose: () => void;
  toast: (kind: "ok" | "erro", text: string) => void;
}) {
  const { update } = props;
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  const install = async () => {
    setDownloading(true);
    setProgress(0);
    let downloaded = 0;
    let total: number | null = null;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? null;
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          if (total && total > 0) {
            setProgress(Math.min(100, Math.round((downloaded / total) * 100)));
          }
        } else if (event.event === "Finished") {
          setProgress(100);
        }
      });
      props.toast("ok", t("system.updates.installedRestarting"));
      await relaunch();
    } catch (err) {
      setDownloading(false);
      setProgress(null);
      props.toast(
        "erro",
        t("system.updates.installError", {
          error: err instanceof Error ? err.message : String(err),
        })
      );
    }
  };

  return (
    <Modal title={t("system.updates.availableTitle")} onClose={props.onClose}>
      <p style={{ marginTop: 0 }}>
        {t("system.updates.availableText", {
          version: update.version,
          current: update.currentVersion,
        })}
      </p>
      {update.body ? (
        <>
          <p className="muted small-text" style={{ marginBottom: 4 }}>
            {t("system.updates.releaseNotes")}
          </p>
          <pre className="update-notes">{update.body}</pre>
        </>
      ) : null}
      {downloading ? (
        <p className="muted" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Loader2 className="spin" size={16} />
          {progress === null
            ? t("system.updates.downloading")
            : t("system.updates.downloadingProgress", { percent: progress })}
        </p>
      ) : null}
      <div className="modal-actions">
        <button className="btn" onClick={props.onClose} disabled={downloading}>
          {t("system.updates.later")}
        </button>
        <button className="btn primary" onClick={() => void install()} disabled={downloading}>
          {downloading ? <Loader2 className="spin" size={16} /> : <Download size={16} />}{" "}
          {t("system.updates.updateNow")}
        </button>
      </div>
    </Modal>
  );
}

/** Ícone reutilizável do botão de verificar (Configurações). */
export const CheckUpdateIcon = RefreshCw;
