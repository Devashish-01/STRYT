import { LEGAL_VERSION } from "@/lib/legal";
import { Geolocation } from "@capacitor/geolocation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { BookmarkTarget, Role, CurrentUser } from "@/types";
import { isSameAuthSession, tokenStore } from "@/lib/auth";
import { userService } from "@/services/core/userService";
import { nativeGeolocation } from "@/lib/nativeGeolocation";
import { locationSelectionRevision } from "@/lib/startupLocation";
import { useI18n, hasStoredLang, type Lang } from "@/lib/i18n";
import { reverseGeocode } from "@/lib/geocode";
import { authService } from "@/services/core/authService";
import { entityPasswordService } from "@/services/core/entityPasswordService";
import { chatService } from "@/services/engagement/chatService";
import { registerPush, unregisterPush, canOfferPushPermission } from "@/lib/pushNotifications";
import { clearQueryCache } from "@/hooks/useApi";
import { Capacitor } from "@capacitor/core";
import { getSupabase, currentUserId } from "@/lib/supabaseClient";
import { useToast } from "@/store/useToast";
import { useAuthSession } from "@/store/useAuthSession";
import { useGuestLocation } from "@/store/useGuestLocation";
import { setGuestMode, GUEST_RADIUS_KM } from "@/lib/guestMode";
import { useSocialSlice } from "@/store/useSocialSlice";
import { useCommerceSlice } from "@/store/useCommerceSlice";
import { useNotificationBadges } from "@/store/useNotificationBadges";
import { AppContext, type ActiveContext, type AppState } from "@/store";
import { partOfContext, roleForContextType, samePart } from "@/lib/partNavigation";
import { setSentryUser } from "@/lib/sentry";
import { clearAccountSessionStorage } from "@/lib/accountSessionStorage";
import { beginHatHistory, resetHatHistory } from "@/lib/hatNavigation";
import { backgroundLocation } from "@/lib/backgroundLocation";
import { clearDeliveryTracking } from "@/features/delivery-tracking/trackingStore";
import { suspendRiderQueue } from "@/features/delivery-tracking/riderQueue";
import { emergencyService } from "@/services/engagement/emergencyService";
import { bustBusinessGetCache } from "@/services/marketplace/businessService";
import { bustProviderGetCache } from "@/services/marketplace/providerService";
import { clearCatalogCategoryScope } from "@/services/marketplace/catalogService";
import { adoptProfileRadiusKm, currentRadiusKm, hasUnsavedRadius, onRadiusChosen } from "@/lib/viewerRadius";
import { saveRadiusToAccount } from "@/store/saveRadius";

// Blank placeholder user shown before auth hydrates. No hardcoded identity —
// the real profile is loaded from Supabase once signed in.
const seedUser: CurrentUser = {
  id: "",
  name: "",
  phone: "",
  avatar: "",
  roles: ["customer"],
  area: "",
  city: "",
  lat: 0,
  lng: 0,
  ratingAvg: 0,
  ratingCount: 0,
  language: "en",
  notificationRadiusKm: 5,
};

/**
 * Everything behind useApp(). Lives apart from the context and the hook so that store.ts exports no
 * component: a module that exports both loses its state on every edit under Fast Refresh, and store.ts
 * is imported by 149 files.
 */
export function AppProvider({ children }: { children: ReactNode }) {
  const auth = useAuthSession();
  return <AppSessionProvider key={auth.accountId ?? "signed-out"} auth={auth}>{children}</AppSessionProvider>;
}

function AppSessionProvider({ children, auth }: { children: ReactNode; auth: ReturnType<typeof useAuthSession> }) {
  // I18nProvider wraps AppProvider (main.tsx), so the language the user saved
  // on their profile can only be applied from in here — see refreshUser.
  const { lang, setLang } = useI18n();
  const [user, setUser] = useState<CurrentUser>(seedUser);
  const [area, setArea] = useState("");
  const [dataSaver, setDataSaverState] = useState<boolean>(() => {
    return localStorage.getItem("dataSaver") === "true";
  });

  const setDataSaver = useCallback((v: boolean) => {
    setDataSaverState(v);
    localStorage.setItem("dataSaver", String(v));
  }, []);
  const hasContextForAccount = !!auth.accountId && localStorage.getItem("activeContextOwner") === auth.accountId;
  const [activeRole, setActiveRole] = useState<Role>(() => {
    const cached = hasContextForAccount ? localStorage.getItem("activeRole") : null;
    return (cached as Role) || "customer";
  });
  const [roles, setRoles] = useState<Role[]>(seedUser.roles);

  const { isAuthed, setIsAuthed, authReady } = auth;
  const signOutInProgress = useRef<Promise<boolean> | null>(null);
  const { toast, showToast } = useToast();

  const {
    bookmarks, setBookmarks, toggleBookmark, isBookmarked,
    follows, setFollows, toggleFollow, isFollowing,
    viewedStories, markStoryViewed,
    meToos, setMeToos, toggleMeToo,
    likes, toggleLike,
    votes, votePoll,
    endorsed, setEndorsed, toggleEndorse,
    vouched, setVouched, toggleVouch,
    notifySubs, toggleNotify,
    resetSocialState,
  } = useSocialSlice(showToast);

  const {
    savedCoupons, setSavedCoupons, toggleCoupon,
    extraStamps, addStamp,
    queuesJoined, joinQueue,
    lists, setLists, createList, addToList, deleteList, removeFromList, isInAnyList,
  } = useCommerceSlice(showToast);

  const {
    chatUnread,
    setChatUnread,
    notifUnread,
    refreshBadges: refreshNotifBadges,
    liveAlert: liveNotification,
    dismissLiveAlert: dismissLiveNotification,
  } = useNotificationBadges(isAuthed, {
    notifSilent: user.notifSilent,
    notifQuietHours: user.notifQuietHours,
    timezone: user.timezone,
  });
  const [profileReady, setProfileReady] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState(false);

  // ── Guest mode ────────────────────────────────────────────────────────────
  // A visitor who has finished the auth check and turned out to be signed out.
  // Gated on authReady so we never flash "guest" during the boot round-trip and
  // ask for their location before we even know if they have a session.
  const isGuest = authReady && !isAuthed;
  const { guestLocation, guestLocationStatus, requestGuestLocation, setGuestLocation } = useGuestLocation(isGuest);

  // Services are plain modules and can't read this context — push the flag to
  // them so their radius resolvers can clamp guests to 1 km. Must run during
  // render (not an effect) so the very first feed fetch on a guest's initial
  // paint is already clamped, rather than firing wide once and correcting after.
  setGuestMode(isGuest);

  // The user object screens actually consume. For a guest this is the blank
  // seedUser with the live browser fix patched in — which is what makes every
  // existing `user.lat`/`user.lng` nearby query work for guests with no screen
  // changes at all. `id` stays "" so the existing
  // `user.id ? …fetch : Promise.resolve([])` guards keep short-circuiting the
  // personal data fetches a guest has no business making.
  // Whatever screen the radius is chosen on, the account copy is written here once the choosing settles.
  useEffect(() => {
    if (!isAuthed) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = onRadiusChosen((km) => {
      clearTimeout(timer);
      timer = setTimeout(() => void saveRadiusToAccount(km), 600);
    });
    return () => { unsubscribe(); clearTimeout(timer); };
  }, [isAuthed]);

  const viewUser = useMemo<CurrentUser>(() => {
    if (!isGuest || !guestLocation) return user;
    return {
      ...user,
      lat: guestLocation.lat,
      lng: guestLocation.lng,
      notificationRadiusKm: GUEST_RADIUS_KM,
    };
  }, [isGuest, guestLocation, user]);

  // owned entities — hydrated from userService.owned() once authed.
  const [ownedBusinessIds, setOwnedBusinessIds] = useState<string[]>([]);
  const [delegatedBusinessIds, setDelegatedBusinessIds] = useState<string[]>([]);
  const [ownedProviderId, setOwnedProviderId] = useState<string | null>(null);
  const [ownedEntitiesLoaded, setOwnedEntitiesLoaded] = useState(false);
  const [entityPasswordStatusLoaded, setEntityPasswordStatusLoaded] = useState(false);
  const [businessPasswordIsSet, setBusinessPasswordIsSet] = useState(false);
  const [providerPasswordIsSet, setProviderPasswordIsSet] = useState(false);
  const [businessRecoveryIsSet, setBusinessRecoveryIsSet] = useState(false);
  const [providerRecoveryIsSet, setProviderRecoveryIsSet] = useState(false);
  const [delegatedBusinessPasswordMap, setDelegatedBusinessPasswordMap] = useState<Record<string, boolean>>({});
  const [pendingContextSwitch, setPendingContextSwitch] = useState<{ ctx: ActiveContext; dest: string } | null>(null);
  const [activeContext, setActiveContext] = useState<ActiveContext>(() => {
    const cached = hasContextForAccount ? localStorage.getItem("activeContext") : null;
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch (e) {
        // ignore
      }
    }
    return { type: "customer", id: null, name: seedUser.name };
  });

  // ── R8: hydrate bookmarks / follows / lists / unread from Supabase ──────
  const hydratePersonalData = useCallback(async () => {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return;

    // run all fetches in parallel
    const [bmRes, fwRes, lstRes, liRes, vcRes, enRes, cpRes, mtRes, chatUnreadCount] = await Promise.all([
      sb.from("bookmarks").select("target_type,target_id").eq("user_id", uid),
      sb.from("follows").select("target_type,target_id").eq("follower_user_id", uid),
      sb.from("user_lists").select("id,name,emoji,shared").eq("user_id", uid).order("created_at"),
      sb.from("user_list_items").select("list_id,target_type,target_id"),
      sb.from("vouches").select("provider_id").eq("from_user_id", uid),
      sb.from("endorsements").select("provider_id,skill").eq("from_user_id", uid),
      sb.from("user_saved_coupons").select("offer_id").eq("user_id", uid),
      sb.from("request_me_toos").select("request_id").eq("user_id", uid),
      chatService.totalUnread({ scope: "CUSTOMER" }),
    ]);

    if (bmRes.data) {
      setBookmarks(bmRes.data.map((r) => ({ type: r.target_type as BookmarkTarget, id: r.target_id })));
    }
    if (fwRes.data) {
      const loaded = fwRes.data.map((r) => ({
        type: (r.target_type as string).toUpperCase() as "BUSINESS" | "PROVIDER" | "USER",
        id: r.target_id,
      }));
      setFollows(loaded);
      try {
        localStorage.removeItem("stryt_follows");
      } catch {}
    }
    if (lstRes.data && liRes.data) {
      setLists(
        lstRes.data.map((l) => ({
          id: l.id,
          name: l.name,
          emoji: l.emoji,
          shared: l.shared ?? false,
          items: liRes.data
            .filter((it) => it.list_id === l.id)
            .map((it) => ({ type: it.target_type as BookmarkTarget, id: it.target_id })),
        }))
      );
    }
    if (vcRes.data) {
      setVouched(vcRes.data.map((r) => r.provider_id));
    }
    if (enRes.data) {
      setEndorsed(enRes.data.map((r) => `${r.provider_id}:${r.skill}`));
    }
    if (cpRes.data) {
      setSavedCoupons(cpRes.data.map((r) => r.offer_id));
    }
    if (mtRes.data) {
      setMeToos(mtRes.data.map((r) => r.request_id));
    }
    setChatUnread(chatUnreadCount);
    // Every dep below is a useState setter — React guarantees these are
    // referentially stable for the life of the component, so listing them
    // satisfies exhaustive-deps with zero behavior change (they can never
    // actually cause this callback to be recreated).
  }, [setBookmarks, setChatUnread, setEndorsed, setFollows, setLists, setMeToos, setSavedCoupons, setVouched]);

  // Pull the real user + owned entities whenever we become authenticated.
  const refreshUser = useCallback(async (options?: { throwOnError?: boolean }) => {
    if (!tokenStore.isAuthed || signOutInProgress.current) return;
    try {
      const [me, owned] = await Promise.all([userService.me(), userService.owned()]);
      if (!tokenStore.isAuthed || await currentUserId() !== me.id || signOutInProgress.current) return;
      setProfileLoadError(false);
      setUser(me);
      setSentryUser(me.id);
      // The account carries the radius between devices; a choice it has not accepted yet is sent again instead.
      if (hasUnsavedRadius()) void saveRadiusToAccount(currentRadiusKm());
      else adoptProfileRadiusKm(me.notificationRadiusKm);
      // Seed the timezone from the device once. send-push needs it to evaluate
      // quiet hours; without it that setting can't mean anything. Best-effort
      // and fire-and-forget — a failure here must never block sign-in.
      try {
        const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (deviceTz && deviceTz !== me.timezone) {
          void userService.update({ timezone: deviceTz }).catch(() => {});
        }
      } catch { /* Intl unavailable — quiet hours falls back server-side */ }
      // Adopt the language saved on the profile, but only on a device that has
      // never chosen one — otherwise signing in on a new phone left a Hindi or
      // Marathi user reading English, because I18nProvider only ever consulted
      // this device's localStorage. A choice made HERE still wins, so this
      // can't fight a change made moments before the write lands.
      //
      // users.language is a plain text column with no DB constraint pinning it
      // to a known code — this validation mirrors I18nProvider's own localStorage
      // guard so an unexpected stored value can't reach setLang() and blow up
      // every t() call app-wide (strings[unknownLang] is undefined).
      const VALID_LANGS: Lang[] = ["en", "hi", "mr"];
      if (!hasStoredLang() && me.language && (VALID_LANGS as string[]).includes(me.language) && me.language !== lang) {
        setLang(me.language as Lang);
      }
      setArea(me.area);
      // A listing's role is granted after its row is created, so an app killed in between would leave the owner
      // without it. Ownership is the source of truth; write back whatever is missing.
      const owedRoles: Role[] = [];
      if (owned.businessIds.length > 0 && !me.roles.includes("business_owner")) owedRoles.push("business_owner");
      if (owned.providerId && !me.roles.includes("provider")) owedRoles.push("provider");
      const grantedRoles = [...me.roles, ...owedRoles];
      setRoles(grantedRoles);
      if (owedRoles.length > 0) void userService.update({ roles: grantedRoles }).catch(() => {});
      setOwnedBusinessIds(owned.businessIds);
      setDelegatedBusinessIds(owned.delegatedBusinessIds);
      setOwnedProviderId(owned.providerId);
      setOwnedEntitiesLoaded(true);
      setActiveContext((ctx) => {
        if (ctx.type === "customer") {
          const next: ActiveContext = { type: "customer", id: null, name: me.name };
          localStorage.setItem("activeContext", JSON.stringify(next));
          localStorage.setItem("activeContextOwner", me.id);
          setActiveRole("customer");
          localStorage.setItem("activeRole", "customer");
          return next;
        }
        return ctx;
      });
    } catch (error) {
      setProfileLoadError(true);
      if (options?.throwOnError) throw error;
    }
  }, [lang, setLang]);

  // Keep the profile location fresh: once per app open, if geolocation
  // permission is already granted (never prompt uninvited), silently re-read
  // GPS and — when the user has moved meaningfully (>250 m) or has no location
  // yet — sync users + any provider profile (people move; shop premises don't).
  const autoRefreshLocation = useCallback(async () => {
    const revision = locationSelectionRevision();
    const uid = await currentUserId();
    if (!uid || signOutInProgress.current) return;
    // Per-user, not per-tab — a previous account on this device must not
    // block auto-GPS for the next person who signs in.
    const syncKey = `loc_synced_${uid}`;
    if (sessionStorage.getItem(syncKey) === "1") return;
    sessionStorage.setItem(syncKey, "1");
    try {
      if (Capacitor.isNativePlatform()) {
        const perm = await Geolocation.checkPermissions();
        if (perm.location !== "granted") return;
      } else {
        const perm = await navigator.permissions?.query({ name: "geolocation" });
        if (perm?.state !== "granted") return;
      }
    } catch { return; }
    nativeGeolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const prev = userLocRef.current;
        const moved = !prev.lat || !prev.lng
          ? Infinity
          : 6371 * 2 * Math.asin(Math.sqrt(
              Math.sin(((latitude - prev.lat) * Math.PI) / 360) ** 2 +
              Math.cos((prev.lat * Math.PI) / 180) * Math.cos((latitude * Math.PI) / 180) *
              Math.sin(((longitude - prev.lng) * Math.PI) / 360) ** 2
            ));
        if (moved < 0.25) return;
        try {
          const areaName = await reverseGeocode(latitude, longitude).catch(() => null);
          if (await currentUserId() !== uid || signOutInProgress.current || revision !== locationSelectionRevision()) return;
          // Only touch the label when geocoding succeeds — never wipe a good
          // saved name (e.g. "Amanora Park Town") just because a lookup failed
          // or timed out on a slow network.
          await userService.autoSyncLocation(latitude, longitude, areaName ?? undefined, uid);
          if (signOutInProgress.current || await currentUserId() !== uid) return;
          setUser((u) => ({
            ...u,
            lat: latitude,
            lng: longitude,
            ...(areaName ? { area: areaName } : {}),
          }));
          if (areaName) setArea(areaName);
        } catch { /* silent — freshness sync is best-effort */ }
      },
      () => { /* denied/unavailable — keep stored location */ },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);
  const userLocRef = useRef({ lat: 0, lng: 0 });
  useEffect(() => { userLocRef.current = { lat: user.lat, lng: user.lng }; }, [user.lat, user.lng]);

  const NOTIF_EXPLAINED_KEY = "stryt_notif_explained_v1";
  const [notifExplainerPending, setNotifExplainerPending] = useState(false);
  const pendingPushUid = useRef<string | null>(null);

  const notificationOffered = useRef<string | null>(null);
  const offerNotificationPermission = useCallback(async () => {
    if (!isAuthed || !profileReady || profileLoadError || !user.id || !user.onboardingCompletedAt ||
        user.termsAcceptedVersion !== LEGAL_VERSION || user.deletionScheduledAt) return;
    if (notificationOffered.current === user.id) return;
    notificationOffered.current = user.id;
    try { if (localStorage.getItem(NOTIF_EXPLAINED_KEY) === "1") return; } catch { /* Session-only fallback. */ }
    if (!await canOfferPushPermission() || await currentUserId() !== user.id) return;
    pendingPushUid.current = user.id;
    setNotifExplainerPending(true);
  }, [isAuthed, profileReady, profileLoadError, user.id, user.onboardingCompletedAt, user.termsAcceptedVersion, user.deletionScheduledAt]);

  // useCallback, not a plain function: these two are in the dependency list of the context's useMemo
  // below, so a new identity each render rebuilt the whole store value every render and re-rendered
  // all 149 consumers. Everything they touch is stable — a ref, a setState, a module import — so the
  // empty dependency list is exact.
  const confirmNotifExplainer = useCallback(() => {
    try { localStorage.setItem(NOTIF_EXPLAINED_KEY, "1"); } catch { /* best-effort */ }
    setNotifExplainerPending(false);
    if (pendingPushUid.current) void registerPush(pendingPushUid.current);
    pendingPushUid.current = null;
  }, []);

  const dismissNotifExplainer = useCallback(() => {
    // Deliberately does NOT set the "explained" flag — same rule as
    // LiveShareExplainer (confirmed correct in the audit's regression check,
    // workflow 23): dismissing isn't consent, so this asks again next
    // sign-in instead of silently falling through to a cold OS prompt with
    // no explainer at all next time.
    setNotifExplainerPending(false);
    pendingPushUid.current = null;
  }, []);

  useEffect(() => {
    if (isAuthed) {
      void refreshUser().finally(() => setProfileReady(true));
      void currentUserId().then(uid => { if (uid) void registerPush(uid, { requestPermission: false }); });
      void hydratePersonalData();
      void refreshEntityPasswordStatus();
    } else {
      // BUG FIX #2: Reset profileReady whenever we lose auth so a subsequent
      // re-auth cycle (e.g. Supabase auto-recovering after a transient network
      // drop) re-fetches the real profile instead of staying stuck on stale/seed
      // data with profileReady=true from a previous successful fetch.
      setProfileReady(false);
      setNotifExplainerPending(false);
      pendingPushUid.current = null;
      notificationOffered.current = null;
      setEntityPasswordStatusLoaded(false);
      resetSocialState();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthed]);

  useEffect(() => {
    if (isAuthed && profileReady && !profileLoadError && user.onboardingCompletedAt && user.area &&
        user.termsAcceptedVersion === LEGAL_VERSION && !user.deletionScheduledAt && (user.lat !== 0 || user.lng !== 0)) {
      void autoRefreshLocation();
    }
  }, [isAuthed, profileReady, profileLoadError, user.onboardingCompletedAt, user.area, user.lat, user.lng,
    user.termsAcceptedVersion, user.deletionScheduledAt, autoRefreshLocation]);

  const setPersistedActiveRole = useCallback((role: Role) => {
    setActiveRole(role);
    localStorage.setItem("activeRole", role);
  }, []);

  const setPersistedContext = useCallback((ctx: ActiveContext) => {
    if (signOutInProgress.current) return;
    if (!samePart(partOfContext(activeContext), partOfContext(ctx))) beginHatHistory();
    const nextRole = roleForContextType(ctx.type);
    setActiveContext(ctx);
    localStorage.setItem("activeContext", JSON.stringify(ctx));
    if (auth.accountId) localStorage.setItem("activeContextOwner", auth.accountId);
    setActiveRole(nextRole);
    localStorage.setItem("activeRole", nextRole);
  }, [activeContext, auth.accountId]);

  const manageableBusinessIds = useMemo(
    () => Array.from(new Set([...ownedBusinessIds, ...delegatedBusinessIds])),
    [ownedBusinessIds, delegatedBusinessIds],
  );

  // Per-business "does opening this one require a password" — owned
  // businesses mirror the owner's own businessPasswordIsSet; delegated ones
  // come from the batched delegate lookup (that business's OWNER's password).
  // Kept as its own derivation (not baked in at fetch time) so it's never
  // stale relative to ownedBusinessIds, whichever hydrates first.
  //
  // The owner loop MUST run over strictly-owned ids only. While delegated ids
  // were mixed into ownedBusinessIds, this overwrote a delegated business's
  // real (owner-set) requirement with the delegate's own flag — so a team
  // member with no business password of their own walked straight past the
  // password gate on a business they'd been added to.
  const businessPasswordRequired = useMemo(() => {
    const map: Record<string, boolean> = { ...delegatedBusinessPasswordMap };
    for (const id of ownedBusinessIds) map[id] = businessPasswordIsSet;
    return map;
  }, [delegatedBusinessPasswordMap, ownedBusinessIds, businessPasswordIsSet]);

  // Single gate every "switch into business/provider" call site routes
  // through, instead of each one pairing setContext+nav by convention (the
  // drift risk that let context and URL disagree). Switching back to
  // customer is never gated — only entering a business/provider hat is.
  const attemptSwitchContext = useCallback((ctx: ActiveContext, dest: string): boolean => {
    // Customer and Delivery are the user's OWN identities (not operating-as a
    // business you don't own), so they're never password-gated — only
    // entering a business/provider console can be, and only when that
    // console's owner (not necessarily the switcher — see BusinessAccess'
    // delegated grants) has actually set one.
    const required =
      ctx.type === "business" ? (ctx.id ? businessPasswordRequired[ctx.id] ?? false : false)
      : ctx.type === "provider" ? providerPasswordIsSet
      : false;
    if (!required) {
      setPersistedContext(ctx);
      return true;
    }
    setPendingContextSwitch({ ctx, dest });
    return false;
  }, [businessPasswordRequired, providerPasswordIsSet, setPersistedContext]);

  const confirmPendingSwitch = useCallback((): string | null => {
    const pending = pendingContextSwitch;
    if (!pending) return null;
    setPersistedContext(pending.ctx);
    setPendingContextSwitch(null);
    return pending.dest;
  }, [pendingContextSwitch, setPersistedContext]);

  const cancelPendingSwitch = useCallback(() => {
    setPendingContextSwitch(null);
  }, []);

  const refreshEntityPasswordStatus = useCallback(async () => {
    const uid = await currentUserId();
    if (!tokenStore.isAuthed || !uid || signOutInProgress.current) return;
    const [biz, prov, bizRecovery, provRecovery, delegated] = await Promise.all([
      entityPasswordService.isSet("business").catch(() => false),
      entityPasswordService.isSet("provider").catch(() => false),
      entityPasswordService.isRecoverySet("business").catch(() => false),
      entityPasswordService.isRecoverySet("provider").catch(() => false),
      entityPasswordService.myDelegatedBusinessPasswordStatus().catch(() => ({})),
    ]);
    if (!tokenStore.isAuthed || await currentUserId() !== uid || signOutInProgress.current) return;
    setBusinessPasswordIsSet(biz);
    setProviderPasswordIsSet(prov);
    setBusinessRecoveryIsSet(bizRecovery);
    setProviderRecoveryIsSet(provRecovery);
    setDelegatedBusinessPasswordMap(delegated);
    setEntityPasswordStatusLoaded(true);
  }, []);

  const value = useMemo<AppState>(
    () => ({
      // viewUser, not user — for a guest this carries the live browser fix so
      // every existing `user.lat`/`user.lng` query works unchanged. Identical to
      // `user` for everyone else.
      user: viewUser,
      refreshUser,
      area,
      city: viewUser.city,
      setArea,
      activeRole,
      roles,
      setActiveRole: setPersistedActiveRole,
      addRole: async (r: Role) => {
        setPersistedActiveRole(r);
        if (roles.includes(r)) return;
        const next = [...roles, r];
        setRoles(next);
        // Persisted BEFORE the caller's refreshUser() can run, so the read-back
        // can't overwrite it. Reading `roles` from the closure rather than a
        // functional updater is what makes the write awaitable at all — the
        // updater's return value isn't available to the caller.
        await userService.update({ roles: next });
      },
      activeContext,
      setContext: setPersistedContext,
      ownedBusinessIds,
      delegatedBusinessIds,
      manageableBusinessIds,
      ownedProviderId,
      ownedEntitiesLoaded,
      entityPasswordStatusLoaded,
      businessPasswordIsSet,
      providerPasswordIsSet,
      businessRecoveryIsSet,
      providerRecoveryIsSet,
      businessPasswordRequired,
      pendingContextSwitch,
      attemptSwitchContext,
      confirmPendingSwitch,
      cancelPendingSwitch,
      refreshEntityPasswordStatus,
      bookmarks,
      toggleBookmark,
      isBookmarked,
      follows,
      toggleFollow,
      isFollowing,
      refreshSocial: hydratePersonalData,
      viewedStories,
      markStoryViewed,
      meToos,
      toggleMeToo,
      likes,
      toggleLike,
      votes,
      votePoll,
      savedCoupons,
      toggleCoupon,
      extraStamps,
      addStamp,
      endorsed,
      toggleEndorse,
      vouched,
      toggleVouch,
      notifySubs,
      toggleNotify,
      queuesJoined,
      joinQueue,
      lists,
      createList,
      addToList,
      deleteList,
      removeFromList,
      isInAnyList,
      profileReady,
      profileLoadError,
      offerNotificationPermission,
      chatUnread,
      setChatUnread,
      notifUnread,
      refreshNotifBadges,
      liveNotification,
      dismissLiveNotification,
      toast,
      showToast,
      isAuthed,
      authReady,
      isGuest,
      guestLocation,
      guestLocationStatus,
      requestGuestLocation,
      setGuestLocation,
      dataSaver,
      setDataSaver,
      notifExplainerPending,
      confirmNotifExplainer,
      dismissNotifExplainer,
      signIn: () => setIsAuthed(true),
      signOut: () => {
        if (signOutInProgress.current) return signOutInProgress.current;
        const signingOutUserId = auth.accountId ?? viewUser.id;
        const access = tokenStore.access;
        const pending = Promise.resolve().then(async () => {
          void backgroundLocation.stopAll().catch(() => {});
          clearDeliveryTracking();
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 2500);
          const timedOut = new Promise<void>((resolve) =>
            controller.signal.addEventListener("abort", () => resolve(), { once: true }),
          );
          try {
            const sb = getSupabase();
            const cleanup = Promise.allSettled([
              unregisterPush(signingOutUserId, access),
              access
                ? sb.rpc("revoke_my_shared_login_sessions")
                  .setHeader("Authorization", `Bearer ${access}`)
                  .abortSignal(controller.signal)
                : undefined,
              (async () => {
                if (!access || !signingOutUserId) return;
                const cleanup = { userId: signingOutUserId, access, signal: controller.signal };
                const share = await emergencyService.myActiveShare(cleanup);
                if (share && !controller.signal.aborted) {
                  await emergencyService.stopShare(share.id, cleanup);
                }
              })(),
            ]);
            await Promise.race([cleanup, timedOut]);
            if (isSameAuthSession(access, tokenStore.access)) void sb.removeAllChannels().catch(() => {});
          } catch {
            // Remote cleanup is best effort. Local teardown always follows.
          } finally {
            clearTimeout(timer);
            controller.abort();
          }
          // Another tab may have installed a new session while the old
          // session's network cleanup was running.
          if (!isSameAuthSession(access, tokenStore.access)) return false;
          clearAccountSessionStorage();
          resetHatHistory();
          clearQueryCache();
          suspendRiderQueue(signingOutUserId);
          bustBusinessGetCache();
          bustProviderGetCache();
          clearCatalogCategoryScope();
          resetSocialState();
          setProfileReady(false);
          setProfileLoadError(false);
          setNotifExplainerPending(false);
          setSentryUser(null);
          pendingPushUid.current = null;
          notificationOffered.current = null;
          setUser(seedUser);
          setArea("");
          setRoles(seedUser.roles);
          setOwnedBusinessIds([]);
          setDelegatedBusinessIds([]);
          setOwnedProviderId(null);
          setOwnedEntitiesLoaded(false);
          setEntityPasswordStatusLoaded(false);
          setBusinessPasswordIsSet(false);
          setProviderPasswordIsSet(false);
          setBusinessRecoveryIsSet(false);
          setProviderRecoveryIsSet(false);
          setDelegatedBusinessPasswordMap({});
          setPendingContextSwitch(null);
          setActiveContext({ type: "customer", id: null, name: seedUser.name });
          setActiveRole("customer");
          await authService.logout();
          setIsAuthed(false);
          return true;
        }).catch((error: unknown) => {
          console.error("[auth] Local sign-out failed", error);
          showToast("Couldn't clear this device's sign-in. Please try again.");
          return false;
        }).finally(() => {
          signOutInProgress.current = null;
        });
        signOutInProgress.current = pending;
        return pending;
      },
    }),
    [
      viewUser, refreshUser, auth.accountId,
      area, activeRole, roles, activeContext, ownedBusinessIds, delegatedBusinessIds,
      manageableBusinessIds, ownedProviderId,
      ownedEntitiesLoaded, entityPasswordStatusLoaded, businessPasswordIsSet, providerPasswordIsSet,
      businessRecoveryIsSet, providerRecoveryIsSet, businessPasswordRequired, pendingContextSwitch,
      bookmarks, follows, viewedStories, meToos, likes, votes,
      savedCoupons, extraStamps, endorsed, vouched, notifySubs, queuesJoined, lists,
      chatUnread, toast, isAuthed, authReady, profileReady, profileLoadError, offerNotificationPermission,
      isGuest, guestLocation, guestLocationStatus, requestGuestLocation, setGuestLocation,
      dataSaver, setDataSaver, notifExplainerPending,
      toggleBookmark, isBookmarked, toggleFollow, isFollowing, markStoryViewed, toggleMeToo,
      toggleLike, votePoll, toggleCoupon, addStamp, toggleEndorse, toggleVouch, toggleNotify,
      joinQueue, createList, addToList, deleteList, removeFromList, isInAnyList, showToast,
      setPersistedActiveRole, setPersistedContext, setChatUnread, refreshNotifBadges, dismissLiveNotification, setIsAuthed, notifUnread, liveNotification,
      attemptSwitchContext, confirmPendingSwitch, cancelPendingSwitch, refreshEntityPasswordStatus,
      confirmNotifExplainer, dismissNotifExplainer, hydratePersonalData, resetSocialState,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
