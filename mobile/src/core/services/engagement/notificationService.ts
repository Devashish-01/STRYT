import { getSupabase, currentUserId } from "@/core/supabaseClient";
import type { AppNotification, NotificationType, NotificationMetadata } from "@/core/types";

/** `created_at` is nullable in most tables, and this has always been handed those nulls: `new Date(null)`
 *  is the epoch, so a row without a timestamp reads as 1970. That is preserved here, not introduced —
 *  see P12-002 for the question of what it should show instead. */
function relDate(iso: string | null): string {
  const d = Math.floor((Date.now() - new Date(iso ?? 0).getTime()) / 60000); // minutes
  if (d < 1) return "just now";
  if (d < 60) return `${d}m ago`;
  const h = Math.floor(d / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return `${Math.floor(days / 7)}w ago`;
}

function toNotif(row: Record<string, unknown>): AppNotification {
  return {
    id: row.id as string,
    type: row.type as NotificationType,
    title: row.title as string,
    body: row.body as string,
    deepLink: row.deep_link as string,
    isRead: row.is_read as boolean,
    time: relDate(row.created_at as string),
    createdAt: row.created_at as string,
    metadata: (row.metadata as AppNotification["metadata"]) ?? null,
  };
}

/** Which context's notifications to show. CUSTOMER also includes legacy/system
 *  rows that have no scope. Omit entirely for the unfiltered "everything" view. */
export type NotifScope = { scope: "CUSTOMER" | "BUSINESS" | "PROVIDER" | "DELIVERY"; id?: string };

export type ClassifiedNotifScope =
  | { scope: "CUSTOMER" }
  | { scope: "DELIVERY" }
  | { scope: "BUSINESS"; id: string }
  | { scope: "PROVIDER"; id: string };

export interface UnreadBreakdown {
  all: number;
  personal: number;
  delivery: number;
  /** Keyed by filter key (`"personal"`, `"delivery"`, `"business:<id>"`, `"provider:<id>"`). */
  byKey: Record<string, number>;
}

const CUSTOMER_PERSONAL_ENTITY_TYPES = new Set(["NEW_BUSINESS", "NEW_PROVIDER", "NEW_PLACE", "OFFER", "RATING_REPLY"]);

/** Canonical scope classifier used for unread breakdowns and resilient live-alert routing. */
export function classifyNotificationScope(row: {
  type?: string | null;
  deep_link?: string | null;
  deepLink?: string | null;
  entity_type?: string | null;
  entity_id?: string | null;
  metadata?: NotificationMetadata | null;
}): ClassifiedNotifScope {
  const entityType = row.entity_type ?? null;
  const entityId = row.entity_id ?? null;
  const deepLink = row.deep_link ?? row.deepLink ?? "";
  const type = row.type ?? "";

  if (entityType === "DELIVERY" || deepLink.startsWith("/delivery")) {
    return { scope: "DELIVERY" };
  }
  if (CUSTOMER_PERSONAL_ENTITY_TYPES.has(type) || entityType === "PLACE") {
    return { scope: "CUSTOMER" };
  }
  if (entityType === "BUSINESS" && entityId) {
    return { scope: "BUSINESS", id: entityId };
  }
  if (entityType === "PROVIDER" && entityId) {
    return { scope: "PROVIDER", id: entityId };
  }
  if (!entityType) {
    const consolePath = /^\/(business|provider)\/([^/?#]+)\/manage(?:[/?#]|$)/.exec(deepLink);
    if (consolePath) {
      return { scope: consolePath[1] === "business" ? "BUSINESS" : "PROVIDER", id: consolePath[2] };
    }
  }
  const metaBizId = (row.metadata as Record<string, unknown> | null | undefined)?.businessId;
  if (entityType === "bulk_deal" && typeof metaBizId === "string" && metaBizId) {
    return { scope: "BUSINESS", id: metaBizId };
  }
  return { scope: "CUSTOMER" };
}

/** How many notifications one page holds (NOTIF-5: the list used to stop at this many, with no way to see older). */
export const NOTIFICATION_PAGE_SIZE = 50;

export interface RecentNotificationGroup {
  hat: ClassifiedNotifScope;
  items: AppNotification[];
  unread: number;
}

export interface RecentNotificationDigest {
  groups: RecentNotificationGroup[];
  from: string;
  through: string;
}

type DigestClaim = RecentNotificationDigest | { retryAfterSeconds: number } | null;
const digestClaims = new Map<string, Promise<DigestClaim>>();
const UNPRESENTED_DIGEST_TTL_MS = 5 * 60 * 1000;
let currentDigestSession = "";
let unpresentedDigest: { result: RecentNotificationDigest; expiresAt: number } | undefined;

function digestSessionKey(userId: string, accessToken: string): string {
  try {
    const encoded = accessToken.split(".")[1];
    const claims = JSON.parse(atob(encoded.replace(/-/g, "+").replace(/_/g, "/")));
    if (typeof claims.session_id === "string") return `${userId}:${claims.session_id}`;
  } catch {
    // Test and legacy tokens may lack the session claim. Fence on that token.
  }
  return `${userId}:${accessToken}`;
}

function applyScope(q: any, scope?: NotifScope) {
  if (!scope) return q;
  // The rider's work: accept explicit DELIVERY rows plus legacy/20261005 /delivery links stamped PROVIDER.
  if (scope.scope === "DELIVERY") {
    return q.or("entity_type.eq.DELIVERY,deep_link.like./delivery%");
  }
  if (scope.scope === "BUSINESS" || scope.scope === "PROVIDER") {
    let scoped = q
      .eq("entity_type", scope.scope)
      .eq("entity_id", scope.id ?? "")
      .not("type", "in", "(NEW_BUSINESS,NEW_PROVIDER,OFFER,RATING_REPLY)");
    if (scope.scope === "PROVIDER") {
      scoped = scoped.not("deep_link", "like", "/delivery%");
    }
    return scoped;
  }
  // CUSTOMER: personal + legacy null + discovery broadcasts & review replies addressed to the customer.
  return q.or(
    "entity_type.is.null,entity_type.eq.CUSTOMER,entity_type.eq.PLACE,and(entity_type.in.(BUSINESS,PROVIDER),type.in.(NEW_BUSINESS,NEW_PROVIDER,OFFER,RATING_REPLY))",
  );
}

const HANDLED_BOOKING: Record<string, { statusPill: string; tone: string }> = {
  ACCEPTED: { statusPill: "Confirmed", tone: "success" },
  REJECTED: { statusPill: "Declined", tone: "danger" },
  CANCELLED: { statusPill: "Cancelled", tone: "danger" },
  COMPLETED: { statusPill: "Completed", tone: "success" },
  NO_SHOW: { statusPill: "No-show", tone: "danger" },
};

const DELIVERY_ACTIONS = ["TRACK_DELIVERY", "CALL_RIDER", "CALL_CUSTOMER", "REASSIGN_DELIVERY", "READY_FOR_REDELIVERY", "ACCEPT_DELIVERY", "DECLINE_DELIVERY"];

/** What a delivery notification should say once its order has ended, and in which tone. Null while the order is still live. */
const FINISHED_ORDER: Record<string, { statusPill: string; tone: string } | undefined> = {
  COMPLETED: { statusPill: "Delivered", tone: "success" },
  CANCELLED: { statusPill: "Cancelled", tone: "danger" },
  REJECTED: { statusPill: "Declined", tone: "danger" },
  NO_SHOW: { statusPill: "No-show", tone: "danger" },
};

/**
 * A booking request notification keeps its Accept/Decline buttons in its stored metadata forever, so once the
 * booking was handled anywhere else (the console, another device, a teammate) the buttons stayed and tapping them
 * failed with INVALID_TRANSITION (E2E-007). This looks up the live status of those bookings in one query and shows
 * handled ones as handled. Best effort: if the lookup fails the list is returned unchanged.
 */
export async function reconcileBookingActions(sb: ReturnType<typeof getSupabase>, items: AppNotification[]): Promise<AppNotification[]> {
  const pending = items.filter((n) => {
    const actions = (n.metadata?.actions ?? []) as string[];
    const bookingButtons = actions.includes("ACCEPT") || actions.includes("DECLINE");
    // A delivery notification carries the one-time code and its own buttons; both are stale once the order is over.
    const deliveryState = n.type === "DELIVERY" && (!!n.metadata?.handoffCode || actions.some((a) => DELIVERY_ACTIONS.includes(a)));
    return !!n.metadata?.appointmentId && (bookingButtons || deliveryState);
  });
  if (pending.length === 0) return items;
  const ids = Array.from(new Set(pending.map((n) => String(n.metadata!.appointmentId))));
  const { data, error } = await sb.from("appointments").select("id, status").in("id", ids);
  if (error || !data) return items;
  const statusById = new Map(data.map((a: { id: string; status: string }) => [a.id, a.status]));
  return items.map((n) => {
    const status = n.metadata?.appointmentId ? statusById.get(String(n.metadata.appointmentId)) : undefined;
    if (!pending.includes(n)) return n;
    if (n.type === "DELIVERY") {
      const ended = status ? FINISHED_ORDER[status] : undefined;
      if (!ended) return n;
      // Over: no code to read out (not even inside the message), nothing to track or call, no stale "on the way", and the card
      // says how it ended.
      const code = n.metadata?.handoffCode;
      const body = code ? n.body.split(code).join("••••••") : n.body;
      return { ...n, body, metadata: { ...n.metadata, ...ended, actions: [], handoffCode: undefined, etaText: undefined } } as AppNotification;
    }
    const handled = status ? HANDLED_BOOKING[status] : undefined;
    if (!handled) return n;
    return { ...n, metadata: { ...n.metadata, ...handled, actions: [] } } as AppNotification;
  });
}

export const notificationService = {
  async claimRecentDigest(userId: string): Promise<DigestClaim> {
    const sb = getSupabase();
    const { data: auth } = await sb.auth.getSession();
    if (auth.session?.user.id !== userId) return null;
    const accessToken = auth.session.access_token;
    const sessionKey = digestSessionKey(userId, accessToken);
    if (currentDigestSession !== sessionKey) {
      currentDigestSession = sessionKey;
      unpresentedDigest = undefined;
    }
    if (unpresentedDigest) {
      const cached = unpresentedDigest;
      if (cached.expiresAt > Date.now()) {
        // A team grant can change while the sheet is waiting behind a gate.
        // Re-check the previews under the current session before displaying them.
        const ids = cached.result.groups.flatMap((group) => group.items.map((item) => item.id));
        if (!ids.length) return cached.result;
        const { data, error } = await sb.from("notifications").select("id").eq("user_id", userId)
          .eq("is_read", false).in("id", ids).setHeader("Authorization", `Bearer ${accessToken}`);
        if (error) throw error;
        if (cached !== unpresentedDigest || sessionKey !== currentDigestSession) return null;
        const permitted = new Set((data ?? []).map((row) => row.id));
        if (permitted.size === ids.length) return cached.result;
        const groups = cached.result.groups.flatMap((group) => {
          const items = group.items.filter((item) => permitted.has(item.id));
          return items.length ? [{ ...group, items, unread: items.length }] : [];
        });
        if (!groups.length) {
          unpresentedDigest = undefined;
          return null;
        }
        cached.result = { ...cached.result, groups };
        return cached.result;
      }
      unpresentedDigest = undefined;
    }

    const activeClaim = digestClaims.get(sessionKey);
    if (activeClaim) return activeClaim;
    const claim = (async () => {
      const { data, error } = await sb.rpc("claim_recent_notification_digest")
        .setHeader("Authorization", `Bearer ${accessToken}`);
      if (error) throw error;
      if (!data) return null;
      if (typeof data === "object" && !Array.isArray(data) && typeof data.retryAfterSeconds === "number") {
        return { retryAfterSeconds: data.retryAfterSeconds };
      }
      const result = data as unknown as {
        from: string;
        through: string;
        groups: { scope: ClassifiedNotifScope["scope"]; entityId: string | null; unread: number; items: Record<string, unknown>[] }[];
      };
      const groups = result.groups.map(({ scope, entityId, items, unread }) => ({
        hat: classifyNotificationScope({ entity_type: scope, entity_id: entityId }),
        items: items.map(toNotif),
        unread,
      }));
      const digest = { groups, from: result.from, through: result.through };
      if (currentDigestSession === sessionKey && groups.length) {
        unpresentedDigest = { result: digest, expiresAt: Date.now() + UNPRESENTED_DIGEST_TTL_MS };
      }
      return digest;
    })();
    digestClaims.set(sessionKey, claim);
    const clear = () => {
      if (digestClaims.get(sessionKey) === claim) digestClaims.delete(sessionKey);
    };
    void claim.then(clear, clear);
    return claim;
  },

  confirmRecentDigestDisplayed(digest: RecentNotificationDigest) {
    if (unpresentedDigest?.result === digest) unpresentedDigest = undefined;
  },

  /** Keep a preview per hat, including hats with activity below the first page. */
  async listRecentAcrossHats(includeAll = false): Promise<RecentNotificationGroup[]> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return [];
    const since = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
    const groups = new Map<string, RecentNotificationGroup>();
    let cursor: { id: string; createdAt: string } | undefined;
    const pageSize = 100;

    for (;;) {
      let query = sb.from("notifications").select("*").eq("user_id", uid).gte("created_at", since);
      if (cursor) {
        const time = JSON.stringify(cursor.createdAt);
        const id = JSON.stringify(cursor.id);
        query = query.or(`created_at.lt.${time},and(created_at.eq.${time},id.lt.${id})`);
      }
      const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(pageSize);
      if (error) throw error;
      for (const row of data ?? []) {
        const hat = classifyNotificationScope(row as Record<string, unknown>);
        const key = "id" in hat ? `${hat.scope}:${hat.id}` : hat.scope;
        let group = groups.get(key);
        if (!group) {
          group = { hat, items: [], unread: 0 };
          groups.set(key, group);
        }
        if (!row.is_read) group.unread += 1;
        if (includeAll || group.items.length < 5) group.items.push(toNotif(row));
      }
      const last = data?.[data.length - 1];
      if (!last?.created_at || (data?.length ?? 0) < pageSize) break;
      cursor = { id: last.id, createdAt: last.created_at };
    }
    return [...groups.values()];
  },

  /** Newest first, with a stable tie-breaker for equal timestamps. */
  async list(scope?: NotifScope, before?: Pick<AppNotification, "createdAt" | "id">): Promise<AppNotification[]> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return [];
    let q = sb.from("notifications").select("*").eq("user_id", uid);
    q = applyScope(q, scope);
    if (before?.createdAt) {
      const time = JSON.stringify(before.createdAt);
      const id = JSON.stringify(before.id);
      q = q.or(`created_at.lt.${time},and(created_at.eq.${time},id.lt.${id}),created_at.is.null`);
    } else if (before) {
      q = q.is("created_at", null).lt("id", before.id);
    }
    const { data, error } = await q
      .order("created_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false })
      .limit(NOTIFICATION_PAGE_SIZE);
    if (error) throw error;
    return reconcileBookingActions(sb, (data ?? []).map(toNotif));
  },

  async getUnreadCount(scope?: NotifScope): Promise<number> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return 0;
    let q = sb.from("notifications").select("*", { count: "exact", head: true }).eq("user_id", uid).eq("is_read", false);
    q = applyScope(q, scope);
    const { count, error } = await q;
    if (error) throw error;
    return count ?? 0;
  },

  /** Compute per-hat unread totals across every unread page for the current user. */
  async getUnreadBreakdown(): Promise<UnreadBreakdown> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return { all: 0, personal: 0, delivery: 0, byKey: {} };
    const byKey: Record<string, number> = {};
    let personal = 0;
    let delivery = 0;
    let all = 0;
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await sb
        .from("notifications")
        .select("id, type, deep_link, entity_type, entity_id, metadata")
        .eq("user_id", uid)
        .eq("is_read", false)
        .order("id", { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw error;
      const rows = data ?? [];
      all += rows.length;
      for (const row of rows) {
        const classified = classifyNotificationScope(row as Record<string, unknown>);
        const key =
          classified.scope === "CUSTOMER"
            ? "personal"
            : classified.scope === "DELIVERY"
              ? "delivery"
              : classified.scope === "BUSINESS"
                ? `business:${classified.id}`
                : `provider:${classified.id}`;
        byKey[key] = (byKey[key] ?? 0) + 1;
        if (classified.scope === "CUSTOMER") personal += 1;
        else if (classified.scope === "DELIVERY") delivery += 1;
      }
      if (rows.length < pageSize) break;
    }
    return { all, personal, delivery, byKey };
  },

  // Throws on failure (like remove() below) rather than swallowing the error.
  // Silently discarding it meant a mark-read that never persisted looked
  // identical to one that did — the row's unread dot came back on the next
  // refetch with nothing explaining why.
  async markRead(id: string) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return { ok: true };
    const { error } = await sb
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id)
      .eq("user_id", uid);
    if (error) throw error;
    return { ok: true };
  },

  async markAllRead(scope?: NotifScope) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return { ok: true };
    let q = sb.from("notifications").update({ is_read: true }).eq("user_id", uid).eq("is_read", false);
    q = applyScope(q, scope);
    const { error } = await q;
    if (error) throw error;
    return { ok: true };
  },

  async markRecentRead(window?: Pick<RecentNotificationDigest, "from" | "through">) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return;
    const since = window?.from ?? new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
    let query = sb.from("notifications")
      .update({ is_read: true })
      .eq("user_id", uid)
      .eq("is_read", false)
      .gt("created_at", since);
    if (window) query = query.lte("created_at", window.through);
    const { error } = await query;
    if (error) throw error;
  },

  // Client-side dismissal (swipe-to-delete). RLS's delete_own_notifications
  // policy (20260813_notification_rls.sql) already scopes this to the
  // caller's own rows at the DB level — the .eq("user_id", uid) here is
  // defense in depth, not the actual boundary.
  async remove(id: string) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return { ok: true };
    const { error } = await sb.from("notifications").delete().eq("id", id).eq("user_id", uid);
    if (error) throw error;
    return { ok: true };
  },

  // Push is fired by a database trigger on the notifications table itself
  // (supabase/migrations/20260731_push_on_every_notification.sql), so simply
  // inserting the row delivers the OS-level push too — no separate fetch()
  // here, which would double-push. That single trigger also covers every
  // notification created by Postgres triggers (proposals, agreements, nearby
  // requests, community, etc.), which never had a push path before.
  // Only the recipient themselves or an admin may insert (20260980, E2E-040); anything addressed to someone else goes
  // through a server function that checks the sender's right to send it.
  async send(
    userId: string,
    title: string,
    body: string,
    deepLink: string = "",
    type: NotificationType = "SYSTEM",
    metadata?: NotificationMetadata | null,
    entity_type?: string | null,
    entity_id?: string | null
  ) {
    const sb = getSupabase();
    const { error } = await sb.from("notifications").insert({
      user_id: userId,
      title,
      body,
      deep_link: deepLink,
      type,
      metadata: metadata ?? null,
      entity_type: entity_type ?? null,
      entity_id: entity_id ?? null,
    });
    if (error) throw error;
    return { ok: true };
  },

  async sendBulk(
    userIds: string[],
    title: string,
    body: string,
    deepLink: string = "",
    type: NotificationType = "SYSTEM",
    metadata?: NotificationMetadata | null,
    entity_type?: string | null,
    entity_id?: string | null
  ) {
    if (userIds.length === 0) return { ok: true };
    const sb = getSupabase();
    const rows = userIds.map((user_id) => ({
      user_id,
      title,
      body,
      deep_link: deepLink,
      type,
      metadata: metadata ?? null,
      entity_type: entity_type ?? null,
      entity_id: entity_id ?? null,
    }));
    const { error } = await sb.from("notifications").insert(rows);
    if (error) throw error;
    return { ok: true };
  },

  /** "Request payment" from a shop, provider or their team. The server checks the caller manages the booking, queue
   *  visit or agreement, that payment is still owed, and the cooldown (10 min; 6 h for agreements), and writes the
   *  text itself. */
  async requestPaymentNudge(kind: PaymentNudgeKind, id: string) {
    const sb = getSupabase();
    const { error } = await sb.rpc("request_payment_nudge", { p_kind: kind, p_id: id });
    if (error) {
      const code = String(error.message ?? "");
      const message = code.includes("NUDGE_COOLDOWN")
        ? `A payment reminder was already sent in the last ${kind === "AGREEMENT" ? "6 hours" : "10 minutes"}.`
        : code.includes("ALREADY_PAID")
          ? "This is already paid."
          : code.includes("NO_CUSTOMER")
            ? "No customer account is linked to this entry."
            : code.includes("NOT_ALLOWED")
              ? "Only the business or provider handling this can request payment."
              : code.includes("NOT_FOUND")
                ? "This entry no longer exists."
                : "Couldn't send the payment reminder. Try again.";
      throw new Error(message);
    }
    return { ok: true };
  },
};

export type PaymentNudgeKind = "APPOINTMENT" | "QUEUE" | "AGREEMENT";
