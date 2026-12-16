/**
 * admin-login (SEC-21)
 *
 * Exchanges an admin login ID + password for a Supabase session entirely server-side
 * so admin auth email addresses are never disclosed to the browser, with both per-ID
 * and per-IP rate limiting.
 *
 * Auth mode: verify_jwt = false (pre-login). Never returns email addresses in responses.
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function secretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (keys?.default) return keys.default as string;
  } catch { /* ignore */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

function publishableKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    if (keys?.default) return keys.default as string;
  } catch { /* ignore */ }
  return Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY") || "";
}

const ALLOWED_ORIGINS = new Set([
  "https://stryt.in",
  "https://www.stryt.in",
  "https://stryt-zetax.vercel.app",
  "https://localhost",
  "capacitor://localhost",
  "http://localhost:5173",
  "http://localhost:4173",
]);

function isAllowedOrigin(origin: string): boolean {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  if (/^https:\/\/stryt-[a-z0-9]+-devashish-01s-projects\.vercel\.app$/i.test(origin)) return true;
  if (/^https:\/\/[a-z0-9-]+\.stryt\.in$/i.test(origin)) return true;
  return false;
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const allow = isAllowedOrigin(origin) ? origin : "https://stryt.in";
  const reqHeaders = req.headers.get("Access-Control-Request-Headers");
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": reqHeaders || "authorization, x-client-info, apikey, content-type, baggage, sentry-trace",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
    "Vary": "Origin, Access-Control-Request-Headers",
  };
}

function trustedClientIp(headers: Headers): string {
  const cf = headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((s) => s.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "unknown";
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

serve(async (req: Request) => {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, message: "Method not allowed" }), { status: 405, headers: cors });
  }

  try {
    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const srv = secretKey();
    const anon = publishableKey();
    if (!url || !srv || !anon) {
      return new Response(JSON.stringify({ ok: false, message: "Admin auth service unavailable" }), { status: 500, headers: cors });
    }

    const body = await req.json().catch(() => ({}));
    const loginId = typeof body?.loginId === "string" ? body.loginId.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!loginId || !password) {
      return new Response(JSON.stringify({ ok: false, message: "Invalid admin ID or password." }), { status: 401, headers: cors });
    }

    const ipHash = await sha256Hex(trustedClientIp(req.headers));
    const adminClient = createClient(url, srv, { auth: { persistSession: false, autoRefreshToken: false } });

    const { data: ipLocked, error: lockErr } = await adminClient.rpc("check_admin_ip_locked", { p_ip_hash: ipHash });
    if (lockErr || ipLocked === true) {
      return new Response(
        JSON.stringify({ ok: false, message: "Too many failed sign-in attempts. Please wait 15 minutes." }),
        { status: 429, headers: cors },
      );
    }

    const { data: email, error: resolveErr } = await adminClient.rpc("resolve_admin_email", { p_login_id: loginId });
    if (resolveErr || !email || typeof email !== "string") {
      await adminClient.rpc("record_admin_login_failure", { p_login_id: loginId, p_ip_hash: ipHash });
      return new Response(JSON.stringify({ ok: false, message: "Invalid admin ID or password." }), { status: 401, headers: cors });
    }

    const authClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: signedIn, error: signErr } = await authClient.auth.signInWithPassword({ email, password });
    if (signErr || !signedIn.session) {
      await adminClient.rpc("record_admin_login_failure", { p_login_id: loginId, p_ip_hash: ipHash });
      return new Response(JSON.stringify({ ok: false, message: "Invalid admin ID or password." }), { status: 401, headers: cors });
    }

    await adminClient.rpc("clear_admin_login_failures", { p_login_id: loginId, p_ip_hash: ipHash });
    return new Response(
      JSON.stringify({
        ok: true,
        session: {
          access_token: signedIn.session.access_token,
          refresh_token: signedIn.session.refresh_token,
        },
      }),
      { status: 200, headers: cors },
    );
  } catch {
    return new Response(JSON.stringify({ ok: false, message: "Invalid admin ID or password." }), { status: 401, headers: cors });
  }
});
