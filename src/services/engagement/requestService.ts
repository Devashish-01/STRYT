import type { Page } from "@/lib/apiClient";
import type { Tables } from "@/lib/dbTypes";
import { getSupabase, currentUserId } from "@/lib/supabaseClient";
import { cursorToRange, throwIfError, toApiError } from "@/lib/supabasePage";
import { toCamel, toSnake } from "@/lib/caseMap";
import type { RequestPost, Proposal, Agreement, AgreementStatus, ProposalCounter } from "@/types";
import { currentRadiusKm } from "@/lib/viewerRadius";
import { firstName, aliasName, greetingName } from "@/lib/publicName";
import { notificationService } from "@/services/engagement/notificationService";
import { roundCoarseCoords } from "@/lib/geocode";
import { RESTRICTED_ANDROID_MARKETPLACE } from "@/lib/marketplaceScope";
import { requireMarketplaceEntry, visibleMarketplaceEntries } from "@/services/marketplace/catalogService";
import { notifyEngagementChanged } from "@/lib/optInSurfaces";
// No client analytics here: request, proposal, agreement and rating events are emitted by triggers on those tables
// (supabase/migrations/20261009_analytics_v1.sql), so they also cover writes this service never sees.

// Columns that exist on the requests table.
const REQUEST_COLUMNS = new Set([
  "requesterUserId","title","description","categoryId","categoryName","subCategory","budgetMin",
  // No "status": a request's state only moves through the deal functions (20261014 refuses direct writes; GAPS #43).
  "budgetMax","area","lat","lng","radiusKm","deadline","isBoosted","viewCount",
  "photos","meTooCount","isGroupBuy","groupBuyTarget","isUrgent","isRecurring",
  "isAnonymous","expiresInHrs","expiresAt",
  "bulkPricePerUnit","fulfillmentType",
]);
const PROPOSAL_COLUMNS = new Set([
  "requestId","responderUserId","responderType","responderEntityId","responderTagline","price","message",
  "eta","status","isBoosted","broadcastToMetoo",
]);

function pickColumns<T extends Record<string, unknown>>(obj: T, allowed: Set<string>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (allowed.has(k) && v !== undefined && v !== null) out[k] = v;
  }
  return out;
}

// Join requester user info, proposal responder ratings, and counter-offer history.
const REQUEST_SELECT =
  "*, requester:users!requester_user_id(name, alias, avatar, rating_avg, show_name_publicly), proposals:proposals(*, responder:users!responder_user_id(rating_avg), counters:proposal_counters(id, by_role, by_user_id, amount, message, created_at))";

/**
 * Same as REQUEST_SELECT minus the `proposal_counters` embed.
 *
 * `proposal_counters` is the private price-negotiation history between a
 * requester and one responder, and `anon` has no SELECT grant on it — so
 * embedding it made the whole guest request feed 401 ("permission denied for
 * table proposal_counters"), taking the visible requests down with it.
 *
 * The fix is to not ask for it rather than to grant anon access: a signed-out
 * browser is looking at open requests, not negotiating one, so haggling history
 * is data they have no need for. (Granting would also have been near-pointless —
 * proposal_counters' RLS is scoped to the two parties, so anon would read zero
 * rows anyway — but the grant itself is the wrong signal to leave in the schema.)
 */
function requestSelect(): string {
  return REQUEST_SELECT;
}

// ── Row mappers ───────────────────────────────────────────────────────────────

function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1)  return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

/**
 * The row shapes these mappers actually receive: a table row plus whatever the select's embedded relations
 * bring with it. They were `any`, which meant every column name in the mappers below was unchecked too.
 *
 * The relations are optional and partial on purpose — each select asks for a different subset of the joined
 * user's columns, so promising a full `Tables<"users">` here would be a lie the compiler would then trust.
 */
type JoinedUser = Partial<Tables<"users">> | null;

type ProposalRow = Tables<"proposals"> & {
  responder?: JoinedUser;
  counters?: Tables<"proposal_counters">[] | null;
};

type RequestRow = Tables<"requests"> & {
  requester?: JoinedUser;
  proposals?: ProposalRow[] | null;
};

type AgreementRow = Tables<"agreements"> & {
  req?: Partial<Tables<"requests">> | null;
  requester?: JoinedUser;
  responder?: JoinedUser;
  /** Never populated: AGREEMENT_SELECT does not ask for it, so every `row.offer?.x` below resolves to
   *  undefined and the `||` fallback is what actually runs. Kept so the behaviour is unchanged; logged as
   *  P13-005 rather than deleted inside a typing pass. */
  offer?: { responder_name?: string | null; responder_avatar?: string | null } | null;
};

function rowToProposal(row: ProposalRow, requesterUserId = ""): Proposal {
  const responderRating = Number(row.responder?.rating_avg ?? 0);
  const { responder: _r, counters: rawCounters, ...rest } = row;
  const counters: ProposalCounter[] = (rawCounters ?? [])
    .sort((a: any, b: any) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .map((c: any): ProposalCounter => ({
      id: c.id,
      by: c.by_role === "requester" || c.by_role === "responder"
        ? c.by_role
        : (c.by_user_id === requesterUserId ? "requester" : "responder"),
      amount: c.amount,
      message: c.message ?? "",
      time: timeAgo(c.created_at),
    }));
  return {
    ...toCamel<Proposal>(rest),
    responderRating,
    postedAt: timeAgo(row.created_at),
    counters,
  };
}

function rowToRequest(row: RequestRow, userLat = 0, userLng = 0, isMineOverride?: boolean): RequestPost {
  const requester = row.requester ?? {};
  const { requester: _req, proposals: rawProposals, ...rest } = row;
  const base = toCamel<RequestPost>(rest);
  const maskedRequesterId = row.is_anonymous ? "" : (base.requesterUserId ?? "");
  return {
    ...base,
    requesterUserId: maskedRequesterId,
    ...(isMineOverride !== undefined ? { isMine: isMineOverride } : {}),
    // #6 privacy: show the requester's first name publicly; "Someone nearby" if posted anonymously.
    // Anonymous must hide the avatar too — a real face next to "Someone nearby"
    // de-anonymises the poster to anyone who knows them.
    requesterName:   row.is_anonymous ? "Someone nearby" : aliasName({ alias: requester.alias, name: requester.name, showNamePublicly: requester.show_name_publicly }),
    requesterAvatar: row.is_anonymous ? "" : (requester.avatar ?? ""),
    requesterRating: row.is_anonymous ? 0 : Number(requester.rating_avg ?? 0),
    postedAt:        timeAgo(row.created_at),
    distanceKm:      (userLat && userLng && row.lat && row.lng)
                       ? haversineKm(userLat, userLng, row.lat, row.lng)
                       : 0,
    photos:    Array.isArray(row.photos) ? row.photos : [],
    proposals: (rawProposals ?? []).map((p) => rowToProposal(p, row.requester_user_id ?? "")),
  };
}

function makePage<T>(rows: T[], count: number | null, from: number, limit: number): import("@/lib/apiClient").Page<T> {
  const nextStart = from + rows.length;
  const hasMore = count != null ? nextStart < count : rows.length === limit;
  return {
    data: rows,
    page: { next_cursor: hasMore ? String(nextStart) : null, has_more: hasMore },
  };
}

/**
 * The name/avatar the responder made the offer under (a provider's or shop's public identity, or the person's first
 * name) — from the accepted proposal. The agreement otherwise showed the responder's personal account name, so a
 * customer who hired "Test Plumber One" saw "Test Provider One" (E2E-026). agreements.proposal_id has no foreign key,
 * so this is a second, batched read.
 */
async function withOfferIdentity(sb: ReturnType<typeof getSupabase>, rows: any[]): Promise<any[]> {
  const ids = Array.from(new Set(rows.map((r) => r.proposal_id).filter(Boolean)));
  if (ids.length === 0) return rows;
  const { data } = await sb.from("proposals").select("id, responder_name, responder_avatar").in("id", ids);
  const byId = new Map((data ?? []).map((p) => [p.id, p]));
  return rows.map((r) => ({ ...r, offer: byId.get(r.proposal_id) }));
}

/** Map a DB agreements row (with nested requester/responder user objects) → Agreement. */
function mapAgreement(row: AgreementRow): Agreement {
  return {
    id: row.id,
    requestId: row.request_id ?? "",
    requestTitle: row.request_title ?? "Agreement",
    proposalId: row.proposal_id ?? "",
    requesterUserId: row.requester_user_id ?? "",
    responderUserId: row.responder_user_id ?? "",
    responderEntityId: row.responder_entity_id ?? undefined,
    responderType: row.responder_type ?? undefined,
    requesterName: row.requester?.name ?? "Requester",
    requesterAvatar: row.requester?.avatar ?? "",
    responderName: row.offer?.responder_name || row.responder?.name || "Responder",
    responderAvatar: row.offer?.responder_avatar || row.responder?.avatar || "",
    agreedPrice: row.agreed_price ?? 0,
    terms: row.terms ?? "",
    scheduledFor: row.scheduled_for ?? "",
    requesterConfirmed: row.requester_confirmed ?? false,
    responderConfirmed: row.responder_confirmed ?? false,
    // agreements carries no CHECK constraint on these three, so the unions are this service's own
    // convention rather than something the database enforces. Narrowed, and saying so.
    paymentMode: (row.payment_mode ?? "OFFLINE") as Agreement["paymentMode"],
    status: (row.status ?? "PENDING") as AgreementStatus,
    createdAt: row.created_at ?? undefined,
    requestArea: row.req?.area ?? undefined,
    providerLat: row.provider_lat ?? undefined,
    providerLng: row.provider_lng ?? undefined,
    liveStatus: (row.live_status as any) ?? undefined,
    trackingToken: row.tracking_token ?? undefined,
    paymentMethod: (row.payment_method ?? null) as Agreement["paymentMethod"],
    paymentStatus: (row.payment_status as any) ?? "UNPAID",
    paymentAmount: row.payment_amount ?? null,
    paymentReference: row.payment_reference ?? null,
    disputeReason: row.dispute_reason ?? null,
  };
}

// Select string that joins requester + responder user profiles and the originating request's area.
const AGREEMENT_SELECT =
  "*, requester:users!requester_user_id(name, avatar), responder:users!responder_user_id(name, avatar), req:requests!request_id(area)";

// The expiry sweeps used to run as TWO serial RPCs on EVERY feed/get/mine/
// agreements call — pure latency tax on each screen open. A ≤2-min stale
// window is invisible to users, so throttle: first call per window pays one
// parallel round-trip, the rest are free.
let lastSweepAt = 0;
async function sweepExpired(sb: ReturnType<typeof getSupabase>): Promise<void> {
  if (Date.now() - lastSweepAt < 120_000) return;
  // Both sweeps are SECURITY DEFINER mutations, deliberately revoked from anon
  // (20260881/20260882) — a signed-out visitor must never be able to close
  // other people's agreements or requests. Without this guard every guest page
  // load fired two RPCs that could only ever come back 401, putting two console
  // errors on the guest path for work a guest is not allowed to do anyway.
  // A signed-in user's next call performs the sweep, so nothing goes unswept.
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return;
  lastSweepAt = Date.now();
  await Promise.all([
    sb.rpc("cancel_expired_agreements"),
    sb.rpc("close_expired_requests"),
  ]).catch(() => { lastSweepAt = 0; /* retry next call */ });
}

async function visibleRequests(rows: RequestPost[]): Promise<RequestPost[]> {
  if (!RESTRICTED_ANDROID_MARKETPLACE) return rows;
  const candidates = rows.map((row) => ({ ...row, name: row.title }));
  const ids = new Set((await visibleMarketplaceEntries(candidates)).map((row) => row.id));
  return rows.filter((row) => ids.has(row.id));
}

export const requestService = {
  async feed(p: { category?: string; cursor?: string | null; special?: string; lat?: number; lng?: number; radiusKm?: number } = {}): Promise<Page<RequestPost>> {
    const sb = getSupabase();
    await sweepExpired(sb);
    const { from, to, limit } = cursorToRange(p.cursor);
    let q = sb.from("requests").select(requestSelect(), { count: "exact" }).in("status", ["OPEN", "AGREED"]);
    if (p.category)              q = q.eq("category_name", p.category);
    if (p.special === "urgent")  q = q.eq("is_urgent", true);
    if (p.special === "recurring") q = q.eq("is_recurring", true);
    // Tiebreak on id so rows with an identical created_at (common with seeded
    // or bulk-inserted data) don't reshuffle between offset pages — the same
    // reason community_posts_feed orders on cp.id desc as a second key.
    const { data, error, count } = await q
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);
    throwIfError(error);

    const radiusLimit = p.radiusKm ?? currentRadiusKm();

    // rawRows (this page's full width from the server) drives pagination;
    // rows (radius-filtered) is what's returned. Using the filtered length for
    // has_more/next_cursor — as this used to — desyncs the cursor from `count`
    // (which is the server's unfiltered exact total): the cursor would advance
    // by fewer rows than the server actually served, so "Load more" re-serves
    // already-seen rows, and a page that's entirely outside the radius stalls
    // pagination forever (next_cursor never moves). Same fix communityService
    // already applies for exactly this reason — see its comment on makePage.
    // PostgREST types an embedded select's rows as a union with GenericStringError. throwIfError above has
    // already thrown if the query failed, so what is left here is the row.
    const rawRows = ((data ?? []) as unknown as RequestRow[]).map((r) => rowToRequest(r, p.lat, p.lng));
    const uid = await currentUserId();
    let myIds: Set<string> | null = null;
    if (uid && rawRows.some((r) => r.isAnonymous) && typeof sb.rpc === "function") {
      const { data: idRows, error: idErr } = await sb.rpc("my_request_ids");
      if (!idErr && Array.isArray(idRows)) {
        myIds = new Set(idRows as string[]);
      }
    }
    const taggedRows = uid
      ? rawRows.map((r) => ({
          ...r,
          isMine: r.isMine ?? (r.requesterUserId === uid || myIds?.has(r.id) === true),
        }))
      : rawRows;
    let rows = taggedRows;
    if (p.lat && p.lng) {
      // A request is only visible within the SMALLER of (a) the viewer's own
      // radius preference and (b) the radius the poster chose for that post —
      // the poster's broadcast boundary is a hard cap, not just a suggestion.
      rows = rows.filter((r) => {
        const postCap = r.radiusKm ? Math.min(radiusLimit, r.radiusKm) : radiusLimit;
        return r.distanceKm <= postCap;
      });
    }
    return { data: await visibleRequests(rows), page: makePage(rawRows, count, from, limit).page };
  },

  async mine(userLat = 0, userLng = 0): Promise<RequestPost[]> {
    const sb = getSupabase();
    await sweepExpired(sb);
    const uid = await currentUserId();
    if (!uid) return [];
    let rows: RequestRow[] = [];
    if (typeof sb.rpc === "function") {
      const { data: idRows, error: idErr } = await sb.rpc("my_request_ids");
      throwIfError(idErr);
      const ids = Array.isArray(idRows) ? (idRows as string[]) : [];
      if (ids.length === 0) return [];
      const { data, error } = await sb
        .from("requests")
        .select(requestSelect())
        .in("id", ids)
        .order("created_at", { ascending: false });
      throwIfError(error);
      rows = (data ?? []) as unknown as RequestRow[];
    } else {
      const { data, error } = await sb
        .from("requests")
        .select(requestSelect())
        .eq("requester_user_id", uid)
        .order("created_at", { ascending: false });
      throwIfError(error);
      rows = (data ?? []) as unknown as RequestRow[];
    }
    return visibleRequests(rows.map((r) => rowToRequest(r, userLat, userLng, true)));
  },

  async get(id: string, userLat = 0, userLng = 0): Promise<RequestPost | undefined> {
    const sb = getSupabase();
    await sweepExpired(sb);
    const { data, error } = await sb.from("requests").select(requestSelect()).eq("id", id).maybeSingle();
    throwIfError(error);
    if (!data) return undefined;
    const raw = data as unknown as RequestRow;
    const uid = await currentUserId();
    let isMine = Boolean(uid && raw.requester_user_id === uid);
    if (!isMine && uid && raw.is_anonymous && typeof sb.rpc === "function") {
      const { data: ownerFlag, error: ownerErr } = await sb.rpc("is_request_owner", { p_request_id: id });
      if (!ownerErr && ownerFlag === true) isMine = true;
    }
    return (await visibleRequests([rowToRequest(raw, userLat, userLng, isMine)]))[0];
  },

  async create(data: Partial<RequestPost>) {
    await requireMarketplaceEntry({ ...data, name: data.title });
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED", message: "Sign in to post a request" }, 401);
    const cols = pickColumns(data as Record<string, unknown>, REQUEST_COLUMNS);
    const roundedCoords = roundCoarseCoords(
      cols.lat as number | null | undefined,
      cols.lng as number | null | undefined,
    );
    const row = {
      ...toSnake({ ...cols, ...roundedCoords }),
      requester_user_id: data.isAnonymous ? null : uid,
      status: "OPEN",
    };
    const { data: created, error } = await sb.from("requests").insert(row).select().maybeSingle();
    throwIfError(error);
    const mapped = toCamel<RequestPost>(created);
    return {
      ...mapped,
      requesterUserId: data.isAnonymous ? "" : (mapped.requesterUserId ?? uid),
      isMine: true,
    };
  },

  async update(id: string, data: Partial<RequestPost>): Promise<RequestPost> {
    await requireMarketplaceEntry({ ...data, name: data.title });
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED" }, 401);
    const cols = pickColumns(data as Record<string, unknown>, REQUEST_COLUMNS);
    const roundedCoords = roundCoarseCoords(
      cols.lat as number | null | undefined,
      cols.lng as number | null | undefined,
    );
    const { data: updated, error } = await sb.from("requests").update(toSnake({ ...cols, ...roundedCoords })).eq("id", id).select().maybeSingle();
    throwIfError(error);
    if (!updated) throw toApiError({ code: "NOT_ALLOWED", message: "You do not have permission to edit this request" }, 403);
    const mapped = toCamel<RequestPost>(updated);
    return {
      ...mapped,
      ...(mapped.isAnonymous ? { requesterUserId: "" } : {}),
      isMine: true,
    };
  },

  async delete(id: string): Promise<void> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED" }, 401);
    const { error } = await sb.from("requests").delete().eq("id", id);
    throwIfError(error);
  },

  async submitProposal(requestId: string, data: Partial<Proposal>) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED", message: "Sign in to send a proposal" }, 401);
    const cols = pickColumns(data as Record<string, unknown>, PROPOSAL_COLUMNS);

    // A normal user responds under their first name (public identity); a
    // business/provider responds under its own public name/avatar. The
    // claimed entity id is client-supplied, so ownership is verified here
    // (not trusted at face value) before it's allowed to override the name —
    // otherwise anyone could pass another shop's id and impersonate it. A
    // business team member (scoped 'leads' access, or a FULL delegate) may
    // also respond as the business — checked via the same RPC the server-side
    // trigger (enforce_proposal_responder_entity_owner) ultimately enforces,
    // so this courtesy check never grants more than the DB actually allows.
    let responderType = (data.responderType as string) ?? "user";
    let responderEntityId = data.responderEntityId as string | undefined;
    let responderName: string | undefined;
    let responderAvatar: string | undefined;
    let responderTagline: string | undefined;

    if (responderType !== "user" && responderEntityId) {
      const table = responderType === "business" ? "businesses" : "providers";
      const ownerCol = responderType === "business" ? "owner_user_id" : "user_id";
      const nameCol = responderType === "business" ? "name" : "display_name";
      const avatarCol = responderType === "business" ? "cover_image" : "avatar";
      // businesses has no `tagline` column: the lookup failed, `entity` came back null, and every shop replying as its
      // business was refused as UNAUTHORIZED_RESPONDER_ENTITY (E2E-035). A shop's short blurb is its description.
      const taglineCol = responderType === "business" ? "description" : "bio";
      const { data: entity, error: entityError } = await sb.from(table).select(`${ownerCol}, ${nameCol}, ${avatarCol}, ${taglineCol}`).eq("id", responderEntityId).maybeSingle();
      throwIfError(entityError);
      let allowed = !!entity && (entity as any)[ownerCol] === uid;
      if (!allowed && entity && responderType === "business") {
        // Cast: my_business_access_scope isn't in the generated schema types (new RPC).
        const { data: scope } = await sb.rpc("my_business_access_scope", { p_business_id: responderEntityId });
        const row = Array.isArray(scope) ? scope[0] : scope;
        allowed = !!row && (row.access_level === "FULL" || (row.scopes ?? []).includes("leads"));
      }
      if (allowed && entity) {
        responderName = (entity as any)[nameCol] ?? undefined;
        responderAvatar = (entity as any)[avatarCol] ?? "";
        const tagline = ((entity as any)[taglineCol] ?? "") as string;
        responderTagline = tagline ? tagline.slice(0, 140) : undefined;
      } else {
        // P6: Explicit authorization failure rather than silent identity downgrade
        throw toApiError({ code: "UNAUTHORIZED_RESPONDER_ENTITY", message: "You do not have permission to respond on behalf of this entity" }, 403);
      }
    } else {
      responderType = "user";
      responderEntityId = undefined;
    }

    if (responderType === "user") {
      // users has no `bio` column: selecting it failed with 400, so every proposal sent as a person was labelled
      // "Neighbor" with no avatar (E2E-020). First name as before, then alias, then the neutral fallback.
      const { data: me, error: meError } = await sb.from("users").select("name, alias, avatar").eq("id", uid).maybeSingle();
      throwIfError(meError);
      responderName = greetingName(me as { name?: string | null; alias?: string | null } | null);
      responderAvatar = (me as any)?.avatar ?? "";
    }

    const row = {
      ...toSnake(cols),
      request_id: requestId,
      responder_user_id: uid,
      responder_type: responderType,
      responder_entity_id: responderEntityId ?? null,
      responder_name: responderName ?? "Responder",
      responder_avatar: responderAvatar ?? "",
      responder_tagline: responderTagline ?? null,
      status: "SUBMITTED",
    };
    const { data: created, error } = await sb.from("proposals").insert(row).select().maybeSingle();
    throwIfError(error);
    return toCamel<Proposal>(created);
  },

  /** Proposals sent as one business/provider entity (independent of who on the
   *  team actually submitted each one — shared team access means "Sent" must
   *  read the same for everyone managing that business, not just the original
   *  submitter), or — with no entityId — the signed-in user's own personal
   *  proposals sent as themselves. */
  async myProposals(entityId?: string): Promise<(Proposal & { requestTitle: string; requestStatus: string })[]> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return [];
    let q = sb.from("proposals")
      .select("*, request:requests!request_id(title, status)")
      .order("created_at", { ascending: false });
    q = entityId ? q.eq("responder_entity_id", entityId) : q.eq("responder_user_id", uid);
    const { data, error } = await q;
    throwIfError(error);
    return (data ?? []).map((row) => {
      const { request, ...rest } = row;
      return {
        ...rowToProposal(rest),
        requestTitle: request?.title ?? "Request",
        requestStatus: request?.status ?? "OPEN",
      };
    });
  },

  /** Retract a still-SUBMITTED quote (withdraw_proposal RPC) — the responder-only
   *  counterpart to a requester declining it, for a mis-quote sent too fast. */
  async withdrawProposal(proposalId: string): Promise<Proposal> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("withdraw_proposal", { p_proposal_id: proposalId });
    throwIfError(error);
    if (!data) throw new Error("Couldn't withdraw the proposal — please try again.");
    return rowToProposal(data as unknown as ProposalRow);
  },

  async acceptProposal(proposalId: string) {
    const sb = getSupabase();
    // Atomic + owner-checked on the server (accept_proposal RPC): marks the
    // proposal ACCEPTED, creates the agreement, moves the request to
    // IN_PROGRESS and rejects sibling proposals — all in one transaction, so a
    // partial failure can no longer corrupt deal state. See
    // supabase/legacy/migration_launch_hardening.sql.
    const { data, error } = await sb.rpc("accept_proposal", { p_proposal_id: proposalId });
    throwIfError(error);
    notifyEngagementChanged();
    return { agreementId: (data as string) ?? null, status: "PENDING" };
  },

  /** Accept the latest responder-authored counter by immutable counter ID. */
  async acceptProposalCounter(proposalId: string, counterId: string) {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("accept_proposal_counter", {
      p_proposal_id: proposalId,
      p_counter_id: counterId,
    });
    throwIfError(error);
    notifyEngagementChanged();
    return { agreementId: (data as string) ?? null, status: "PENDING" };
  },

  /** Toggle "me too" on a request. Insert if not yet; delete if already done.
   *  Quantity-free — a plain "I want this too".
   *
   *  Still routed through the group_buy_join/_leave RPCs: those predate the
   *  retired customer group-buy feature but are the only writers of
   *  request_me_toos (the table has no direct write policy), so they stay
   *  even though pooled group buys are gone. */
  async meToo(requestId: string): Promise<{ ok: boolean; meTooed: boolean; count?: number }> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED" }, 401);

    const { data, error } = await sb.rpc("me_too_toggle", { p_request_id: requestId });
    if (error) throw toApiError(error);
    const result = data as { meTooed?: boolean; count?: number } | null;
    if (typeof result?.meTooed !== "boolean") throw new Error("Couldn’t confirm your choice. Try again.");
    return { ok: true, meTooed: result.meTooed, count: result.count };
  },

  // ── Agreements ──────────────────────────────────────────────────────────────

  async agreements(): Promise<Agreement[]> {
    const sb = getSupabase();
    await sweepExpired(sb);
    const uid = await currentUserId();
    if (!uid) return [];
    const { data, error } = await sb
      .from("agreements")
      .select(AGREEMENT_SELECT)
      .or(`requester_user_id.eq.${uid},responder_user_id.eq.${uid}`)
      .order("created_at", { ascending: false });
    throwIfError(error);
    return (await withOfferIdentity(sb, data ?? [])).map(mapAgreement);
  },

  async getAgreement(id: string): Promise<Agreement | undefined> {
    const sb = getSupabase();
    await sweepExpired(sb);
    const { data, error } = await sb
      .from("agreements")
      .select(AGREEMENT_SELECT)
      .eq("id", id)
      .maybeSingle();
    throwIfError(error);
    if (!data) return undefined;
    const [row] = await withOfferIdentity(sb, [data]);
    return mapAgreement(row);
  },

  async confirmAgreement(id: string) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED" }, 401);

    const { data, error } = await sb.rpc("agreement_confirm", { p_id: id });
    throwIfError(error);
    const row = data as any;
    return { ok: true, isRequester: row?.requester_user_id === uid };
  },

  async completeAgreement(id: string) {
    const sb = getSupabase();
    // Server RPC validates the caller is the requester and the deal is in
    // REVIEW before completing — replacing a raw update that any participant
    // could call out of order. It no longer touches an escrow status: STRYT
    // never held the funds, and 20260995 removed the table that claimed it did.
    const { error } = await sb.rpc("agreement_complete", { p_id: id });
    throwIfError(error);
    return { ok: true, status: "COMPLETED" };
  },

  /**
   * Requester claims payment at the authoritative agreed price. Both UPI and
   * cash remain PENDING_CONFIRM until the responder verifies receipt.
   */
  async claimAgreementPayment(
    id: string,
    method: "UPI" | "CASH",
    amount?: number | null,
    reference?: string | null,
  ) {
    const sb = getSupabase();
    // Server RPC validates the caller and ACTIVE state, ignores caller-supplied
    // amounts, derives agreed_price, and awaits responder confirmation.
    const { error } = await sb.rpc("agreement_claim_payment", {
      p_id: id,
      p_method: method,
      p_amount: amount ?? undefined,
      p_reference: reference ?? undefined,
    });
    throwIfError(error);
    return { ok: true };
  },

  /** Responder confirms they received the UPI payment → PAID + DEPOSIT_PAID. */
  async confirmAgreementPayment(id: string) {
    const sb = getSupabase();
    const { error } = await sb.rpc("agreement_confirm_payment", { p_id: id });
    throwIfError(error);
    return { ok: true };
  },

  /** Responder rejects the claim → REJECTED; requester can try again. */
  async rejectAgreementPaymentClaim(id: string) {
    const sb = getSupabase();
    const { error } = await sb.rpc("agreement_reject_payment", { p_id: id });
    throwIfError(error);
    return { ok: true };
  },

  async startWork(id: string) {
    const sb = getSupabase();
    // Responder-only, DEPOSIT_PAID→IN_PROGRESS, validated server-side.
    const { error } = await sb.rpc("agreement_start_work", { p_id: id });
    throwIfError(error);
    return { ok: true, status: "IN_PROGRESS" };
  },

  async submitForReview(id: string) {
    const sb = getSupabase();
    // Responder-only, IN_PROGRESS→REVIEW, validated server-side.
    const { error } = await sb.rpc("agreement_submit_review", { p_id: id });
    throwIfError(error);
    return { ok: true, status: "REVIEW" };
  },

  async dispute(id: string, reason: string) {
    const sb = getSupabase();
    // Party-only, IN_PROGRESS/REVIEW→DISPUTED, validated server-side.
    const { error } = await sb.rpc("agreement_dispute", { p_id: id, p_reason: reason });
    throwIfError(error);
    return { ok: true, status: "DISPUTED" };
  },

  /** Either party backs out of an ACTIVE agreement before any money moves —
   *  server rejects if a payment claim is PENDING_CONFIRM or already PAID.
   *  Reopens the original request and reverts proposals so the requester can
   *  pick someone else. */
  async cancelAgreement(id: string) {
    const sb = getSupabase();
    const { error } = await sb.rpc("agreement_cancel", { p_id: id });
    throwIfError(error);
    return { ok: true, status: "CANCELLED" };
  },

  async submitCounter(proposalId: string, amount: number, message: string = "") {
    const sb = getSupabase();
    const { error } = await sb.rpc("proposal_submit_counter", {
      p_proposal_id: proposalId,
      p_amount: amount,
      p_message: message,
    });
    throwIfError(error);
    return { ok: true };
  },

  /**
   * Rate the other side of an agreement. `ratee` is who did (or asked for) the job: the provider or shop the offer was
   * made under, or a person. Agreement ratings used to be filed against the responder's personal account only, so a
   * provider's or shop's profile, reviews and rating average never received the ratings for its own jobs (E2E-027).
   */
  async rate(ratee: { type: "USER" | "PROVIDER" | "BUSINESS"; id: string }, rating: number, comment: string, tip?: number, agreementId?: string) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED" }, 401);
    const { error } = await sb.from("ratings").insert({
      rater_user_id: uid,
      ratee_type: ratee.type,
      ratee_id: ratee.id,
      rating,
      comment,
      tip: tip ?? null,
      agreement_id: agreementId ?? null,
    });
    // One rating per rater per agreement — the partial unique index rejects a
    // repeat submission so counts can't be inflated by rating the same job twice.
    if (error && (error as { code?: string }).code === "23505") {
      throw toApiError({ code: "ALREADY_RATED", message: "You've already rated this." }, 409);
    }
    throwIfError(error);
    return { ok: true };
  },

  async updateLiveStatus(
    agreementId: string,
    status: import("@/types").JobLiveStatus,
    lat?: number,
    lng?: number
  ): Promise<void> {
    const sb = getSupabase();
    const { error } = await sb.rpc("agreement_update_live_status", {
      p_id: agreementId,
      p_status: status,
      p_lat: lat ?? undefined,
      p_lng: lng ?? undefined,
    });
    throwIfError(error);
  },

  async generateTrackingToken(agreementId: string): Promise<string> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("agreement_create_tracking_token", { p_id: agreementId });
    throwIfError(error);
    return data as string;
  },

  /** Provider "Request payment" on an agreement. The server checks the caller is the responder (or their team),
   *  that payment is still owed and a 6-hour cooldown, and sends the AGREEMENT notification with its Pay Now
   *  metadata (20260980; the cooldown used to live only in this device's localStorage). */
  async nudgeAgreementPayment(id: string) {
    return notificationService.requestPaymentNudge("AGREEMENT", id);
  },
};
