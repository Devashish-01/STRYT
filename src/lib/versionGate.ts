import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";

export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=in.stryt.app";

export interface VersionGateResult {
  minNativeVersion: string | null;
  currentNativeVersion: string | null;
  updateRequired: boolean;
  storeUrl: string;
}

/** Compares numeric dot-separated x.y.z version strings. */
export function versionAtLeast(actual: string, floor: string): boolean {
  const cleanFloor = floor.trim();
  if (!cleanFloor) return true;
  const cleanActual = actual.trim();
  if (!cleanActual) return false;
  const a = cleanActual.split(".").map((n) => parseInt(n, 10) || 0);
  const f = cleanFloor.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, f.length); i++) {
    const av = a[i] ?? 0;
    const fv = f[i] ?? 0;
    if (av !== fv) return av > fv;
  }
  return true;
}

export interface VersionGateDeps {
  isNative?: boolean;
  platform?: "ios" | "android";
  getAppInfo?: () => Promise<{ version: string }>;
  supabaseUrl?: string;
  publishableKey?: string;
  fetchFn?: typeof fetch;
}

/**
 * Checks whether this native Capacitor build meets the server's MIN_NATIVE_VERSION
 * configured on the `app-update` Edge Function (DEC-11 / T-GATE).
 *
 * Web browsers are exempt. Transient
 * offline/network failures fail open so legitimate up-to-date installs aren't locked out.
 */
export async function checkNativeVersionGate(deps: VersionGateDeps = {}): Promise<VersionGateResult> {
  const isNative = deps.isNative ?? Capacitor.isNativePlatform();
  const platform = deps.platform ?? (Capacitor.getPlatform() === "ios" ? "ios" : "android");
  const fallback: VersionGateResult = {
    minNativeVersion: null,
    currentNativeVersion: null,
    updateRequired: false,
    storeUrl: platform === "ios" ? "" : PLAY_STORE_URL,
  };
  if (!isNative) return fallback;

  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const supabaseUrl = (deps.supabaseUrl ?? env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const apikey = deps.publishableKey ?? env.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_ANON_KEY ?? "";
  if (!supabaseUrl || !apikey) return fallback;

  let currentVersion = "";
  try {
    const info = await (deps.getAppInfo ? deps.getAppInfo() : CapApp.getInfo());
    currentVersion = typeof info?.version === "string" ? info.version.trim() : "";
  } catch {
    return fallback;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const fetchFn = deps.fetchFn ?? fetch;
    const res = await fetchFn(`${supabaseUrl}/functions/v1/app-update`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey,
      },
      body: JSON.stringify({
        action: "gate",
        platform,
        version_build: currentVersion,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return { ...fallback, currentNativeVersion: currentVersion || null };
    const payload = (await res.json()) as Partial<VersionGateResult>;
    const minNativeVersion = typeof payload.minNativeVersion === "string" && payload.minNativeVersion.trim()
      ? payload.minNativeVersion.trim()
      : null;
    // Older servers always send Play. Never trap an iPhone behind that response.
    const storeUrl = platform === "ios" ? payload.storeUrl : PLAY_STORE_URL;
    if (!storeUrl || (platform === "ios" && !/^https:\/\/apps\.apple\.com\/(?:[a-z]{2}\/)?app\/(?:[\w%-]+\/)?id\d+\/?(?:\?[^#]*)?$/i.test(storeUrl))) {
      return { ...fallback, currentNativeVersion: currentVersion || null };
    }
    const updateRequired = Boolean(
      payload.updateRequired === true ||
      (minNativeVersion && !versionAtLeast(currentVersion, minNativeVersion)),
    );
    return {
      minNativeVersion,
      currentNativeVersion: currentVersion || null,
      updateRequired,
      storeUrl,
    };
  } catch {
    // Offline / transient network timeout — fail open gracefully.
    return { ...fallback, currentNativeVersion: currentVersion || null };
  } finally {
    clearTimeout(timeout);
  }
}
