import { GoTrueClient } from "@supabase/auth-js";
import { describe, expect, it, vi } from "vitest";
import { clearSupabaseSession } from "./supabaseClient";

describe("clearSupabaseSession", () => {
  it("removes stored auth and emits SIGNED_OUT with the network offline", async () => {
    const storageKey = "test-offline-auth";
    const fetch = vi.fn(async () => { throw new Error("offline"); });
    const storage = new Map([
      [storageKey, JSON.stringify({
        access_token: "access",
        refresh_token: "refresh",
        expires_at: Math.floor(Date.now() / 1000) + 600,
        user: { id: "account-a" },
      })],
      [storageKey + "-code-verifier", "incomplete-sign-in"],
    ]);
    const auth = new GoTrueClient({
      url: "https://auth.example.invalid",
      fetch,
      storageKey,
      storage: {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => { storage.set(key, value); },
        removeItem: (key) => { storage.delete(key); },
      },
      autoRefreshToken: false,
      detectSessionInUrl: false,
    });
    const event = vi.fn();
    const { data } = auth.onAuthStateChange(event);
    expect((await auth.getSession()).data.session?.user.id).toBe("account-a");
    try {
      await clearSupabaseSession({ auth } as Parameters<typeof clearSupabaseSession>[0]);
      expect((await auth.getSession()).data.session).toBeNull();
      expect(storage.size).toBe(0);
      expect(event).toHaveBeenCalledWith("SIGNED_OUT", null);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      data.subscription.unsubscribe();
    }
  });
});
