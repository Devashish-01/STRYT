import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { signInAdmin } from "../src/lib/adminAuth";

// CI runs the unit tests without any .env, so the client config must not come from the machine.
vi.mock("@/config", () => ({
  config: { supabaseUrl: "https://unit-test.supabase.co", supabaseAnonKey: "unit-test-anon-key" },
}));

describe("SEC-21 signInAdmin", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("exchanges admin ID and password via admin-login Edge Function without exposing email", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          session: { access_token: "at-123", refresh_token: "rt-456" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = await signInAdmin(" Admin ", "secret");
    expect(res).toEqual({ ok: true, accessToken: "at-123", refreshToken: "rt-456" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/functions\/v1\/admin-login$/);
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ loginId: "admin", password: "secret" });
  });

  it("returns generic failure message without leaking details on invalid login or network error", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: false, message: "Invalid admin ID or password." }), { status: 401 }),
    ) as unknown as typeof fetch;
    expect(await signInAdmin("bad", "pw")).toEqual({ ok: false, message: "Invalid admin ID or password." });

    globalThis.fetch = vi.fn().mockRejectedValue(new Error("network")) as unknown as typeof fetch;
    expect(await signInAdmin("bad", "pw")).toEqual({ ok: false, message: "Invalid admin ID or password." });
  });
});
