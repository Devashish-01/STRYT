import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { Download, ShieldCheck } from "@/components/Icons";
import { checkNativeVersionGate, PLAY_STORE_URL, type VersionGateResult } from "@/lib/versionGate";
import { openExternal } from "@/lib/openExternal";
import { useI18n } from "@/lib/i18n";

/**
 * Full-screen blocking update prompt when a native Android/iOS build is older than
 * MIN_NATIVE_VERSION on the server (DEC-11 / T-GATE).
 */
export default function NativeUpdateGate() {
  const { t, tf } = useI18n();
  const [gate, setGate] = useState<VersionGateResult | null>(null);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;

    const verify = () => {
      void checkNativeVersionGate().then((res) => {
        if (!active) return;
        setGate(res.updateRequired ? res : null);
      });
    };

    verify();

    let cleanup: (() => void) | null = null;
    try {
      const sub = CapApp.addListener("appStateChange", ({ isActive }) => {
        if (isActive) verify();
      });
      cleanup = () => { void sub.then((h) => h.remove()).catch(() => undefined); };
    } catch { /* App plugin listener unavailable in non-native tests */ }

    return () => {
      active = false;
      cleanup?.();
    };
  }, []);

  if (!gate?.updateRequired) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="native-update-gate-title"
      aria-describedby="native-update-gate-body"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "var(--surface)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "32px 24px",
        textAlign: "center",
        gap: 16,
      }}
    >
      <div
        aria-hidden="true"
        style={{
          width: 64,
          height: 64,
          borderRadius: 20,
          background: "var(--brand-50)",
          border: "1px solid var(--brand-200)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--brand-600)",
        }}
      >
        <ShieldCheck size={30} />
      </div>

      <h1 id="native-update-gate-title" className="h2 bold" style={{ color: "var(--ink-900)", margin: 0, maxWidth: 340 }}>
        {t("update_gate_title")}
      </h1>

      <p id="native-update-gate-body" className="small" style={{ color: "var(--ink-600)", margin: 0, maxWidth: 340, lineHeight: 1.55 }}>
        {t("update_gate_body")}
      </p>

      {gate.minNativeVersion && (
        <span className="badge badge-brand" style={{ fontSize: 12 }}>
          {tf("update_gate_version_hint", { min: gate.minNativeVersion })}
        </span>
      )}

      <button
        type="button"
        className="btn btn-primary row center gap-8"
        style={{ minHeight: 48, padding: "0 24px", borderRadius: 14, marginTop: 8 }}
        onClick={() => openExternal(gate.storeUrl || PLAY_STORE_URL)}
      >
        <Download size={18} />
        <span>{t("update_gate_cta")}</span>
      </button>
    </div>
  );
}
