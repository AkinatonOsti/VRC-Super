import { invoke } from "@tauri-apps/api/core";
import { t } from "./i18n";

/**
 * API da aba RV (comandos `vr_*` em src-tauri/src/vr.rs).
 * Arquivo próprio para não mexer no api.ts compartilhado; o helper de
 * invoke espelha o `call()` de lá.
 */

const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri) {
    throw new Error(
      t("system.rv.tauriRequired")
    );
  }
  return invoke<T>(command, args);
}

export interface VrHeadset {
  detected: boolean;
  name: string | null;
  vendor: string | null;
  product: string | null;
  batteryPercent: number | null;
  charging: boolean | null;
  /** De onde veio a detecção (ex.: "steam-link", "usb", "upower"). */
  source: string | null;
}

export interface VrBattery {
  name: string;
  percent: number | null;
  charging: boolean | null;
  /** "power_supply" (sysfs) ou "upower". */
  source: string;
}

export interface VrOpenXrActiveRuntime {
  name: string | null;
  /** library_path do manifest ativo (a .so do runtime). */
  path: string | null;
  manifestPath: string | null;
}

export interface VrOpenXrRuntime {
  name: string;
  version: string | null;
  manifestPath: string;
  libraryPath: string | null;
  active: boolean;
}

export interface VrService {
  running: boolean;
  installed: boolean;
}

export interface VrSteamLink {
  /** SteamVR rodando + log indicando cliente sem fio ativo. */
  connected: boolean;
  /** "connected" | "steamvr-running" | "disconnected" | "not-running" | "unknown" */
  state: string;
  headsetModel: string | null;
  clientName: string | null;
  clientAddress: string | null;
  /** Só quando consta no log do SteamVR — nunca chutado. */
  batteryPercent: number | null;
  charging: boolean | null;
  lastLogUnix: number | null;
  sources: string[];
}

export interface VrRecommendedApp {
  /** "standable" | "ovr-advanced-settings" */
  id: string;
  steamAppId: number;
  installed: boolean;
}

export interface VrStatus {
  /** "linux" | "windows" | "macos" | … */
  os: string;
  steamRunning: boolean;
  steamPath: string | null;
  steamVrInstalled: boolean;
  steamVrPath: string | null;
  steamVrRunning: boolean;
  steamLink: VrSteamLink;
  vrchatRunning: boolean;
  gpu: string | null;
  headset: VrHeadset;
  batteries: VrBattery[];
  openxr: {
    activeRuntime: VrOpenXrActiveRuntime | null;
    runtimes: VrOpenXrRuntime[];
  };
  monado: VrService;
  wivrn: VrService;
  recommendedApps: VrRecommendedApp[];
  notes: string[];
}

export type VrLaunchTarget =
  | "steamvr"
  | "vrchat-vr"
  | "vrchat-desktop"
  | "steam"
  | "standable"
  | "ovr-advanced-settings";
export type VrServiceName = "monado" | "wivrn";

interface VrActionResult {
  status: string;
  message: string;
}

export const rvApi = {
  status: () => call<VrStatus>("vr_status"),
  launch: (target: VrLaunchTarget) =>
    call<VrActionResult>("vr_launch", { target }),
  setOpenXrRuntime: (manifestPath: string) =>
    call<VrActionResult>("vr_set_openxr_runtime", { manifestPath }),
  service: (action: "start" | "stop", service: VrServiceName) =>
    call<VrActionResult>("vr_service", { action, service }),
};
