import { afterEach, describe, expect, it, vi } from "vitest";
import { registerPush, setPushAccount } from "./pushNotifications";

const native = vi.hoisted(() => ({
  listeners: new Map<string, (payload: unknown) => unknown>(),
  register: vi.fn(async () => {}),
  then: vi.fn((_resolve: unknown, reject: (error: Error) => void) => reject(new Error("Native then method is unavailable"))),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
}));
vi.mock("@capacitor/push-notifications", () => ({
  PushNotifications: {
    checkPermissions: async () => ({ receive: "granted" }),
    removeAllListeners: async () => { native.listeners.clear(); },
    addListener: async (event: string, callback: (payload: unknown) => unknown) => {
      await Promise.resolve();
      native.listeners.set(event, callback);
      return { remove: async () => { native.listeners.delete(event); } };
    },
    register: native.register,
    then: native.then,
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
  it("waits for bridge listeners without treating the Capacitor proxy as a Promise", async () => {
    setPushAccount("account-a");
    native.register.mockImplementationOnce(async () => {
      expect(native.listeners.has("registration")).toBe(true);
      expect(native.listeners.has("pushNotificationActionPerformed")).toBe(true);
    });
    await registerPush("account-a");
    expect(native.then).not.toHaveBeenCalled();
    expect(native.register).toHaveBeenCalledOnce();
  });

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
