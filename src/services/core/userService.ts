import { onboardingService } from "./onboardingService";
import { getSupabase, currentUserId } from "@/lib/supabaseClient";
import { throwIfError, toApiError } from "@/lib/supabasePage";
import { toCamel, toSnake } from "@/lib/caseMap";
import type { TablesUpdate } from "@/lib/dbTypes";
import type { PublicUser, CurrentUser } from "@/types";
import { PROFILE_BADGE_THRESHOLDS } from "@/lib/badges";
import { deletionPurgeAt } from "@/lib/accountDeletion";
import { isExcludedMarketplaceEntry, RESTRICTED_ANDROID_MARKETPLACE } from "@/lib/marketplaceScope";
import { isVisibleCommunityPost, mapPost } from "@/services/engagement/communityService";
import type { EngagementSummary } from "@/lib/optInSurfaces";

export interface OwnedEntities {
  /**
   * Businesses this user literally OWNS (businesses.owner_user_id = them).
   *
   * Delegated grants are deliberately NOT merged in here. They used to be, and
   * because BusinessAccessGuard treats "is this id in the owned list?" as the
   * definition of ownership, every scoped team member was silently promoted to
   * owner as soon as this list hydrated — i.e. on the next reload after being
   * added to a team. Anything that wants "businesses I can open the console
   * for" should use `manageableBusinessIds` from the store instead.
   */
  businessIds: string[];
  /** Businesses this user can manage through an ACTIVE access grant, not ownership. */
  delegatedBusinessIds: string[];
  providerId: string | null;
}

const USER_COLUMNS = new Set([
  "name", "alias", "avatar", "roles", "area", "city", "lat", "lng",
  "ratingAvg", "ratingCount", "language", "notificationRadiusKm",
  "showPostsPublicly", "showAsksPublicly", "showBadgesPublicly",
  "showPhonePublicly", "showEmailPublicly", "showCityPublicly", "showRatingPublicly",
  "showNamePublicly", "locationPublic", "onboardingCompletedAt",
  // Phone mutations are locked down to verified OTP bridge (20260994); not directly editable here
  // First-run onboarding's interest capture. pickColumns + toSnake handle the
  // rest of the mapping, so this entry is the whole client-side wiring.
  "interestCategoryIds",
  // Discovery-push preferences + the timezone quiet hours needs. Without these
  // here, pickColumns silently drops them and the toggle appears to save but
  // never reaches the DB — which is how they ended up cosmetic in the first place.
  "notifNewBusiness", "notifNearbyRequests", "notifOffers", "notifNearbyAlerts",
  "notifSilent", "notifQuietHours", "notifDigestPush", "timezone",
]);

function pickColumns<T extends Record<string, unknown>>(obj: T, allowed: Set<string>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (allowed.has(k) && v !== undefined) out[k] = v;
  }
  return out;
}

/** `created_at` is nullable in most tables, and this has always been handed those nulls: `new Date(null)`
 *  is the epoch, so a row without a timestamp reads as 1970. That is preserved here, not introduced —
 *  see P12-002 for the question of what it should show instead. */
function relDate(iso: string | null): string {
  const d = Math.floor((Date.now() - new Date(iso ?? 0).getTime()) / 86400000);
  if (d <= 0) return "today";
  if (d === 1) return "yesterday";
  if (d < 7) return `${d} days ago`;
  if (d < 30) return `${Math.floor(d / 7)} week${Math.floor(d / 7) > 1 ? "s" : ""} ago`;
  return `${Math.floor(d / 30)} month${Math.floor(d / 30) > 1 ? "s" : ""} ago`;
}

export const userService = {
  async me(): Promise<CurrentUser> {
    const sb = getSupabase();
    const { data: { user: au } } = await sb.auth.getUser();
    if (!au) throw toApiError({ code: "UNAUTHENTICATED", message: "Not signed in" }, 401);
    const uid = au.id;

    // Never bypass the terms gate after a failed read; run the independent
    // profile/onboarding/terms/deletion lookups in parallel to avoid stacking
    // serial RTTs on mobile.
    const [
      onboarding,
      { data: tRow, error: tErr },
      { data, error },
      { data: delReq },
      { data: suspension },
    ] = await Promise.all([
      onboardingService.save("read"),
      (sb.from("users") as any)
        .select("terms_accepted_version, terms_accepted_at")
        .eq("id", uid)
        .maybeSingle(),
      // Sensitive columns (phone/email/emergency contact/exact coords) are no
      // longer selectable via a plain client query — get_own_profile() is a
      // SECURITY DEFINER RPC scoped to auth.uid(), see ISS-009.
      sb.rpc("get_own_profile").maybeSingle(),
      // Self-serve deletion: PENDING CUSTOMER request → purge date = created + grace
      sb
        .from("profile_deletion_requests")
        .select("created_at")
        .eq("user_id", uid)
        .eq("target_type", "CUSTOMER")
        .in("status", ["PENDING", "REVIEWING"])
        .order("created_at", { ascending: false }).limit(1)
        .maybeSingle(),
      // Admin suspension (own row only, by RLS). A failed read is treated as "not suspended": sign-in itself is
      // refused by auth for a suspended account, so this only shortens the window of an already-open session.
      sb
        .from("account_suspensions")
        .select("suspended_at, reason")
        .eq("user_id", uid)
        .maybeSingle(),
    ]);
    throwIfError(tErr);
    const termsAcceptedVersion = (tRow?.terms_accepted_version ?? null) as string | null;
    const termsAcceptedAt = (tRow?.terms_accepted_at ?? null) as string | null;

    throwIfError(error);
    if (data) {
      const u = toCamel<CurrentUser>(data);
      // alias isn't a sensitive field, but get_own_profile() may predate it —
      // merge it from a plain select so the user's own handle always loads.
      if (u.alias === undefined) {
        const { data: aliasRow } = await sb.from("users").select("alias").eq("id", uid).maybeSingle();
        if (aliasRow) u.alias = (aliasRow as { alias?: string | null }).alias ?? null;
      }

      if (delReq) {
        u.deletionScheduledAt = deletionPurgeAt(delReq.created_at).toISOString();
      } else {
        u.deletionScheduledAt = null;
      }

      u.termsAcceptedVersion = termsAcceptedVersion;
      u.termsAcceptedAt = termsAcceptedAt;
      u.suspendedAt = (suspension as { suspended_at?: string } | null)?.suspended_at ?? null;
      u.suspensionReason = (suspension as { reason?: string } | null)?.reason ?? null;
      return { ...u, ...onboarding };
    }
    // Row missing — happens for Google OAuth / phone-auth users when the DB trigger hasn't run or completed yet.
    // Upsert a seed row so FK constraints on requests / proposals don't block the user.
    // Never fall back to the phone number as a display name — a bare number
    // reads as broken and leaks the phone everywhere the name is shown. Leaving
    // it "New user" routes them through onboarding to pick a real name.
    const name = (au.user_metadata?.full_name as string | undefined)
      || (au.email ? au.email.split("@")[0] : undefined)
      || "New user";
    const avatar = (au.user_metadata?.avatar_url as string | undefined)
      || (au.user_metadata?.picture as string | undefined)
      || null;
    const { error: upsertErr } = await sb.from("users").upsert(
      { id: uid, name, phone: au.phone ?? null, email: au.email ?? null, avatar, roles: ["customer"] },
      { onConflict: "id", ignoreDuplicates: true }
    );
    if (upsertErr) console.warn("me (profile self-heal):", upsertErr.message);
    return {
      ...toCamel<CurrentUser>({ id: uid, name, phone: au.phone ?? null, email: au.email ?? null, avatar, roles: ["customer"], area: null, city: null, lat: 0, lng: 0, rating_avg: 0, rating_count: 0, language: "en", notification_radius_km: 5, deletion_scheduled_at: null, onboarding_completed_at: null }),
      termsAcceptedVersion,
      termsAcceptedAt,
      ...onboarding,
    };
  },

  /** Record a clickwrap acceptance of the current LEGAL_VERSION (writes the
   *  append-only audit row and stamps users.terms_accepted_version server-side). */
  async acceptTerms(version: string) {
    const sb = getSupabase();
    const userAgent = typeof navigator !== "undefined" ? navigator.userAgent : undefined;
    const { error } = await sb.rpc("record_terms_acceptance", { p_version: version, p_user_agent: userAgent });
    throwIfError(error);
  },

  /**
   * Which of these @handles are free, as `{ handle: available }`.
   *
   * Backs the onboarding handle step: three name-derived suggestions are
   * checked in ONE round trip before any are shown, and the custom input
   * reuses this debounced with a single-element array. Without it the only way
   * to learn a handle was taken was to attempt the write and catch the unique
   * -index violation — i.e. after the user had already committed to it.
   *
   * Case-insensitivity and the exclusion of the caller's own row both live in
   * the RPC, so this agrees with the `users_alias_unique` index by
   * construction. Still only advisory: two people can pass this check for the
   * same handle at once, so the write path must keep handling 23505.
   */
  async aliasesAvailable(aliases: string[]): Promise<Record<string, boolean>> {
    const wanted = aliases.map((a) => a.trim()).filter(Boolean);
    if (wanted.length === 0) return {};
    const sb = getSupabase();
    const { data, error } = await sb.rpc("aliases_available", { p_aliases: wanted });
    throwIfError(error);
    const out: Record<string, boolean> = {};
    for (const row of (data ?? []) as { alias: string; available: boolean }[]) {
      out[row.alias] = row.available;
    }
    return out;
  },

  async update(patch: Partial<CurrentUser>) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw toApiError({ code: "UNAUTHENTICATED", message: "Not signed in" }, 401);
    const cleanPatch = pickColumns(patch as Record<string, unknown>, USER_COLUMNS);
    // RETURNING is subject to the same column grants as SELECT — phone/lat/
    // lng/email/emergency_contact aren't selectable via a plain client query
    // anymore (see ISS-009), so name the safe columns explicitly rather than
    // `.select()` (which asks for `*`). Callers needing the sensitive fields
    // back should re-fetch via get_own_profile() afterward.
    const { data, error } = await sb.from("users").update(toSnake(cleanPatch)).eq("id", uid)
      .select("id, name, alias, avatar, roles, area, city, rating_avg, rating_count, language, notification_radius_km, created_at, show_posts_publicly, show_asks_publicly, show_badges_publicly, show_phone_publicly, show_email_publicly, show_city_publicly, show_rating_publicly, show_name_publicly, location_public, customer_enabled, customer_deleted_at, onboarding_completed_at, interest_category_ids")
      .maybeSingle();
    throwIfError(error);

    // Sync avatar, name and location changes to any provider profile owned by this user. Coordinates used to be
    // left behind, so editing your address in Profile moved you but left your service listing at the old spot (PROF-8).
    if (patch.avatar !== undefined || patch.name !== undefined || patch.lat !== undefined || patch.lng !== undefined) {
      const provPatch: TablesUpdate<"providers"> = {};
      if (patch.avatar !== undefined) provPatch.avatar = patch.avatar;
      if (patch.name !== undefined) provPatch.display_name = patch.name;
      if (patch.lat !== undefined) provPatch.lat = patch.lat as number;
      if (patch.lng !== undefined) provPatch.lng = patch.lng as number;
      const { error: provErr } = await sb.from("providers").update(provPatch).eq("user_id", uid);
      if (provErr) console.warn("update (provider sync):", provErr.message);
    }

    const updated = toCamel<CurrentUser>(data);
    if (cleanPatch.phone !== undefined) {
      updated.phone = cleanPatch.phone as string;
    }
    return updated;
  },

  // Which opt-in features this user uses (PG stay, queues, street deals), so menus list only those.
  // Returns null on any failure: callers then show every row, as before the gate existed.
  async engagementSummary(): Promise<EngagementSummary | null> {
    try {
      const { data, error } = await getSupabase().rpc("my_engagement_summary");
      const row = Array.isArray(data) ? data[0] : null;
      if (error || !row) return null;
      return {
        hasStay: Boolean(row.has_stay),
        hasStayInvite: Boolean(row.has_stay_invite),
        hasQueues: Boolean(row.has_queues),
        hasAgreements: Boolean(row.has_agreements),
      };
    } catch {
      return null;
    }
  },

  // Which businesses / provider profile this user owns (drives the Manage hub).
  async owned(): Promise<OwnedEntities> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return { businessIds: [], delegatedBusinessIds: [], providerId: null };
    const [biz, prov] = await Promise.all([
      // Exclude soft-deleted shops — a DELETED business must stop counting as
      // owned, or the owner keeps a hat pointing at a dead console (#5).
      // Cast: 'DELETED' was added to the entity_status enum in 20260877 and
      // isn't in the generated schema types yet — same typegen gap the delivery
      // RPCs carry.
      sb.from("businesses").select("id").eq("owner_user_id", uid).neq("status", "DELETED" as any),
      sb.from("providers").select("id").eq("user_id", uid).limit(1),
    ]);
    throwIfError(biz.error);
    throwIfError(prov.error);
    const ownedIds = (biz.data ?? []).map((b: { id: string }) => b.id);
    // Businesses reachable via an active delegated-login session, reported
    // SEPARATELY from owned ones. `my_delegated_businesses()` returns every
    // ACTIVE session regardless of access_level, so it lists FULL delegates and
    // SCOPED team members alike — it answers "can I open this console at all",
    // never "am I the owner". Best-effort: skips silently pre-migration.
    let delegatedIds: string[] = [];
    try {
      const { data: del } = await sb.rpc("my_delegated_businesses");
      // The generated type says string[], but PostgREST can hand back single-column rows as objects
      // instead — userService.owned.test.ts pins both shapes, so both are still handled. The cast is
      // what the generated type cannot express, not a licence to stop checking.
      if (Array.isArray(del)) {
        delegatedIds = del
          .map((r) => (typeof r === "string" ? r : (r as { my_delegated_businesses?: string })?.my_delegated_businesses))
          .filter((id): id is string => !!id);
      }
    } catch { /* table/rpc not present yet */ }
    const ownedSet = new Set(ownedIds);
    return {
      businessIds: ownedIds,
      delegatedBusinessIds: Array.from(new Set(delegatedIds.filter((id) => !ownedSet.has(id)))),
      providerId: prov.data?.[0]?.id ?? null,
    };
  },

  /**
   * Silent freshness sync on app open: updates the user's own coords (and any
   * provider profile, since providers are people who move) — but NEVER a
   * business, whose premises don't follow the owner's phone.
   */
  async autoSyncLocation(lat: number, lng: number, area?: string, expectedUserId?: string) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (expectedUserId && uid !== expectedUserId) return;
    if (!uid) return;
    const patch: TablesUpdate<"users"> = { lat, lng };
    // `undefined` = caller doesn't know the name yet, leave the stored one alone.
    // `""` = caller confirmed the position moved but couldn't resolve a name —
    // clear the stale name rather than silently keep showing the OLD area next
    // to the NEW coordinates (this used to read `if (area)`, so an empty-string
    // "couldn't resolve" signal was indistinguishable from "don't touch it").
    if (area !== undefined) patch.area = area || null;
    const { error } = await sb.from("users").update(patch).eq("id", uid);
    throwIfError(error);
    const { error: provErr } = await sb.from("providers").update({ lat, lng }).eq("user_id", uid);
    if (provErr) console.warn("autoSyncLocation (provider sync):", provErr.message);
  },

  async setLocation(lat: number, lng: number, area?: string, expectedUserId?: string) {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid || (expectedUserId && uid !== expectedUserId)) {
      throw toApiError({ code: "UNAUTHENTICATED", message: "Session changed" }, 401);
    }

    // 1. Update users profile — only touch `area` when the caller supplies one.
    const patch: TablesUpdate<"users"> = { lat, lng };
    if (area !== undefined) patch.area = area;
    const { error } = await sb.from("users").update(patch).eq("id", uid);
    throwIfError(error);

    // Business premises are frozen server-side (see enforce_business_location_freeze)
    // and must never follow the owner's personal map pin — only the user row moves here.

    // 2. Sync to any provider profiles owned by the user
    const { error: provErr } = await sb.from("providers")
      .update({ lat, lng })
      .eq("user_id", uid);
    if (provErr) console.warn("setLocation (provider sync):", provErr.message);

    return { ok: true };
  },

  // A public profile by id (read from Supabase; stats computed live).
  async publicProfile(id: string): Promise<PublicUser | undefined> {
    const sb = getSupabase();
    // Phone is masked server-side by show_phone_publicly, and this never
    // returns the target's exact coordinates — only a computed distance —
    // see get_public_profile() / ISS-009.
    const { data: u, error } = await sb.rpc("get_public_profile", { target_id: id }).maybeSingle();
    throwIfError(error);
    if (!u) return undefined;
    const ur = u as any;

    const [helpedRes, requestsRes, userProvidersData, ratingsRes, postsRes, userRequestsData, proposalsGivenData, userBusinessesData] = await Promise.all([
      sb.from("agreements").select("*", { count: "exact", head: true }).eq("responder_user_id", id).eq("status", "COMPLETED"),
      sb.from("requests").select("*", { count: "exact", head: true }).eq("requester_user_id", id),
      sb.from("providers").select("id, display_name, avatar, rating_avg, rating_count, category_name, is_verified, verification_status").eq("user_id", id),
      sb.from("ratings").select("id, rating, comment, created_at, ratee_type, ratee_id").eq("rater_user_id", id).order("created_at", { ascending: false }).limit(10),
      // Customer profile strictly shows personal posts — business and provider posts belong on their own listing profiles
      sb.from("community_posts")
        .select("*")
        .eq("author_user_id", id)
        .or("author_type.eq.user,author_type.is.null")
        .is("author_ref_id", null)
        .order("created_at", { ascending: false })
        .limit(30),
      sb.from("requests").select("id, category_name, description, status, budget_max, created_at").eq("requester_user_id", id).order("created_at", { ascending: false }).limit(20),
      // proposals keeps the responder's note in `message` (there is no `note` column; E2E-004).
      sb.from("proposals").select("id, request_id, price, message, created_at").eq("responder_user_id", id).order("created_at", { ascending: false }).limit(20),
      sb.from("businesses").select("id, name, cover_image, rating_avg, rating_count, category_name, is_verified").eq("owner_user_id", id),
    ]);

    const ownedProvIds = (userProvidersData.data ?? []).map((p) => p.id);
    const { count: vouchCount } = ownedProvIds.length
      ? await sb.from("vouches").select("*", { count: "exact", head: true }).in("provider_id", ownedProvIds)
      : { count: 0 };

    // Resolve request titles for proposals given
    const proposals = (proposalsGivenData.data ?? []);
    const reqIds = Array.from(new Set(proposals.map((p) => p.request_id).filter((id): id is string => !!id)));
    const { data: reqTitlesData } = reqIds.length
      ? await sb.from("requests").select("id, description, category_name").in("id", reqIds)
      : { data: [] as any[] };
    const reqTitlesMap = new Map((reqTitlesData ?? []).map((r) => [r.id, r.category_name || r.description?.slice(0, 30) || "Request"]));

    // Count proposals received on user's requests
    const userReqIds = (userRequestsData.data ?? []).map((r) => r.id);
    const { count: propRecCount } = userReqIds.length
      ? await sb.from("proposals").select("*", { count: "exact", head: true }).in("request_id", userReqIds)
      : { count: 0 };

    // Resolve the names of whatever this user reviewed.
    const ratings = (ratingsRes.data ?? []);
    const idsByType = (t: string) => ratings.filter((r) => r.ratee_type === t).map((r) => r.ratee_id);
    const bizIds = idsByType("BUSINESS");
    const provIds = idsByType("PROVIDER");
    const userIds = idsByType("USER");
    const [bizN, provN, userN] = await Promise.all([
      bizIds.length ? sb.from("businesses").select("id, name").in("id", bizIds) : Promise.resolve({ data: [] as any[] }),
      provIds.length ? sb.from("providers").select("id, display_name").in("id", provIds) : Promise.resolve({ data: [] as any[] }),
      userIds.length ? sb.from("users").select("id, name").in("id", userIds) : Promise.resolve({ data: [] as any[] }),
    ]);
    const nameOf = (type: string, tid: string): string => {
      if (type === "BUSINESS") return (bizN.data ?? []).find((x) => x.id === tid)?.name ?? "A business";
      if (type === "PROVIDER") return (provN.data ?? []).find((x) => x.id === tid)?.display_name ?? "A provider";
      return (userN.data ?? []).find((x) => x.id === tid)?.name ?? "A neighbor";
    };

    const visibleProviders = (userProvidersData.data ?? []).filter((p) =>
      !RESTRICTED_ANDROID_MARKETPLACE || !isExcludedMarketplaceEntry({ id: p.id, displayName: p.display_name, categoryName: p.category_name })
    );
    const visibleBusinesses = (userBusinessesData.data ?? []).filter((b) =>
      !RESTRICTED_ANDROID_MARKETPLACE || !isExcludedMarketplaceEntry({ id: b.id, name: b.name, categoryName: b.category_name })
    );
    const firstProv = visibleProviders[0];
    const firstBiz = visibleBusinesses[0];
    const ownedProvider = firstProv
      ? {
        id: firstProv.id,
        displayName: firstProv.display_name,
        avatar: firstProv.avatar,
        ratingAvg: Number(firstProv.rating_avg ?? 0),
        ratingCount: firstProv.rating_count ?? 0,
        category: firstProv.category_name,
        isVerified: Boolean(firstProv.is_verified || firstProv.verification_status === "APPROVED"),
      }
      : null;
    const ownedBusiness = firstBiz
      ? {
        id: firstBiz.id,
        name: firstBiz.name,
        coverImage: firstBiz.cover_image,
        ratingAvg: Number(firstBiz.rating_avg ?? 0),
        ratingCount: firstBiz.rating_count ?? 0,
        category: firstBiz.category_name,
        isVerified: Boolean(firstBiz.is_verified),
      }
      : null;

    return {
      id: ur.id,
      name: ur.name,
      alias: ur.alias ?? null,
      phone: ur.phone ?? undefined,
      email: ur.email ?? undefined,
      distanceKm: ur.distance_km ?? undefined,
      showPostsPublicly: ur.show_posts_publicly ?? true,
      showAsksPublicly: ur.show_asks_publicly ?? true,
      showBadgesPublicly: ur.show_badges_publicly ?? true,
      showPhonePublicly: ur.show_phone_publicly ?? true,
      showEmailPublicly: ur.show_email_publicly ?? false,
      showCityPublicly: ur.show_city_publicly ?? true,
      showRatingPublicly: ur.show_rating_publicly ?? true,
      showNamePublicly: ur.show_name_publicly ?? false,
      avatar: ur.avatar ?? "",
      area: ur.area ?? "",
      memberSince: ur.created_at ? new Date(ur.created_at).getFullYear().toString() : "—",
      ratingAvg: Number(ur.rating_avg ?? 0),
      ratingCount: ur.rating_count ?? 0,
      helpedCount: helpedRes.count ?? 0,
      requestsCount: requestsRes.count ?? 0,
      vouchCount: vouchCount ?? 0,
      ownedProvider,
      ownedBusiness,
      badges: [
        ...((helpedRes.count ?? 0) >= PROFILE_BADGE_THRESHOLDS.goodNeighbor ? ["Good Neighbor"] : []),
        ...((helpedRes.count ?? 0) >= PROFILE_BADGE_THRESHOLDS.topHelper ? ["Top Helper"] : []),
        ...((requestsRes.count ?? 0) >= PROFILE_BADGE_THRESHOLDS.activeMember ? ["Active Member"] : []),
        ...((vouchCount ?? 0) >= PROFILE_BADGE_THRESHOLDS.wellVouched ? ["Well Vouched"] : []),
      ],
      // PROF-10: this was hardcoded empty, so a verified neighbour looked unverified. Phone is verified by the OTP
      // sign-in itself; "id" comes from an approved KYC review on a service profile they own.
      verifications: [
        ...(ur.phone ? ["phone" as const] : []),
        ...((userProvidersData.data ?? []).some((p) => p.is_verified || p.verification_status === "APPROVED")
          ? ["id" as const]
          : []),
      ],
      reviewsGiven: ratings.map((r) => ({
        id: r.id,
        target: nameOf(r.ratee_type, r.ratee_id),
        rating: r.rating,
        comment: r.comment ?? "",
        date: relDate(r.created_at),
      })),
      posts: (postsRes.data ?? []).map((p) => {
        const mapped = mapPost(p as any, new Set(), {}, {});
        return {
          ...mapped,
          date: mapped.postedAt,
          likesCount: mapped.likes,
          showOnProfile: p.show_on_profile ?? true,
        };
      }).filter(isVisibleCommunityPost),
      requests: (userRequestsData.data ?? [])
        .filter((r) => !RESTRICTED_ANDROID_MARKETPLACE || !isExcludedMarketplaceEntry({ id: r.id, categoryName: r.category_name, name: r.description }))
        .map((r) => ({
        id: r.id,
        categoryName: r.category_name ?? undefined,
        description: r.description ?? "",
        status: r.status ?? "OPEN",
        budget: r.budget_max ?? undefined,
        date: relDate(r.created_at),
      })),
      proposalsGiven: proposals.map((p) => ({
        id: p.id,
        requestId: p.request_id,
        requestTitle: reqTitlesMap.get(p.request_id) || "Help Request",
        price: p.price ?? 0,
        note: p.message ?? "",
        date: relDate(p.created_at),
      })),
      proposalsReceivedCount: propRecCount ?? 0,
    };
  },
};
