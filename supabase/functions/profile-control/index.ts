import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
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

serve(async (req) => {
  const CORS = corsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ ok: false, message: "Missing authorization header" }), { status: 401, headers: CORS });
    }

    const sb = createClient(
      Deno.env.get("SUPABASE_URL")!,
      secretKey()
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await sb.auth.getUser(token);
    
    if (authError || !user) {
      return new Response(JSON.stringify({ ok: false, message: "Invalid or expired token" }), { status: 401, headers: CORS });
    }

    const uid = user.id;
    const { targetType, targetId, enabled } = await req.json();

    if (typeof enabled !== "boolean") {
      return new Response(JSON.stringify({ ok: false, message: "Missing enabled value" }), { status: 400, headers: CORS });
    }

    if (targetType === "CUSTOMER") {
      const { error } = await sb
        .from("users")
        .update({ customer_enabled: enabled })
        .eq("id", uid);
      if (error) throw error;

    } else if (targetType === "BUSINESS") {
      if (!targetId) {
        return new Response(JSON.stringify({ ok: false, message: "Missing targetId" }), { status: 400, headers: CORS });
      }
      
      const { data: biz, error: fetchErr } = await sb
        .from("businesses")
        .select("owner_user_id")
        .eq("id", targetId)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!biz) {
        return new Response(JSON.stringify({ ok: false, message: "Business not found" }), { status: 404, headers: CORS });
      }

      if (biz.owner_user_id !== uid) {
        return new Response(JSON.stringify({ ok: false, message: "Forbidden: You do not own this business" }), { status: 403, headers: CORS });
      }

      const { error } = await sb
        .from("businesses")
        .update({ 
          owner_enabled: enabled,
          disabled_at: enabled ? null : new Date().toISOString()
        })
        .eq("id", targetId);
      if (error) throw error;

    } else if (targetType === "PROVIDER") {
      if (!targetId) {
        return new Response(JSON.stringify({ ok: false, message: "Missing targetId" }), { status: 400, headers: CORS });
      }

      const { data: prov, error: fetchErr } = await sb
        .from("providers")
        .select("user_id")
        .eq("id", targetId)
        .maybeSingle();

      if (fetchErr) throw fetchErr;
      if (!prov) {
        return new Response(JSON.stringify({ ok: false, message: "Provider profile not found" }), { status: 404, headers: CORS });
      }

      if (prov.user_id !== uid) {
        return new Response(JSON.stringify({ ok: false, message: "Forbidden: You do not own this provider profile" }), { status: 403, headers: CORS });
      }

      const { error } = await sb
        .from("providers")
        .update({ 
          owner_enabled: enabled,
          disabled_at: enabled ? null : new Date().toISOString()
        })
        .eq("id", targetId);
      if (error) throw error;

    } else {
      return new Response(JSON.stringify({ ok: false, message: "Invalid targetType" }), { status: 400, headers: CORS });
    }

    return new Response(JSON.stringify({ ok: true }), { headers: CORS });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, message: String(e) }), { status: 500, headers: CORS });
  }
});
