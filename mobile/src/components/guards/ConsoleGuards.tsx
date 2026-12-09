import React, { useCallback, useEffect, useState, type ReactNode } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Lock, ShieldWarning } from "phosphor-react-native";
import { AppHeader, AppScreen, Button, Card, ErrorView, LoadingView } from "@/components/ui/AppPrimitives";
import { BottomSheetModal } from "@/components/ui/ModalsAndSheets";
import { DELIVERY_AGENT_ENABLED } from "@/core/lib/features";
import type { Part } from "@/core/lib/partNavigation";
import { hasSellerFeature, type SellerFeature } from "@/core/lib/sellerFeatures";
import {
  businessAccessService,
  type AccessCheckResult,
  type AccessScope,
  type Scope,
} from "@/core/services/marketplace/businessAccessService";
import { businessService } from "@/core/services/marketplace/businessService";
import { providerService } from "@/core/services/marketplace/providerService";
import { deliveryService } from "@/core/services/engagement/deliveryService";
import { useApp } from "@/store";
import { colors, spacing, typography } from "@/theme/tokens";

function resolveBusinessId(routeParams: Record<string, any> | undefined, activeId: string | null, ownedIds: string[]): string | null {
  return routeParams?.businessId ?? activeId ?? ownedIds[0] ?? null;
}

function resolveProviderId(routeParams: Record<string, any> | undefined, activeId: string | null, ownedProviderId: string | null): string | null {
  return routeParams?.providerId ?? activeId ?? ownedProviderId ?? null;
}

function AccessDeniedScreen({
  title = "Access Restricted",
  message,
  actionLabel = "Go to Home",
  onAction,
}: {
  title?: string;
  message: string;
  actionLabel?: string;
  onAction: () => void;
}) {
  return (
    <AppScreen>
      <AppHeader title={title} />
      <View style={styles.centerWrap}>
        <Card style={styles.card}>
          <Lock size={34} color={colors.red600} weight="duotone" />
          <Text style={typography.h2}>{title}</Text>
          <Text style={styles.sub}>{message}</Text>
          <Button label={actionLabel} onPress={onAction} />
        </Card>
      </View>
    </AppScreen>
  );
}

/**
 * Matches web `BusinessAccessGuard` in `src/App.tsx`:
 * Verifies ownership OR active `business_access_sessions` grant via `checkAccess()`,
 * fails safely with a retry banner on transient network errors (instead of booting
 * the user), and re-validates whenever the app returns from background.
 */
export function BusinessAccessGuard({
  businessId: explicitId,
  children,
}: {
  businessId?: string;
  children: ReactNode;
}) {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user, isAuthed, activeContext, ownedBusinessIds, setContext, showToast } = useApp();
  const businessId = explicitId ?? resolveBusinessId(route.params, activeContext.type === "business" ? activeContext.id : null, ownedBusinessIds);
  const [status, setStatus] = useState<AccessCheckResult | "CHECKING">("CHECKING");

  const verify = useCallback(async () => {
    if (!isAuthed || !businessId) {
      setStatus("DENIED");
      return;
    }
    if (ownedBusinessIds.includes(businessId)) {
      setStatus("ALLOWED");
      return;
    }
    setStatus("CHECKING");
    const result = await businessAccessService.checkAccess(businessId);
    setStatus(result);
    if (result === "DENIED") {
      if (activeContext.type === "business" && activeContext.id === businessId) {
        setContext({ type: "customer", id: null, name: user.name || "Personal" });
      }
      showToast("Access to that business is no longer active.");
      navigation.reset({ index: 0, routes: [{ name: "CustomerTabs" }] });
    }
  }, [isAuthed, businessId, ownedBusinessIds, activeContext.type, activeContext.id, setContext, user.name, showToast, navigation]);

  useEffect(() => {
    void verify();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void verify();
    });
    return () => sub.remove();
  }, [verify]);

  if (status === "CHECKING") {
    return (
      <AppScreen>
        <AppHeader title="Business Console" />
        <LoadingView label="Verifying workspace access…" />
      </AppScreen>
    );
  }

  if (status === "ERROR") {
    return (
      <AppScreen>
        <AppHeader title="Business Console" />
        <ErrorView
          message="Could not verify your business access right now. Check your connection and retry."
          onRetry={() => void verify()}
        />
      </AppScreen>
    );
  }

  if (status === "DENIED") {
    return (
      <AccessDeniedScreen
        message="You do not have active access to manage this business."
        onAction={() => navigation.reset({ index: 0, routes: [{ name: "CustomerTabs" }] })}
      />
    );
  }

  return <>{children}</>;
}

/**
 * Enforces owner-only actions (`BusinessAccess`, `VerificationCenter`, `BusinessSettings`)
 * so a delegated FULL/SCOPED manager cannot view or alter sensitive credentials.
 */
export function RequireOwner({
  businessId: explicitId,
  children,
}: {
  businessId?: string;
  children: ReactNode;
}) {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { activeContext, ownedBusinessIds, ownedEntitiesLoaded, user } = useApp();
  const businessId = explicitId ?? resolveBusinessId(route.params, activeContext.type === "business" ? activeContext.id : null, ownedBusinessIds);
  const [ownerVerified, setOwnerVerified] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    if (!businessId) {
      setOwnerVerified(false);
      return;
    }
    if (ownedBusinessIds.includes(businessId)) {
      setOwnerVerified(true);
      return;
    }
    if (!ownedEntitiesLoaded) {
      businessService
        .get(businessId)
        .then((biz) => {
          if (alive) setOwnerVerified(Boolean(biz && biz.ownerUserId === user.id));
        })
        .catch(() => {
          if (alive) setOwnerVerified(false);
        });
    } else {
      setOwnerVerified(false);
    }
    return () => {
      alive = false;
    };
  }, [businessId, ownedBusinessIds, ownedEntitiesLoaded, user.id]);

  if (ownerVerified === null) {
    return (
      <AppScreen>
        <AppHeader title="Owner Only" />
        <LoadingView label="Checking owner permissions…" />
      </AppScreen>
    );
  }

  if (!ownerVerified) {
    return (
      <AccessDeniedScreen
        title="Owner Access Required"
        message="Only the business owner can view or manage access credentials, verification documents, and security settings."
        actionLabel="Back to Console"
        onAction={() => {
          if (navigation.canGoBack()) navigation.goBack();
          else navigation.navigate("BusinessHome", { businessId });
        }}
      />
    );
  }

  return <>{children}</>;
}

/**
 * Enforces delegated manager scopes (`appointments`, `queue`, `catalog`, `leads`, `delivery`, `money`, `residents`).
 */
export function RequireScope({
  scope,
  businessId: explicitId,
  children,
}: {
  scope: Scope;
  businessId?: string;
  children: ReactNode;
}) {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { activeContext, ownedBusinessIds } = useApp();
  const businessId = explicitId ?? resolveBusinessId(route.params, activeContext.type === "business" ? activeContext.id : null, ownedBusinessIds);
  const [access, setAccess] = useState<AccessScope | null>(null);

  useEffect(() => {
    let alive = true;
    if (!businessId) return;
    if (ownedBusinessIds.includes(businessId)) {
      setAccess({ accessLevel: "FULL", scopes: [] });
      return;
    }
    businessAccessService
      .myScope(businessId)
      .then((res) => {
        if (alive) setAccess(res);
      })
      .catch(() => {
        if (alive) setAccess({ accessLevel: "SCOPED", scopes: [] });
      });
    return () => {
      alive = false;
    };
  }, [businessId, ownedBusinessIds]);

  if (!access) {
    return (
      <AppScreen>
        <AppHeader title="Checking Permissions" />
        <LoadingView label="Loading team permissions…" />
      </AppScreen>
    );
  }

  const allowed = access.accessLevel === "FULL" || access.scopes.includes(scope);
  if (!allowed) {
    return (
      <AccessDeniedScreen
        title="Section Not Included"
        message={`Your team access does not include the "${scope}" workspace section. Ask the owner to enable it in Business Access.`}
        actionLabel="Back to Console"
        onAction={() => {
          if (navigation.canGoBack()) navigation.goBack();
          else navigation.navigate("BusinessHome", { businessId });
        }}
      />
    );
  }

  return <>{children}</>;
}

/**
 * Matches `RequireBusinessDeliveryMember` in `src/App.tsx`: gates business delivery consoles
 * behind `DELIVERY_AGENT_ENABLED` + `delivery` scope (or owner / FULL access).
 */
export function RequireBusinessDeliveryMember({
  businessId: explicitId,
  children,
}: {
  businessId?: string;
  children: ReactNode;
}) {
  const navigation = useNavigation<any>();
  if (!DELIVERY_AGENT_ENABLED) {
    return (
      <AccessDeniedScreen
        title="Feature Unavailable"
        message="Delivery features are currently disabled."
        onAction={() => navigation.goBack()}
      />
    );
  }
  return (
    <RequireScope scope="delivery" businessId={explicitId}>
      {children}
    </RequireScope>
  );
}

/**
 * Enforces Seller module enablement (`hasSellerFeature`), matching web `SellerFeatureGuard`.
 */
export function SellerFeatureGuard({
  kind,
  feature,
  businessId: explicitBizId,
  providerId: explicitProvId,
  children,
}: {
  kind: "business" | "provider";
  feature: SellerFeature;
  businessId?: string;
  providerId?: string;
  children: ReactNode;
}) {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { activeContext, ownedBusinessIds, ownedProviderId } = useApp();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  const entityId =
    kind === "business"
      ? explicitBizId ?? resolveBusinessId(route.params, activeContext.type === "business" ? activeContext.id : null, ownedBusinessIds)
      : explicitProvId ?? resolveProviderId(route.params, activeContext.type === "provider" ? activeContext.id : null, ownedProviderId);

  useEffect(() => {
    let alive = true;
    if (!entityId) {
      setAllowed(false);
      return;
    }
    const loader = kind === "business" ? businessService.get(entityId) : providerService.get(entityId);
    loader
      .then((entity) => {
        if (alive) setAllowed(hasSellerFeature(entity, feature, true));
      })
      .catch(() => {
        if (alive) setAllowed(true);
      });
    return () => {
      alive = false;
    };
  }, [kind, entityId, feature]);

  if (allowed === null) {
    return (
      <AppScreen>
        <AppHeader title="Workspace" />
        <LoadingView label="Checking enabled modules…" />
      </AppScreen>
    );
  }

  if (!allowed) {
    return (
      <AppScreen>
        <AppHeader title="Module Turned Off" />
        <View style={styles.centerWrap}>
          <Card style={styles.card}>
            <ShieldWarning size={34} color={colors.amber600} weight="duotone" />
            <Text style={typography.h2}>This feature is off</Text>
            <Text style={styles.sub}>
              Enable this module in your {kind === "business" ? "Business Features" : "Provider Features"} settings to start using it.
            </Text>
            <Button
              label="Manage Features"
              onPress={() =>
                navigation.navigate(kind === "business" ? "BusinessFeatures" : "ProviderFeatures", {
                  ...(kind === "business" ? { businessId: entityId } : { providerId: entityId }),
                })
              }
            />
          </Card>
        </View>
      </AppScreen>
    );
  }

  return <>{children}</>;
}

/**
 * Matches `ProviderAccessGuard` in `src/App.tsx`: ensures only the provider profile owner
 * enters `/provider/:id/manage/*` routes.
 */
export function ProviderAccessGuard({
  providerId: explicitId,
  children,
}: {
  providerId?: string;
  children: ReactNode;
}) {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user, isAuthed, activeContext, ownedProviderId, setContext } = useApp();
  const providerId = explicitId ?? resolveProviderId(route.params, activeContext.type === "provider" ? activeContext.id : null, ownedProviderId);
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    if (!isAuthed || !providerId) {
      setAllowed(false);
      return;
    }
    if (ownedProviderId && ownedProviderId === providerId) {
      setAllowed(true);
      return;
    }
    providerService
      .get(providerId)
      .then((prov) => {
        if (!alive) return;
        const ok = Boolean(prov && prov.userId === user.id);
        setAllowed(ok);
        if (!ok && activeContext.type === "provider" && activeContext.id === providerId) {
          setContext({ type: "customer", id: null, name: user.name || "Personal" });
        }
      })
      .catch(() => {
        if (alive) setAllowed(false);
      });
    return () => {
      alive = false;
    };
  }, [isAuthed, providerId, ownedProviderId, user.id, user.name, activeContext.type, activeContext.id, setContext]);

  if (allowed === null) {
    return (
      <AppScreen>
        <AppHeader title="Provider Console" />
        <LoadingView label="Verifying provider profile…" />
      </AppScreen>
    );
  }

  if (!allowed) {
    return (
      <AccessDeniedScreen
        title="Provider Access Required"
        message="You can only open this console from the account that owns the provider profile."
        onAction={() => navigation.reset({ index: 0, routes: [{ name: "CustomerTabs" }] })}
      />
    );
  }

  return <>{children}</>;
}

/**
 * Matches `RequireDeliveryAgent` in `src/App.tsx`: verifies `DELIVERY_AGENT_ENABLED` +
 * an active delivery scope grant or active assigned delivery run.
 */
export function RequireDeliveryAgent({ children }: { children: ReactNode }) {
  const navigation = useNavigation<any>();
  const { isAuthed } = useApp();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    if (!DELIVERY_AGENT_ENABLED || !isAuthed) {
      setAllowed(false);
      return;
    }
    Promise.all([businessAccessService.mySessions(), deliveryService.countMyActiveDeliveries()])
      .then(([sessions, count]) => {
        if (!alive) return;
        const hasScope = sessions.some(
          (s) =>
            s.status === "ACTIVE" &&
            (!s.expiresAt || Date.parse(s.expiresAt) > Date.now()) &&
            (s.scopes ?? []).includes("delivery"),
        );
        setAllowed(hasScope || count > 0);
      })
      .catch(() => {
        if (alive) setAllowed(false);
      });
    return () => {
      alive = false;
    };
  }, [isAuthed]);

  if (allowed === null) {
    return (
      <AppScreen>
        <AppHeader title="Delivery Duty" variant="delivery" />
        <LoadingView label="Verifying rider access…" />
      </AppScreen>
    );
  }

  if (!allowed) {
    return (
      <AccessDeniedScreen
        title="Delivery Access Required"
        message="You need an active delivery role or assigned run to open Delivery Duty."
        onAction={() => navigation.reset({ index: 0, routes: [{ name: "CustomerTabs" }] })}
      />
    );
  }

  return <>{children}</>;
}

/**
 * Confirmation prompt when a push/deep link targets a different workspace part ("hat")
 * than the one currently active, preventing silent workspace disorientation.
 */
export function PartSwitchSheet({
  visible,
  targetPart,
  targetName,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  targetPart: Part | null;
  targetName?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!targetPart) return null;
  const label =
    targetPart.type === "business"
      ? targetName || "your Business workspace"
      : targetPart.type === "provider"
        ? targetName || "your Provider workspace"
        : targetPart.type === "delivery"
          ? "Delivery Duty"
          : "Personal mode";

  return (
    <BottomSheetModal
      visible={visible}
      title="Switch workspace?"
      subtitle={`This notification opens inside ${label}.`}
      onClose={onCancel}
    >
      <Text style={typography.body}>
        Would you like to switch from your current workspace to {label} now?
      </Text>
      <View style={styles.sheetActions}>
        <Button label="Stay here" variant="secondary" onPress={onCancel} style={{ flex: 1 }} />
        <Button label="Switch & open" onPress={onConfirm} style={{ flex: 1 }} />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  centerWrap: { padding: spacing.md, marginTop: spacing.lg },
  card: { alignItems: "center", padding: spacing.lg, gap: spacing.sm },
  sub: { ...typography.body, textAlign: "center", color: colors.ink500 },
  sheetActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
});
