import { syncStore } from "@/core/adapters/storage";
// Token storage with syncStore persistence. The real backend issues these;
// in mock mode we mint fake tokens so the guard + refresh flow still exercises.

const ACCESS_KEY = "naya_access";
const REFRESH_KEY = "naya_refresh";

function sessionId(access: string | null): string | undefined {
  if (!access) return;
  try {
    const payload = access.split(".")[1]?.replace(/-/g, "+").replace(/_/g, "/");
    const claims = payload ? JSON.parse(atob(payload)) as { session_id?: unknown } : null;
    if (typeof claims?.session_id === "string") return claims.session_id;
  } catch {
    // Mock or legacy tokens are compared by their complete value.
  }
}

/** Compare local credential lifetime across refreshes, including same-user sign-ins. */
export function isSameAuthSession(previous: string | null, current: string | null): boolean {
  if (previous === current) return true;
  const previousId = sessionId(previous);
  return previousId !== undefined && previousId === sessionId(current);
}

export const tokenStore = {
  get access() {
    return syncStore.getItem(ACCESS_KEY);
  },
  get refresh() {
    return syncStore.getItem(REFRESH_KEY);
  },
  set(access: string, refresh: string) {
    syncStore.setItem(ACCESS_KEY, access);
    syncStore.setItem(REFRESH_KEY, refresh);
  },
  clear() {
    syncStore.removeItem(ACCESS_KEY);
    syncStore.removeItem(REFRESH_KEY);
  },
  get isAuthed() {
    return !!syncStore.getItem(ACCESS_KEY);
  },
};

export function mintMockTokens() {
  tokenStore.set("mock_access_" + Date.now(), "mock_refresh_" + Date.now());
}
