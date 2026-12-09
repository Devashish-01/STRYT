import { getSupabase, currentUserId } from "@/core/supabaseClient";
import { aliasName } from "@/core/lib/publicName";

export interface BusinessLoginConfig {
  loginId: string;
  requireApproval: boolean;
  sessionHours: number;
  isEnabled: boolean;
  accessLevel?: AccessLevel;
  scopes?: Scope[];
}

export type AccessStatus = "PENDING" | "ACTIVE" | "EXPIRED" | "REVOKED" | "DENIED";
export type AccessCheckResult = "ALLOWED" | "DENIED" | "ERROR";
export type AccessLevel = "FULL" | "SCOPED";
/**
 * Team-member grant scopes.
 *
 * `delivery` is grantable as of `20260874_delivery_scope_grantable.sql`. Before
 * that, this comment claimed the DB whitelist already accepted it and it did
 * not: `grant_team_member_access` filtered the array down to the four
 * management scopes, so a delivery grant succeeded while granting nothing, and
 * the hat could only ever appear from an active assignment (TMA-005/DLV-002).
 *
 * If you add a scope here, widen the whitelist in ALL FOUR scope writers —
 * `grant_team_access`, `grant_team_member_access`, `update_team_member_scopes`,
 * `set_business_login` — otherwise the grant works and the first scope edit
 * silently strips it.
 *
 * `money` (`20261018_money_scope.sql`, GAPS #51): delivery totals, unpaid
 * delivered orders, and settling the cash riders hand in. Per-order payments
 * (confirm a UPI claim, take cash at the counter) stay on `appointments`.
 */
export type Scope = "appointments" | "queue" | "catalog" | "leads" | "delivery" | "money" | "residents";
/** Translation key per scope — shared by the switcher and the Team screen so they never drift, and so a Hindi or
 *  Marathi user reads the scope in their own language. Resolve with t() at the point of display. */
export const SCOPE_LABEL_KEYS: Record<Scope, string> = {
  appointments: "scope_label_appointments",
  queue: "scope_label_queue",
  catalog: "scope_label_catalog",
  leads: "scope_label_leads",
  delivery: "scope_label_delivery",
  money: "scope_label_money",
  residents: "scope_label_residents",
};

/** Tick or untick one scope. `money` only shows on the Orders page, so ticking it also ticks Orders, and unticking
 *  Orders unticks it: a money grant on its own would show nothing. */
export function toggleScope(prev: Scope[], s: Scope): Scope[] {
  if (prev.includes(s)) {
    const next = prev.filter((x) => x !== s);
    return s === "appointments" ? next.filter((x) => x !== "money") : next;
  }
  if (s === "money" && !prev.includes("appointments")) return [...prev, "appointments", "money"];
  return [...prev, s];
}

export interface AccessSession {
  id: string;
  businessId: string;
  businessName?: string;
  granteeUserId?: string;
  granteeName: string;
  granteeAvatar?: string;
  status: AccessStatus;
  requestedAt: string;
  expiresAt: string | null;
  accessLevel: AccessLevel;
  scopes: Scope[];
}

export interface AccessScope {
  accessLevel: AccessLevel;
  scopes: Scope[];
}

export interface LoginResult {
  status: AccessStatus;
  businessId: string;
  sessionId: string;
  businessName: string;
}

export const businessAccessService = {
  /** Owner: read the (non-secret) login config for a business. */
  async getConfig(businessId: string): Promise<BusinessLoginConfig | null> {
    const sb = getSupabase();
    const { data } = await sb
      .from("business_login_credentials")
      .select("login_id, require_approval, session_hours, is_enabled, access_level, scopes")
      .eq("business_id", businessId)
      .maybeSingle();
    if (!data) return null;
    return {
      loginId: (data as any).login_id,
      requireApproval: (data as any).require_approval,
      sessionHours: (data as any).session_hours,
      isEnabled: (data as any).is_enabled,
      accessLevel: (data as any).access_level ?? "SCOPED",
      scopes: (data as any).scopes ?? ["appointments", "queue", "catalog", "leads"],
    };
  },

  /** Owner: a guaranteed-unique, shareable login id suggestion for a business. */
  async suggestLogin(businessId: string): Promise<string> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("suggest_business_login", { p_business_id: businessId });
    if (error) return "";
    return (data as string) ?? "";
  },

  /** Owner: create/update the login id, password, approval + session settings. */
  async setLogin(businessId: string, cfg: {
    loginId: string;
    password: string;
    requireApproval: boolean;
    sessionHours: number;
    enabled: boolean;
    accessLevel?: AccessLevel;
    scopes?: Scope[];
  }) {
    const sb = getSupabase();
    const { error } = await sb.rpc("set_business_login", {
      p_business_id: businessId,
      p_login_id: cfg.loginId,
      p_password: cfg.password,
      p_require_approval: cfg.requireApproval,
      p_session_hours: cfg.sessionHours,
      p_enabled: cfg.enabled,
      p_access_level: cfg.accessLevel ?? "SCOPED",
      p_scopes: cfg.scopes ?? ["appointments", "queue", "catalog", "leads"],
    });
    if (error) {
      if (error.code === "23505" || /duplicate|unique/i.test(error.message ?? "")) {
        throw new Error("That login id is already taken — pick another.");
      }
      throw new Error(error.message || "Couldn't save the login.");
    }
    return { ok: true };
  },

  /** A logged-in user attempts to log into a business by id + password. */
  async login(loginId: string, password: string): Promise<LoginResult> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("business_login_attempt", { p_login_id: loginId, p_password: password });
    if (error) throw new Error(error.message || "Login failed.");
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) throw new Error("Login failed.");
    if (row.status === "INVALID_CREDENTIALS") {
      throw new Error("Invalid login id or password.");
    }
    if (row.status === "LOCKED") {
      throw new Error(row.business_name || "Too many failed attempts. Try again later.");
    }
    if (row.status !== "PENDING" && row.status !== "ACTIVE") {
      throw new Error("Login failed.");
    }
    return {
      status: row.status,
      businessId: row.business_id,
      sessionId: row.session_id,
      businessName: row.business_name ?? "Business",
    };
  },

  /** Owner: grant a customer full, owner-equivalent access by mobile number, email, or username. */
  async grantByIdentifier(businessId: string, identifier: string): Promise<{ ok: true; name: string }> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("grant_business_access", { p_business_id: businessId, p_identifier: identifier });
    if (error) throw new Error(error.message || "Couldn't grant access.");
    const row = Array.isArray(data) ? data[0] : data;
    return { ok: true, name: (row?.grantee_name as string) ?? "User" };
  },

  /** Owner: grant a team member SCOPED access (only the given sections) by mobile number, email, or username. */
  async grantTeamMember(businessId: string, identifier: string, scopes: Scope[]): Promise<{ ok: true; name: string }> {
    const sb = getSupabase();
    // Cast: grant_team_member_access isn't in the generated schema types yet
    // (new RPC — same typegen gap as my_business_access_status).
    const { data, error } = await sb.rpc("grant_team_member_access", {
      p_business_id: businessId, p_identifier: identifier, p_scopes: scopes,
    });
    if (error) throw new Error(error.message || "Couldn't add team member.");
    const row = Array.isArray(data) ? data[0] : data;
    return { ok: true, name: (row?.grantee_name as string) ?? "User" };
  },

  /** Owner: change an existing team member's scopes without revoking + re-adding. */
  async updateTeamMemberScopes(sessionId: string, scopes: Scope[]) {
    const sb = getSupabase();
    // Cast: update_team_member_scopes isn't in the generated schema types (new RPC).
    const { error } = await sb.rpc("update_team_member_scopes", { p_session_id: sessionId, p_scopes: scopes });
    if (error) throw new Error(error.message || "Couldn't update access.");
    return { ok: true };
  },

  /** Owner: sessions (requests + active grants) for a business. */
  async ownerSessions(businessId: string): Promise<AccessSession[]> {
    const sb = getSupabase();
    const { data } = await sb
      .from("business_access_sessions")
      .select("id, business_id, grantee_user_id, status, requested_at, expires_at, access_level, scopes, grantee:users!grantee_user_id(alias, avatar)")
      .eq("business_id", businessId)
      .order("requested_at", { ascending: false });
    return (data ?? []).map((r) => ({
      id: r.id,
      businessId: r.business_id,
      granteeUserId: r.grantee_user_id ?? undefined,
      granteeName: aliasName({ alias: r.grantee?.alias }, "A user"),
      granteeAvatar: r.grantee?.avatar ?? undefined,
      // business_access_sessions_status_check constrains this column to exactly AccessStatus's members.
      status: r.status as AccessStatus,
      requestedAt: r.requested_at,
      expiresAt: r.expires_at ?? null,
      accessLevel: (r.access_level as AccessLevel) ?? "FULL",
      scopes: (r.scopes as Scope[]) ?? [],
    }));
  },

  /** The current user's own access sessions (businesses they can manage). */
  async mySessions(): Promise<AccessSession[]> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return [];
    const { data } = await sb
      .from("business_access_sessions")
      .select("id, business_id, status, requested_at, expires_at, access_level, scopes, businesses!business_id(name)")
      .eq("grantee_user_id", uid)
      .order("requested_at", { ascending: false });
    return (data ?? []).map((r) => ({
      id: r.id,
      businessId: r.business_id,
      businessName: r.businesses?.name ?? "Business",
      granteeName: "You",
      // business_access_sessions_status_check constrains this column to exactly AccessStatus's members.
      status: r.status as AccessStatus,
      requestedAt: r.requested_at,
      expiresAt: r.expires_at ?? null,
      accessLevel: (r.access_level as AccessLevel) ?? "FULL",
      scopes: (r.scopes as Scope[]) ?? [],
    }));
  },

  /** Details for the live owner popup when a new request lands. */
  async sessionForPrompt(sessionId: string): Promise<AccessSession | null> {
    const sb = getSupabase();
    const { data } = await sb
      .from("business_access_sessions")
      .select("id, business_id, status, requested_at, expires_at, access_level, scopes, grantee:users!grantee_user_id(alias, avatar), businesses!business_id(name)")
      .eq("id", sessionId)
      .maybeSingle();
    if (!data) return null;
    const r = data as any;
    return {
      id: r.id,
      businessId: r.business_id,
      businessName: r.businesses?.name ?? "your business",
      granteeName: aliasName({ alias: r.grantee?.alias }, "A user"),
      granteeAvatar: r.grantee?.avatar ?? undefined,
      status: r.status,
      requestedAt: r.requested_at,
      expiresAt: r.expires_at ?? null,
      accessLevel: (r.access_level as AccessLevel) ?? "FULL",
      scopes: (r.scopes as Scope[]) ?? [],
    };
  },

  async decide(sessionId: string, approve: boolean) {
    const sb = getSupabase();
    const { error } = await sb.rpc("decide_business_session", { p_session_id: sessionId, p_approve: approve });
    if (error) throw new Error(error.message || "Couldn't update the request.");
    return { ok: true };
  },

  async revoke(sessionId: string) {
    const sb = getSupabase();
    const { error } = await sb.rpc("revoke_business_session", { p_session_id: sessionId });
    if (error) throw new Error(error.message || "Couldn't revoke the session.");
    return { ok: true };
  },

  /**
   * The current user's access level + scopes for one business. Fails CLOSED
   * (SCOPED, no scopes) on error or no row — real writes are still protected
   * server-side by RLS/the trigger regardless, so the only cost of failing
   * closed here is briefly hiding UI a FULL grantee is actually entitled to,
   * versus failing open and showing owner-only UI to a SCOPED team member.
   */
  async myScope(businessId: string): Promise<AccessScope> {
    const sb = getSupabase();
    // Cast: my_business_access_scope isn't in the generated schema types (new RPC).
    const { data, error } = await sb.rpc("my_business_access_scope", { p_business_id: businessId });
    if (error) return { accessLevel: "SCOPED", scopes: [] };
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return { accessLevel: "SCOPED", scopes: [] };
    return { accessLevel: (row.access_level as AccessLevel) ?? "SCOPED", scopes: (row.scopes as Scope[]) ?? [] };
  },

  /** Does the current user still have access (owner OR active session) to this business? */
  async checkAccess(businessId: string): Promise<AccessCheckResult> {
    const sb = getSupabase();
    for (let attempt = 0; attempt < 2; attempt++) {
      // Cast: my_business_access_status isn't in the generated schema types
      // (a typegen gap for this SECURITY DEFINER helper), so the name is asserted.
      const { data, error } = await sb.rpc("my_business_access_status", { p_business_id: businessId });
      if (!error) return data ? "ALLOWED" : "DENIED";
      if (attempt === 0) await new Promise((r) => setTimeout(r, 600));
    }
    // Genuinely unreachable after a retry — the caller must NOT treat this as
    // a denial (a network blip at reopen time looks identical to a revoked
    // grant otherwise; see BusinessAccessGuard's "retry" status).
    return "ERROR";
  },

  /** Best-effort expiry sweep. */
  async sweep() {
    try { await getSupabase().rpc("close_expired_business_sessions"); } catch { /* ignore */ }
  },
};
