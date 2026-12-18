import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { QrCode, X, Camera, Upload, Link, AlertCircle } from "@/components/Icons";
import { Html5Qrcode } from "html5-qrcode";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { socialService } from "@/services";
import MyQrPanel from "./MyQrPanel";

interface Props {
  onClose: () => void;
  /** When provided, the raw scanned/entered text is handed to this instead of
   *  the default deep-link/loyalty-stamp handling below. Lets a caller with
   *  its own code semantics (e.g. group-buy claim passes) reuse the camera and
   *  file-upload plumbing without inheriting the navigation behaviour. */
  onScan?: (code: string) => void;
  title?: string;
  /** Adds the Scan | My QR switch, so a person can also show their own code. Off for callers with their own code semantics. */
  showMyQr?: boolean;
}

export default function QrScannerSheet({ onClose, onScan, title, showMyQr = false }: Props) {
  const nav = useNavigate();
  const { showToast, addStamp } = useApp();
  const { t } = useI18n();
  const [mode, setMode] = useState<"scan" | "mine">("scan");
  const [tab, setTab] = useState<"camera" | "upload" | "input">("camera");
  const [inputText, setInputText] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const lastStopRef = useRef<Promise<void>>(Promise.resolve());
  const fileInputRef = useRef<HTMLInputElement>(null);

  /** A person's code opens their profile, except for someone you blocked: nothing opens for them. */
  const openPerson = async (id: string) => {
    let blockedIds: Set<string> | null = null;
    try { blockedIds = await socialService.myBlockedIds(); } catch { /* fail open: the profile applies its own rules */ }
    if (blockedIds?.has(id)) {
      showToast(t("qr_blocked"));
      return;
    }
    nav(`/u/${id}`);
    onClose();
  };

  const handleScanResult = (data: string) => {
    try {
      const raw = data.trim();
      if (!raw) return;

      // Caller-supplied handling wins outright — don't also run the deep-link
      // interpretation below, or a claim-pass code could be misread as a route.
      if (onScan) {
        onScan(raw);
        return;
      }

      // 1. Try JSON parsing (e.g. {"type": "business", "id": "b1"} or {"action": "stamp", "cardId": "c1"})
      if (raw.startsWith("{") && raw.endsWith("}")) {
        try {
          const json = JSON.parse(raw);
          if (json.action === "stamp" && typeof json.cardId === "string" && json.cardId.trim()) {
            const stampCode = typeof json.code === "string" && json.code.trim() ? json.code.trim() : undefined;
            addStamp(json.cardId.trim(), stampCode);
            onClose();
            return;
          }
          const jsonType = json.type === "user" ? "u" : json.type;
          const allowedJsonTypes = new Set(["business", "provider", "request", "agreement", "place", "community", "u"]);
          if (typeof jsonType === "string" && allowedJsonTypes.has(jsonType) && typeof json.id === "string" && /^[a-zA-Z0-9_-]+$/.test(json.id)) {
            if (jsonType === "u") { void openPerson(json.id); return; }
            showToast("QR Code recognized!");
            nav(`/${jsonType}/${json.id}`);
            onClose();
            return;
          }
        } catch {
          /* not JSON, continue */
        }
      }

      // 2. Handle custom scheme or full URLs (restrict HTTP(S) to trusted STRYT hosts)
      let path = raw;
      if (path.startsWith("stryt://")) {
        path = "/" + path.slice("stryt://".length);
      } else if (/^https?:\/\//i.test(path)) {
        const parsed = new URL(path);
        const currentHost = typeof window !== "undefined" ? window.location.hostname.toLowerCase() : "";
        const host = parsed.hostname.toLowerCase();
        const trustedHosts = new Set(["stryt.in", "www.stryt.in", ...(currentHost ? [currentHost] : [])]);
        if (!trustedHosts.has(host)) {
          showToast("Unsupported external QR link");
          return;
        }
        path = parsed.pathname + parsed.search;
      } else if (path.includes("://")) {
        showToast("Unsupported QR link scheme");
        return;
      }

      if (!path.startsWith("/") && !path.startsWith("@")) {
        path = "/" + path;
      }

      // 3. Smart routing for STRYT paths & raw IDs
      const SAFE_ROUTE_PREFIXES = [
        "/business/",
        "/provider/",
        "/u/",
        "/request/",
        "/agreement/",
        "/place/",
        "/community/",
        "/category/",
        "/legal/",
        "/guide/",
      ];
      if (path.startsWith("@")) {
        showToast(`Searching handle ${path}...`);
        nav(`/search?q=${encodeURIComponent(path)}`);
        onClose();
      } else if (path.startsWith("/track/") || path.startsWith("track_")) {
        const token = path.replace("/track/", "").replace("track_", "");
        showToast("Opening tracking details...");
        nav(`/track/${token}`);
        onClose();
      } else if (/^\/u\/[A-Za-z0-9_-]+\/?(\?.*)?$/.test(path)) {
        void openPerson(path.slice(3).split(/[/?]/)[0]);
      } else if (
        SAFE_ROUTE_PREFIXES.some((prefix) => path.startsWith(prefix)) ||
        path === "/search" ||
        path.startsWith("/search?") ||
        path === "/explore" ||
        path.startsWith("/explore?") ||
        path === "/map" ||
        path.startsWith("/map?")
      ) {
        showToast("QR Scanned successfully! 🎯");
        nav(path);
        onClose();
      } else if (/^\/?biz_[a-zA-Z0-9_-]+$/.test(path) || /^\/?b\d+$/.test(path)) {
        const id = path.replace(/^\//, "");
        nav(`/business/${id}`);
        onClose();
      } else if (/^\/?prov_[a-zA-Z0-9_-]+$/.test(path) || /^\/?p\d+$/.test(path)) {
        const id = path.replace(/^\//, "");
        nav(`/provider/${id}`);
        onClose();
      } else if (/^\/?u\d+$/.test(path) || /^\/?usr_[a-zA-Z0-9_-]+$/.test(path)) {
        void openPerson(path.replace(/^\//, ""));
      } else {
        showToast("Invalid or unsupported STRYT QR code");
      }
    } catch {
      showToast("Invalid QR Code text");
    }
  };

  const camActive = mode === "scan" && tab === "camera";

  useEffect(() => {
    if (!camActive) {
      setIsScanning(false);
      return;
    }

    let active = true;
    let handled = false;
    let scanner: Html5Qrcode | null = null;
    let startPromise: Promise<unknown> | null = null;
    let stopPromise: Promise<void> | null = null;
    const previousStop = lastStopRef.current;
    const scannerId = "live-qr-reader";

    // html5-qrcode rejects a second stop while start/stop is in transition.
    // Queue teardown after start and share the same promise across scan,
    // tab-switch, and unmount callbacks.
    const stopOnce = (): Promise<void> => {
      if (stopPromise) return stopPromise;
      stopPromise = (async () => {
        try {
          await startPromise?.catch(() => {});
          const s = scanner as (Html5Qrcode & { getState?: () => number }) | null;
          const state = typeof s?.getState === "function" ? s.getState() : undefined;
          // Html5QrcodeScannerState: 2 = SCANNING, 3 = PAUSED
          if (s && (state === 2 || state === 3 || (state === undefined && s.isScanning))) {
            await Promise.resolve(s.stop()).catch(() => {});
          }
        } catch { /* Camera may already have stopped or be in transition. */ }
        finally {
          try { scanner?.clear(); } catch { /* Already cleared. */ }
          if (active) setIsScanning(false);
        }
      })();
      lastStopRef.current = stopPromise;
      return stopPromise;
    };

    const timer = setTimeout(() => {
      void (async () => {
        await previousStop.catch(() => {});
        if (!active || !document.getElementById(scannerId)) return;
        const currentScanner = new Html5Qrcode(scannerId);
        scanner = currentScanner;
        startPromise = Promise.resolve().then(() => currentScanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (!active || handled) return;
            handled = true;
            void stopOnce().then(() => { if (active) handleScanResult(decodedText); });
          },
          () => {
            // Frame parse noise — ignore
          }
        ));
        try {
          await startPromise;
          if (active) {
            setIsScanning(true);
            setCameraError(null);
          } else {
            await stopOnce();
          }
        } catch (err) {
          if (active) {
            setIsScanning(false);
            const msg = typeof err === "string" ? err : err instanceof Error ? err.message : "Could not access camera hardware";
            setCameraError(msg);
          }
          await stopOnce();
        }
      })();
    }, 150);

    return () => {
      active = false;
      clearTimeout(timer);
      void stopOnce();
    };
    // handleScanResult is a plain (non-memoized) function recreated every
    // render, and this effect's own callbacks call setIsScanning/setCameraError
    // — adding it here would re-run the effect (tearing down and restarting
    // the live camera stream) on every render while tab === "camera", not just
    // when the tab changes. Deliberately excluded; only `camActive` should retrigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camActive]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const html5QrCode = new Html5Qrcode("file-qr-reader-temp");
      const decodedText = await html5QrCode.scanFile(file, true);
      html5QrCode.clear();
      handleScanResult(decodedText);
    } catch {
      showToast("No QR code found in selected image");
    }
  }

  return (
    <div className="overlay" style={{ zIndex: 1100 }} onClick={onClose}>
      {/* Hidden element for file scanning */}
      <div id="file-qr-reader-temp" style={{ display: "none" }} />

      <div
        className="sheet"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--ink-900)",
          color: "#fff",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          borderRadius: "24px 24px 0 0",
        }}
      >
        <div className="sheet-grab" style={{ background: "rgba(255,255,255,0.2)" }} />

        {/* Header */}
        <div className="row space-between" style={{ marginBottom: 16, alignItems: "center" }}>
          <div className="row gap-8" style={{ alignItems: "center" }}>
            <QrCode size={20} color="var(--brand-500)" />
            <h3 className="bold h2" style={{ color: "#fff", margin: 0 }}>{title ?? "Live QR Scanner"}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "rgba(255,255,255,0.1)",
              border: "none",
              borderRadius: "50%",
              width: 32,
              height: 32,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#fff",
            }}
          >
            <X size={16} />
          </button>
        </div>

        {showMyQr && !onScan && (
          <div className="row center" style={{ marginBottom: 14 }} role="tablist">
            <div className="qr-mode">
              <button type="button" role="tab" aria-selected={mode === "scan"} className={mode === "scan" ? "on" : ""} onClick={() => setMode("scan")}>{t("qr_tab_scan")}</button>
              <button type="button" role="tab" aria-selected={mode === "mine"} className={mode === "mine" ? "on" : ""} onClick={() => setMode("mine")}>{t("qr_tab_mine")}</button>
            </div>
          </div>
        )}

        {mode === "mine" && <MyQrPanel />}

        {/* Tab switcher */}
        {mode === "scan" && (<div className="row center" style={{ marginBottom: 18 }}>
          <div
            style={{
              background: "rgba(255,255,255,0.08)",
              borderRadius: 20,
              padding: 3,
              display: "flex",
              gap: 2,
            }}
          >
            <button
              type="button"
              onClick={() => setTab("camera")}
              style={{
                border: "none",
                background: tab === "camera" ? "var(--brand-700)" : "transparent",
                color: "#fff",
                fontWeight: 600,
                padding: "6px 14px",
                borderRadius: 18,
                fontSize: 13,
                cursor: "pointer",
                transition: "all 0.2s",
              }}
            >
              <Camera size={14} style={{ display: "inline", marginRight: 5, verticalAlign: "middle" }} />
              Live Camera
            </button>
            <button
              type="button"
              onClick={() => setTab("upload")}
              style={{
                border: "none",
                background: tab === "upload" ? "var(--brand-700)" : "transparent",
                color: "#fff",
                fontWeight: 600,
                padding: "6px 14px",
                borderRadius: 18,
                fontSize: 13,
                cursor: "pointer",
                transition: "all 0.2s",
              }}
            >
              <Upload size={14} style={{ display: "inline", marginRight: 5, verticalAlign: "middle" }} />
              Upload Image
            </button>
            <button
              type="button"
              onClick={() => setTab("input")}
              style={{
                border: "none",
                background: tab === "input" ? "var(--brand-700)" : "transparent",
                color: "#fff",
                fontWeight: 600,
                padding: "6px 14px",
                borderRadius: 18,
                fontSize: 13,
                cursor: "pointer",
                transition: "all 0.2s",
              }}
            >
              <Link size={14} style={{ display: "inline", marginRight: 5, verticalAlign: "middle" }} />
              Enter Code
            </button>
          </div>
        </div>)}

        {/* Tab contents */}
        {mode === "scan" && tab === "camera" && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            {/* Viewfinder Container */}
            <div
              style={{
                position: "relative",
                width: 250,
                height: 250,
                borderRadius: 24,
                overflow: "hidden",
                background: "#000",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 0 30px rgba(187, 71, 245, 0.25)",
                border: "2px solid rgba(255, 255, 255, 0.3)",
              }}
            >
              {/* html5-qrcode video container */}
              <div id="live-qr-reader" style={{ width: "100%", height: "100%" }} />

              {/* Laser animation overlay */}
              {isScanning && (
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    height: 3,
                    background: "linear-gradient(90deg, transparent, var(--green-500), transparent)",
                    boxShadow: "0 0 12px var(--green-500)",
                    animation: "scan-laser 2.2s linear infinite",
                    zIndex: 10,
                    pointerEvents: "none",
                  }}
                />
              )}
            </div>

            {cameraError ? (
              <div
                className="row gap-8 center-v"
                style={{
                  marginTop: 16,
                  padding: "10px 14px",
                  background: "rgba(239, 68, 68, 0.15)",
                  border: "1px solid rgba(239, 68, 68, 0.3)",
                  borderRadius: 12,
                  color: "var(--red-400)",
                  fontSize: 13,
                  maxWidth: 260,
                  textAlign: "center",
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{cameraError} — try uploading an image or entering code.</span>
              </div>
            ) : (
              <p className="tiny muted" style={{ textAlign: "center", margin: "14px 0 18px", color: "rgba(255,255,255,0.6)" }}>
                Align the physical STRYT QR code inside the frame to scan
              </p>
            )}

            <style dangerouslySetInnerHTML={{
              __html: `
              @keyframes scan-laser {
                0% { top: 15px; }
                50% { top: 230px; }
                100% { top: 15px; }
              }
              #live-qr-reader video {
                object-fit: cover !important;
                width: 100% !important;
                height: 100% !important;
              }
              #live-qr-reader__scan_region {
                background: transparent !important;
              }
            `,
            }} />
          </div>
        )}

        {mode === "scan" && tab === "upload" && (
          <div className="col center gap-14" style={{ padding: "24px 12px 12px", textAlign: "center" }}>
            <div
              onClick={() => fileInputRef.current?.click()}
              style={{
                width: 120,
                height: 120,
                borderRadius: 24,
                border: "2px dashed rgba(255,255,255,0.25)",
                background: "rgba(255,255,255,0.05)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                cursor: "pointer",
              }}
            >
              <Upload size={32} color="var(--brand-500)" />
              <span style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.8)" }}>Select QR Image</span>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept="image/*"
              style={{ display: "none" }}
            />
            <p className="tiny muted" style={{ color: "rgba(255,255,255,0.6)", maxWidth: 240, margin: 0 }}>
              Upload a photo or screenshot containing a STRYT QR code to decode instantly.
            </p>
          </div>
        )}

        {mode === "scan" && tab === "input" && (
          <div className="col gap-14" style={{ paddingBottom: 16 }}>
            <div className="field">
              <label htmlFor="qrscanner-link" style={{ color: "rgba(255,255,255,0.6)", fontSize: 13, fontWeight: 600, marginBottom: 6, display: "block" }}>
                Type or Paste QR Link/Path
              </label>
              <input id="qrscanner-link"
                type="text"
                className="input"
                placeholder="e.g. /business/b1 or http://stryt.app/u/u1"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                style={{
                  background: "rgba(255,255,255,0.06)",
                  border: "1.5px solid rgba(255,255,255,0.15)",
                  color: "#fff",
                  padding: "12px 14px",
                  borderRadius: 14,
                  fontSize: 15,
                  width: "100%",
                  outline: "none",
                }}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={!inputText.trim()}
              onClick={() => handleScanResult(inputText)}
              style={{
                borderRadius: 14,
                padding: 13,
                fontWeight: 700,
              }}
            >
              Open Link
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
