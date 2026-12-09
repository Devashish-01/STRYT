import { useEffect, useState } from "react";
import { Navigate, Outlet, useParams, useNavigate } from "react-router-dom";
import { useApp } from "@/store";
import { Skeleton } from "@/components/states";
import PinEntrySheet from "@/components/PinEntrySheet";
import { PasswordRecoverySheet } from "@/components/entity-password";
import { entityPasswordService } from "@/services/core/entityPasswordService";
import { resolveConsolePinGate } from "@/lib/pinGateState";
import { useAdoptConsoleContext } from "@/hooks/useAdoptConsoleContext";
import MarketplaceConsoleScope from "@/components/MarketplaceConsoleScope";

/**
 * Wraps every /provider/:id/manage* route — the provider-side counterpart to
 * BusinessAccessGuard. Providers have no delegation system (only businesses
 * have business_access_sessions), so this is just an ownedProviderId check,
 * bounded-waited against ownedEntitiesLoaded so a reopening owner isn't
 * bounced out before that array has hydrated. No RPC, so there's no
 * transient-network-error case to distinguish — a mismatch here really does
 * mean "not yours".
 */
export default function ProviderAccessGuard() {
  return <MarketplaceConsoleScope kind="provider"><ProviderPermissions /></MarketplaceConsoleScope>;
}

function ProviderPermissions() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const { user, ownedProviderId, ownedEntitiesLoaded, entityPasswordStatusLoaded, setContext, showToast, providerPasswordIsSet, providerRecoveryIsSet } = useApp();
  const isOwner = ownedProviderId === id;

  const [pinUnlocked, setPinUnlocked] = useState(() => entityPasswordService.isSessionUnlocked(id));
  const [recovering, setRecovering] = useState(false);
  const [waitedEnough, setWaitedEnough] = useState(false);
  const denied = !isOwner && (ownedEntitiesLoaded || waitedEnough);
  const pinGate = resolveConsolePinGate({
    passwordRequired: providerPasswordIsSet,
    passwordStatusLoaded: entityPasswordStatusLoaded,
    waitedEnough,
    pinUnlocked,
  });
  useAdoptConsoleContext("provider", id, isOwner && pinGate === "unlocked");
  useEffect(() => {
    if (ownedEntitiesLoaded && entityPasswordStatusLoaded) return;
    const timer = window.setTimeout(() => setWaitedEnough(true), 2500);
    return () => window.clearTimeout(timer);
  }, [ownedEntitiesLoaded, entityPasswordStatusLoaded]);
  useEffect(() => {
    if (!denied) return;
    setContext({ type: "customer", id: null, name: user.name });
    showToast("You don't have access to that provider profile");
  }, [denied, setContext, showToast, user.name]);

  if (isOwner) {
    if (pinGate === "loading") {
      return (
        <div className="screen page-pad" style={{ paddingTop: "calc(20px + var(--safe-area-top))" }}>
          <Skeleton h={40} mb={16} />
          <Skeleton h={120} mb={12} />
          <Skeleton h={120} />
        </div>
      );
    }
    if (pinGate === "pin") {
      if (recovering) {
        return (
          <PasswordRecoverySheet
            kind="provider"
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
          kind="provider"
          entityId={id}
          onClose={() => {
            nav("/home", { replace: true });
          }}
          onVerified={() => {
            entityPasswordService.markSessionUnlocked(id);
            setPinUnlocked(true);
          }}
          showForgotPassword={providerRecoveryIsSet}
          onForgotPassword={() => setRecovering(true)}
        />
      );
    }
    return <Outlet />;
  }

  if (!denied) {
    return (
      <div className="screen page-pad" style={{ paddingTop: "calc(20px + var(--safe-area-top))" }}>
        <Skeleton h={40} mb={16} />
        <Skeleton h={120} mb={12} />
        <Skeleton h={120} />
      </div>
    );
  }

  return <Navigate to="/home" replace />;
}

