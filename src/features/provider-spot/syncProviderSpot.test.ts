import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  status: vi.fn(),
  update: vi.fn(),
  permission: vi.fn(),
  position: vi.fn(),
}));
vi.mock("@/services/engagement/liveSpotService", () => ({ liveSpotService: { status: mocks.status, update: mocks.update } }));
vi.mock("@/lib/mapLocate", () => ({ getLocationPrecisionState: mocks.permission }));
vi.mock("@/lib/nativeGeolocation", () => ({ nativeGeolocation: { getCurrentPosition: mocks.position } }));

import { resetSpotSyncForTests, syncProviderSpot } from "./syncProviderSpot";

beforeEach(() => {
  vi.resetAllMocks();
  resetSpotSyncForTests();
  mocks.status.mockResolvedValue({ available: true, enabled: true, inHomeZone: false });
  mocks.permission.mockResolvedValue("precise");
  mocks.position.mockImplementation((ok: (p: unknown) => void) => ok({ coords: { latitude: 22.7, longitude: 75.8, accuracy: 20 } }));
  mocks.update.mockResolvedValue(true);
});

describe("syncProviderSpot", () => {
  it("sends the spot of a provider who switched it on", async () => {
    expect(await syncProviderSpot("p1")).toBe(true);
    expect(mocks.update).toHaveBeenCalledWith("p1", { lat: 22.7, lng: 75.8, accuracy: 20 });
  });

  it("discards a fix returned after the app goes into the background", async () => {
    try {
      vi.stubGlobal("document", { visibilityState: "visible" });
      mocks.position.mockImplementationOnce((ok: (p: unknown) => void) => {
        vi.stubGlobal("document", { visibilityState: "hidden" });
        ok({ coords: { latitude: 22.7, longitude: 75.8, accuracy: 20 } });
      });
      expect(await syncProviderSpot("p1")).toBe(false);
      expect(mocks.update).not.toHaveBeenCalled();
      vi.stubGlobal("document", { visibilityState: "visible" });
      expect(await syncProviderSpot("p1")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("reads no location when it is off, unavailable or not on this server", async () => {
    for (const status of [{ available: true, enabled: false }, { available: false, enabled: true }, null]) {
      resetSpotSyncForTests();
      mocks.status.mockResolvedValueOnce(status);
      expect(await syncProviderSpot("p1")).toBe(false);
    }
    expect(mocks.position).not.toHaveBeenCalled();
  });

  it("never prompts for permission on its own", async () => {
    mocks.permission.mockResolvedValue("prompt");
    expect(await syncProviderSpot("p1")).toBe(false);
    expect(mocks.position).not.toHaveBeenCalled();
    resetSpotSyncForTests();
    expect(await syncProviderSpot("p1", { allowPrompt: true })).toBe(true);
  });

  it("is limited to once in ten minutes unless forced", async () => {
    await syncProviderSpot("p1");
    expect(await syncProviderSpot("p1")).toBe(false);
    expect(await syncProviderSpot("p1", { force: true })).toBe(true);
    expect(mocks.update).toHaveBeenCalledTimes(2);
  });
});
