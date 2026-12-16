import { getSupabase, currentUserId } from "@/lib/supabaseClient";
import { getPlanTools } from "@/services/core/sellerPlanService";
import type { TablesInsert, TablesUpdate } from "@/lib/dbTypes";
import { throwIfError, toApiError } from "@/lib/supabasePage";
import { toCamel, toSnake } from "@/lib/caseMap";
import type { Business, CatalogItem, PortfolioItem, Review, QueueInfo, LoyaltyCard, MyQueueEntry, PaymentMethod, QueueOwnerToken, QueueHistoryToken, QueueTokenStatus, PaymentStatus } from "@/types";
import { haversineKm } from "@/lib/geocode";
import { parsePartySize, weightedWaitMin } from "@/lib/queueMath";
import { aliasName } from "@/lib/publicName";
import { config } from "@/config";
import { PLACEHOLDER_BUSINESS_COVER } from "@/lib/placeholders";
import { uploadService } from "@/services/core/uploadService";
import { leadText } from "@/lib/leadText";
import { notificationService } from "@/services/engagement/notificationService";
import { getRelatableBusinessCover, getRelatableBusinessGallery, enrichCatalogItems, enrichBusinessPortfolio } from "@/lib/curatedImages";
import { isExcludedMarketplaceEntry, MARKETPLACE_UNAVAILABLE, RESTRICTED_ANDROID_MARKETPLACE } from "@/lib/marketplaceScope";
import { requireMarketplaceEntry, visibleMarketplaceEntries } from "./catalogService";
import { notifyEngagementChanged } from "@/lib/optInSurfaces";
import { contactGuardMessage, requireContactNumber, storedContactNumber } from "@/lib/phone";
import { BUSINESS_PUBLIC_COLUMNS, hydrateOwnedBusinessesPrivacy } from "./listingPrivacy";
import { clearListingUpi } from "@/services/engagement/upiDestination";

function isMissingSubmissionColumn(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return /client_submission_id/i.test(error.message ?? "")
    && (error.code === "PGRST204" || error.code === "42703" || /schema cache|column/i.test(error.message ?? ""));
}

async function findBySubmission(uid: string, submissionId: string): Promise<Business | undefined> {
  const sb = getSupabase();
  const { data } = await (sb
    .from("businesses")
    .select(BUSINESS_PUBLIC_COLUMNS)
    .eq("owner_user_id", uid) as any)
    .eq("client_submission_id", submissionId)
    .neq("status", "DELETED")
    .maybeSingle();
  if (!data) return undefined;
  const [hydrated] = await hydrateOwnedBusinessesPrivacy([toCamel<Business>(data)]);
  return hydrated;
}

// A Postgrest UPDATE that's blocked by RLS (no row satisfies the policy) returns
// success with zero rows affected, not an error — so throwIfError alone can't
// tell a real write from a silently no-op'd one. Queue actions (join/leave/call/
// serve/pay) all go through plain client updates like this, so this checks the
// affected-row count explicitly and raises a real, user-visible error instead of
// a false "success" toast over a database that didn't actually change.
async function updateQueueToken(tokenId: string, patch: Record<string, unknown>): Promise<void> {
  const sb = getSupabase();
  const { data, error } = await sb.from("queue_tokens").update(patch as TablesUpdate<"queue_tokens">).eq("id", tokenId).select("id");
  // The queue-token state machine lives in enforce_queue_token_customer_update (20261013): a refused move means the
  // token already moved on (served, left, expired, payment confirmed) — say that, not the raw code.
  if (error && /QUEUE_STATUS_NOT_YOURS_TO_SET|PAYMENT_STATUS_NOT_YOURS_TO_SET/.test(error.message ?? "")) {
    throw new Error("This visit has already moved on. Refresh to see where it stands.");
  }
  throwIfError(error);
  if (!data || data.length === 0) {
    throw new Error("Couldn't update — you may not have permission, or it was already changed.");
  }
}

const WRITE_DENIED_MSG = "Couldn't save — you may not have permission to change this.";

function assertRowsUpdated(data: { id?: string }[] | null | undefined): void {
  if (!data || data.length === 0) throw new Error(WRITE_DENIED_MSG);
}

function assertRowUpdated<T>(data: T | null | undefined): T {
  if (!data) throw new Error(WRITE_DENIED_MSG);
  return data;
}

type QueueOwnerState = {
  isOpen: boolean;
  avgServiceMin: number;
  waiting: Array<QueueOwnerToken>;
  called: Array<QueueOwnerToken>;
  served: Array<QueueOwnerToken>;
  /** Whether this business has EVER touched queue settings — a `queue_settings`
   *  row only gets created the first time setQueueSettings() runs, so this is a
   *  stable per-business "has used queues" signal, not a per-package guess and
   *  not tied to whether the queue happens to be open/empty right now. Drives
   *  whether ManageNav shows a Queue tab at all (see businessPackages plan). */
  hasEverUsedQueue: boolean;
};

// queueOwnerState(businessId) is fetched independently — no sharing — by
// ManageNav's badge count, ManageDashboard, BusinessHub, BusinessPayments, and
// QueueManager, all of which can be mounted on the same screen at once (the
// nav renders alongside every one of them). This coalesces concurrent callers
// for the same business onto one in-flight request — same pattern as
// appointmentService.listForCustomer: NOT a time-based cache, the map entry is
// deleted the instant the promise settles, so a realtime-triggered refetch
// arriving later always starts a genuinely fresh request.
const inFlightQueueOwnerState = new Map<string, Promise<QueueOwnerState>>();

// get(id) is independently re-fetched by ~19 manage-console screens for the
// SAME business (Dashboard, Catalog, Portfolio, Hours, Settings, Payments,
// Appointments, ...) plus the public BusinessDetail page — same coalescing
// pattern as queueOwnerState above. Keyed on lat/lng too since those change the
// returned distanceKm; almost every manage-console call passes neither, so
// those all share one key and one in-flight request.
const inFlightBusinessGet = new Map<string, Promise<Business | undefined>>();

/** Drop coalesced in-flight GETs after a mutation so refetch can't reuse pre-write data. */
export function bustBusinessGetCache(id?: string) {
  if (id === undefined) {
    inFlightBusinessGet.clear();
    return;
  }
  for (const key of [...inFlightBusinessGet.keys()]) {
    if (key.startsWith(`${id}:`)) inFlightBusinessGet.delete(key);
  }
}

/** `created_at` is nullable in most tables, and this has always been handed those nulls: `new Date(null)`
 *  is the epoch, so a row without a timestamp reads as 1970. That is preserved here, not introduced —
 *  see P12-002 for the question of what it should show instead. */
function relDate(iso: string | null): string {
  const d = Math.floor((Date.now() - new Date(iso ?? 0).getTime()) / 86400000);
  if (d === 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 7) return `${d} days ago`;
  if (d < 30) return `${Math.floor(d / 7)} week${Math.floor(d / 7) > 1 ? "s" : ""} ago`;
  return `${Math.floor(d / 30)} month${Math.floor(d / 30) > 1 ? "s" : ""} ago`;
}

// Human label for a lead row, given its kind and optional note.
function sevenDaysAgoIso(): string {
  return new Date(Date.now() - 7 * 86400 * 1000).toISOString();
}

// Bucket a list of ISO timestamps into a 7-element series (oldest → newest day).
function dailyBuckets(isoDates: (string | null)[]): number[] {
  const buckets = [0, 0, 0, 0, 0, 0, 0];
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  for (const iso of isoDates) {
    const dayIdx = 6 - Math.floor((startOfToday.getTime() - new Date(iso ?? 0).getTime()) / 86400000);
    if (dayIdx >= 0 && dayIdx <= 6) buckets[dayIdx]++;
  }
  return buckets;
}

// Columns that exist on the businesses table — anything else (catalog, offers,
// distanceKm, etc.) is stripped before insert/update so the write never fails
// on an unknown column.
const BUSINESS_COLUMNS = new Set([
  "ownerUserId", "name", "slug", "categoryId", "categoryName", "subCategory", "description",
  "addressLine1", "city", "pincode", "lat", "lng", "broadcastRadius", "phone", "whatsapp", "hours", "specialHours", "isOpenNow",
  "isAvailableNow", "availableUntil",
  "openingDate", "isNew", "status", "coverImage", "gallery", "ratingAvg", "ratingCount",
  "viewCount", "isFeatured", "isVerified", "tags", "priceForTwo", "deliveryTime", "offerText",
  "verificationStatus", "verificationDocumentUrl", "upiId", "upiQrPath", "paymentTiming", "depositPercent",
  "email", "showPhonePublicly", "showEmailPublicly", "locationPublic", "deliveryEnabled",
  "deliveryRadiusKm", "deliveryFee", "freeDeliveryAbove", "minOrderAmount", "deliveryPrepMin", "deliveryProofAllowed",
  "defaultSlotCapacity", "maxConcurrentBookings", "packageKey", "bookingsEnabled", "packageMismatchDismissedCategory",
  "enabledFeatures", "featuresConfigured", "operatingModel", "fulfillmentCapabilities", "stayProfile",
]);

function pickColumns<T extends Record<string, unknown>>(obj: T, allowed: Set<string>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (allowed.has(k) && v !== undefined) out[k] = v;
  }
  return out;
}

export interface BusinessAnalytics {
  views: number;
  calls: number;
  directions: number;
  catalogViews: number;
  reviews: number;
  questions: number;
  viewsSeries: number[];
  leadsSeries: number[];
}

export const businessService = {
  async mine(): Promise<Business[]> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return [];
    // Soft-deleted businesses are excluded here too — see delete_business
    // (20260877). This is the list every switcher and "my business" surface
    // reads, so it's where a deleted shop has to disappear from.
    // Cast: 'DELETED' (entity_status, added in 20260877) isn't in the generated
    // schema types yet.
    const { data, error } = await sb.from("businesses").select(BUSINESS_PUBLIC_COLUMNS).eq("owner_user_id", uid).neq("status", "DELETED" as any);
    throwIfError(error);
    const list = await visibleMarketplaceEntries(toCamel<Business[]>(data ?? []));
    return hydrateOwnedBusinessesPrivacy(list);
  },

  /**
   * Soft-delete a business (owner only). Nothing is destroyed: the row moves to
   * status DELETED so it drops out of every `status='ACTIVE'` discovery filter,
   * existing appointments keep resolving, and team grants are revoked. Refuses
   * while upcoming bookings exist — see the migration for why.
   */
  async delete(businessId: string): Promise<void> {
    const sb = getSupabase();
    const { error } = await sb.rpc("delete_business", { p_business_id: businessId });
    if (error) throw new Error(error.message || "Couldn't delete this business.");
  },

  async get(id: string, lat?: number, lng?: number): Promise<Business | undefined> {
    const key = `${id}:${lat ?? ""}:${lng ?? ""}`;
    const inFlight = inFlightBusinessGet.get(key);
    if (inFlight) return inFlight;
    const promise = businessService._getUncoalesced(id, lat, lng).finally(() => {
      if (inFlightBusinessGet.get(key) === promise) inFlightBusinessGet.delete(key);
    });
    inFlightBusinessGet.set(key, promise);
    return promise;
  },

  /** Several businesses in one query — the saved/followed lists used to fire one request per row (LIST-3).
   *  Cards only, so no catalog or portfolio join. Missing ids are simply absent from the result. */
  async byIds(ids: string[]): Promise<Business[]> {
    if (ids.length === 0) return [];
    const sb = getSupabase();
    const { data, error } = await sb.from("businesses").select(BUSINESS_PUBLIC_COLUMNS).in("id", ids);
    throwIfError(error);
    return (await visibleMarketplaceEntries(toCamel<Business[]>(data ?? []))).map((b) => {
      b.coverImage = getRelatableBusinessCover(b);
      b.gallery = getRelatableBusinessGallery(b);
      return b;
    });
  },

  async _getUncoalesced(id: string, lat?: number, lng?: number): Promise<Business | undefined> {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("businesses")
      .select(`${BUSINESS_PUBLIC_COLUMNS}, catalog:catalog_items(*), portfolio:business_portfolio_items(*)`)
      .eq("id", id)
      .maybeSingle();
    throwIfError(error);
    if (!data) return undefined;
    const rawBiz = toCamel<Business>(data);
    if (!(await visibleMarketplaceEntries([rawBiz])).length) return undefined;
    const [b] = await hydrateOwnedBusinessesPrivacy([rawBiz]);
    b.planTools = await getPlanTools("business", id);
    b.coverImage = getRelatableBusinessCover(b);
    b.gallery = getRelatableBusinessGallery(b);
    b.catalog = enrichCatalogItems(b.id, b.catalog ?? [], b.name, b.categoryName);
    b.portfolio = enrichBusinessPortfolio(b.id, b.portfolio ?? [], b.name, b.categoryName);
    b.distanceKm = (lat && lng && b.lat && b.lng) ? haversineKm(lat, lng, b.lat, b.lng) : 0;
    return b;
  },

  async reviews(id: string): Promise<Review[]> {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("ratings")
      .select("id, rating, comment, created_at, is_verified_booking, owner_reply, hidden_at, rater:users!rater_user_id(name, alias, avatar, show_name_publicly)")
      .eq("ratee_type", "BUSINESS")
      .eq("ratee_id", id)
      .order("created_at", { ascending: false })
      .limit(30);
    throwIfError(error);
    return (data ?? []).map((r) => ({
      id: r.id,
      raterName: aliasName({ alias: r.rater?.alias, name: r.rater?.name, showNamePublicly: r.rater?.show_name_publicly }, "Anonymous"),
      raterAvatar: r.rater?.avatar ?? "",
      rating: r.rating,
      comment: r.comment ?? "",
      date: relDate(r.created_at),
      isVerifiedBooking: !!r.is_verified_booking,
      ownerReply: r.owner_reply ?? undefined,
      hiddenAt: r.hidden_at ?? null,
    }));
  },

  async replyToReview(ratingId: string, reply: string): Promise<void> {
    const sb = getSupabase();
    const { error } = await sb.rpc("reply_to_rating", { p_rating_id: ratingId, p_reply: reply });
    throwIfError(error);
  },

  async queue(id: string): Promise<QueueInfo | undefined> {
    const sb = getSupabase();
    // Opportunistic cleanup: sweep abandoned/stale queues before reading, so a
    // shop whose owner walked away shows as closed rather than a frozen line.
    // Only signed-in users can execute close_stale_queue_tokens (anon lacks execute grant).
    const uid = await currentUserId();
    if (uid) {
      void sb.rpc("close_stale_queue_tokens");
    }
    const { data: settings } = await sb
      .from("queue_settings")
      .select("is_open, avg_service_min")
      .eq("business_id", id)
      .maybeSingle();
    if (!settings?.is_open) return undefined;
    // Party sizes (not just a count) so the pre-join estimate uses the same
    // weighted formula as My Queues — a line with big parties reads longer.
    // queue_waiting_line returns positions and party sizes only: this page is
    // public (guests too), so it must never read other customers' tokens.
    const { data: waitingRows } = await sb.rpc("queue_waiting_line", { p_business_ids: [id] });
    const rows = waitingRows ?? [];
    const avg = settings.avg_service_min ?? 8;
    return {
      businessId: id,
      isOpen: true,
      peopleAhead: rows.length,
      estWaitMin: weightedWaitMin(rows.map((r) => parsePartySize(r.party_size)), avg),
    };
  },

  // Owner: get queue settings + token lists for QueueManager. Returns the
  // WAITING line, the currently-CALLED tokens (whoever the owner is serving
  // right now), and recently-SERVED tokens (bounded to the last 24h) so a
  // payment claimed after service has somewhere to be verified — the console
  // otherwise never fetches SERVED rows at all.
  async queueOwnerState(businessId: string): Promise<QueueOwnerState> {
    const inFlight = inFlightQueueOwnerState.get(businessId);
    if (inFlight) return inFlight;

    const promise = (async (): Promise<QueueOwnerState> => {
      const sb = getSupabase();
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const [settingsRes, tokensRes, servedRes] = await Promise.all([
        sb.from("queue_settings").select("is_open, avg_service_min").eq("business_id", businessId).maybeSingle(),
        sb.from("queue_tokens")
          .select("id, customer_name, customer_user_id, party_size, status, created_at, arrived_at, payment_status, payment_method, payment_amount, payment_reference, day_no")
          .eq("business_id", businessId)
          .in("status", ["WAITING", "CALLED"])
          .order("created_at", { ascending: true }),
        sb.from("queue_tokens")
          .select("id, customer_name, customer_user_id, party_size, status, created_at, arrived_at, payment_status, payment_method, payment_amount, payment_reference, day_no, customer:users!customer_user_id(alias, show_name_publicly)")
          .eq("business_id", businessId)
          .eq("status", "SERVED")
          .gte("created_at", since)
          .order("created_at", { ascending: false }),
      ]);
      const rows = (tokensRes.data ?? []);
      const map = (t: any): QueueOwnerToken => ({
        id: t.id,
        name: t.customer_name,
        partySize: t.party_size,
        joinedAtISO: t.created_at,
        arrivedAt: t.arrived_at ?? null,
        customerUserId: t.customer_user_id ?? null,
        dayNo: typeof t.day_no === "number" ? t.day_no : undefined,
        paymentStatus: (t.payment_status ?? "UNPAID") as PaymentStatus,
        paymentMethod: (t.payment_method ?? null) as PaymentMethod | null,
        paymentAmount: t.payment_amount ?? null,
        paymentReference: t.payment_reference ?? null,
      });
      return {
        isOpen: settingsRes.data?.is_open ?? false,
        avgServiceMin: settingsRes.data?.avg_service_min ?? 8,
        waiting: rows.filter((t) => t.status === "WAITING").map(map),
        called: rows.filter((t) => t.status === "CALLED").map(map),
        // Once served, the visit is complete — the owner reverts to the customer's
        // public alias rather than keeping their real name on the history card.
        served: (servedRes.data ?? []).map((t) => ({
          ...map(t),
          name: aliasName({ alias: t.customer?.alias, name: t.customer_name, showNamePublicly: t.customer?.show_name_publicly }, "Customer"),
        })),
        // A row exists only once this business has saved queue settings at
        // least once — distinct from `isOpen`, which a business can toggle
        // back off without ever losing "has used queues" status.
        hasEverUsedQueue: settingsRes.data !== null,
      };
    })();

    inFlightQueueOwnerState.set(businessId, promise);
    try {
      return await promise;
    } finally {
      inFlightQueueOwnerState.delete(businessId);
    }
  },

  // Owner: full queue history — the past tokens (SERVED/LEFT/EXPIRED) for this
  // business, newest first. queueOwnerState only surfaces SERVED rows from the
  // last 24h (just enough to verify a late payment); this is the unbounded
  // "everyone who's been through the line" view for the History tab.
  async queueHistory(businessId: string): Promise<QueueHistoryToken[]> {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("queue_tokens")
      .select("id, customer_name, party_size, status, closed_reason, created_at, payment_status, payment_method, payment_amount, day_no")
      .eq("business_id", businessId)
      .in("status", ["SERVED", "LEFT", "EXPIRED"])
      .order("created_at", { ascending: false })
      .limit(50);
    throwIfError(error);
    return (data ?? []).map((t) => ({
      id: t.id,
      name: t.customer_name,
      partySize: t.party_size,
      joinedAtISO: t.created_at,
      // queue_tokens_status_check constrains this column to exactly QueueTokenStatus's members.
      status: t.status as QueueTokenStatus,
      closedReason: t.closed_reason ?? null,
      dayNo: typeof t.day_no === "number" ? t.day_no : undefined,
      paymentStatus: (t.payment_status ?? "UNPAID") as PaymentStatus,
      paymentMethod: (t.payment_method ?? null) as PaymentMethod | null,
      paymentAmount: t.payment_amount ?? null,
    }));
  },

  /** Business verifies/rejects a queue payment claim, or a customer/owner claims one. */
  async claimQueuePayment(tokenId: string, method: PaymentMethod, amount: number | null, reference: string | null) {
    const patch: Record<string, unknown> = { payment_method: method, payment_status: "PENDING_CONFIRM" };
    if (amount != null) patch.payment_amount = amount;
    if (reference) patch.payment_reference = reference;
    await updateQueueToken(tokenId, patch);
    return { ok: true };
  },

  async confirmQueuePayment(tokenId: string) {
    await updateQueueToken(tokenId, { payment_status: "PAID" });
    return { ok: true };
  },

  async rejectQueuePaymentClaim(tokenId: string) {
    await updateQueueToken(tokenId, { payment_status: "REJECTED" });
    return { ok: true };
  },

  /** Nudge a served customer to pay — server-checked and rate-limited (20260980). */
  async nudgeQueuePayment(tokenId: string) {
    return notificationService.requestPaymentNudge("QUEUE", tokenId);
  },

  /** Customer undoes their own unconfirmed payment claim, reverting to UNPAID
   *  so the cancel-visit and pay-again actions become available again. Scoped
   *  to PENDING_CONFIRM only — a claim the business already confirmed as PAID
   *  is untouched even if this is somehow called against it. */
  async cancelQueuePaymentClaim(tokenId: string) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("queue_tokens")
      .update({ payment_status: "UNPAID" } as TablesUpdate<"queue_tokens">)
      .eq("id", tokenId)
      .eq("payment_status", "PENDING_CONFIRM")
      .select("id");
    throwIfError(error);
    if (!data || data.length === 0) {
      throw new Error("Couldn't cancel — the business may have already confirmed or rejected it.");
    }
    return { ok: true };
  },

  async setQueueSettings(businessId: string, patch: { isOpen?: boolean; avgServiceMin?: number }) {
    const sb = getSupabase();
    // Touching settings is an owner-presence signal — bump the heartbeat so a
    // freshly opened/updated queue isn't auto-closed for inactivity.
    const row: Record<string, unknown> = { business_id: businessId, updated_at: new Date().toISOString(), last_activity_at: new Date().toISOString() };
    if (patch.isOpen !== undefined) row.is_open = patch.isOpen;
    if (patch.avgServiceMin !== undefined) row.avg_service_min = patch.avgServiceMin;
    const { error } = await sb.from("queue_settings").upsert(row as TablesInsert<"queue_settings">, { onConflict: "business_id" });
    throwIfError(error);
    return { ok: true };
  },

  /** Calls the oldest waiting customer. The update only matches a row that is still WAITING, so when two counters
   *  press "Call next" together one of them updates nothing — that one moves on to the next customer instead of
   *  reporting a call that didn't happen (MERCHANT_QUEUE M2). Returns who was actually called. */
  async callNextToken(businessId: string): Promise<{ ok: true; tokenId: string; name: string } | { ok: false; message: string }> {
    const sb = getSupabase();
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data, error: fetchErr } = await sb
        .from("queue_tokens")
        .select("id")
        .eq("business_id", businessId)
        .eq("status", "WAITING")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      throwIfError(fetchErr);
      if (!data) return { ok: false, message: "Queue is empty" };
      const { data: called, error: updateErr } = await sb
        .from("queue_tokens")
        .update({ status: "CALLED" })
        .eq("id", data.id)
        .eq("status", "WAITING")
        .select("id, customer_name");
      throwIfError(updateErr);
      if (called && called.length > 0) return { ok: true, tokenId: called[0].id, name: called[0].customer_name };
    }
    return { ok: false, message: "The queue is changing fast — refresh and try again." };
  },

  async callSpecificToken(tokenId: string) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("queue_tokens")
      .update({ status: "CALLED" })
      .eq("id", tokenId)
      .eq("status", "WAITING")
      .select("id");
    throwIfError(error);
    if (!data || data.length === 0) throw new Error("Someone else already called or served this customer.");
    return { ok: true };
  },

  async serveToken(tokenId: string) {
    await updateQueueToken(tokenId, { status: "SERVED" });
    return { ok: true };
  },

  /** Marks that a called customer has actually shown up — independent of "Done"
   *  (service complete), so arrival and completion are two distinct, verifiable steps. */
  async markArrived(tokenId: string) {
    await updateQueueToken(tokenId, { arrived_at: new Date().toISOString() });
    return { ok: true };
  },

  async joinQueueToken(businessId: string, customerName: string, partySize = "1 person") {
    if (RESTRICTED_ANDROID_MARKETPLACE && !(await businessService.get(businessId))) {
      throw new Error(MARKETPLACE_UNAVAILABLE);
    }
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED", message: "Sign in to join the queue" }, 401);
    // Re-check is_open server-round-trip-side even though the "Join queue" button
    // is already hidden when closed — a stale page or a second tab could still
    // fire this call after the owner turns the queue off.
    const { data: settings } = await sb.from("queue_settings").select("is_open").eq("business_id", businessId).maybeSingle();
    if (!settings?.is_open) {
      throw new Error("This queue is currently closed — the shop isn't accepting new joins right now.");
    }
    const { data, error } = await sb.from("queue_tokens").insert({
      business_id: businessId,
      customer_user_id: uid,
      customer_name: customerName,
      party_size: partySize,
    }).select("id");
    // The partial unique index (queue_tokens_one_active_per_biz) rejects a
    // second live token for the same shop — turn Postgres's 23505 into a
    // human message instead of a raw constraint dump.
    if (error && (error.code === "23505" || /duplicate key|unique/i.test(error.message ?? ""))) {
      throw new Error("You're already in this shop's queue — check My Queues.");
    }
    throwIfError(error);
    if (!data || data.length === 0) {
      throw new Error("Couldn't join the queue — you may not have permission. Try again.");
    }
    notifyEngagementChanged();
    return { ok: true };
  },

  async leaveQueueToken(tokenId: string) {
    await updateQueueToken(tokenId, { status: "LEFT" });
    return { ok: true };
  },

  /** Shop removes a called customer who didn't turn up. Recorded as a no-show, so the owner isn't told "<customer>
   *  left" about their own action and the customer is told their place was released (MERCHANT_QUEUE M3, 20260980). */
  async removeNoShowToken(tokenId: string) {
    await updateQueueToken(tokenId, { status: "LEFT", closed_reason: "NO_SHOW" });
    return { ok: true };
  },

  /** Owner adds a walk-in (no customer account) directly to their own live
   *  queue — Appointments already had this, the queue console never did
   *  (flow-completeness audit, workflow 15). customer_user_id is NULL, not
   *  the owner's own id like appointment_create_walk_in uses — queue_tokens
   *  has a unique (business_id, customer_user_id) index for active tokens,
   *  which multiple walk-ins would collide on if they shared an id. */
  async createWalkInQueueToken(businessId: string, customerName: string, partySize = "1 person") {
    const sb = getSupabase();
    const { error } = await sb.rpc("queue_token_create_walk_in", {
      p_business_id: businessId,
      p_customer_name: customerName,
      p_party_size: partySize,
    });
    throwIfError(error);
    return { ok: true };
  },

  // Every queue this customer has joined, across all shops — live position for
  // WAITING/CALLED entries, plus SERVED/LEFT as history.
  async myQueues(): Promise<MyQueueEntry[]> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return [];
    // Run the staleness sweep first (and wait for it) so this list reflects any
    // just-closed queue immediately — a stranded token flips to EXPIRED here.
    try { await sb.rpc("close_stale_queue_tokens"); } catch { /* cleanup is best-effort */ }
    const { data, error } = await sb
      .from("queue_tokens")
      .select("id, business_id, status, closed_reason, party_size, created_at, payment_status, payment_method, payment_amount, payment_reference, day_no, businesses!business_id(name, cover_image, upi_id, lat, lng, owner_user_id, category_id, category_name, sub_category, package_key)")
      .eq("customer_user_id", uid)
      .order("created_at", { ascending: false })
      .limit(100);
    throwIfError(error);
    const rows = (data ?? []).filter((r) => !RESTRICTED_ANDROID_MARKETPLACE || !isExcludedMarketplaceEntry({
      id: r.business_id,
      name: r.businesses?.name,
      categoryId: (r.businesses as { category_id?: string | null } | null)?.category_id,
      categoryName: (r.businesses as { category_name?: string | null } | null)?.category_name,
      subCategory: (r.businesses as { sub_category?: string | null } | null)?.sub_category,
      packageKey: (r.businesses as { package_key?: string | null } | null)?.package_key,
    }));
    if (rows.length === 0) return [];

    const activeBizIds = Array.from(new Set(
      rows.filter((r) => r.status === "WAITING" || r.status === "CALLED").map((r) => r.business_id)
    ));
    const waitingByBiz: Record<string, { my_token_id: string | null; party_size: string }[]> = {};
    const avgByBiz: Record<string, number> = {};
    if (activeBizIds.length > 0) {
      const [{ data: waitingRows }, { data: settingsRows }] = await Promise.all([
        // Each line in order, as positions only: my_token_id is set on this
        // customer's own rows and null on everyone else's, so their position is
        // found without ever reading another customer's token.
        sb.rpc("queue_waiting_line", { p_business_ids: activeBizIds }),
        sb.from("queue_settings").select("business_id, avg_service_min").in("business_id", activeBizIds),
      ]);
      for (const w of waitingRows ?? []) {
        (waitingByBiz[w.business_id] ??= []).push(w);
      }
      for (const s of (settingsRows ?? []) as any[]) {
        avgByBiz[s.business_id] = s.avg_service_min ?? 8;
      }
    }

    return rows.map((r) => {
      const waitingList = waitingByBiz[r.business_id] ?? [];
      const idx = waitingList.findIndex((w) => w.my_token_id === r.id);
      const peopleAhead = idx >= 0 ? idx : 0;
      const avg = avgByBiz[r.business_id] ?? 8;
      // Weight the wait by the party sizes of the groups actually ahead of this
      // token, not a flat count × avg — a big party ahead pushes your ETA out.
      const sizesAhead = idx > 0 ? waitingList.slice(0, idx).map((w) => parsePartySize(w.party_size)) : [];
      return {
        tokenId: r.id,
        businessId: r.business_id,
        businessName: r.businesses?.name ?? "Shop",
        businessImage: r.businesses?.cover_image ?? "",
        // queue_tokens_status_check constrains this column to exactly QueueTokenStatus's members.
        status: r.status as QueueTokenStatus,
        position: idx >= 0 ? idx + 1 : 0,
        peopleAhead,
        partySize: r.party_size ?? "1 person",
        joinedAtISO: r.created_at,
        dayNo: typeof r.day_no === "number" ? r.day_no : undefined,
        estWaitMin: r.status === "WAITING" ? weightedWaitMin(sizesAhead, avg) : 0,
        businessUpiId: r.businesses?.upi_id ?? null,
        paymentStatus: (r.payment_status ?? "UNPAID") as PaymentStatus,
        paymentMethod: (r.payment_method ?? null) as PaymentMethod | null,
        paymentAmount: r.payment_amount ?? null,
        paymentReference: r.payment_reference ?? null,
        closedReason: r.closed_reason ?? null,
        businessLat: r.businesses?.lat ?? null,
        businessLng: r.businesses?.lng ?? null,
        businessOwnerId: r.businesses?.owner_user_id ?? null,
      };
    });
  },

  async loyaltyCard(id: string): Promise<LoyaltyCard | undefined> {
    const sb = getSupabase();
    const { data: card, error } = await sb
      .from("loyalty_cards")
      .select("id, target, reward")
      .eq("business_id", id)
      .eq("is_active", true)
      .maybeSingle();
    throwIfError(error);
    if (!card) return undefined;
    const c = card as { id: string; target: number; reward: string };
    const uid = await currentUserId();
    let stamps = 0;
    if (uid) {
      const { data: st } = await sb.from("user_stamps").select("stamps").eq("user_id", uid).eq("card_id", c.id).maybeSingle();
      stamps = (st as { stamps?: number } | null)?.stamps ?? 0;
    }
    return { id: c.id, businessId: id, businessName: "", businessImage: "", stamps, target: c.target, reward: c.reward };
  },

  async update(id: string, patch: Partial<Business>) {
    await requireMarketplaceEntry(patch);
    const sb = getSupabase();
    const cols = pickColumns(patch as Record<string, unknown>, BUSINESS_COLUMNS);
    if (Object.keys(cols).length === 0) return undefined as unknown as Business;
    // Location is review-gated: a business's live coordinates can ONLY change
    // through requestLocationChange() -> adminService.approveLocationChange().
    // Strip any lat/lng here so a plain profile save (or any other update
    // caller) can never silently move the pin — and, in particular, can never
    // push the owner's device location onto the live business coordinates,
    // bypassing admin review. (lat/lng stay in BUSINESS_COLUMNS because
    // businessService.create legitimately sets them at listing time.)
    delete (cols as Record<string, unknown>).lat;
    delete (cols as Record<string, unknown>).lng;
    if ("phone" in cols) cols.phone = requireContactNumber(cols.phone);
    if ("whatsapp" in cols) cols.whatsapp = storedContactNumber(cols.whatsapp);
    if (Object.prototype.hasOwnProperty.call(cols, "upiId") && (cols.upiId === null || String(cols.upiId).trim() === "")) {
      delete (cols as Record<string, unknown>).upiId;
      await clearListingUpi("BUSINESS", id);
      bustBusinessGetCache(id);
      if (Object.keys(cols).length === 0) {
        const { data: row, error: fetchErr } = await sb
          .from("businesses")
          .select(BUSINESS_PUBLIC_COLUMNS)
          .eq("id", id)
          .maybeSingle();
        throwIfError(fetchErr);
        const [updated] = await hydrateOwnedBusinessesPrivacy([toCamel<Business>(assertRowUpdated(row))]);
        return updated;
      }
    }
    const { data, error } = await sb.from("businesses").update(toSnake(cols)).eq("id", id).select(BUSINESS_PUBLIC_COLUMNS).maybeSingle();
    const contactMessage = contactGuardMessage(error);
    if (contactMessage) throw new Error(contactMessage);
    throwIfError(error);
    bustBusinessGetCache(id);
    const [updated] = await hydrateOwnedBusinessesPrivacy([toCamel<Business>(assertRowUpdated(data))]);
    return updated;
  },

  /**
   * Owner requests a location change — the ONLY way to move a business, and it
   * never goes live until an admin approves it (adminService.approveLocationChange).
   * Writes ONLY the staging columns: it deliberately does NOT touch the live
   * lat/lng/geom, so discovery keeps using the approved location until sign-off.
   * The coords come from an explicit full-map picker, never from device GPS
   * silently. Cast to `as any` because the pending_* columns are new (not yet
   * in the generated database.types.ts).
   */
  async requestLocationChange(id: string, lat: number, lng: number) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("businesses")
      .update({
        pending_lat: lat,
        pending_lng: lng,
        location_review_status: "PENDING",
        pending_location_requested_at: new Date().toISOString(),
      } as any)
      .eq("id", id)
      .select("id");
    throwIfError(error);
    // A no-op update (0 rows) means RLS blocked the write (not the owner / no
    // manage access) — surface that instead of a false "submitted" toast.
    if (!data || data.length === 0) {
      throw new Error("Couldn't submit the location change — you may not have permission.");
    }
    return { ok: true };
  },

  /** `submissionId` identifies this registration attempt: repeating it returns the listing already created. */
  async create(data: Partial<Business>, options: { submissionId?: string } = {}) {
    await requireMarketplaceEntry(data);
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED", message: "Sign in to list a business" }, 401);
    // lat/lng aren't selectable via a plain query anymore (ISS-009) —
    // get_own_coords() is a SECURITY DEFINER RPC scoped to auth.uid().
    const [{ data: coords }, { data: me }] = await Promise.all([
      sb.rpc("get_own_coords").maybeSingle(),
      sb.from("users").select("area").eq("id", uid).maybeSingle(),
    ]);
    const cols = pickColumns(data as Record<string, unknown>, BUSINESS_COLUMNS);
    // New businesses start PENDING — they must be approved by an admin before
    // they appear in discovery (businesses_nearby/discoveryService filter
    // status='ACTIVE'). The admin queue (adminService.queue/approve/reject)
    // already surfaces PENDING businesses; onboarding UI already says
    // "Submitted for review". Never insert ACTIVE directly (that skipped review).
    const row = { ...toSnake(cols), owner_user_id: uid, status: "PENDING" } as Record<string, any>;
    if (row.lat === undefined || row.lat === null) {
      row.lat = (coords as any)?.lat ?? null;
    }
    if (row.lng === undefined || row.lng === null) {
      row.lng = (coords as any)?.lng ?? null;
    }
    if (!row.address_line1) {
      row.address_line1 = (me as any)?.area ?? null;
    }
    row.phone = requireContactNumber(row.phone);
    if (row.whatsapp) row.whatsapp = requireContactNumber(row.whatsapp);
    if (options.submissionId) row.client_submission_id = options.submissionId;

    let { data: created, error } = await sb.from("businesses").insert(row).select(BUSINESS_PUBLIC_COLUMNS).maybeSingle();
    if (error && row.client_submission_id && isMissingSubmissionColumn(error)) {
      // The app can reach users before migration 20261214100000 is applied. Register without retry protection
      // rather than refuse every registration.
      delete row.client_submission_id;
      ({ data: created, error } = await sb.from("businesses").insert(row).select(BUSINESS_PUBLIC_COLUMNS).maybeSingle());
    }
    if (error && row.client_submission_id) {
      // An earlier attempt with this id may have saved while its response was lost. The refusal can then be the
      // unique index or, on a fifth business, the owner limit, so look for the row whatever the error says.
      const previous = await findBySubmission(uid, row.client_submission_id as string);
      if (previous) return previous;
    }
    if (error) {
      // trg_enforce_business_owner_limit (BEFORE INSERT trigger, cap 5) is the
      // real boundary — the UI hides "Add a business" once you're at the cap,
      // but this catches any missed entry point or a genuine race and turns
      // the raw driver error into something a user can actually act on.
      if (error.code === "P0001" && /BUSINESS_OWNER_LIMIT_REACHED/i.test(error.message ?? "")) {
        throw new Error("You've reached the limit of 5 businesses — manage an existing one instead.");
      }
      const contactMessage = contactGuardMessage(error);
      if (contactMessage) throw new Error(contactMessage);
      throwIfError(error);
    }
    return toCamel<Business>(created);
  },

  async submitForReview(id: string) {
    // Puts the listing into the admin review queue (status PENDING). Only an
    // admin (adminService.approve) may move it to ACTIVE, which is what makes
    // it visible in discovery. Previously this set ACTIVE directly, which
    // silently skipped the review the onboarding UI promises.
    const sb = getSupabase();
    const { error } = await sb.from("businesses").update({ status: "PENDING", rejection_reason: null }).eq("id", id);
    throwIfError(error);
    return { ok: true, status: "PENDING" };
  },

  /**
   * Submit (or resubmit, after a REJECTED decision) documents for manual
   * STRYT verification. Files go to the private verification-docs bucket
   * (never the public "uploads" bucket) — only a reviewer's signed URL can
   * read them back. Moving to APPROVED/REJECTED can only ever be done by the
   * verification-review Edge Function (enforced by a DB trigger), so this
   * write can only ever land on UNDER_REVIEW.
   */
  async submitVerification(id: string, files: File[]) {
    if (files.length === 0) throw toApiError({ code: "VALIDATION", message: "Add at least one document" }, 400);
    const paths = await Promise.all(files.map((f) => uploadService.uploadPrivate(f, "verification")));
    const sb = getSupabase();
    const { error } = await sb
      .from("businesses")
      .update({
        verification_status: "UNDER_REVIEW",
        verification_documents: paths,
        verification_document_url: paths[0],
        verification_reason: null,
      })
      .eq("id", id)
      .select("id")
      .single();
    throwIfError(error);
    return { ok: true };
  },

  // Catalog
  async addCatalogItem(id: string, item: Partial<CatalogItem>) {
    await requireMarketplaceEntry({ name: item.name, subCategory: item.description });
    const sb = getSupabase();
    const row = { ...toSnake(item), business_id: id };
    const { data, error } = await sb.from("catalog_items").insert(row).select().maybeSingle();
    throwIfError(error);
    bustBusinessGetCache(id);
    return toCamel<CatalogItem>(data);
  },
  async updateCatalogItem(id: string, itemId: string, patch: Partial<CatalogItem>) {
    await requireMarketplaceEntry({ name: patch.name, subCategory: patch.description });
    const sb = getSupabase();
    const { data, error } = await sb.from("catalog_items").update(toSnake(patch)).eq("id", itemId).select();
    throwIfError(error);
    if (!data || data.length === 0) throw new Error(WRITE_DENIED_MSG);
    bustBusinessGetCache(id);
    return toCamel<CatalogItem>(data[0]);
  },
  async deleteCatalogItem(id: string, itemId: string) {
    const sb = getSupabase();
    const { data, error } = await sb.from("catalog_items").delete().eq("id", itemId).select("id");
    throwIfError(error);
    if (!data || data.length === 0) throw new Error(WRITE_DENIED_MSG);
    bustBusinessGetCache(id);
    return { ok: true };
  },

  // Portfolio (past-work gallery) — mirrors providerService's portfolio methods.

  /** The rows as stored, with no curated stand-ins mixed in. The public profile shows placeholder work samples for a
   *  shop that has none (enrichBusinessPortfolio); the owner's manager must show only what's really there, or they
   *  try to caption and delete items that don't exist (PORT-1). */
  async portfolioItems(id: string): Promise<PortfolioItem[]> {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("business_portfolio_items")
      .select("*")
      .eq("business_id", id)
      .order("created_at", { ascending: false });
    throwIfError(error);
    return toCamel<PortfolioItem[]>(data ?? []);
  },

  async addPortfolio(id: string, item: Partial<PortfolioItem>) {
    const sb = getSupabase();
    const row = { ...toSnake(item), business_id: id };
    const { data, error } = await sb.from("business_portfolio_items").insert(row).select().maybeSingle();
    throwIfError(error);
    bustBusinessGetCache(id);
    return toCamel<PortfolioItem>(data);
  },
  // A write RLS refuses updates nothing and returns no error, so the screen has to be told (PORT-3).
  async updatePortfolio(id: string, itemId: string, patch: Partial<PortfolioItem>) {
    const sb = getSupabase();
    const { data, error } = await sb.from("business_portfolio_items").update(toSnake(patch)).eq("id", itemId).select();
    throwIfError(error);
    if (!data || data.length === 0) throw new Error(WRITE_DENIED_MSG);
    bustBusinessGetCache(id);
    return toCamel<PortfolioItem>(data[0]);
  },
  async deletePortfolio(id: string, itemId: string) {
    const sb = getSupabase();
    const { data, error } = await sb.from("business_portfolio_items").delete().eq("id", itemId).select("id");
    throwIfError(error);
    if (!data || data.length === 0) throw new Error(WRITE_DENIED_MSG);
    bustBusinessGetCache(id);
    return { ok: true };
  },

  // Photos
  async addPhoto(id: string, url: string) {
    const sb = getSupabase();
    const { data: cur, error: readErr } = await sb.from("businesses").select("gallery, cover_image").eq("id", id).maybeSingle();
    throwIfError(readErr);
    const row = cur as { gallery?: string[]; cover_image?: string | null } | null;
    const prev = row?.gallery ?? [];
    const gallery = prev.includes(url) ? prev : [...prev, url];
    const patch: Record<string, unknown> = { gallery };
    if (!row?.cover_image) patch.cover_image = url;
    const { data, error } = await sb.from("businesses").update(patch as TablesUpdate<"businesses">).eq("id", id).select("id");
    throwIfError(error);
    assertRowsUpdated(data);
    bustBusinessGetCache(id);
    return { ok: true };
  },

  async deletePhoto(id: string, url: string) {
    const sb = getSupabase();
    const { data: cur, error: readErr } = await sb.from("businesses").select("gallery, cover_image").eq("id", id).maybeSingle();
    throwIfError(readErr);
    const row = cur as { gallery?: string[]; cover_image?: string | null } | null;
    const gallery = (row?.gallery ?? []).filter((u: string) => u !== url);
    const patch: Record<string, unknown> = { gallery };
    if (row?.cover_image === url) patch.cover_image = gallery[0] ?? null;
    const { data, error } = await sb.from("businesses").update(patch as TablesUpdate<"businesses">).eq("id", id).select("id");
    throwIfError(error);
    assertRowsUpdated(data);
    bustBusinessGetCache(id);
    void uploadService.remove(url).catch(() => false);
    return { ok: true };
  },

  async setCoverPhoto(id: string, url: string) {
    const sb = getSupabase();
    const { data: cur, error: readErr } = await sb.from("businesses").select("gallery").eq("id", id).maybeSingle();
    throwIfError(readErr);
    const prev = ((cur as { gallery?: string[] } | null)?.gallery) ?? [];
    const gallery = [url, ...prev.filter((u) => u !== url)];
    const { data, error } = await sb.from("businesses").update({ cover_image: url, gallery }).eq("id", id).select("id");
    throwIfError(error);
    assertRowsUpdated(data);
    bustBusinessGetCache(id);
    return { ok: true };
  },

  // Dashboard analytics
  async analytics(id: string): Promise<BusinessAnalytics> {
    const sb = getSupabase();
    const [bizRes, viewsRes, leadsRes, qnaRes] = await Promise.all([
      sb.from("businesses").select("view_count, call_count, directions_count, rating_count").eq("id", id).maybeSingle(),
      sb.from("business_view_logs").select("viewed_at").eq("business_id", id).gte("viewed_at", sevenDaysAgoIso()),
      sb.from("leads").select("created_at").eq("business_id", id).gte("created_at", sevenDaysAgoIso()),
      sb.from("business_qna").select("*", { count: "exact", head: true }).eq("business_id", id),
    ]);
    throwIfError(bizRes.error);
    throwIfError(leadsRes.error);
    throwIfError(qnaRes.error);
    const b = (bizRes.data ?? {}) as Record<string, number>;
    return {
      views: b.view_count ?? 0,
      calls: b.call_count ?? 0,
      directions: b.directions_count ?? 0,
      catalogViews: 0,
      reviews: b.rating_count ?? 0,
      questions: qnaRes.count ?? 0,
      viewsSeries: dailyBuckets((viewsRes.data ?? []).map((r) => r.viewed_at)),
      leadsSeries: dailyBuckets((leadsRes.data ?? []).map((r) => r.created_at)),
    };
  },

  // Q&A, reservations, leads
  async qna(id: string): Promise<import("@/types").QnaItem[]> {
    const sb = getSupabase();
    const uid = await currentUserId();
    const { data, error } = await sb
      .from("business_qna")
      .select("id, business_id, question, answer, upvotes, created_at, asker:users!asker_user_id(name, alias, show_name_publicly)")
      .eq("business_id", id)
      .order("created_at", { ascending: false })
      .limit(50);
    throwIfError(error);
    const rows = data ?? [];

    let upvotedIds = new Set<string>();
    if (uid && rows.length > 0) {
      const { data: mine } = await sb
        .from("qna_upvotes")
        .select("qna_id")
        .eq("user_id", uid)
        .in("qna_id", rows.map((q) => q.id));
      upvotedIds = new Set((mine ?? []).map((r) => r.qna_id));
    }

    return rows.map((q) => ({
      id: q.id,
      businessId: q.business_id,
      askerName: aliasName({ alias: q.asker?.alias, name: q.asker?.name, showNamePublicly: q.asker?.show_name_publicly }, "Customer"),
      question: q.question,
      answer: q.answer ?? undefined,
      askedAt: relDate(q.created_at),
      upvotes: q.upvotes ?? 0,
      upvoted: upvotedIds.has(q.id),
    }));
  },
  async askQuestion(id: string, question: string) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED", message: "Sign in to ask a question" }, 401);
    const { error } = await sb.from("business_qna").insert({ business_id: id, asker_user_id: uid, question });
    throwIfError(error);
    return { ok: true };
  },
  async answerQuestion(qId: string, answer: string) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("business_qna")
      .update({ answer, answered_at: new Date().toISOString() })
      .eq("id", qId)
      .select("id");
    throwIfError(error);
    if (!data || data.length === 0) throw new Error(WRITE_DENIED_MSG);
    return { ok: true };
  },
  /** Upvote an unanswered question — surfaces what visitors most want the owner to answer. */
  async upvoteQuestion(qId: string) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED", message: "Sign in to upvote" }, 401);
    try { await sb.from("qna_upvotes").insert({ qna_id: qId, user_id: uid }); } catch { /* duplicate */ }
    const { count } = await sb.from("qna_upvotes").select("*", { count: "exact", head: true }).eq("qna_id", qId);
    await sb.from("business_qna").update({ upvotes: count ?? 0 }).eq("id", qId);
    return { ok: true };
  },
  async removeQuestionUpvote(qId: string) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return { ok: true };
    await sb.from("qna_upvotes").delete().eq("qna_id", qId).eq("user_id", uid);
    const { count } = await sb.from("qna_upvotes").select("*", { count: "exact", head: true }).eq("qna_id", qId);
    await sb.from("business_qna").update({ upvotes: count ?? 0 }).eq("id", qId);
    return { ok: true };
  },
  /**
   * Toggle the shop's "open right now" presence (separate from bookable
   * working-hour slots). Mirrors providerService.setAvailability: turning ON
   * during off-hours sets an availableUntil expiry so it auto-clears.
   */
  async setAvailability(id: string, availableNow: boolean | null, availableUntil?: string | null) {
    const sb = getSupabase();
    // Use dedicated RPC (TMA-AVAIL-01) which allows active team members on the console
    // to toggle shop availability without requiring direct table UPDATE permission on public.businesses.
    try {
      const { error: rpcErr } = await sb.rpc("set_business_availability" as any, {
        p_business_id: id,
        p_available_now: !!availableNow,
        p_available_until: availableNow && availableUntil ? availableUntil : null,
      });
      if (!rpcErr) return { ok: true, availableNow };
    } catch { /* fallback to direct table update */ }

    const { data, error } = await sb
      .from("businesses")
      .update({ is_available_now: availableNow, available_until: availableNow ? availableUntil ?? null : null })
      .eq("id", id)
      .select("id");
    throwIfError(error);
    assertRowsUpdated(data);
    return { ok: true, availableNow };
  },

  async leads(id: string) {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("leads")
      .select("id, business_id, kind, note, handled, created_at, from:users!from_user_id(name, avatar)")
      .eq("business_id", id)
      .order("created_at", { ascending: false })
      .limit(100);
    throwIfError(error);
    return (data ?? []).map((l) => ({
      id: l.id,
      businessId: l.business_id,
      kind: l.kind,
      name: l.from?.name ?? "Someone",
      avatar: l.from?.avatar ?? "",
      text: leadText(l.kind, l.note ?? undefined),
      time: relDate(l.created_at),
      handled: l.handled,
    }));
  },
  async markLeadHandled(leadId: string, handled = true) {
    const sb = getSupabase();
    const { data, error } = await sb.from("leads").update({ handled }).eq("id", leadId).select("id");
    throwIfError(error);
    if (!data || data.length === 0) throw new Error("Couldn't update this reachout — you may not have permission.");
    return { ok: true };
  },
  async recordInteraction(id: string, kind: "CALL" | "DIRECTIONS" | "MESSAGE") {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (uid && (kind === "CALL" || kind === "DIRECTIONS")) {
      await sb.rpc("bump_business_metric", { p_business_id: id, p_metric: kind === "CALL" ? "call" : "directions" });
    }
    if (uid) await sb.from("leads").insert({ business_id: id, from_user_id: uid, kind });
    return { ok: true };
  },
  async recordView(id: string) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (uid) {
      await sb.rpc("bump_business_metric", { p_business_id: id, p_metric: "view" });
    }
    return { ok: true };
  },
  // NOTE: team()/addTeamMember()/removeTeamMember() were removed here — they
  // backed a plain name/phone/role staff roster (`business_team_members`) that
  // never had a single UI caller. Team access is granted through
  // BusinessAccess.tsx (scoped grants on `business_access_sessions`), which is
  // the only team concept the app actually has.

  async buyBoost(id: string, boostType: string) {
    const sb = getSupabase();
    const weeklong = boostType !== "REBROADCAST";
    const endsAt = weeklong ? new Date(Date.now() + 7 * 86400 * 1000).toISOString() : null;
    const { error } = await sb.from("boosts").insert({
      target_type: "business",
      target_id: id,
      boost_type: boostType,
      ends_at: endsAt,
    });
    throwIfError(error);
    await sb.from("businesses").update({ is_boosted: true, boosted_until: endsAt, boost_reminder_sent: false }).eq("id", id);
    return { ok: true, boostType };
  },

  /** Marks the one-time "boost expires soon" reminder as shown, so it isn't repeated every dashboard visit. */
  async markBoostReminderSent(id: string) {
    const sb = getSupabase();
    await sb.from("businesses").update({ boost_reminder_sent: true }).eq("id", id);
  },

  async activeBoosts(id: string): Promise<string[]> {
    const sb = getSupabase();
    const nowIso = new Date().toISOString();
    const { data, error } = await sb
      .from("boosts")
      .select("boost_type, ends_at")
      .eq("target_type", "business")
      .eq("target_id", id);
    throwIfError(error);
    return (data ?? [])
      .filter((b) => !b.ends_at || b.ends_at > nowIso)
      .map((b) => b.boost_type);
  },

  /** This viewer's own review of a shop, so the review sheet opens on what they wrote last time (CRAT-8). */
  async myReview(id: string): Promise<{ rating: number; comment: string } | null> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return null;
    const { data } = await sb
      .from("ratings")
      .select("rating, comment")
      .eq("rater_user_id", uid)
      .eq("ratee_type", "BUSINESS")
      .eq("ratee_id", id)
      .maybeSingle();
    return data ? { rating: (data as any).rating, comment: (data as any).comment ?? "" } : null;
  },

  async addReview(id: string, rating: number, comment: string): Promise<void> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED" }, 401);
    // One review per user: update the existing one instead of adding a duplicate.
    const { data: existing } = await sb
      .from("ratings")
      .select("id")
      .eq("rater_user_id", uid)
      .eq("ratee_type", "BUSINESS")
      .eq("ratee_id", id)
      .maybeSingle();
    // A real completed appointment proves this reviewer actually booked here.
    const { count: bookingCount } = await sb
      .from("appointments")
      .select("*", { count: "exact", head: true })
      .eq("customer_user_id", uid)
      .eq("target_type", "BUSINESS")
      .eq("target_id", id)
      .eq("status", "COMPLETED");
    const isVerifiedBooking = (bookingCount ?? 0) > 0;
    if (existing?.id) {
      const { error } = await sb.from("ratings").update({ rating, comment: comment || null, is_verified_booking: isVerifiedBooking }).eq("id", existing.id);
      throwIfError(error);
      bustBusinessGetCache(id);
      return;
    }
    const { error } = await sb.from("ratings").insert({
      rater_user_id: uid,
      ratee_type: "BUSINESS",
      ratee_id: id,
      rating,
      comment: comment || null,
      is_verified_booking: isVerifiedBooking,
    });
    throwIfError(error);
    // The header's rating comes from the cached business row; without this the reviewer returns to their old one.
    bustBusinessGetCache(id);
  },

  async countOpenWork(id: string): Promise<number> {
    const sb = getSupabase();
    const { count } = await sb
      .from("appointments")
      .select("*", { count: "exact", head: true })
      .eq("target_id", id)
      .eq("target_type", "BUSINESS")
      .in("status", ["PENDING", "ACCEPTED"]);
    return count ?? 0;
  },

  async switchPackage(id: string, packageKey: string, reason?: string): Promise<void> {
    const sb = getSupabase();
    const { error } = await (sb as any).rpc("business_switch_package", {
      p_business_id: id,
      p_package_key: packageKey,
      p_reason: reason ?? null,
    });
    if (error) {
      const msg = String(error.message ?? error.code ?? "");
      if (error.code === "PGRST202" || error.code === "42883" || /function .* does not exist|schema cache/i.test(msg)) {
        await businessService.update(id, { packageKey } as any);
      } else {
        throwIfError(error);
      }
    }
    bustBusinessGetCache(id);
  },

  async dismissPackageMismatch(id: string, signature: string): Promise<void> {
    const sb = getSupabase();
    const { error } = await (sb as any).rpc("dismiss_business_package_mismatch", {
      p_business_id: id,
      p_category_signature: signature,
    });
    if (error) {
      const msg = String(error.message ?? error.code ?? "");
      if (!(error.code === "PGRST202" || error.code === "42883" || /function .* does not exist|schema cache/i.test(msg))) {
        throwIfError(error);
      }
    }
    bustBusinessGetCache(id);
  },

};
