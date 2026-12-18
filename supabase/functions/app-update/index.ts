// STRYT — app-update edge function (self-hosted OTA update check).
//
// @capgo/capacitor-updater POSTs an update check here on each foreground.
// Supabase Storage's public object endpoint rejects POST (400), so a static
// file can't be the updateUrl — this function is the updateUrl instead. It
// reads the manifest the publish script wrote to app-updates/latest.json (via
// the service role, so it bypasses the CDN and always sees the latest) and
// returns it in the shape the plugin expects: { version, url, checksum }.
//
// The plugin does the version comparison itself against the device's current
// bundle version (anchored to package.json via the `version` config in
// capacitor.config.ts), so we just hand back the newest manifest. If no bundle
// has been published yet, we return a benign "no update" body the plugin no-ops
// on, rather than an error.
//
// Compatibility floor: the plugin POSTs a JSON body including `version_build`
// (the native shell's baked-in version — confirmed from the Android plugin
// source, ee/forgr/capacitor_updater/CapgoUpdater.java) and `version_name`
// (the currently-running bundle). OTA can only ever replace JS/CSS/HTML — a
// bundle assuming a native plugin/permission that an old native shell doesn't
// have would crash that device. MIN_NATIVE_VERSION (optional Edge Function
// secret, e.g. "0.1.15") lets a release that needs a native-breaking change
// withhold the OTA bundle from devices whose native build predates it. Unset
// by default, so this is a no-op until someone deliberately sets it for a
// specific release.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * The project's secret API key, for the RLS-bypassing admin client.
 *
 * Reads the new `SUPABASE_SECRET_KEYS` map the platform injects (our key is
 * named "default") instead of the legacy `SUPABASE_SERVICE_ROLE_KEY`. The
 * legacy service_role JWT is being retired because its value leaked in this
 * repo's git history, and it will be disabled in Settings -> API Keys.
 *
 * Falls back to the legacy variable so this deploys safely BEFORE the legacy
 * key is switched off, and keeps working if it is ever re-enabled.
 */
function secretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (keys?.default) return keys.default as string;
  } catch { /* malformed or absent -- fall through to the legacy key */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}


/** Compares dot-separated version strings numerically per segment (semver-ish,
 *  no pre-release/build metadata support — this app's versions are plain x.y.z). */
function versionAtLeast(actual: string, floor: string): boolean {
  const a = actual.split(".").map((n) => parseInt(n, 10) || 0);
  const f = floor.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, f.length); i++) {
    const av = a[i] ?? 0, fv = f[i] ?? 0;
    if (av !== fv) return av > fv;
  }
  return true; // exactly equal
}
// CORS allowlist — reflects only known app origins, never "*" (Security
// Audit M-3). Inlined (not a shared import) so this function deploys
// standalone via the Supabase dashboard.
const ALLOWED_ORIGINS = new Set([
  "https://stryt.in",
  "https://www.stryt.in",
  "https://localhost", // Capacitor Android/iOS WebView (androidScheme: 'https')
  "http://localhost:5173", // Vite dev
  "http://localhost:4173", // Vite preview
]);

function corsHeaders(req: Request, extraHeaders = "authorization, x-client-info, apikey, content-type"): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : "https://stryt.in";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": extraHeaders,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
    "Vary": "Origin",
  };
}

function json(body: unknown, status = 200, cors: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

const admin = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  secretKey(),
);

const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=in.stryt.app";

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    let requestBody: Record<string, unknown> | null = null;
    try {
      const parsed = await req.clone().json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        requestBody = parsed as Record<string, unknown>;
      }
    } catch { /* empty/non-JSON request body — allowed for legacy callers */ }

    const minNativeVersion = (Deno.env.get("MIN_NATIVE_VERSION") ?? "").trim();
    const nativeVersion = typeof requestBody?.version_build === "string"
      ? requestBody.version_build.trim()
      : "";

    // Native minimum supported version gate check (DEC-11 / T-GATE).
    // Fast path: evaluates MIN_NATIVE_VERSION without depending on OTA bundle storage.
    if (requestBody?.action === "gate") {
      // Keep the OTA compatibility floor separate from the iOS store launch.
      const ios = requestBody.platform === "ios";
      const storeUrl = ios ? (Deno.env.get("IOS_APP_STORE_URL") ?? "").trim() : PLAY_STORE_URL;
      const floor = ios
        ? (/^https:\/\/apps\.apple\.com\/(?:[a-z]{2}\/)?app\/(?:[\w%-]+\/)?id\d+\/?(?:\?[^#]*)?$/i.test(storeUrl)
          ? (Deno.env.get("IOS_MIN_NATIVE_VERSION") ?? "").trim() : "")
        : minNativeVersion;
      const updateRequired = Boolean(floor && (!nativeVersion || !versionAtLeast(nativeVersion, floor)));
      return json({
        minNativeVersion: floor || null,
        currentNativeVersion: nativeVersion || null,
        updateRequired,
        storeUrl: ios && !floor ? null : storeUrl,
      }, 200, cors);
    }

    const { data, error } = await admin.storage.from("app-updates").download("latest.json");
    if (error || !data) {
      // No bundle published yet — tell the plugin there's nothing to do.
      return json({ message: "no update available" }, 200, cors);
    }

    const manifest = JSON.parse(await data.text());
    if (!manifest?.version || !manifest?.url) {
      return json({ message: "no update available" }, 200, cors);
    }

    if (minNativeVersion) {
      if (!nativeVersion || !versionAtLeast(nativeVersion, minNativeVersion)) {
        // Native shell too old (or didn't report a version) for this OTA bundle
        // — withhold it rather than risk a runtime crash on a missing plugin/permission.
        return json({ message: "no update available" }, 200, cors);
      }
    }

    // Exactly the fields the plugin reads; extra keys are ignored.
    return json({
      version: manifest.version,
      url: manifest.url,
      checksum: manifest.checksum ?? "",
    }, 200, cors);
  } catch (e) {
    // Never 500 the updater or expose internal exception text to unauthenticated callers.
    console.error("[app-update] manifest read failed:", e);
    return json({ message: "no update available" }, 200, cors);
  }
});
