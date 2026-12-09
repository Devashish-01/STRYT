import { useCallback, useEffect, useState } from "react";
import { DELIVERY_AGENT_ENABLED } from "@/core/lib/features";
import { useI18n } from "@/core/lib/i18n";
import { effectivePartForLocation } from "@/core/lib/partNavigation";
import { displayName as safeName } from "@/core/lib/publicName";
import { businessService, providerService, businessAccessService } from "@/core/services";
import { deliveryService } from "@/core/services/engagement/deliveryService";
import { SCOPE_LABEL_KEYS } from "@/core/services/marketplace/businessAccessService";
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import {
  getCurrentVirtualLocation,
  navigateByPathOrScreen,
  navigationRef,
} from "@/navigation/navRef";
import { useApp } from "@/store";

export interface AccountOption {
  type: "customer" | "business" | "provider" | "delivery";
  id: string | null;
  name: string;
  avatar: string;
  sub: string;
  dest: string;
  active: boolean;
  /** True for a business managed via a delegated grant rather than owned outright. */
  delegated?: boolean;
}

/**
 * Single source of truth for "which hats can this user switch into" — real
 * owned businesses/provider profile PLUS any business delegated to this user
 * via an active access grant (not mock data), shared by every switcher UI
 * so they can never drift out of sync with each other, and so a revoked grant
 * disappears from every switcher the moment the grant's status flips (realtime-backed).
 */
export function useAccountOptions() {
  const { t } = useI18n();
  const {
    user,
    activeContext,
    setContext,
    attemptSwitchContext,
    ownedBusinessIds,
    ownedProviderId,
    ownedEntitiesLoaded,
    roles,
    showToast,
  } = useApp();

  const [loc, setLoc] = useState(() => getCurrentVirtualLocation());

  useEffect(() => {
    const syncLoc = () => setLoc(getCurrentVirtualLocation());
    syncLoc();
    const unsub = navigationRef.addListener?.("state", syncLoc);
    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, []);

  const nav = useCallback((dest: string, opts?: { replace?: boolean }) => {
    navigateByPathOrScreen(dest, opts);
  }, []);

  const { data: myBiz } = useQuery(() => businessService.mine(), [user.id], `my-businesses:${user.id}`);
  const { data: myProv } = useQuery(() => providerService.mine(), [user.id], `my-providers:${user.id}`);
  const { data: mySessions } = useQueryWithRealtime(
    () => businessAccessService.mySessions(),
    "business_access_sessions",
    [user.id],
    user.id ? `grantee_user_id=eq.${user.id}` : undefined,
    `business-access:my-sessions:${user.id}`,
  );
  const { data: activeDeliveryCount } = useQuery(
    async () => (DELIVERY_AGENT_ENABLED ? deliveryService.countMyActiveDeliveries() : 0),
    [user.id],
    `delivery:active-count:${user.id}`,
  );

  const owned = (myBiz ?? []).filter((b) => ownedBusinessIds.length === 0 || ownedBusinessIds.includes(b.id));
  const ownedIds = new Set(owned.map((b) => b.id));
  const delegatedGrants = (mySessions ?? []).filter(
    (s) => s.status === "ACTIVE" && (!s.expiresAt || Date.parse(s.expiresAt) > Date.now()) && !ownedIds.has(s.businessId),
  );
  const provider = (myProv ?? []).find((p) => !ownedProviderId || p.id === ownedProviderId) ?? null;

  const hasDeliveryGrant =
    DELIVERY_AGENT_ENABLED &&
    ((mySessions ?? []).some(
      (s) =>
        s.status === "ACTIVE" &&
        (!s.expiresAt || Date.parse(s.expiresAt) > Date.now()) &&
        (s.scopes ?? []).includes("delivery"),
    ) ||
      (activeDeliveryCount ?? 0) > 0);

  const effectivePart = effectivePartForLocation(activeContext, loc.pathname, loc.search);
  const effectiveId =
    effectivePart.type === "business" || effectivePart.type === "provider" ? effectivePart.id : null;
  const isActive = (type: string, id: string | null) => effectivePart.type === type && effectiveId === id;

  const options: AccountOption[] = [
    {
      type: "customer",
      id: null,
      name: safeName(user.name),
      avatar: user.avatar,
      sub: "Personal · Customer",
      dest: "/home",
      active: isActive("customer", null),
    },
    ...owned.map((b) => ({
      type: "business" as const,
      id: b.id,
      name: b.name,
      avatar: b.coverImage,
      sub: "Business · Live",
      dest: `/business/${b.id}/manage`,
      active: isActive("business", b.id),
    })),
    ...delegatedGrants.map((s) => ({
      type: "business" as const,
      id: s.businessId,
      name: s.businessName || "Business",
      avatar: "",
      sub:
        s.accessLevel === "FULL"
          ? t("acc_delegated_access")
          : `${t("acc_team_member")} · ${s.scopes.map((sc) => t(SCOPE_LABEL_KEYS[sc])).join(", ") || t("scope_none")}`,
      dest: `/business/${s.businessId}/manage`,
      active: isActive("business", s.businessId),
      delegated: true,
    })),
    ...(provider
      ? [
          {
            type: "provider" as const,
            id: provider.id,
            name: provider.displayName,
            avatar: provider.avatar,
            sub: "Provider · Active",
            dest: `/provider/${provider.id}/manage`,
            active: isActive("provider", provider.id),
          },
        ]
      : []),
    ...(hasDeliveryGrant
      ? [
          {
            type: "delivery" as const,
            id: null,
            name: "Delivery",
            avatar: user.avatar,
            sub: "Delivery agent",
            dest: "/delivery",
            active: isActive("delivery", null),
          },
        ]
      : []),
  ];

  // Auto-downgrade to customer if delegated business access was revoked/expired.
  useEffect(() => {
    if (activeContext.type !== "business" || !activeContext.id) return;
    if (ownedBusinessIds.includes(activeContext.id)) return;
    if (delegatedGrants.some((s) => s.businessId === activeContext.id)) return;
    if (mySessions === undefined) return;
    if (!ownedEntitiesLoaded) return;
    setContext({ type: "customer", id: null, name: user.name });
    showToast("Your access to that business was revoked");
    nav("/home", { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeContext.type, activeContext.id, ownedBusinessIds, mySessions, ownedEntitiesLoaded]);

  // Auto-downgrade to customer if delivery grant was revoked or disabled.
  useEffect(() => {
    if (activeContext.type !== "delivery") return;
    if (mySessions === undefined || activeDeliveryCount === undefined) return;
    if (hasDeliveryGrant) return;
    setContext({ type: "customer", id: null, name: user.name });
    nav("/home", { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeContext.type, activeDeliveryCount, hasDeliveryGrant, mySessions]);

  function pick(opt: AccountOption) {
    const ready = attemptSwitchContext({ type: opt.type, id: opt.id, name: opt.name }, opt.dest);
    if (!ready) return;
    showToast(`Switched to ${opt.name}`);
    nav(opt.dest, { replace: true });
  }

  const current = options.find((o) => o.active) ?? options[0];
  const canAddBusiness = owned.length < 5;
  const canBecomeProvider = !provider && !roles.includes("provider");
  const loading = !ownedEntitiesLoaded || myBiz === undefined || myProv === undefined || mySessions === undefined;

  return { options, current, pick, canAddBusiness, canBecomeProvider, loading, nav };
}

