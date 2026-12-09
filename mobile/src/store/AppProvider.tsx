import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as Location from "expo-location";
import { syncStore } from "@/core/adapters/storage";
import { clearAccountSessionStorage } from "@/core/lib/accountSessionStorage";
import { isSameAuthSession, tokenStore } from "@/core/lib/auth";
import { GUEST_RADIUS_KM, setGuestMode } from "@/core/lib/guestMode";
import { reverseGeocode } from "@/core/lib/geocode";
import { hasStoredLang, useI18n, type Lang } from "@/core/lib/i18n";
import { LEGAL_VERSION } from "@/core/lib/legal";
import { roleForContextType } from "@/core/lib/partNavigation";
import { setSentryUser } from "@/core/lib/sentry";
import { locationSelectionRevision } from "@/core/lib/startupLocation";
import { backgroundLocation } from "@/core/native/backgroundLocation";
import { nativeGeolocation } from "@/core/native/nativeGeolocation";
import { canOfferPushPermission, registerPush, unregisterPush } from "@/core/native/pushNotifications";
import { authService } from "@/core/services/core/authService";
import { entityPasswordService } from "@/core/services/core/entityPasswordService";
import { userService } from "@/core/services/core/userService";
import { chatService } from "@/core/services/engagement/chatService";
import { emergencyService } from "@/core/services/engagement/emergencyService";
import { bustBusinessGetCache } from "@/core/services/marketplace/businessService";
import { clearCatalogCategoryScope } from "@/core/services/marketplace/catalogService";
import { bustProviderGetCache } from "@/core/services/marketplace/providerService";
import { currentUserId, getSupabase } from "@/core/supabaseClient";
import type { BookmarkTarget, CurrentUser, Role } from "@/core/types";
import { suspendRiderQueue } from "@/features/delivery-tracking/riderQueue";
import { clearDeliveryTracking } from "@/features/delivery-tracking/trackingStore";
import { clearQueryCache } from "@/hooks/useApi";
import { AppContext, type ActiveContext, type AppState } from "@/store";
import { useAuthSession } from "@/store/useAuthSession";
import { useCommerceSlice } from "@/store/useCommerceSlice";
import { useGuestLocation } from "@/store/useGuestLocation";
import { useNotificationBadges } from "@/store/useNotificationBadges";
import { useSocialSlice } from "@/store/useSocialSlice";
import { useToast } from "@/store/useToast";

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

export function AppProvider({ children }: { children: ReactNode }) {
  const auth = useAuthSession();
  return (
    <AppSessionProvider key={auth.accountId ?? "signed-out"} auth={auth}>
      {children}
    </AppSessionProvider>
  );
}

function AppSessionProvider({
  children,
  auth,
}: {
  children: ReactNode;
  auth: ReturnType<typeof useAuthSession>;
}) {
  const { lang, setLang } = useI18n();
  const [user, setUser] = useState<CurrentUser>(seedUser);
  const [area, setArea] = useState("");
  const [dataSaver, setDataSaverState] = useState<boolean>(
    () => syncStore.getItem("dataSaver") === "true",
  );

  const setDataSaver = useCallback((v: boolean) => {
    setDataSaverState(v);
    syncStore.setItem("dataSaver", String(v));
  }, []);

  const hasContextForAccount =
    !!auth.accountId && syncStore.getItem("activeContextOwner") === auth.accountId;

  const [activeRole, setActiveRole] = useState<Role>(() => {
    const cached = hasContextForAccount ? syncStore.getItem("activeRole") : null;
    return (cached as Role) || "customer";
  });
  const [roles, setRoles] = useState<Role[]>(seedUser.roles);

  const { isAuthed, setIsAuthed, authReady } = auth;
  const signOutInProgress = useRef<Promise<boolean> | null>(null);
  const { toast, showToast } = useToast();

  const {
    bookmarks,
    setBookmarks,
    toggleBookmark,
    isBookmarked,
    follows,
    setFollows,
    toggleFollow,
    isFollowing,
    viewedStories,
    markStoryViewed,
    meToos,
    setMeToos,
    toggleMeToo,
    likes,
    toggleLike,
    votes,
    votePoll,
    endorsed,
    setEndorsed,
    toggleEndorse,
    vouched,
    setVouched,
    toggleVouch,
    notifySubs,
    toggleNotify,
    resetSocialState,
  } = useSocialSlice(showToast);

  const {
    savedCoupons,
    setSavedCoupons,
    toggleCoupon,
    extraStamps,
    addStamp,
    queuesJoined,
    joinQueue,
    lists,
    setLists,
    createList,
    addToList,
    deleteList,
    removeFromList,
    isInAnyList,
  } = useCommerceSlice(showToast);

  const {
    chatUnread,
    setChatUnread,
    notifUnread,
    refreshBadges: refreshNotifBadges,
    liveAlert: liveNotification,
    dismissLiveAlert: dismissLiveNotification,
  } = useNotificationBadges(isAuthed);

  const [profileReady, setProfileReady] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState(false);

  const isGuest = authReady && !isAuthed;
  const { guestLocation, guestLocationStatus, requestGuestLocation, setGuestLocation } =
    useGuestLocation(isGuest);

  setGuestMode(isGuest);

  const viewUser = useMemo<CurrentUser>(() => {
    if (!isGuest || !guestLocation) return user;
    return {
      ...user,
      lat: guestLocation.lat,
      lng: guestLocation.lng,
      notificationRadiusKm: GUEST_RADIUS_KM,
    };
  }, [isGuest, guestLocation, user]);

  const [ownedBusinessIds, setOwnedBusinessIds] = useState<string[]>([]);
  const [delegatedBusinessIds, setDelegatedBusinessIds] = useState<string[]>([]);
  const [ownedProviderId, setOwnedProviderId] = useState<string | null>(null);
  const [ownedEntitiesLoaded, setOwnedEntitiesLoaded] = useState(false);
  const [businessPasswordIsSet, setBusinessPasswordIsSet] = useState(false);
  const [providerPasswordIsSet, setProviderPasswordIsSet] = useState(false);
  const [businessRecoveryIsSet, setBusinessRecoveryIsSet] = useState(false);
  const [providerRecoveryIsSet, setProviderRecoveryIsSet] = useState(false);
  const [delegatedBusinessPasswordMap, setDelegatedBusinessPasswordMap] = useState<
    Record<string, boolean>
  >({});
  const [pendingContextSwitch, setPendingContextSwitch] = useState<{
    ctx: ActiveContext;
    dest: string;
  } | null>(null);

  const [activeContext, setActiveContext] = useState<ActiveContext>(() => {
    const cached = hasContextForAccount ? syncStore.getItem("activeContext") : null;
    if (cached) {
      try {
        return JSON.parse(cached) as ActiveContext;
      } catch {
        // ignore
      }
    }
    return { type: "customer", id: null, name: seedUser.name };
  });

  const hydratePersonalData = useCallback(async () => {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return;

    const [bmRes, fwRes, lstRes, liRes, vcRes, enRes, cpRes, mtRes, chatUnreadCount] =
      await Promise.all([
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
      setFollows(
        fwRes.data.map((r) => ({
          type: (r.target_type as string).toUpperCase() as "BUSINESS" | "PROVIDER" | "USER",
          id: r.target_id,
        })),
      );
      syncStore.removeItem("stryt_follows");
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
        })),
      );
    }
    if (vcRes.data) setVouched(vcRes.data.map((r) => r.provider_id));
    if (enRes.data) setEndorsed(enRes.data.map((r) => `${r.provider_id}:${r.skill}`));
    if (cpRes.data) setSavedCoupons(cpRes.data.map((r) => r.offer_id));
    if (mtRes.data) setMeToos(mtRes.data.map((r) => r.request_id));
    setChatUnread(chatUnreadCount);
  }, [setBookmarks, setChatUnread, setEndorsed, setFollows, setLists, setMeToos, setSavedCoupons, setVouched]);

  const refreshUser = useCallback(
    async (options?: { throwOnError?: boolean }) => {
      if (!tokenStore.isAuthed || signOutInProgress.current) return;
      try {
        const [me, owned] = await Promise.all([userService.me(), userService.owned()]);
        if (!tokenStore.isAuthed || (await currentUserId()) !== me.id || signOutInProgress.current) return;
        setProfileLoadError(false);
        setUser(me);
        setSentryUser(me.id);
        if (me.notificationRadiusKm) {
          syncStore.setItem("settings_radius", String(me.notificationRadiusKm));
        }
        try {
          const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
          if (deviceTz && deviceTz !== me.timezone) {
            void userService.update({ timezone: deviceTz }).catch(() => {});
          }
        } catch {
          // ignore
        }
        const VALID_LANGS: Lang[] = ["en", "hi", "mr"];
        if (
          !hasStoredLang() &&
          me.language &&
          (VALID_LANGS as string[]).includes(me.language) &&
          me.language !== lang
        ) {
          setLang(me.language as Lang);
        }
        setArea(me.area);
        setRoles(me.roles);
        setOwnedBusinessIds(owned.businessIds);
        setDelegatedBusinessIds(owned.delegatedBusinessIds);
        setOwnedProviderId(owned.providerId);
        setOwnedEntitiesLoaded(true);
        setActiveContext((ctx) => {
          if (ctx.type === "customer") {
            const next: ActiveContext = { type: "customer", id: null, name: me.name };
            syncStore.setItem("activeContext", JSON.stringify(next));
            syncStore.setItem("activeContextOwner", me.id);
            setActiveRole("customer");
            syncStore.setItem("activeRole", "customer");
            return next;
          }
          return ctx;
        });
      } catch (error) {
        setProfileLoadError(true);
        if (options?.throwOnError) throw error;
      }
    },
    [lang, setLang],
  );

  const userLocRef = useRef({ lat: 0, lng: 0 });
  useEffect(() => {
    userLocRef.current = { lat: user.lat, lng: user.lng };
  }, [user.lat, user.lng]);

  const autoRefreshLocation = useCallback(async () => {
    const revision = locationSelectionRevision();
    const uid = await currentUserId();
    if (!uid || signOutInProgress.current) return;
    const syncKey = `loc_synced_${uid}`;
    if (syncStore.getItem(syncKey) === "1") return;
    syncStore.setItem(syncKey, "1");
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== Location.PermissionStatus.GRANTED) return;
    } catch {
      return;
    }
    void nativeGeolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const prev = userLocRef.current;
        const moved =
          !prev.lat || !prev.lng
            ? Infinity
            : 6371 *
              2 *
              Math.asin(
                Math.sqrt(
                  Math.sin(((latitude - prev.lat) * Math.PI) / 360) ** 2 +
                    Math.cos((prev.lat * Math.PI) / 180) *
                      Math.cos((latitude * Math.PI) / 180) *
                      Math.sin(((longitude - prev.lng) * Math.PI) / 360) ** 2,
                ),
              );
        if (moved < 0.25) return;
        try {
          const areaName = await reverseGeocode(latitude, longitude).catch(() => null);
          if (
            (await currentUserId()) !== uid ||
            signOutInProgress.current ||
            revision !== locationSelectionRevision()
          ) {
            return;
          }
          await userService.autoSyncLocation(latitude, longitude, areaName ?? undefined, uid);
          if (signOutInProgress.current || (await currentUserId()) !== uid) return;
          setUser((u) => ({
            ...u,
            lat: latitude,
            lng: longitude,
            ...(areaName ? { area: areaName } : {}),
          }));
          if (areaName) setArea(areaName);
        } catch {
          // silent
        }
      },
      () => {},
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);

  const NOTIF_EXPLAINED_KEY = "stryt_notif_explained_v1";
  const [notifExplainerPending, setNotifExplainerPending] = useState(false);
  const pendingPushUid = useRef<string | null>(null);
  const notificationOffered = useRef<string | null>(null);

  const offerNotificationPermission = useCallback(async () => {
    if (
      !isAuthed ||
      !profileReady ||
      profileLoadError ||
      !user.id ||
      !user.onboardingCompletedAt ||
      user.termsAcceptedVersion !== LEGAL_VERSION ||
      user.deletionScheduledAt
    ) {
      return;
    }
    if (notificationOffered.current === user.id) return;
    notificationOffered.current = user.id;
    if (syncStore.getItem(NOTIF_EXPLAINED_KEY) === "1") return;
    if (!(await canOfferPushPermission()) || (await currentUserId()) !== user.id) return;
    pendingPushUid.current = user.id;
    setNotifExplainerPending(true);
  }, [
    isAuthed,
    profileReady,
    profileLoadError,
    user.id,
    user.onboardingCompletedAt,
    user.termsAcceptedVersion,
    user.deletionScheduledAt,
  ]);

  const confirmNotifExplainer = useCallback(() => {
    syncStore.setItem(NOTIF_EXPLAINED_KEY, "1");
    setNotifExplainerPending(false);
    if (pendingPushUid.current) void registerPush(pendingPushUid.current);
    pendingPushUid.current = null;
  }, []);

  const dismissNotifExplainer = useCallback(() => {
    setNotifExplainerPending(false);
    pendingPushUid.current = null;
  }, []);

  const refreshEntityPasswordStatus = useCallback(async () => {
    const [biz, prov, bizRecovery, provRecovery, delegated] = await Promise.all([
      entityPasswordService.isSet("business").catch(() => false),
      entityPasswordService.isSet("provider").catch(() => false),
      entityPasswordService.isRecoverySet("business").catch(() => false),
      entityPasswordService.isRecoverySet("provider").catch(() => false),
      entityPasswordService.myDelegatedBusinessPasswordStatus().catch(() => ({})),
    ]);
    setBusinessPasswordIsSet(biz);
    setProviderPasswordIsSet(prov);
    setBusinessRecoveryIsSet(bizRecovery);
    setProviderRecoveryIsSet(provRecovery);
    setDelegatedBusinessPasswordMap(delegated);
  }, []);

  useEffect(() => {
    if (isAuthed) {
      void refreshUser().finally(() => setProfileReady(true));
      void currentUserId().then((uid) => {
        if (uid) void registerPush(uid, { requestPermission: false });
      });
      void hydratePersonalData();
      void refreshEntityPasswordStatus();
    } else {
      setProfileReady(false);
      setNotifExplainerPending(false);
      pendingPushUid.current = null;
      notificationOffered.current = null;
      resetSocialState();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthed]);

  useEffect(() => {
    if (
      isAuthed &&
      profileReady &&
      !profileLoadError &&
      user.onboardingCompletedAt &&
      user.area &&
      user.termsAcceptedVersion === LEGAL_VERSION &&
      !user.deletionScheduledAt &&
      (user.lat !== 0 || user.lng !== 0)
    ) {
      void autoRefreshLocation();
    }
  }, [
    isAuthed,
    profileReady,
    profileLoadError,
    user.onboardingCompletedAt,
    user.area,
    user.lat,
    user.lng,
    user.termsAcceptedVersion,
    user.deletionScheduledAt,
    autoRefreshLocation,
  ]);

  const setPersistedActiveRole = useCallback((role: Role) => {
    setActiveRole(role);
    syncStore.setItem("activeRole", role);
  }, []);

  const setPersistedContext = useCallback(
    (ctx: ActiveContext) => {
      if (signOutInProgress.current) return;
      const nextRole = roleForContextType(ctx.type);
      setActiveContext(ctx);
      syncStore.setItem("activeContext", JSON.stringify(ctx));
      if (auth.accountId) syncStore.setItem("activeContextOwner", auth.accountId);
      setActiveRole(nextRole);
      syncStore.setItem("activeRole", nextRole);
    },
    [auth.accountId],
  );

  const manageableBusinessIds = useMemo(
    () => Array.from(new Set([...ownedBusinessIds, ...delegatedBusinessIds])),
    [ownedBusinessIds, delegatedBusinessIds],
  );

  const businessPasswordRequired = useMemo(() => {
    const map: Record<string, boolean> = { ...delegatedBusinessPasswordMap };
    for (const id of ownedBusinessIds) map[id] = businessPasswordIsSet;
    return map;
  }, [delegatedBusinessPasswordMap, ownedBusinessIds, businessPasswordIsSet]);

  const attemptSwitchContext = useCallback(
    (ctx: ActiveContext, dest: string): boolean => {
      const required =
        ctx.type === "business"
          ? ctx.id
            ? businessPasswordRequired[ctx.id] ?? false
            : false
          : ctx.type === "provider"
            ? providerPasswordIsSet
            : false;
      if (!required) {
        setPersistedContext(ctx);
        return true;
      }
      setPendingContextSwitch({ ctx, dest });
      return false;
    },
    [businessPasswordRequired, providerPasswordIsSet, setPersistedContext],
  );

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

  const value = useMemo<AppState>(
    () => ({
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
        await userService.update({ roles: next });
      },
      activeContext,
      setContext: setPersistedContext,
      ownedBusinessIds,
      delegatedBusinessIds,
      manageableBusinessIds,
      ownedProviderId,
      ownedEntitiesLoaded,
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
        const pending = Promise.resolve()
          .then(async () => {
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
                  ? sb
                      .rpc("revoke_my_shared_login_sessions")
                      .setHeader("Authorization", `Bearer ${access}`)
                      .abortSignal(controller.signal)
                  : undefined,
                (async () => {
                  if (!access || !signingOutUserId) return;
                  const cleanupOpts = { userId: signingOutUserId, access, signal: controller.signal };
                  const share = await emergencyService.myActiveShare(cleanupOpts);
                  if (share && !controller.signal.aborted) {
                    await emergencyService.stopShare(share.id, cleanupOpts);
                  }
                })(),
              ]);
              await Promise.race([cleanup, timedOut]);
              if (isSameAuthSession(access, tokenStore.access)) {
                void sb.removeAllChannels().catch(() => {});
              }
            } catch {
              // best effort
            } finally {
              clearTimeout(timer);
              controller.abort();
            }
            if (!isSameAuthSession(access, tokenStore.access)) return false;
            clearAccountSessionStorage();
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
          })
          .catch((error: unknown) => {
            console.error("[auth] Local sign-out failed", error);
            showToast("Couldn't clear this device's sign-in. Please try again.");
            return false;
          })
          .finally(() => {
            signOutInProgress.current = null;
          });
        signOutInProgress.current = pending;
        return pending;
      },
    }),
    [
      viewUser,
      refreshUser,
      auth.accountId,
      area,
      activeRole,
      roles,
      activeContext,
      ownedBusinessIds,
      delegatedBusinessIds,
      manageableBusinessIds,
      ownedProviderId,
      ownedEntitiesLoaded,
      businessPasswordIsSet,
      providerPasswordIsSet,
      businessRecoveryIsSet,
      providerRecoveryIsSet,
      businessPasswordRequired,
      pendingContextSwitch,
      bookmarks,
      follows,
      viewedStories,
      meToos,
      likes,
      votes,
      savedCoupons,
      extraStamps,
      endorsed,
      vouched,
      notifySubs,
      queuesJoined,
      lists,
      chatUnread,
      toast,
      isAuthed,
      authReady,
      profileReady,
      profileLoadError,
      offerNotificationPermission,
      isGuest,
      guestLocation,
      guestLocationStatus,
      requestGuestLocation,
      setGuestLocation,
      dataSaver,
      setDataSaver,
      notifExplainerPending,
      toggleBookmark,
      isBookmarked,
      toggleFollow,
      isFollowing,
      markStoryViewed,
      toggleMeToo,
      toggleLike,
      votePoll,
      toggleCoupon,
      addStamp,
      toggleEndorse,
      toggleVouch,
      toggleNotify,
      joinQueue,
      createList,
      addToList,
      deleteList,
      removeFromList,
      isInAnyList,
      showToast,
      setPersistedActiveRole,
      setPersistedContext,
      setChatUnread,
      refreshNotifBadges,
      dismissLiveNotification,
      setIsAuthed,
      notifUnread,
      liveNotification,
      attemptSwitchContext,
      confirmPendingSwitch,
      cancelPendingSwitch,
      refreshEntityPasswordStatus,
      confirmNotifExplainer,
      dismissNotifExplainer,
      hydratePersonalData,
      resetSocialState,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
