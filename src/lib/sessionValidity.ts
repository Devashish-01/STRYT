/**
 * Helpers for recognizing server-confirmed deleted/invalidated auth sessions (T-SESSION).
 *
 * When a user's auth/profile record is deleted on the server while their client still
 * holds an unexpired JWT in storage, GoTrue `getUser()`/`refreshSession()` returns a 401/403
 * (`user_not_found` / `"User from sub claim in JWT does not exist"`) or RPCs like
 * `customer_onboarding` raise `PROFILE_NOT_FOUND`. Transient network errors must NOT be
 * treated as dead sessions so offline users stay signed in.
 */

export class SessionDeadError extends Error {
  readonly code = "SESSION_INVALID";
  constructor(message = "Your session has ended. Please log in again.") {
    super(message);
    this.name = "SessionDeadError";
  }
}

const DEAD_AUTH_CODES = new Set([
  "SESSION_INVALID",
  "user_not_found",
  "session_not_found",
  "session_expired",
  "bad_jwt",
  "invalid_claim",
]);

const DEAD_MSG_RE = /user from sub claim.*does not exist|user not found|session.*not found|profile_not_found|unauthenticated|session_invalid|invalid jwt|invalid claim/i;
const NETWORK_MSG_RE = /failed to fetch|network|timeout|abort|load failed|fetcherror/i;

export function isAuthSessionDeadError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof SessionDeadError) return true;
  if (typeof err !== "object") return false;
  const e = err as { name?: unknown; code?: unknown; status?: unknown; message?: unknown };
  const name = typeof e.name === "string" ? e.name : "";
  const msg = typeof e.message === "string" ? e.message : "";
  const code = typeof e.code === "string" ? e.code : "";
  const status = typeof e.status === "number" ? e.status : undefined;

  if (name === "AuthRetryableFetchError" || status === 0 || (status !== undefined && status >= 500)) {
    return false;
  }
  if (NETWORK_MSG_RE.test(msg)) return false;

  if (DEAD_AUTH_CODES.has(code)) return true;
  if (DEAD_MSG_RE.test(msg)) return true;

  // GoTrue auth/v1/user or refresh rejection status codes (401/403 from AuthApiError)
  if ((name === "AuthApiError" || name === "ApiError") && (status === 401 || status === 403)) {
    return true;
  }

  return false;
}
