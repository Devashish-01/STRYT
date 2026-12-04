import { afterEach, describe, expect, it, vi } from "vitest";
import { finishProviderSignOut } from "./providerSignOut";
import { isSameAuthSession } from "./auth";

afterEach(() => vi.useRealTimers());

describe("provider sign-out", () => {
  it("releases the next sign-in and cancels stale cleanup waiting for SDK hydration", async () => {
    vi.useFakeTimers();
    let completeHydration = () => {};
    const hydrated = new Promise<void>((resolve) => { completeHydration = resolve; });
    const signOut = vi.fn();
    const cleanup = finishProviderSignOut(async (signal) => {
      await hydrated;
      if (!signal.aborted) signOut();
    }, 25);

    await vi.advanceTimersByTimeAsync(25);
    await cleanup;
    expect(signOut).not.toHaveBeenCalled();
    completeHydration();
    await hydrated;
    expect(signOut).not.toHaveBeenCalled();
  });

  it("completes immediately when the provider clears the session", async () => {
    vi.useFakeTimers();
    const signOut = vi.fn().mockResolvedValue(undefined);
    await finishProviderSignOut(signOut, 25);
    expect(signOut).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});

it("recognizes a refresh as the same session but preserves a new login by the same user", () => {
  const token = (sessionId: string, nonce: string) => {
    const payload = btoa(JSON.stringify({ session_id: sessionId, sub: "same-account", nonce }));
    return `header.${payload}.signature`;
  };
  const old = token("old-session", "initial");
  expect(isSameAuthSession(old, token("old-session", "refreshed"))).toBe(true);
  expect(isSameAuthSession(old, token("new-session", "new-login"))).toBe(false);
});
