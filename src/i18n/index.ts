// Sistema de localização do VRC Super.
// Idiomas = os 15 do VRChat na Steam. Fonte: pt-BR.
// Fallback: idioma ativo -> pt-BR -> en -> chave.
import coreen from "./fragments/core.en";
import homeen from "./fragments/home.en";
import contenten from "./fragments/content.en";
import systemen from "./fragments/system.en";
import corefr from "./fragments/core.fr";
import homefr from "./fragments/home.fr";
import contentfr from "./fragments/content.fr";
import systemfr from "./fragments/system.fr";
import coreit from "./fragments/core.it";
import homeit from "./fragments/home.it";
import contentit from "./fragments/content.it";
import systemit from "./fragments/system.it";
import corede from "./fragments/core.de";
import homede from "./fragments/home.de";
import contentde from "./fragments/content.de";
import systemde from "./fragments/system.de";
import corees from "./fragments/core.es";
import homees from "./fragments/home.es";
import contentes from "./fragments/content.es";
import systemes from "./fragments/system.es";
import coreja from "./fragments/core.ja";
import homeja from "./fragments/home.ja";
import contentja from "./fragments/content.ja";
import systemja from "./fragments/system.ja";
import corepl from "./fragments/core.pl";
import homepl from "./fragments/home.pl";
import contentpl from "./fragments/content.pl";
import systempl from "./fragments/system.pl";
import coreptBR from "./fragments/core.pt-BR";
import homeptBR from "./fragments/home.pt-BR";
import contentptBR from "./fragments/content.pt-BR";
import systemptBR from "./fragments/system.pt-BR";
import coreru from "./fragments/core.ru";
import homeru from "./fragments/home.ru";
import contentru from "./fragments/content.ru";
import systemru from "./fragments/system.ru";
import corezhCN from "./fragments/core.zh-CN";
import homezhCN from "./fragments/home.zh-CN";
import contentzhCN from "./fragments/content.zh-CN";
import systemzhCN from "./fragments/system.zh-CN";
import corezhTW from "./fragments/core.zh-TW";
import homezhTW from "./fragments/home.zh-TW";
import contentzhTW from "./fragments/content.zh-TW";
import systemzhTW from "./fragments/system.zh-TW";
import coreuk from "./fragments/core.uk";
import homeuk from "./fragments/home.uk";
import contentuk from "./fragments/content.uk";
import systemuk from "./fragments/system.uk";
import coreid from "./fragments/core.id";
import homeid from "./fragments/home.id";
import contentid from "./fragments/content.id";
import systemid from "./fragments/system.id";
import coreko from "./fragments/core.ko";
import homeko from "./fragments/home.ko";
import contentko from "./fragments/content.ko";
import systemko from "./fragments/system.ko";
import coreth from "./fragments/core.th";
import hometh from "./fragments/home.th";
import contentth from "./fragments/content.th";
import systemth from "./fragments/system.th";

export type LanguageCode =
  | "en" | "fr" | "it" | "de" | "es" | "ja" | "pl" | "pt-BR"
  | "ru" | "zh-CN" | "zh-TW" | "uk" | "id" | "ko" | "th";
export type LanguageSetting = "system" | LanguageCode;

export const LANGUAGES: { code: LanguageCode; nativeName: string }[] = [
  { code: "en", nativeName: "English" },
  { code: "fr", nativeName: "Français" },
  { code: "it", nativeName: "Italiano" },
  { code: "de", nativeName: "Deutsch" },
  { code: "es", nativeName: "Español" },
  { code: "ja", nativeName: "日本語" },
  { code: "pl", nativeName: "Polski" },
  { code: "pt-BR", nativeName: "Português (Brasil)" },
  { code: "ru", nativeName: "Русский" },
  { code: "zh-CN", nativeName: "简体中文" },
  { code: "zh-TW", nativeName: "繁體中文" },
  { code: "uk", nativeName: "Українська" },
  { code: "id", nativeName: "Bahasa Indonesia" },
  { code: "ko", nativeName: "한국어" },
  { code: "th", nativeName: "ไทย" },
];

const DICTS: Record<LanguageCode, Record<string, string>> = {
  "en": { ...coreen, ...homeen, ...contenten, ...systemen },
  "fr": { ...corefr, ...homefr, ...contentfr, ...systemfr },
  "it": { ...coreit, ...homeit, ...contentit, ...systemit },
  "de": { ...corede, ...homede, ...contentde, ...systemde },
  "es": { ...corees, ...homees, ...contentes, ...systemes },
  "ja": { ...coreja, ...homeja, ...contentja, ...systemja },
  "pl": { ...corepl, ...homepl, ...contentpl, ...systempl },
  "pt-BR": { ...coreptBR, ...homeptBR, ...contentptBR, ...systemptBR },
  "ru": { ...coreru, ...homeru, ...contentru, ...systemru },
  "zh-CN": { ...corezhCN, ...homezhCN, ...contentzhCN, ...systemzhCN },
  "zh-TW": { ...corezhTW, ...homezhTW, ...contentzhTW, ...systemzhTW },
  "uk": { ...coreuk, ...homeuk, ...contentuk, ...systemuk },
  "id": { ...coreid, ...homeid, ...contentid, ...systemid },
  "ko": { ...coreko, ...homeko, ...contentko, ...systemko },
  "th": { ...coreth, ...hometh, ...contentth, ...systemth },
};

let current: LanguageCode = "pt-BR";
export function getLocale(): LanguageCode { return current; }
export function setLocale(code: LanguageCode) {
  current = code;
  if (typeof document !== "undefined") document.documentElement.lang = code;
}
export function isLanguageCode(v: unknown): v is LanguageCode {
  return typeof v === "string" && LANGUAGES.some((l) => l.code === v);
}
/** Mapeia um locale do sistema (ex.: "de-DE", "zh-Hant-TW") p/ suportado. */
export function mapSystemLocale(tag: string | undefined | null): LanguageCode {
  const t = (tag || "").toLowerCase();
  if (!t) return "en";
  if (t.startsWith("pt")) return "pt-BR";
  if (t.startsWith("zh")) {
    return /hant|tw|hk|mo/.test(t) ? "zh-TW" : "zh-CN";
  }
  const base = t.split("-")[0];
  return isLanguageCode(base) ? (base as LanguageCode) : "en";
}
export function systemLocale(): LanguageCode {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  return mapSystemLocale(nav?.languages?.[0] || nav?.language);
}
export function resolveLanguage(setting: string | null | undefined): LanguageCode {
  return isLanguageCode(setting) ? setting : systemLocale();
}

export type TParams = Record<string, string | number>;
/**
 * Traduz `key` no idioma ativo. Interpolação: {nome}.
 * Plural: com params.count, tenta `key_one` (count===1) / `key_other`.
 */
export function t(key: string, params?: TParams): string {
  let k = key;
  if (params && typeof params.count === "number") {
    const variant = params.count === 1 ? `${key}_one` : `${key}_other`;
    if (DICTS[current][variant] ?? DICTS["pt-BR"][variant] ?? DICTS.en[variant]) k = variant;
  }
  let s = DICTS[current][k] ?? DICTS["pt-BR"][k] ?? DICTS.en[k] ?? key;
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      s = s.split(`{${name}}`).join(String(value));
    }
  }
  return s;
}

/** Número formatado no idioma ativo. */
export function fmtNumber(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat(current).format(n);
}
/** Data (e hora opcional) no idioma ativo. */
export function fmtDate(
  value: string | number | Date | null | undefined,
  withTime = false
): string {
  if (value == null || value === "") return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat(current, {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" as const } : {}),
  }).format(d);
}
/** Tempo relativo localizado ("há 5 minutos" / "5 minutes ago"). */
export function fmtRelative(value: string | number | Date | null | undefined): string {
  if (value == null || value === "") return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat(current, { numeric: "auto" });
  if (abs < 60) return rtf.format(diffSec, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 2592000) return rtf.format(Math.round(diffSec / 86400), "day");
  if (abs < 31536000) return rtf.format(Math.round(diffSec / 2592000), "month");
  return rtf.format(Math.round(diffSec / 31536000), "year");
}
/** Todas as chaves de um idioma (verificação de completude). */
export function localeKeys(code: LanguageCode): string[] {
  return Object.keys(DICTS[code]).sort();
}
