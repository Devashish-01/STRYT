import { createContext, useContext } from "react";
import { syncStore } from "../adapters/storage";
import en from "./i18n/en";

export type Lang = "en" | "hi" | "mr";

interface I18nCtx {
  lang: Lang;
  t: (key: string, fallback?: string) => string;
  tf: (key: string, params: Record<string, string | number>) => string;
  setLang: (l: Lang) => void;
}

export const I18nContext = createContext<I18nCtx>({
  lang: "en",
  t: (k, fb) => fb ?? k,
  tf: (k) => k,
  setLang: () => {},
});

export function hasStoredLang(): boolean {
  const saved = syncStore.getItem("naya_lang");
  return !!saved && ["en", "hi", "mr"].includes(saved);
}

export function useI18n() {
  return useContext(I18nContext);
}

export const LANG_LABELS: Record<Lang, string> = {
  en: "English",
  hi: "हिन्दी",
  mr: "मराठी",
};

export { en as englishStrings };
export type { I18nKey } from "./i18n/en";

