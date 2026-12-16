import { getSupabase } from "@/lib/supabaseClient";
import { agreementClosedFilter } from "@/lib/machines/agreement";
import { throwIfError } from "@/lib/supabasePage";
import { functionUrl } from "@/config";
import { ACCOUNT_DELETION_GRACE_DAYS } from "@/lib/accountDeletion";
import { notificationService } from "@/services/engagement/notificationService";

export type ProfileTarget = "CUSTOMER" | "BUSINESS" | "PROVIDER";

/** What was visible when a deletion was scheduled, so cancelling restores exactly that (DEL-5). */
export interface PrevVisibility {
  customerEnabled: boolean;
  businesses: Record<string, boolean>;
  providers: Record<string, boolean>;
}

export interface DeletionRequest {
  id: string;
  userId: string;
  targetType: ProfileTarget;
  targetId: string | null;
  targetName?: string;
  // Nullable in the column; the app type said otherwise and an `any` kept the two from meeting.
  reason: string | null;
  status: "PENDING" | "REVIEWING" | "APPROVED" | "COMPLETED" | "REJECTED";
  createdAt: string;
  updatedAt: string;
  user?: {
    name: string;
  };
}

export const profileControlService = {
  /**
   * Toggles profile visibility (ON/OFF) via the profile-control Edge Function.
   */
  async setEnabled(targetType: ProfileTarget, targetId: string | null, enabled: boolean): Promise<void> {
    const sb = getSupabase();
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error("Authentication required");

    const res = await fetch(functionUrl("profile-control"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ targetType, targetId, enabled }),
    });

    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json.message || "Failed to update profile visibility status");
    }
  },

  /**
   * Self-serve account deletion schedule (Play / App Store User Data policy).
   * Hides the profile immediately and permanently purges after
   * ACCOUNT_DELETION_GRACE_DAYS unless the user cancels. No admin approval.
   */
  async requestDeletion(targetType: ProfileTarget, targetId: string | null, reason: string): Promise<void> {
    const sb = getSupabase();
    const { data: { session } } = await sb.auth.getSession();
    if (!session || !session.user) throw new Error("Authentication required");

    // What was visible before the grace period starts, so cancelling restores exactly this and doesn't expose a
    // profile or storefront that was deliberately hidden (DEL-5, column added by 20260981).
    let prevVisibility: PrevVisibility | null = null;
    if (targetType === "CUSTOMER") {
      const uid = session.user.id;

      // Batch independent preflight checks and visibility snapshots so mobile
      // deletion scheduling does not stall on seven serial network round-trips.
      const [
        { count: activeAgreements },
        { data: existing },
        { data: me },
        { data: bizRows },
        { data: provRows },
      ] = await Promise.all([
        sb
          .from("agreements")
          .select("*", { count: "exact", head: true })
          .or(`requester_user_id.eq.${uid},responder_user_id.eq.${uid}`)
          .not("status", "in", agreementClosedFilter()),
        sb
          .from("profile_deletion_requests")
          .select("id")
          .eq("user_id", uid)
          .eq("target_type", "CUSTOMER")
          .in("status", ["PENDING", "REVIEWING"])
          .limit(1)
          .maybeSingle(),
        sb.from("users").select("customer_enabled").eq("id", uid).maybeSingle(),
        sb.from("businesses").select("id, owner_enabled").eq("owner_user_id", uid),
        sb.from("providers").select("id, owner_enabled").eq("user_id", uid),
      ]);

      if (activeAgreements && activeAgreements > 0) {
        throw new Error("You still have active deals. Finish or cancel them before deleting your account.");
      }

      // There used to be a second gate here, blocking deletion while any payments row had
      // escrow_status = 'HELD'. STRYT never held funds, so that state could not be reached and the
      // check only ever cost a round trip; 20260995 dropped the table with it. Payment is settled
      // directly between the two people over UPI or cash — the active-deal check above is the real
      // gate, because that is the only thing deletion could leave hanging.
      if (existing) {
        throw new Error("Account deletion is already scheduled. Open the deletion screen to cancel or wait for purge.");
      }

      prevVisibility = {
        customerEnabled: (me as any)?.customer_enabled !== false,
        businesses: Object.fromEntries(((bizRows ?? []) as any[]).map((b) => [b.id, b.owner_enabled !== false])),
        providers: Object.fromEntries(((provRows ?? []) as any[]).map((p) => [p.id, p.owner_enabled !== false])),
      };
    }

    const { error } = await sb.from("profile_deletion_requests").insert({
      user_id: session.user.id,
      target_type: targetType,
      target_id: targetId,
      reason: reason.trim() || "User requested account deletion",
      status: "PENDING",
      prev_visibility: prevVisibility,
    } as any);
    throwIfError(error);

    if (targetType === "CUSTOMER") {
      // DEL-1: Auto-pause discoverability on user, businesses & providers during 30-day grace period
      const [{ error: userErr }, { error: bizErr }, { error: provErr }] = await Promise.all([
        sb
          .from("users")
          .update({ customer_enabled: false })
          .eq("id", session.user.id),
        sb
          .from("businesses")
          .update({ owner_enabled: false })
          .eq("owner_user_id", session.user.id),
        sb
          .from("providers")
          .update({ owner_enabled: false })
          .eq("user_id", session.user.id),
      ]);
      if (userErr) console.warn("Failed to soft-disable user profile:", userErr.message);
      if (bizErr) console.warn("Failed to pause owned businesses on deletion request:", bizErr.message);
      if (provErr) console.warn("Failed to pause provider profile on deletion request:", provErr.message);
    }
  },

  /** Cancel a scheduled CUSTOMER deletion during the grace period. */
  async cancelDeletion(): Promise<void> {
    const { error } = await getSupabase().rpc("cancel_customer_deletion");
    if (error?.message.includes("ACCOUNT_DELETION_CANNOT_CANCEL")) {
      throw new Error("This deletion is no longer in its cancellation period.");
    }
    throwIfError(error);
  },

  /**
   * Completes permanent deletion after the grace period (self-serve).
   * Calls the purge-deleted-accounts Edge Function.
   */
  async completeScheduledDeletion(): Promise<void> {
    const sb = getSupabase();
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error("Authentication required");

    const res = await fetch(functionUrl("purge-deleted-accounts"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({}),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) {
      throw new Error(json.message || "Could not complete account deletion.");
    }
  },

  /** Grace period length shown in UI copy. */
  graceDays: ACCOUNT_DELETION_GRACE_DAYS,

  /**
   * Retrieves all deletion requests (Admin only).
   */
  async getDeletionRequests(): Promise<DeletionRequest[]> {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("profile_deletion_requests")
      .select("*, user:users!user_id(name)")
      .order("created_at", { ascending: false });

    throwIfError(error);

    const rows = data || [];
    const bizIds = [...new Set(rows.filter((r) => r.target_type === "BUSINESS" && r.target_id).map((r) => r.target_id as string))];
    const provIds = [...new Set(rows.filter((r) => r.target_type === "PROVIDER" && r.target_id).map((r) => r.target_id as string))];

    const [bizRes, provRes] = await Promise.all([
      bizIds.length > 0 ? sb.from("businesses").select("id, name").in("id", bizIds) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
      provIds.length > 0 ? sb.from("providers").select("id, display_name").in("id", provIds) : Promise.resolve({ data: [] as { id: string; display_name: string }[] }),
    ]);

    const bizNames = new Map((bizRes.data ?? []).map((b) => [b.id, b.name]));
    const provNames = new Map((provRes.data ?? []).map((p) => [p.id, p.display_name]));

    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      targetType: r.target_type as ProfileTarget,
      targetId: r.target_id,
      targetName:
        r.target_type === "BUSINESS" && r.target_id
          ? bizNames.get(r.target_id)
          : r.target_type === "PROVIDER" && r.target_id
          ? provNames.get(r.target_id)
          : undefined,
      reason: r.reason,
      status: r.status as DeletionRequest["status"],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      user: r.user ? { name: r.user.name } : undefined,
    }));
  },

  /**
   * Updates a deletion request status (Admin only).
   */
  async updateRequestStatus(requestId: string, status: DeletionRequest["status"]): Promise<void> {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("profile_deletion_requests")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", requestId)
      .select("user_id")
      .maybeSingle();

    throwIfError(error);

    if (data?.user_id && status === "REJECTED") {
      try {
        await notificationService.send(
          data.user_id,
          "Deletion request declined",
          "STRYT admin didn't approve your account deletion request.",
          "/settings",
          "SYSTEM"
        );
      } catch (err) {
        console.warn("Failed to send deletion-request notification:", err);
      }
    }
  },

  /**
   * Admin-only permanent deletion command via the admin-delete-profile Edge Function.
   */
  async adminDeleteProfile(
    targetType: ProfileTarget,
    targetId: string,
    reason: string,
    confirmation: string
  ): Promise<void> {
    const sb = getSupabase();
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error("Authentication required");

    const res = await fetch(functionUrl("admin-delete-profile"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ targetType, targetId, reason, confirmation }),
    });

    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json.message || "Deletion failed or blocked by active disputes/contracts.");
    }
  },

  /** Everything this account holds, for the "Download my data" export (DEL-3: the export used to carry only the
   *  profile, saved places, bookings and requests — not messages, reviews, deals, payments or emergency contacts,
   *  which data-portability requires). Every read goes through RLS as this user, so a table that returns nothing
   *  simply contributes an empty list. */
  async exportBundle(): Promise<Record<string, unknown>> {
    const sb = getSupabase();
    const { data: { session } } = await sb.auth.getSession();
    if (!session?.user) throw new Error("Authentication required");
    const uid = session.user.id;

    // Anonymous requests carry no requester_user_id (SEC-02), so own requests are matched by id.
    const { data: ownRequestIds, error: ownRequestErr } = await sb.rpc("my_request_ids");
    if (ownRequestErr) throw ownRequestErr;
    const requestIds = Array.isArray(ownRequestIds) ? (ownRequestIds as string[]) : [];

    const sets: { key: string; table: string; match: string; select?: string }[] = [
      { key: "appointments", table: "appointments", match: `customer_user_id.eq.${uid}` },
      { key: "queueVisits", table: "queue_tokens", match: `customer_user_id.eq.${uid}` },
      {
        key: "requests",
        table: "requests",
        match: requestIds.length > 0 ? `id.in.(${requestIds.join(",")})` : `requester_user_id.eq.${uid}`,
      },
      { key: "proposals", table: "proposals", match: `responder_user_id.eq.${uid}` },
      { key: "agreements", table: "agreements", match: `requester_user_id.eq.${uid},responder_user_id.eq.${uid}` },
      { key: "messages", table: "messages", match: `sender_id.eq.${uid}` },
      { key: "reviewsWritten", table: "ratings", match: `rater_user_id.eq.${uid}` },
      { key: "communityPosts", table: "community_posts", match: `author_user_id.eq.${uid}` },
      { key: "communityComments", table: "post_comments", match: `author_user_id.eq.${uid}` },
      { key: "emergencyContacts", table: "emergency_contacts", match: `owner_user_id.eq.${uid}` },
      { key: "customPayments", table: "custom_payments", match: `payer_user_id.eq.${uid}` },
      { key: "reportsFiled", table: "reports", match: `reporter_user_id.eq.${uid}` },
      { key: "bugReports", table: "bug_reports", match: `user_id.eq.${uid}` },
      { key: "pgResidents", table: "pg_residents", match: `user_id.eq.${uid}` },
      { key: "pgTickets", table: "pg_tickets", match: `created_by_user_id.eq.${uid}` },
    ];

    const results = await Promise.all(
      sets.map(async (s) => {
        const { data } = await sb.from(s.table as any).select(s.select ?? "*").or(s.match).limit(2000);
        return [s.key, data ?? []] as const;
      }),
    );
    return Object.fromEntries(results);
  },
};
