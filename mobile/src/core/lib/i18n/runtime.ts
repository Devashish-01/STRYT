import { syncStore } from "../../adapters/storage";
import en from "./en";
import type { Lang } from "../i18n";
import { LANGUAGES_ENABLED } from "../features";

const loaders: Record<Exclude<Lang, "en">, () => Promise<{ default: Record<string, string> }>> = {
  hi: () => import("./hi"),
  mr: () => import("./mr"),
};

export const loaded: Partial<Record<Lang, Record<string, string>>> = { en };

export async function loadLang(lang: Lang): Promise<void> {
  if (loaded[lang]) return;
  try {
    loaded[lang] = (await loaders[lang as Exclude<Lang, "en">]()).default;
  } catch {
    // Offline fallback stays on English.
  }
}

function deviceLang(): Lang {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale ?? "en";
    const base = locale.toLowerCase().split("-")[0];
    if (base === "hi" || base === "mr") return base;
  } catch {
    // ignore
  }
  return "en";
}

export function initialLang(): Lang {
  if (!LANGUAGES_ENABLED) return "en";
  try {
    const saved = syncStore.getItem("naya_lang") as Lang | null;
    if (saved && ["en", "hi", "mr"].includes(saved)) return saved;
  } catch {
    // ignore
  }
  return deviceLang();
}

