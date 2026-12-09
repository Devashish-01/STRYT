import { useContext, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Navigate, Outlet, useParams, useNavigate } from "react-router-dom";
import { businessAccessService } from "@/services";
import { deliveryService } from "@/services/engagement/deliveryService";
import type { AccessLevel, Scope } from "@/services/marketplace/businessAccessService";
import { useApp } from "@/store";
import { getSupabase, hasSupabaseEnv } from "@/lib/supabaseClient";
import { Skeleton } from "@/components/states";
import { DELIVERY_AGENT_ENABLED } from "@/lib/features";
import { buildScopeLabel, resolveConsoleMode } from "@/lib/teamConsole";
import { useI18n } from "@/lib/i18n";
import PinEntrySheet from "@/components/PinEntrySheet";
import { PasswordRecoverySheet } from "@/components/entity-password";
import { entityPasswordService } from "@/services/core/entityPasswordService";
import { resolveConsolePinGate } from "@/lib/pinGateState";
import { useAdoptConsoleContext } from "@/hooks/useAdoptConsoleContext";
import { BusinessAccessContext, FULL_ACCESS, SidebarBusinessAccessContext, type BusinessAccessValue } from "@/lib/businessAccess";
import MarketplaceConsoleScope from "@/components/MarketplaceConsoleScope";


/**
 * Wraps every /business/:id/manage* route. Re-validates access on entry and
 * publishes scope + console mode for child screens.
 */
export default function BusinessAccessGuard() {
  const { id } = useParams();
  const { user } = useApp();
  return <MarketplaceConsoleScope kind="business"><BusinessPermissions key={`${user.id}:${id}`} /></MarketplaceConsoleScope>;
}

function BusinessPermissions() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const { ownedBusinessIds, ownedEntitiesLoaded, entityPasswordStatusLoaded, setContext, showToast, user, businessPasswordRequired, businessRecoveryIsSet } = useApp();
  // Strictly ownership — `ownedBusinessIds` must never contain a delegated
  // grant (see userService.owned). This one line is the whole definition of
  // "owner" for the console: everything RequireOwner protects, and every
  // hasScope() check, collapses to true the moment it's wrong.
  const isOwner = ownedBusinessIds.includes(id);

  const [pinUnlocked, setPinUnlocked] = useState(() => entityPasswordService.isSessionUnlocked(id));
  const [recovering, setRecovering] = useState(false);
  const [status, setStatus] = useState<"checking" | "allowed" | "denied" | "retry">(isOwner ? "allowed" : "checking");
  const [attempt, setAttempt] = useState(0);
  const [waitedEnough, setWaitedEnough] = useState(false);
  const [scope, setScope] = useState<{ accessLevel: AccessLevel; scopes: Scope[] }>({ accessLevel: "SCOPED", scopes: [] });
  const [hasActiveDeliveries, setHasActiveDeliveries] = useState<boolean | null>(null);
  const pinGate = resolveConsolePinGate({
    passwordRequired: !!businessPasswordRequired[id],
    passwordStatusLoaded: entityPasswordStatusLoaded,
    waitedEnough,
    pinUnlocked,
  });
  const unlocked = status === "allowed" && pinGate === "unlocked";
  useAdoptConsoleContext("business", id, unlocked);

  useEffect(() => {
    if (ownedEntitiesLoaded && entityPasswordStatusLoaded) return;
    const timer = window.setTimeout(() => setWaitedEnough(true), 2500);
    return () => window.clearTimeout(timer);
  }, [ownedEntitiesLoaded, entityPasswordStatusLoaded]);

  useEffect(() => {
    if (isOwner) {
      setStatus("allowed");
      return;
    }
    if (!ownedEntitiesLoaded && !waitedEnough) return;
    let active = true;
    setStatus("checking");
    businessAccessService.checkAccess(id).then((result) => {
      if (!active) return;
      if (result === "ERROR") { setStatus("retry"); return; }
      if (result === "DENIED") { setStatus("denied"); return; }
      businessAccessService.myScope(id).then((s) => {
        if (!active) return;
        setScope(s);
        setStatus("allowed");
      }).catch(() => {
        // myScope already fails closed on a Supabase error, but a thrown
        // rejection would skip .then entirely and strand the guard on the
        // "checking" skeleton forever. Offer the retry screen instead.
        if (active) setStatus("retry");
      });
    }).catch(() => {
      if (active) setStatus("retry");
    });
    return () => { active = false; };
  }, [id, isOwner, ownedEntitiesLoaded, waitedEnough, attempt]);

  // Re-check the moment the owner revokes/re-scopes THIS grantee, instead of
  // only on mount/route-change. Without this, a team member already inside
  // the console keeps navigating between manage screens on a revoked grant
  // until they happen to leave the whole /manage tree and come back — the
  // guard's own mount-only check never re-runs for a same-tree navigation.
  useEffect(() => {
    if (isOwner || !id || !user.id || !hasSupabaseEnv) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`rt:business_access_guard:${id}:${user.id}`)
      .on(
        "postgres_changes" as any,
        { event: "*", schema: "public", table: "business_access_sessions", filter: `business_id=eq.${id}` },
        (payload: any) => {
          const row = payload?.new ?? payload?.old;
          if (row?.grantee_user_id === user.id) {
            setStatus("checking");
            setAttempt((a) => a + 1);
          }
        }
      )
      .subscribe();
    return () => { sb.removeChannel(channel); };
  }, [id, isOwner, user.id]);

  useEffect(() => {
    if (!unlocked || !DELIVERY_AGENT_ENABLED || !id) return;
    let active = true;
    deliveryService.countMyActiveDeliveries(id).then((count) => {
      if (active) setHasActiveDeliveries(count > 0);
    }).catch(() => {
      if (active) setHasActiveDeliveries(false);
    });
    return () => { active = false; };
  }, [unlocked, id]);

  const { t } = useI18n();
  const value = useMemo((): BusinessAccessValue => {
    if (isOwner) {
      return { ...FULL_ACCESS, hasActiveDeliveries: hasActiveDeliveries === true, checkingDeliveries: DELIVERY_AGENT_ENABLED && hasActiveDeliveries === null };
    }
    const hasScope = (s: Scope) => scope.scopes.includes(s) || (s !== "delivery" && scope.accessLevel === "FULL");
    return {
      isOwner: false,
      accessLevel: scope.accessLevel,
      scopes: scope.scopes,
      hasScope,
      consoleMode: resolveConsoleMode(false, scope.accessLevel),
      scopeLabel: buildScopeLabel(hasScope, t),
      hasActiveDeliveries: hasActiveDeliveries === true,
      checkingDeliveries: DELIVERY_AGENT_ENABLED && hasActiveDeliveries === null,
    };
  }, [isOwner, scope, hasActiveDeliveries, t]);

  const publish = useContext(SidebarBusinessAccessContext)?.publish;
  useLayoutEffect(() => {
    if (!unlocked || !publish) return;
    publish({ businessId: id, userId: user.id, access: value });
    return () => publish(null);
  }, [id, publish, unlocked, user.id, value]);

  useEffect(() => {
    if (status !== "denied") return;
    // Keeps the user's own name in headers — blanking it left them nameless after a revoke (ROLE-6).
    setContext({ type: "customer", id: null, name: user.name });
    showToast("Your access to that business was revoked");
  }, [status, setContext, showToast, user.name]);

  if (status === "checking" || (status === "allowed" && pinGate === "loading")) {
    return (
      <div className="screen page-pad" style={{ paddingTop: "calc(20px + var(--safe-area-top))" }}>
        <Skeleton h={40} mb={16} />
        <Skeleton h={120} mb={12} />
        <Skeleton h={120} />
      </div>
    );
  }

  if (status === "retry") {
    return (
      <div className="screen page-pad center-v center-h col gap-12" style={{ paddingTop: "calc(20px + var(--safe-area-top))", minHeight: "60vh", textAlign: "center" }}>
        <div className="semi">Couldn't verify your access</div>
        <div className="small muted">Check your connection and try again — nothing about your access has changed.</div>
        <button className="btn btn-primary" onClick={() => setAttempt((a) => a + 1)}>Retry</button>
      </div>
    );
  }

  if (status === "denied") {
    return <Navigate to="/home" replace />;
  }

  if (status === "allowed" && pinGate === "pin") {
    if (recovering && isOwner) {
      return (
        <PasswordRecoverySheet
          kind="business"
          onClose={() => setRecovering(false)}
          onReset={() => {
            entityPasswordService.markSessionUnlocked(id);
            setRecovering(false);
            setPinUnlocked(true);
          }}
        />
      );
    }
    return (
      <PinEntrySheet
        mode="verify"
        kind="business"
        entityId={id}
        onClose={() => {
          nav("/home", { replace: true });
        }}
        onVerified={() => {
          entityPasswordService.markSessionUnlocked(id);
          setPinUnlocked(true);
        }}
        showForgotPassword={isOwner && businessRecoveryIsSet}
        onForgotPassword={() => setRecovering(true)}
      />
    );
  }

  return (
    <BusinessAccessContext.Provider value={value}>
      <Outlet />
    </BusinessAccessContext.Provider>
  );
}
