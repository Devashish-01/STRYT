export type PinGateResolution = "loading" | "pin" | "unlocked";

/**
 * Resolves whether an already-authorized business/provider console route may
 * mount `<Outlet />`, must prompt with `<PinEntrySheet />`, or must wait in a
 * loading skeleton while entity-password flags are still hydrating after
 * cold load / sign-in (preventing a split-second flash before `<PinEntrySheet />`).
 */
export function resolveConsolePinGate({
  passwordRequired,
  passwordStatusLoaded,
  waitedEnough,
  pinUnlocked,
}: {
  passwordRequired: boolean;
  passwordStatusLoaded: boolean;
  waitedEnough: boolean;
  pinUnlocked: boolean;
}): PinGateResolution {
  if (pinUnlocked) return "unlocked";
  if (!passwordStatusLoaded && !waitedEnough) return "loading";
  return passwordRequired ? "pin" : "unlocked";
}
