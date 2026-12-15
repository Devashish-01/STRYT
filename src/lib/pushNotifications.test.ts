import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getPushDeliveryStatus,
  openNativeNotificationSettings,
  registerPush,
  setPushAccount,
} from "./pushNotifications";

const native = vi.hoisted(() => ({
  listeners: new Map<string, (payload: unknown) => unknown>(),
  register: vi.fn(async () => {}),
  then: vi.fn((_resolve: unknown, reject: (error: Error) => void) => reject(new Error("Native then method is unavailable"))),
  permission: "granted" as "granted" | "denied" | "prompt" | "prompt-with-rationale",
  channelStatus: {
    appNotificationsEnabled: true,
    channelExists: true,
    channelImportance: 4,
    channelBlocked: false,
    channelSilent: false,
  },
  openSettings: vi.fn(async () => {}),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => true,
    getPlatform: () => "android",
    registerPlugin: () => ({}),
  },
  registerPlugin: () => ({
    getDeliveryStatus: async () => native.channelStatus,
    openNotificationSettings: native.openSettings,
  }),
}));
vi.mock("@capacitor/push-notifications", () => ({
  PushNotifications: {
    checkPermissions: async () => ({ receive: native.permission }),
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

  it("reports muted or blocked Android channel states cleanly and opens settings on demand", async () => {
    native.permission = "granted";
    native.channelStatus = {
      appNotificationsEnabled: true,
      channelExists: true,
      channelImportance: 2,
      channelBlocked: false,
      channelSilent: true,
    };
    const muted = await getPushDeliveryStatus();
    expect(muted.permission).toBe("granted");
    expect(muted.channelSilent).toBe(true);
    expect(muted.canOpenNativeSettings).toBe(true);

    native.channelStatus = {
      appNotificationsEnabled: false,
      channelExists: true,
      channelImportance: 0,
      channelBlocked: true,
      channelSilent: false,
    };
    const blocked = await getPushDeliveryStatus();
    expect(blocked.permission).toBe("denied");
    expect(blocked.channelBlocked).toBe(true);

    await openNativeNotificationSettings();
    expect(native.openSettings).toHaveBeenCalledOnce();

    native.permission = "granted";
    native.channelStatus = {
      appNotificationsEnabled: true,
      channelExists: true,
      channelImportance: 4,
      channelBlocked: false,
      channelSilent: false,
    };
  });
});
