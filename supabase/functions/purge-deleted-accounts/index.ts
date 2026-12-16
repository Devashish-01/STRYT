/**
 * purge-deleted-accounts
 *
 * Completes self-serve account deletion after the 30-day grace period.
 *
 * Auth modes (verify_jwt = false — see isServiceCaller() below for why):
 *  1. User session JWT — purges the caller's own account if their PENDING
 *                 CUSTOMER deletion request is past the 30-day grace period.
 *                 Verified directly via sb.auth.getUser(), independent of the
 *                 gateway setting.
 *  2. The project's secret API key — purges every expired PENDING CUSTOMER
 *                 request (the daily cron / scheduled function).
 *
 * Play / App Store User Data policy: deletion must complete without an
 * administrator approving the request. Admins may still force-delete early
 * via admin-delete-profile.
 */

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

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


const GRACE_MS = 30 * 24 * 60 * 60 * 1000;

const ALLOWED_ORIGINS = new Set([
  "https://stryt.in",
  "https://www.stryt.in",
  "https://localhost",
  "http://localhost:5173",
  "http://localhost:4173",
]);

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : "https://stryt.in";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
    Vary: "Origin",
  };
}

/**
 * True when the request is the daily cron calling with the project's secret
 * API key — checked by exact string comparison, never by decoding a JWT
 * claim. `verify_jwt` is false for this function (secret keys aren't JWTs),
 * so nothing upstream has verified anything by the time this runs: trusting a
 * self-decoded `role` claim the way the old JWT-based check did would let
 * anyone who can craft a token body claim service_role and purge every
 * expired account. A secret is either the right secret or it isn't — no
 * decoding involved. Checks `apikey` first (where Supabase's own docs say
 * secret keys belong) and Authorization: Bearer as a fallback, so the caller
 * doesn't have to get the header exactly right.
 */
function isServiceCaller(req: Request): boolean {
  const expected = secretKey();
  if (!expected) return false;
  const apikey = req.headers.get("apikey") ?? "";
  const authHeader = req.headers.get("Authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  return apikey === expected || bearer === expected;
}

async function releaseHeldPaymentsForDeletion(_sb: SupabaseClient, _userId: string): Promise<void> {
  // Legacy escrow payments table was dropped in 20260995; no-op.
}

/** Deletes and fails loudly. Purge steps used to ignore their errors, so a storefront that refused to delete left
 *  the account half-erased: auth identity gone, shop still live. */
// deno-lint-ignore no-explicit-any
async function mustDelete(sb: SupabaseClient, table: string, where: (q: any) => any): Promise<void> {
  const { error } = await where(sb.from(table).delete());
  if (error) throw new Error(`Couldn't remove ${table} for this account: ${error.message}`);
}

async function canPurgeUser(sb: SupabaseClient, userId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const { count: activeAgreements } = await sb
    .from("agreements")
    .select("*", { count: "exact", head: true })
    .or(`requester_user_id.eq.${userId},responder_user_id.eq.${userId}`)
    .not("status", "in", '("COMPLETED","CANCELLED","DISPUTED")');

  if (activeAgreements && activeAgreements > 0) {
    return { ok: false, message: "Cannot delete account: active agreements still exist. Resolve them first." };
  }

  return { ok: true };
}

// >>> verification-docs cleanup — keep byte-identical in purge-deleted-accounts and admin-delete-profile
/**
 * Government ID and business-proof documents live in the private `verification-docs` bucket under
 * `<uploader uid>/<kind>/<file>` (uploadPrivate in src/services/core/uploadService.ts). The data-retention
 * policy promises they are deleted with the account, and with the profile they were submitted for. Both
 * deletion paths used to clean the public `uploads` bucket only, so every KYC document outlived its account.
 *
 * `ownerId` removes everything the user ever uploaded there, including earlier submissions a resubmission
 * orphaned. `paths` removes exactly the files a profile row recorded — used when one profile is deleted but
 * the account (and any other profile it owns, sharing the same folder) stays.
 *
 * Throws instead of returning quietly: a deletion that could not remove an identity document must not be
 * recorded as complete. Callers leave the request pending, so the next run retries.
 */
function isOwnedVerificationDocPath(p: unknown, ownerUserId: string): p is string {
  return (
    typeof p === "string" &&
    ownerUserId.length > 0 &&
    p.length > ownerUserId.length + 1 &&
    !/^https?:\/\//i.test(p) &&
    !p.startsWith("/") &&
    !p.includes("..") &&
    !/\s/.test(p) &&
    p.startsWith(`${ownerUserId}/`)
  );
}

async function removeVerificationDocs(
  sb: ReturnType<typeof createClient>,
  opts: { ownerId?: string; expectedOwnerId?: string; paths?: unknown[] },
): Promise<number> {
  const bucket = sb.storage.from("verification-docs");
  const toRemove: string[] = [];

  const pageSize = 100;
  const folders = opts.ownerId ? [opts.ownerId] : [];
  while (folders.length) {
    const folder = folders.pop()!;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await bucket.list(folder, {
        limit: pageSize, offset, sortBy: { column: "name", order: "asc" },
      });
      if (error) throw new Error(`verification-docs: could not list ${folder}: ${error.message}`);
      const entries = data ?? [];
      for (const entry of entries) {
        const path = `${folder}/${entry.name}`;
        if (entry.id) toRemove.push(path);
        else folders.push(path);
      }
      if (entries.length < pageSize) break;
    }
  }

  for (const p of opts.paths ?? []) {
    // Only storage paths belonging to this listing's owner may be deleted (SEC-13).
    if (
      typeof p === "string" &&
      p.trim() &&
      !/^https?:\/\//i.test(p) &&
      (!opts.expectedOwnerId || isOwnedVerificationDocPath(p, opts.expectedOwnerId)) &&
      !toRemove.includes(p)
    ) {
      toRemove.push(p);
    }
  }

  for (let offset = 0; offset < toRemove.length; offset += pageSize) {
    const paths = toRemove.slice(offset, offset + pageSize);
    const { error } = await bucket.remove(paths);
    if (error) throw new Error(`verification-docs: could not remove ${paths.length} file(s): ${error.message}`);
  }
  return toRemove.length;
}
// <<< verification-docs cleanup

// Collect paths before deleting so offsets stay stable across storage pages.
async function removeUploadTree(sb: SupabaseClient, prefix: string): Promise<void> {
  const bucket = sb.storage.from("uploads");
  const pageSize = 100;
  const paths: string[] = [];
  const pending = [prefix];
  while (pending.length) {
    const folder = pending.pop()!;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await bucket.list(folder, {
        limit: pageSize, offset, sortBy: { column: "name", order: "asc" },
      });
      if (error) throw new Error(`Could not list account uploads: ${error.message}`);
      const entries = data ?? [];
      for (const entry of entries) {
        const path = `${folder}/${entry.name}`;
        if (entry.id) paths.push(path);
        else pending.push(path);
      }
      if (entries.length < pageSize) break;
    }
  }
  for (let offset = 0; offset < paths.length; offset += pageSize) {
    const { error } = await bucket.remove(paths.slice(offset, offset + pageSize));
    if (error) throw new Error(`Could not remove account uploads: ${error.message}`);
  }
}

async function claimPurge(sb: SupabaseClient, requestId: string): Promise<boolean> {
  const { data, error } = await sb.rpc("claim_customer_purge", { p_request_id: requestId });
  if (error) throw error;
  return data === true;
}

async function sweepVerificationOrphans(sb: SupabaseClient): Promise<number> {
  const { data, error } = await sb.rpc("orphan_verification_files", { p_limit: 200 });
  if (error) throw error;
  const paths = (data ?? []).map((row: { name: string }) => row.name);
  if (!paths.length) return 0;
  const { error: removeError } = await sb.storage.from("verification-docs").remove(paths);
  if (removeError) throw removeError;
  return paths.length;
}

const VERIFICATION_DOC_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Deletes raw KYC scans from `verification-docs` 30 days after a manual review
 * decision (APPROVED or REJECTED), leaving verification_status, is_verified,
 * and admin_actions audit logs intact.
 */
async function sweepReviewedVerificationDocs(sb: SupabaseClient, nowMs: number): Promise<number> {
  const cutoff = new Date(nowMs - VERIFICATION_DOC_RETENTION_MS).toISOString();
  let removed = 0;

  // 1. Clean isolated listing_verification_docs once the owning listing was decided > 30 days ago.
  const { data: privRows, error: privErr } = await sb
    .from("listing_verification_docs")
    .select("target_type, target_id, owner_user_id, verification_documents, verification_document_url")
    .or("verification_document_url.not.is.null,verification_documents.neq.{}")
    .limit(100);
  if (privErr) throw privErr;

  for (const priv of (privRows ?? []) as Array<{
    target_type: "BUSINESS" | "PROVIDER";
    target_id: string;
    owner_user_id: string;
    verification_documents?: unknown[] | null;
    verification_document_url?: string | null;
  }>) {
    const table = priv.target_type === "BUSINESS" ? "businesses" : "providers";
    const { data: listing } = await sb
      .from(table)
      .select("verification_status, verification_reviewed_at")
      .eq("id", priv.target_id)
      .maybeSingle();
    if (
      !listing ||
      !["APPROVED", "REJECTED"].includes(String(listing.verification_status ?? "")) ||
      !listing.verification_reviewed_at ||
      String(listing.verification_reviewed_at) >= cutoff
    ) {
      continue;
    }
    const paths = [
      ...(Array.isArray(priv.verification_documents) ? priv.verification_documents : []),
      ...(priv.verification_document_url ? [priv.verification_document_url] : []),
    ];
    removed += await removeVerificationDocs(sb, { expectedOwnerId: priv.owner_user_id, paths });
    const { error: clearPrivErr } = await sb
      .from("listing_verification_docs")
      .delete()
      .eq("target_type", priv.target_type)
      .eq("target_id", priv.target_id);
    if (clearPrivErr) throw clearPrivErr;
  }

  // 2. Also sweep any legacy rows still holding verification_documents directly on businesses/providers.
  for (const [table, ownerCol] of [["businesses", "owner_user_id"], ["providers", "user_id"]] as const) {
    const { data: rows, error } = await sb
      .from(table)
      .select(`id, ${ownerCol}, verification_documents, verification_document_url`)
      .in("verification_status", ["APPROVED", "REJECTED"])
      .lt("verification_reviewed_at", cutoff)
      .or("verification_document_url.not.is.null,verification_documents.neq.{}")
      .limit(100);
    if (error) throw error;

    for (const row of (rows ?? []) as Array<Record<string, unknown> & {
      id: string;
      verification_documents?: unknown[] | null;
      verification_document_url?: string | null;
    }>) {
      const ownerId = String(row[ownerCol] ?? "");
      const paths = [
        ...(Array.isArray(row.verification_documents) ? row.verification_documents : []),
        ...(row.verification_document_url ? [row.verification_document_url] : []),
      ];
      removed += await removeVerificationDocs(sb, { expectedOwnerId: ownerId, paths });
      const { error: clearErr } = await sb
        .from(table)
        .update({ verification_documents: [], verification_document_url: null })
        .eq("id", row.id);
      if (clearErr) throw clearErr;
    }
  }

  return removed;
}

async function anonymizePgResidents(sb: SupabaseClient, targetId: string): Promise<void> {
  const { error } = await sb
    .from("pg_residents")
    .update({
      user_id: null,
      resident_name: "Deleted User",
      resident_phone: "0000000000",
      invite_code: null,
      link_status: "DECLINED",
      notes: null,
    })
    .eq("user_id", targetId);
  if (error && error.code !== "PGRST205" && error.code !== "42P01") {
    throw error;
  }
}

async function purgeCustomerAccount(
  sb: SupabaseClient,
  targetId: string,
  reason: string,
  actorUserId: string | null,
): Promise<void> {
  const { data: ownedBusinesses, error: businessError } = await sb.from("businesses").select("id").eq("owner_user_id", targetId);
  if (businessError) throw businessError;
  for (const biz of ownedBusinesses || []) {
    // Claim passes reference the business with ON DELETE NO ACTION, so they have to go before the storefront —
    // otherwise the delete fails with 23503 and, because the failure used to be ignored, the account's auth identity
    // was deleted while its shop stayed live and discoverable (DEL-2). bulk_deal_campaigns never existed.
    await mustDelete(sb, "bulk_deal_tokens", (q) => q.eq("business_id", biz.id));
    await mustDelete(sb, "bulk_deals", (q) => q.eq("business_id", biz.id));
    await mustDelete(sb, "catalog_items", (q) => q.eq("business_id", biz.id));
    await mustDelete(sb, "offers", (q) => q.eq("business_id", biz.id));
    await mustDelete(sb, "stories", (q) => q.eq("owner_id", biz.id).eq("owner_type", "business"));
    await mustDelete(sb, "businesses", (q) => q.eq("id", biz.id));
  }

  const { data: ownedProviders, error: providerError } = await sb.from("providers").select("id").eq("user_id", targetId);
  if (providerError) throw providerError;
  for (const prov of ownedProviders || []) {
    await mustDelete(sb, "portfolio_items", (q) => q.eq("provider_id", prov.id));
    await mustDelete(sb, "provider_packages", (q) => q.eq("provider_id", prov.id));
    await mustDelete(sb, "stories", (q) => q.eq("owner_id", prov.id).eq("owner_type", "provider"));

    await removeUploadTree(sb, `kyc-docs/${prov.id}`);
    await mustDelete(sb, "providers", (q) => q.eq("id", prov.id));
  }

  await removeUploadTree(sb, targetId);

  // Identity documents, before the account is anonymised: if this throws, the request stays pending and
  // the next run retries, rather than reporting a deletion that left the user's Aadhaar/PAN behind.
  await removeVerificationDocs(sb, { ownerId: targetId });
  await anonymizePgResidents(sb, targetId);

  const { error: profileError } = await sb.from("users").update({
    name: "Deleted User",
    avatar: "",
    phone: "0000000000",
    email: null,
    alias: null,
    area: null,
    city: null,
    lat: null,
    lng: null,
    unit_number: null,
    switch_pin_hash: null,
    business_password_hash: null,
    provider_password_hash: null,
    customer_enabled: false,
    customer_deleted_at: new Date().toISOString(),
  }).eq("id", targetId);
  if (profileError) throw profileError;

  const { error: authDeleteError } = await sb.auth.admin.deleteUser(targetId);
  if (authDeleteError && authDeleteError.code !== "user_not_found") throw authDeleteError;

  const { error: completionError } = await sb
    .from("profile_deletion_requests")
    .update({ status: "COMPLETED", purge_lease_until: null, updated_at: new Date().toISOString() })
    .eq("user_id", targetId)
    .eq("target_type", "CUSTOMER")
    .in("status", ["PENDING", "APPROVED", "REVIEWING"]);

  if (completionError) throw completionError;

  // admin_user_id is NOT NULL — for cron use a stable system actor id. public.admin_actions (20260978): the old
  // private.admin_action_logs is not reachable through PostgREST and service_role has no privileges on it, so every
  // audit write here was silently lost (E2E-042).
  await sb.from("admin_actions").insert({
    admin_user_id: actorUserId || "system:purge-deleted-accounts",
    action: "SELF_SERVE_DELETE_ACCOUNT",
    target_type: "CUSTOMER",
    target_id: targetId,
    details: { reason },
  });
}

serve(async (req) => {
  const CORS = corsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    // Cron/service calls are identified by holding the project's own secret
    // key (checked in isServiceCaller — exact match, no decoding). Everyone
    // else must present a real session token for the self-serve path below,
    // which sb.auth.getUser() verifies for real.
    const isCronCaller = isServiceCaller(req);

    const authHeader = req.headers.get("Authorization");
    if (!isCronCaller && !authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ ok: false, message: "Missing authorization header" }), {
        status: 401,
        headers: CORS,
      });
    }
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : "";

    const sb = createClient(
      Deno.env.get("SUPABASE_URL")!,
      secretKey(),
    );

    if (req.method === "POST") {
      // Body is optional; drain so proxies don't hang.
      await req.json().catch(() => ({}));
    }
    const now = Date.now();

    if (isCronCaller) {
      const cutoff = new Date(now - GRACE_MS).toISOString();
      const { data: expired, error } = await sb
        .from("profile_deletion_requests")
        .select("id, user_id, reason, created_at")
        .eq("target_type", "CUSTOMER")
        .or(`status.eq.PENDING,and(status.eq.REVIEWING,purge_lease_until.lte.${new Date(now).toISOString()})`)
        .lte("created_at", cutoff)
        .order("created_at", { ascending: true });

      if (error) throw error;

      const results: { userId: string; status: string; message?: string }[] = [];
      for (const row of expired || []) {
        try {
          const gate = await canPurgeUser(sb, row.user_id);
          if (!gate.ok) {
            await releaseHeldPaymentsForDeletion(sb, row.user_id);
            const retry = await canPurgeUser(sb, row.user_id);
            if (!retry.ok) {
              results.push({ userId: row.user_id, status: "skipped", message: retry.message });
              continue;
            }
          }
          if (!(await claimPurge(sb, row.id))) continue;
          await purgeCustomerAccount(
            sb,
            row.user_id,
            row.reason || "Auto-purge after 30-day grace period",
            null,
          );
          results.push({ userId: row.user_id, status: "purged" });
        } catch (e) {
          results.push({
            userId: row.user_id,
            status: "error",
            message: e instanceof Error ? e.message : String(e),
          });
        }
      }

      const verificationFilesRemoved = await sweepVerificationOrphans(sb);
      const reviewedVerificationFilesRemoved = await sweepReviewedVerificationDocs(sb, now);
      const ok = results.every((result) => result.status !== "error");
      return new Response(JSON.stringify({
        ok, mode: "cron", purged: results.filter((r) => r.status === "purged").length,
        verificationFilesRemoved, reviewedVerificationFilesRemoved, results,
      }), { status: ok ? 200 : 500, headers: CORS });
    }

    // Authenticated user — self-serve purge of own account after grace.
    const { data: { user }, error: authError } = await sb.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ ok: false, message: "Invalid or expired token" }), {
        status: 401,
        headers: CORS,
      });
    }

    const { data: delReq, error: delErr } = await sb
      .from("profile_deletion_requests")
      .select("id, reason, created_at, status")
      .eq("user_id", user.id)
      .eq("target_type", "CUSTOMER")
      .in("status", ["PENDING", "REVIEWING"])
      .order("created_at", { ascending: true }).limit(1)
      .maybeSingle();

    if (delErr) throw delErr;
    if (!delReq) {
      return new Response(JSON.stringify({ ok: false, message: "No scheduled account deletion found." }), {
        status: 400,
        headers: CORS,
      });
    }

    const eligibleAt = new Date(delReq.created_at).getTime() + GRACE_MS;
    if (now < eligibleAt) {
      return new Response(JSON.stringify({
        ok: false,
        message: "Grace period still active. You can keep your account, or wait until the scheduled purge date.",
        eligibleAt: new Date(eligibleAt).toISOString(),
      }), { status: 400, headers: CORS });
    }

    const gate = await canPurgeUser(sb, user.id);
    if (!gate.ok) {
      await releaseHeldPaymentsForDeletion(sb, user.id);
      const retry = await canPurgeUser(sb, user.id);
      if (!retry.ok) {
        return new Response(JSON.stringify({ ok: false, message: retry.message }), {
          status: 400,
          headers: CORS,
        });
      }
    }

    if (!(await claimPurge(sb, delReq.id))) {
      return new Response(JSON.stringify({ ok: false, message: "Account deletion is already being processed." }), {
        status: 409, headers: CORS,
      });
    }

    await purgeCustomerAccount(
      sb,
      user.id,
      delReq.reason || "Self-serve deletion after grace period",
      user.id,
    );

    return new Response(JSON.stringify({ ok: true, mode: "self", purged: 1 }), { headers: CORS });
  } catch (err) {
    console.error("purge-deleted-accounts error:", err);
    return new Response(JSON.stringify({
      ok: false,
      message: err instanceof Error ? err.message : "Purge failed",
    }), { status: 500, headers: CORS });
  }
});
