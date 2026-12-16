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

// >>> listing upload cleanup
/** Every file under the owner's upload folder that these rows link to, as a public URL or a bare path. */
function linkedUploads(rows: unknown, ownerId: string, out = new Set<string>()): Set<string> {
  if (typeof rows === "string") {
    const url = rows.split("/storage/v1/object/public/uploads/")[1];
    let path = url === undefined ? rows : url.split(/[?#]/)[0];
    try {
      path = decodeURIComponent(path);
    } catch { /* not URL-encoded: keep as stored */ }
    if (path.startsWith(`${ownerId}/`)) out.add(path);
  } else if (rows && typeof rows === "object") {
    for (const value of Object.values(rows)) linkedUploads(value, ownerId, out);
  }
  return out;
}

/**
 * Removes the public photos of one deleted listing. The upload folders (`<owner>/business-photo`, `<owner>/catalog`, …)
 * are shared by every listing the person owns, so while another listing exists only the files the deleted one links to,
 * and no other listing links to, are removed. `keptRows` is null when there is no other listing.
 */
async function removeListingUploads(
  sb: ReturnType<typeof createClient>,
  ownerId: string,
  kinds: string[],
  removedRows: unknown,
  keptRows: unknown[] | null,
): Promise<void> {
  const bucket = sb.storage.from("uploads");
  let paths: string[] = [];
  if (keptRows === null) {
    for (const kind of kinds) {
      const { data, error } = await bucket.list(`${ownerId}/${kind}`, { limit: 1000 });
      if (error) throw new Error(`uploads: could not list ${ownerId}/${kind}: ${error.message}`);
      paths.push(...(data ?? []).map((file: { name: string }) => `${ownerId}/${kind}/${file.name}`));
    }
  } else {
    const kept = linkedUploads(keptRows, ownerId);
    paths = [...linkedUploads(removedRows, ownerId)].filter((p) => !kept.has(p));
  }
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await bucket.remove(paths.slice(i, i + 100));
    if (error) throw new Error(`uploads: could not remove files: ${error.message}`);
  }
}
// <<< listing upload cleanup

/** The result of a database call, or a thrown error: a failed read or delete must never look like success. */
async function must<T>(query: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

/** A listing with everything it shows. */
async function listingRows(sb: ReturnType<typeof createClient>, kind: "business" | "provider", id: string): Promise<unknown[]> {
  const column = kind === "business" ? "business_id" : "provider_id";
  return await Promise.all([
    must(sb.from(kind === "business" ? "businesses" : "providers").select("*").eq("id", id)),
    must(sb.from("catalog_items").select("*").eq(column, id)),
    must(sb.from(kind === "business" ? "business_portfolio_items" : "portfolio_items").select("*").eq(column, id)),
    must(sb.from("stories").select("*").eq("owner_id", id).eq("owner_type", kind)),
  ]);
}

/** Every other listing of this owner with what it shows, or null when there is none. */
async function otherListings(sb: ReturnType<typeof createClient>, ownerId: string, id: string): Promise<unknown[] | null> {
  const businesses = await must(sb.from("businesses").select("id").eq("owner_user_id", ownerId).neq("id", id));
  const providers = await must(sb.from("providers").select("id").eq("user_id", ownerId).neq("id", id));
  const others = [
    ...((businesses ?? []) as { id: string }[]).map((b) => listingRows(sb, "business", b.id)),
    ...((providers ?? []) as { id: string }[]).map((p) => listingRows(sb, "provider", p.id)),
  ];
  return others.length ? await Promise.all(others) : null;
}

async function anonymizePgResidents(sb: ReturnType<typeof createClient>, targetId: string): Promise<void> {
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
    const { data: { user: adminUser }, error: authError } = await sb.auth.getUser(token);

    if (authError || !adminUser) {
      return new Response(JSON.stringify({ ok: false, message: "Invalid or expired token" }), { status: 401, headers: CORS });
    }

    // Verify admin roles in public.users
    const { data: dbAdmin, error: adminFetchErr } = await sb
      .from("users")
      .select("roles")
      .eq("id", adminUser.id)
      .maybeSingle();

    if (adminFetchErr || !dbAdmin) {
      return new Response(JSON.stringify({ ok: false, message: "Unauthorized: Admin profile not found" }), { status: 403, headers: CORS });
    }

    const roles = dbAdmin.roles || [];
    const isAdmin = roles.includes("admin") || roles.includes("super_admin");
    const isSuperAdmin = roles.includes("super_admin");

    if (!isAdmin) {
      return new Response(JSON.stringify({ ok: false, message: "Forbidden: Admin privileges required" }), { status: 403, headers: CORS });
    }

    const { targetType, targetId, reason, confirmation } = await req.json();

    if (!targetType || !targetId || !reason || !confirmation) {
      return new Response(JSON.stringify({ ok: false, message: "Missing required parameters (targetType, targetId, reason, confirmation)" }), { status: 400, headers: CORS });
    }

    // Deletion targets: CUSTOMER (meaning entire user account), BUSINESS, PROVIDER
    if (targetType === "CUSTOMER") {
      if (!isSuperAdmin) {
        return new Response(JSON.stringify({ ok: false, message: "Forbidden: Only SUPER_ADMIN can delete complete user accounts" }), { status: 403, headers: CORS });
      }

      // Fetch user profile and confirm existence
      const { data: targetUser } = await sb.from("users").select("name").eq("id", targetId).maybeSingle();
      if (!targetUser) {
        return new Response(JSON.stringify({ ok: false, message: "User not found" }), { status: 404, headers: CORS });
      }

      // Validate confirmation matches
      const expectedConf = `DELETE ${targetUser.name}`;
      if (confirmation !== expectedConf) {
        return new Response(JSON.stringify({ ok: false, message: `Invalid confirmation text. Must match exactly: "${expectedConf}"` }), { status: 400, headers: CORS });
      }

      // Verify active agreements & disputes for the user
      const { count: activeAgreements } = await sb.from("agreements")
        .select("*", { count: "exact", head: true })
        .or(`requester_user_id.eq.${targetId},responder_user_id.eq.${targetId}`)
        .not("status", "in", '("COMPLETED","CANCELLED","DISPUTED")');

      if (activeAgreements && activeAgreements > 0) {
        return new Response(JSON.stringify({ ok: false, message: "Cannot delete user: active agreements exist" }), { status: 400, headers: CORS });
      }

      // 1. Delete associated business profiles owned by this user
      const { data: ownedBusinesses } = await sb.from("businesses").select("id").eq("owner_user_id", targetId);
      for (const biz of ownedBusinesses || []) {
        const { data: bulkDeals } = await sb.from("bulk_deals").select("id").eq("business_id", biz.id);
        for (const deal of bulkDeals || []) {
          await sb.from("bulk_deal_tokens").delete().eq("deal_id", deal.id);
          await sb.from("bulk_deal_pledges").delete().eq("deal_id", deal.id);
          await sb.from("bulk_deals").delete().eq("id", deal.id);
        }
        await sb.from("catalog_items").delete().eq("business_id", biz.id);
        await sb.from("offers").delete().eq("business_id", biz.id);
        await sb.from("stories").delete().eq("owner_id", biz.id).eq("owner_type", "business");
        await must(sb.from("businesses").delete().eq("id", biz.id));
      }

      // 2. Delete associated provider profiles owned by this user
      const { data: ownedProviders } = await sb.from("providers").select("id").eq("user_id", targetId);
      for (const prov of ownedProviders || []) {
        await sb.from("portfolio_items").delete().eq("provider_id", prov.id);
        await sb.from("provider_packages").delete().eq("provider_id", prov.id);
        await sb.from("stories").delete().eq("owner_id", prov.id).eq("owner_type", "provider");
        
        // Remove provider KYC docs
        const { data: kycFiles } = await sb.storage.from("uploads").list(`kyc-docs/${prov.id}`);
        if (kycFiles && kycFiles.length > 0) {
          await sb.storage.from("uploads").remove(kycFiles.map(f => `kyc-docs/${prov.id}/${f.name}`));
        }
        await must(sb.from("providers").delete().eq("id", prov.id));
      }

      // 3. Delete user files from Storage
      const kinds = ["avatar", "story", "request-photo", "business-photo", "kyc-business", "catalog", "kyc-provider", "provider-photo", "portfolio"];
      // Up to 1,000 files a folder (the default page is 100).
      await removeListingUploads(sb, targetId, kinds, [], null);
      // Identity documents, which live in the private bucket and were never removed here.
      await removeVerificationDocs(sb, { ownerId: targetId });
      await anonymizePgResidents(sb, targetId);

      // 4. Anonymize user record
      await sb.from("users").update({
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

      // 5. Update deletion requests status
      await sb.from("profile_deletion_requests").update({ status: "COMPLETED" }).eq("user_id", targetId).eq("target_type", "CUSTOMER");

      // 6. Delete from Supabase Auth
      const { error: authDeleteErr } = await sb.auth.admin.deleteUser(targetId);
      if (authDeleteErr) {
        console.warn("Could not delete auth identity (might be external provider or missing record):", authDeleteErr.message);
      }

      // 7. Write Audit Log
      // public.admin_actions (20260978) — the old private.admin_action_logs is not reachable through PostgREST and
      // service_role has no privileges on it, so every audit write here was silently lost (E2E-042).
      await sb.from("admin_actions").insert({
        admin_user_id: adminUser.id,
        action: "DELETE_ACCOUNT",
        target_type: "CUSTOMER",
        target_id: targetId,
        details: { reason },
      });

    } else if (targetType === "BUSINESS") {
      const { data: biz } = await sb.from("businesses").select("name, owner_user_id").eq("id", targetId).maybeSingle();
      if (!biz) {
        return new Response(JSON.stringify({ ok: false, message: "Business not found" }), { status: 404, headers: CORS });
      }

      const expectedConf = `DELETE ${biz.name}`;
      if (confirmation !== expectedConf) {
        return new Response(JSON.stringify({ ok: false, message: `Invalid confirmation text. Must match exactly: "${expectedConf}"` }), { status: 400, headers: CORS });
      }

      const ownerId = biz.owner_user_id;

      // Check active agreements & disputes
      const { count: activeAgreements } = await sb.from("agreements")
        .select("*", { count: "exact", head: true })
        .or(`requester_user_id.eq.${ownerId},responder_user_id.eq.${ownerId}`)
        .not("status", "in", '("COMPLETED","CANCELLED","DISPUTED")');

      if (activeAgreements && activeAgreements > 0) {
        return new Response(JSON.stringify({ ok: false, message: "Cannot delete business: active agreements exist" }), { status: 400, headers: CORS });
      }

      // Identity documents submitted for this business. Removed by owned recorded path only (SEC-13).
      const [{ data: bizDocs }, { data: privBizDocs }] = await Promise.all([
        sb.from("businesses").select("verification_documents, verification_document_url").eq("id", targetId).maybeSingle(),
        sb.from("listing_verification_docs").select("verification_documents, verification_document_url")
          .eq("target_type", "BUSINESS").eq("target_id", targetId).maybeSingle(),
      ]);
      await removeVerificationDocs(sb, {
        expectedOwnerId: ownerId,
        paths: [
          ...((privBizDocs?.verification_documents as unknown[] | null) ?? []),
          privBizDocs?.verification_document_url,
          ...((bizDocs?.verification_documents as unknown[] | null) ?? []),
          bizDocs?.verification_document_url,
        ],
      });

      // Delete storage files
      await removeListingUploads(sb, ownerId, ["business-photo", "kyc-business", "catalog"],
        await listingRows(sb, "business", targetId), await otherListings(sb, ownerId, targetId));

      // Purge catalog/offers/stories/bulk deals
      const { data: bulkDeals } = await sb.from("bulk_deals").select("id").eq("business_id", targetId);
      for (const deal of bulkDeals || []) {
        await sb.from("bulk_deal_tokens").delete().eq("deal_id", deal.id);
        await sb.from("bulk_deal_pledges").delete().eq("deal_id", deal.id);
        await sb.from("bulk_deals").delete().eq("id", deal.id);
      }
      await sb.from("catalog_items").delete().eq("business_id", targetId);
      await sb.from("offers").delete().eq("business_id", targetId);
      await sb.from("stories").delete().eq("owner_id", targetId).eq("owner_type", "business");

      // Try deletion or soft-delete fallback
      const { error: delError } = await sb.from("businesses").delete().eq("id", targetId);
      if (delError) {
        await must(sb.from("businesses").update({
          owner_enabled: false,
          deleted_at: new Date().toISOString(),
          status: "SUSPENDED",
          name: "Deleted Business",
          description: "This business was deleted",
          cover_image: null,
          gallery: [],
          phone: "0000000000",
        }).eq("id", targetId));
      }

      await sb.from("profile_deletion_requests").update({ status: "COMPLETED" }).eq("target_id", targetId);

      // public.admin_actions (20260978) — the old private.admin_action_logs is not reachable through PostgREST and
      // service_role has no privileges on it, so every audit write here was silently lost (E2E-042).
      await sb.from("admin_actions").insert({
        admin_user_id: adminUser.id,
        action: "DELETE_PROFILE",
        target_type: "BUSINESS",
        target_id: targetId,
        details: { reason },
      });

    } else if (targetType === "PROVIDER") {
      const { data: prov } = await sb.from("providers").select("display_name, user_id").eq("id", targetId).maybeSingle();
      if (!prov) {
        return new Response(JSON.stringify({ ok: false, message: "Provider not found" }), { status: 404, headers: CORS });
      }

      const expectedConf = `DELETE ${prov.display_name}`;
      if (confirmation !== expectedConf) {
        return new Response(JSON.stringify({ ok: false, message: `Invalid confirmation text. Must match exactly: "${expectedConf}"` }), { status: 400, headers: CORS });
      }

      const ownerId = prov.user_id;

      // Check active agreements & disputes
      const { count: activeAgreements } = await sb.from("agreements")
        .select("*", { count: "exact", head: true })
        .or(`requester_user_id.eq.${ownerId},responder_user_id.eq.${ownerId}`)
        .not("status", "in", '("COMPLETED","CANCELLED","DISPUTED")');

      if (activeAgreements && activeAgreements > 0) {
        return new Response(JSON.stringify({ ok: false, message: "Cannot delete provider: active agreements exist" }), { status: 400, headers: CORS });
      }

      // Identity documents submitted for this provider — by owned recorded path only (SEC-13).
      const [{ data: provDocs }, { data: privProvDocs }] = await Promise.all([
        sb.from("providers").select("verification_documents, verification_document_url").eq("id", targetId).maybeSingle(),
        sb.from("listing_verification_docs").select("verification_documents, verification_document_url")
          .eq("target_type", "PROVIDER").eq("target_id", targetId).maybeSingle(),
      ]);
      await removeVerificationDocs(sb, {
        expectedOwnerId: ownerId,
        paths: [
          ...((privProvDocs?.verification_documents as unknown[] | null) ?? []),
          privProvDocs?.verification_document_url,
          ...((provDocs?.verification_documents as unknown[] | null) ?? []),
          provDocs?.verification_document_url,
        ],
      });

      // Delete storage files
      await removeListingUploads(sb, ownerId, ["kyc-provider", "provider-photo", "portfolio"],
        await listingRows(sb, "provider", targetId), await otherListings(sb, ownerId, targetId));
      const { data: kycFiles } = await sb.storage.from("uploads").list(`kyc-docs/${targetId}`);
      if (kycFiles && kycFiles.length > 0) {
        await sb.storage.from("uploads").remove(kycFiles.map(f => `kyc-docs/${targetId}/${f.name}`));
      }

      // Purge portfolio/packages/stories
      await sb.from("portfolio_items").delete().eq("provider_id", targetId);
      await sb.from("provider_packages").delete().eq("provider_id", targetId);
      await sb.from("stories").delete().eq("owner_id", targetId).eq("owner_type", "provider");

      // Try deletion or soft-delete fallback
      const { error: delError } = await sb.from("providers").delete().eq("id", targetId);
      if (delError) {
        await must(sb.from("providers").update({
          owner_enabled: false,
          deleted_at: new Date().toISOString(),
          status: "SUSPENDED",
          display_name: "Deleted Provider",
          avatar: "",
          phone: "0000000000",
        }).eq("id", targetId));
      }

      await sb.from("profile_deletion_requests").update({ status: "COMPLETED" }).eq("target_id", targetId);

      // public.admin_actions (20260978) — the old private.admin_action_logs is not reachable through PostgREST and
      // service_role has no privileges on it, so every audit write here was silently lost (E2E-042).
      await sb.from("admin_actions").insert({
        admin_user_id: adminUser.id,
        action: "DELETE_PROFILE",
        target_type: "PROVIDER",
        target_id: targetId,
        details: { reason },
      });

    } else {
      return new Response(JSON.stringify({ ok: false, message: "Invalid targetType" }), { status: 400, headers: CORS });
    }

    return new Response(JSON.stringify({ ok: true }), { headers: CORS });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, message: String(e) }), { status: 500, headers: CORS });
  }
});
