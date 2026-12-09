import React, { useEffect, useState, type ReactNode } from "react";
import { syncStore } from "../../adapters/storage";
import en from "./en";
import { initialLang, loadLang, loaded } from "./runtime";
import { I18nContext, type Lang } from "../i18n";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [, setVersion] = useState(0);

  useEffect(() => {
    if (loaded[lang]) return;
    let active = true;
    void loadLang(lang).then(() => {
      if (active) setVersion((v) => v + 1);
    });
    return () => {
      active = false;
    };
  }, [lang]);

  function changeLang(l: Lang) {
    setLang(l);
    syncStore.setItem("naya_lang", l);
  }

  function t(key: string, fallback?: string): string {
    return (loaded[lang] as Record<string, string> | undefined)?.[key] ?? (en as Record<string, string>)[key] ?? fallback ?? key;
  }

  function tf(key: string, params: Record<string, string | number>): string {
    let resolved = t(key);
    for (const [name, value] of Object.entries(params)) {
      resolved = resolved.split(`{${name}}`).join(String(value));
    }
    return resolved;
  }

  return (
    <I18nContext.Provider value={{ lang, t, tf, setLang: changeLang }}>
      {children}
    </I18nContext.Provider>
  );
}

