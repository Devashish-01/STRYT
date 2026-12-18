import { describe, expect, it, vi } from "vitest";
import { checkNativeVersionGate, PLAY_STORE_URL, versionAtLeast } from "./versionGate";

describe("versionAtLeast", () => {
  it("compares semantic native version triplets numerically", () => {
    expect(versionAtLeast("1.0.119", "1.0.119")).toBe(true);
    expect(versionAtLeast("1.0.120", "1.0.119")).toBe(true);
    expect(versionAtLeast("1.1.0", "1.0.119")).toBe(true);
    expect(versionAtLeast("2.0.0", "1.99.999")).toBe(true);
    expect(versionAtLeast("1.0.118", "1.0.119")).toBe(false);
    expect(versionAtLeast("1.0.99", "1.0.119")).toBe(false);
    expect(versionAtLeast("", "1.0.119")).toBe(false);
    expect(versionAtLeast("1.0.118", "")).toBe(true);
  });
});

describe("checkNativeVersionGate (T-GATE / DEC-11)", () => {
  it("does not block web clients even when called directly", async () => {
    const fetchFn = vi.fn();
    const res = await checkNativeVersionGate({
      isNative: false,
      supabaseUrl: "https://example.supabase.co",
      publishableKey: "anon",
      fetchFn: fetchFn as unknown as typeof fetch,
    });
    expect(res.updateRequired).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("blocks native versions below MIN_NATIVE_VERSION and exposes Google Play URL", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({
      minNativeVersion: "1.0.119",
      currentNativeVersion: "1.0.118",
      updateRequired: true,
      storeUrl: PLAY_STORE_URL,
    }), { status: 200 }));

    const res = await checkNativeVersionGate({
      isNative: true,
      getAppInfo: async () => ({ version: "1.0.118" }),
      supabaseUrl: "https://example.supabase.co",
      publishableKey: "anon",
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(res.updateRequired).toBe(true);
    expect(res.minNativeVersion).toBe("1.0.119");
    expect(res.storeUrl).toBe(PLAY_STORE_URL);
  });

  it.each([
    [PLAY_STORE_URL, false],
    ["https://apps.apple.com.fake.test/app/id123", false],
    ["https://apps.apple.com/in/app/stryt/id123456789", true],
    ["https://apps.apple.com/app/id123456789", true],
    [null, false],
  ] as const)("only gates iOS with an actionable Apple listing (%s)", async (storeUrl, required) => {
    const result = await checkNativeVersionGate({
      isNative: true,
      platform: "ios",
      getAppInfo: async () => ({ version: "1.0.118" }),
      supabaseUrl: "https://example.supabase.co",
      publishableKey: "anon",
      fetchFn: async (_, init) => {
        expect(JSON.parse(String(init?.body))).toMatchObject({ action: "gate", platform: "ios" });
        return new Response(JSON.stringify({ storeUrl, updateRequired: true, minNativeVersion: "1.0.119" }));
      },
    });
    expect(result.updateRequired).toBe(required);
    expect(result.storeUrl).toBe(required ? storeUrl : "");
  });

  it("allows native versions at or above MIN_NATIVE_VERSION", async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({
      minNativeVersion: "1.0.119",
      currentNativeVersion: "1.0.119",
      updateRequired: false,
      storeUrl: PLAY_STORE_URL,
    }), { status: 200 }));

    const res = await checkNativeVersionGate({
      isNative: true,
      getAppInfo: async () => ({ version: "1.0.119" }),
      supabaseUrl: "https://example.supabase.co",
      publishableKey: "anon",
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(res.updateRequired).toBe(false);
  });

  it("fails open cleanly when offline or the network request throws", async () => {
    const fetchFn = vi.fn(async () => { throw new Error("Failed to fetch"); });

    const res = await checkNativeVersionGate({
      isNative: true,
      getAppInfo: async () => ({ version: "1.0.118" }),
      supabaseUrl: "https://example.supabase.co",
      publishableKey: "anon",
      fetchFn: fetchFn as unknown as typeof fetch,
    });

    expect(res.updateRequired).toBe(false);
  });
});
