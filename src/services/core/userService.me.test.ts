import { describe, expect, it, vi, beforeEach } from "vitest";
import { SessionDeadError } from "@/lib/sessionValidity";

const { mockGetUser, mockRpc, mockFrom, mockOnboardingSave } = vi.hoisted(() => ({
  mockGetUser: vi.fn(),
  mockRpc: vi.fn(),
  mockFrom: vi.fn(),
  mockOnboardingSave: vi.fn(),
}));

vi.mock("@/lib/supabaseClient", () => ({
  getSupabase: () => ({
    auth: { getUser: mockGetUser },
    rpc: mockRpc,
    from: mockFrom,
  }),
  currentUserId: vi.fn(),
  clearSupabaseSession: vi.fn(),
}));

vi.mock("./onboardingService", () => ({
  onboardingService: { save: mockOnboardingSave },
}));

vi.mock("@/lib/caseMap", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/caseMap")>();
  return actual;
});

import { userService } from "./userService";

describe("userService.me (T-SESSION deleted account guard)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const chain = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: async () => ({ data: null, error: null }),
    };
    mockFrom.mockImplementation(() => chain);
  });

  it("throws SessionDeadError when auth.getUser reports a deleted auth account", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: { name: "AuthApiError", status: 403, message: "User from sub claim in JWT does not exist" },
    });

    await expect(userService.me()).rejects.toBeInstanceOf(SessionDeadError);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("throws SessionDeadError when customer_onboarding raises PROFILE_NOT_FOUND without synthesizing a ghost profile", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u-deleted" } }, error: null });
    mockOnboardingSave.mockRejectedValue({ code: "P0001", message: "PROFILE_NOT_FOUND" });
    mockRpc.mockReturnValue({ maybeSingle: async () => ({ data: null, error: null }) });

    await expect(userService.me()).rejects.toMatchObject({ message: "PROFILE_NOT_FOUND" });
  });

  it("never creates an in-memory New user ghost profile if get_own_profile remains empty", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u-missing" } }, error: null });
    mockOnboardingSave.mockResolvedValue({ onboardingStep: 0, ageConfirmedAt: null });
    mockRpc.mockReturnValue({ maybeSingle: async () => ({ data: null, error: null }) });

    await expect(userService.me()).rejects.toBeInstanceOf(SessionDeadError);
    expect(mockRpc).toHaveBeenCalledTimes(2);
  });

  it("preserves transient offline fetch failures without flagging the session dead", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: { name: "AuthRetryableFetchError", status: 0, message: "Failed to fetch" },
    });

    await expect(userService.me()).rejects.toMatchObject({ name: "AuthRetryableFetchError" });
  });
});
