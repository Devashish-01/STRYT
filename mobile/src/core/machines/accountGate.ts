import type { CurrentUser } from "../types/user";
import { LEGAL_VERSION } from "../lib/legal";

/**
 * Signed-in account gate finite state machine (mirrored from `src/lib/machines/accountGate.ts`):
 *   DELETION_PENDING -> TERMS -> ONBOARD -> READY
 */
export type AccountGate = "DELETION_PENDING" | "TERMS" | "ONBOARD" | "READY";

export function accountGate(
  user: Pick<CurrentUser, "deletionScheduledAt" | "termsAcceptedVersion" | "onboardingCompletedAt">,
  legalVersion: string = LEGAL_VERSION,
): AccountGate {
  if (user.deletionScheduledAt) return "DELETION_PENDING";
  if (user.termsAcceptedVersion !== legalVersion) return "TERMS";
  if (user.onboardingCompletedAt === null) return "ONBOARD";
  return "READY";
}

export function isAuthCallbackDeepLink(url: string | null | undefined): boolean {
  if (!url) return false;
  return url.includes("access_token=") || url.includes("error=") || url.includes("code=");
}
