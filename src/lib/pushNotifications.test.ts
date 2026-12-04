import { afterEach, describe, expect, it, vi } from "vitest";
import { registerPush, setPushAccount } from "./pushNotifications";

const native = vi.hoisted(() => ({
  listeners: new Map<string, (payload: unknown) => unknown>(),
  register: vi.fn(async () => {}),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
}));
vi.mock("@capacitor/push-notifications", () => ({
  PushNotifications: {
    checkPermissions: async () => ({ receive: "granted" }),
    removeAllListeners: async () => { native.listeners.clear(); },
    addListener: (event: string, callback: (payload: unknown) => unknown) => native.listeners.set(event, callback),
    register: native.register,
  },
}));
vi.mock("@/lib/analytics", () => ({ EVENTS: {}, track: vi.fn() }));
vi.mock("@/lib/batteryOptimization", () => ({ isIgnoringBatteryOptimizations: vi.fn() }));
vi.mock("@/lib/supabaseClient", () => ({ getSupabase: vi.fn() }));

afterEach(() => {
  setPushAccount(undefined);
  native.listeners.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("native push identity", () => {
  it("stops the prior account's callbacks immediately when another account signs in", async () => {
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", { dispatchEvent });
    setPushAccount("account-a");
    await registerPush("account-a");
    const receive = native.listeners.get("pushNotificationReceived");
    const open = native.listeners.get("pushNotificationActionPerformed");
    expect(receive).toBeDefined();
    expect(open).toBeDefined();

    const notification = { title: "New message", data: { url: "/chat/1" } };
    receive?.(notification);
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    dispatchEvent.mockClear();

    setPushAccount("account-b");
    receive?.(notification);
    open?.({ notification });
    await registerPush("account-a");
    expect(dispatchEvent).not.toHaveBeenCalled();
    expect(native.register).toHaveBeenCalledTimes(1);
  });
});
