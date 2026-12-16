import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

type ListenerMap = Record<string, ((event: unknown) => void)[]>;

function loadSwPushRuntime(options: { clients: Array<{ url: string; focused?: boolean; visibilityState?: string; postMessage?: ReturnType<typeof vi.fn>; focus?: ReturnType<typeof vi.fn> }> }) {
  const swPath = path.resolve(process.cwd(), "src/sw.js");
  const swSource = fs.readFileSync(swPath, "utf8");
  const pushMarker = swSource.indexOf('self.addEventListener("push"');
  if (pushMarker === -1) {
    throw new Error("Could not locate push listener in src/sw.js");
  }
  const runtimeSnippet = swSource.slice(pushMarker);

  const listeners: ListenerMap = {};
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const openWindow = vi.fn().mockResolvedValue(null);
  const matchAll = vi.fn().mockResolvedValue(options.clients);

  const fakeSelf = {
    location: { origin: "https://stryt.in" },
    addEventListener(event: string, fn: (e: unknown) => void) {
      listeners[event] = listeners[event] ?? [];
      listeners[event].push(fn);
    },
    clients: { matchAll, openWindow },
    registration: { showNotification },
    skipWaiting: vi.fn(),
  };

  // Evaluate lines 72+ of src/sw.js (pure push, notificationclick, message handlers)
  new Function("self", runtimeSnippet)(fakeSelf);

  return { listeners, showNotification, openWindow, matchAll };
}

async function dispatchSwEvent(handlerList: ((e: unknown) => void)[], eventData: Record<string, unknown>) {
  const promises: Promise<unknown>[] = [];
  const evt = {
    ...eventData,
    waitUntil: (p: Promise<unknown>) => promises.push(Promise.resolve(p)),
  };
  for (const fn of handlerList) fn(evt);
  await Promise.all(promises);
}

describe("src/sw.js push & notificationclick runtime (ISSUE-043)", () => {
  it("keeps distinct tags for two events close together while coalescing exact event replays", async () => {
    const { listeners, showNotification } = loadSwPushRuntime({ clients: [] });

    await dispatchSwEvent(listeners.push, {
      data: { json: () => ({ id: "notif-1", title: "Order #1", body: "Payment claim", type: "APPOINTMENT", url: "/business/b1/manage/payments", silent: false }) },
    });
    await dispatchSwEvent(listeners.push, {
      data: { json: () => ({ id: "notif-2", title: "Order #2", body: "Payment claim", type: "APPOINTMENT", url: "/business/b1/manage/payments", silent: false }) },
    });
    await dispatchSwEvent(listeners.push, {
      data: { json: () => ({ id: "notif-1", title: "Order #1", body: "Payment claim", type: "APPOINTMENT", url: "/business/b1/manage/payments", silent: false }) },
    });

    expect(showNotification).toHaveBeenCalledTimes(3);
    const [, firstOpts] = showNotification.mock.calls[0];
    const [, secondOpts] = showNotification.mock.calls[1];
    const [, thirdOpts] = showNotification.mock.calls[2];

    expect(firstOpts.tag).toBe("APPOINTMENT:notif-1");
    expect(secondOpts.tag).toBe("APPOINTMENT:notif-2");
    expect(firstOpts.tag).not.toBe(secondOpts.tag);
    expect(thirdOpts.tag).toBe("APPOINTMENT:notif-1");
    expect(firstOpts.silent).toBe(false);
    expect(firstOpts.vibrate).toEqual([200, 100, 200]);
  });

  it("sets silent:true and omits vibration when muted / quiet hours flag is true", async () => {
    const { listeners, showNotification } = loadSwPushRuntime({ clients: [] });

    await dispatchSwEvent(listeners.push, {
      data: { json: () => ({ id: "notif-quiet", title: "Quiet alert", body: "Open STRYT", type: "SYSTEM", url: "/notifications", silent: true }) },
    });

    expect(showNotification).toHaveBeenCalledTimes(1);
    const [, opts] = showNotification.mock.calls[0];
    expect(opts.silent).toBe(true);
    expect(opts.vibrate).toBeUndefined();
    expect(opts.renotify).toBe(false);
  });

  it("suppresses redundant OS notification popup and forwards PUSH_RECEIVED when a tab is actively focused & visible", async () => {
    const postMessage = vi.fn();
    const { listeners, showNotification } = loadSwPushRuntime({
      clients: [{ url: "https://stryt.in/appointments", focused: true, visibilityState: "visible", postMessage }],
    });

    await dispatchSwEvent(listeners.push, {
      data: { json: () => ({ id: "notif-fg", title: "Confirmed", body: "Pool table booking", type: "APPOINTMENT", url: "/appointments", silent: false }) },
    });

    expect(showNotification).not.toHaveBeenCalled();
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "PUSH_RECEIVED",
        id: "notif-fg",
        url: "/appointments",
        silent: false,
      }),
    );
  });

  it("routes notification clicks by focusing existing client or opening deepLink window", async () => {
    const focus = vi.fn().mockResolvedValue(undefined);
    const postMessage = vi.fn();
    const existing = loadSwPushRuntime({
      clients: [{ url: "https://stryt.in/home", focused: false, visibilityState: "hidden", focus, postMessage }],
    });

    const close1 = vi.fn();
    await dispatchSwEvent(existing.listeners.notificationclick, {
      notification: { close: close1, data: { deepLink: "/business/b1/manage/payments", type: "APPOINTMENT" } },
    });
    expect(close1).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({
      type: "NAVIGATE",
      path: "/business/b1/manage/payments",
      notificationType: "APPOINTMENT",
    });
    expect(focus).toHaveBeenCalledTimes(1);

    const closedApp = loadSwPushRuntime({ clients: [] });
    const close2 = vi.fn();
    await dispatchSwEvent(closedApp.listeners.notificationclick, {
      notification: { close: close2, data: { deepLink: "/followers", type: "FOLLOW_REQUEST" } },
    });
    expect(close2).toHaveBeenCalledTimes(1);
    expect(closedApp.openWindow).toHaveBeenCalledWith("/followers");
  });

  it("rejects cross-origin or non-http notification deepLinks by falling back to '/' (SEC-37)", async () => {
    for (const evil of [
      "https://evil.example/phish",
      "//evil.example/protocol-relative",
      "javascript:alert(1)",
      "data:text/html,hi",
    ]) {
      const sw = loadSwPushRuntime({ clients: [] });
      const close = vi.fn();
      await dispatchSwEvent(sw.listeners.notificationclick, {
        notification: { close, data: { deepLink: evil, type: "SYSTEM" } },
      });
      expect(sw.openWindow).toHaveBeenCalledWith("/");
    }
  });
});
