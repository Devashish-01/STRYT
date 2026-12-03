import { getSupabase } from "@/lib/supabaseClient";
import { Capacitor } from "@capacitor/core";
import { isIgnoringBatteryOptimizations } from "@/lib/batteryOptimization";
import { track, EVENTS } from "@/lib/analytics";

async function loadNativePush() {
  const { PushNotifications } = await import("@capacitor/push-notifications");
  return PushNotifications;
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

// Native Android push requires android/app/google-services.json (gitignored;
// read at Gradle build time) and a native rebuild after toggling this flag.
// store.tsx calls registerPush right after sign-in — without Firebase init,
// PushNotifications.register() can crash the process on the native side.
const FCM_READY = true;
let currentNativeToken: string | null = null;

export async function registerPush(userId: string, options: { requestPermission?: boolean } = {}): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    // This transport sends Android FCM tokens. iOS needs an APNs integration.
    if (Capacitor.getPlatform() !== "android") return;
    if (!FCM_READY) return; // see FCM_READY comment above — prevents a native crash
    try {
      const PushNotifications = await loadNativePush();
      let permStatus = await PushNotifications.checkPermissions();
      if (permStatus.receive !== "granted" && options.requestPermission === false) return;
      if (permStatus.receive === "prompt" || permStatus.receive === "prompt-with-rationale") {
        permStatus = await PushNotifications.requestPermissions();
      }
      if (permStatus.receive !== "granted") return;

      // Order matters: clear stale listeners, attach the new ones, and only
      // THEN register. register() is what triggers the "registration" event
      // that carries the FCM token — previously register() ran first and
      // removeAllListeners() ran after it, so a fast callback could fire
      // before (or be wiped by) the listener meant to persist the token.
      await PushNotifications.removeAllListeners();

      PushNotifications.addListener("registration", async (token) => {
        const sb = getSupabase();
        const { data } = await sb.auth.getSession();
        if (data.session?.user.id !== userId) return;
        const { error } = await sb.rpc("bind_native_push_token", {
          p_token: token.value,
          p_platform: "android",
        });
        if (error) {
          console.warn("Native push binding failed:", error.code);
          return;
        }
        currentNativeToken = token.value;

        // NOTE: the battery-optimization prompt used to fire here, for every
        // Android user, justified as "keeps notifications reliable". It has
        // been moved to the delivery duty toggle
        // (promptBatteryExemptionForDuty in lib/batteryOptimization.ts).
        //
        // Play restricts REQUEST_IGNORE_BATTERY_OPTIMIZATIONS to a narrow
        // allowlist that does NOT include notification delivery, so asking
        // every customer here was the app's largest review risk — and it
        // wasn't buying customers much either: a high-priority FCM message
        // already wakes the device from Doze. Riders are the ones who really
        // need it, because a killed foreground service freezes their live
        // position mid-run.
      });

      PushNotifications.addListener("registrationError", (error) => {
        console.warn("FCM registration error:", error);
      });

      PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
        // Tapping one notification only dismisses that one; anything else this
        // app queued stays in the tray. The user is now looking at the app, so
        // clear the rest rather than leave a stale pile behind them.
        void PushNotifications.removeAllDeliveredNotifications().catch(() => { /* best-effort */ });
        const data = action.notification.data;
        // send-push puts the notifications.type key in data.type; never the title or body.
        track(EVENTS.NOTIFICATION_OPENED, { notification_type: String(data?.type ?? "unknown"), is_push: true });
        if (data && data.url) {
          // SPA navigation via App.tsx listener — window.location.href here
          // forced a full reload (splash, lost state) on every notification tap.
          window.dispatchEvent(new CustomEvent("push-nav", { detail: data.url }));
        }
      });

      PushNotifications.addListener("pushNotificationReceived", (notification) => {
        // DEV only: the payload carries the notification title/body and deep
        // link, which can name a customer or a booking. Not something to write
        // to a production device log.
        if (import.meta.env.DEV) console.log("FCM notification received:", notification);
        const data = notification.data ?? {};
        const payload = {
          id: typeof data.id === "string" ? data.id : undefined,
          title: notification.title ?? "",
          body: notification.body ?? "",
          url: typeof data.url === "string" ? data.url : typeof data.deepLink === "string" ? data.deepLink : "/notifications",
          type: String(data.type ?? "SYSTEM"),
          entity_type: typeof data.entity_type === "string" ? data.entity_type : undefined,
          entity_id: typeof data.entity_id === "string" ? data.entity_id : undefined,
        };
        // Android FCM hides OS banners while the app is foregrounded, so surface it to the in-app realtime bus.
        window.dispatchEvent(new CustomEvent("push-received", { detail: payload }));
      });

      // Attach listeners BEFORE register() — see the ordering comment above.
      await PushNotifications.register();
    } catch (e) {
      console.warn("Native push registration failed:", e);
    }
    return;
  }

  // Browser Web Push path
  const vapidKey = (import.meta as any).env?.VITE_VAPID_PUBLIC_KEY as string | undefined;
  if (!vapidKey || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
  // vite.config.ts's VitePWA devOptions.enabled is deliberately false (SW
  // caching fought hot-reload during development), so /sw.js isn't a real
  // servable file under `vite dev` — it 404s through to index.html, and
  // registering it always fails with a MIME-type SecurityError. That's
  // expected noise, not a bug; skip the attempt entirely in dev instead of
  // logging a scary error for something that only ever works in a built app.
  if (import.meta.env.DEV) return;

  if (!("Notification" in window)) return;
  if (options.requestPermission === false && Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;

    const existing = await reg.pushManager.getSubscription();
    const permission = existing || Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
    if (permission !== "granted") return;

    const sub = existing ?? await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey).buffer as ArrayBuffer,
    });

    const json = sub.toJSON();
    const sb = getSupabase();
    await sb.from("push_subscriptions").upsert({
      user_id: userId,
      endpoint: sub.endpoint,
      p256dh: (json.keys as Record<string, string>)?.p256dh ?? "",
      auth: (json.keys as Record<string, string>)?.auth ?? "",
    }, { onConflict: "user_id,endpoint" });
  } catch (e) {
    console.warn("Push registration failed:", e);
  }
}

/**
 * Clear this app's delivered OS notifications. Called when the app comes to
 * the foreground: once the user is in the app the tray copies are stale — the
 * in-app Notifications screen is the live source of truth. Nothing cleared the
 * tray before, so it accumulated indefinitely.
 */
export async function clearDeliveredNotifications(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const PushNotifications = await loadNativePush();
    await PushNotifications.removeAllDeliveredNotifications();
  } catch { /* best-effort — never block app resume */ }
}

export async function unregisterPush(userId: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const token = currentNativeToken;
    currentNativeToken = null;
    // Revoke the installation's native subscription even when the server-side deletion fails.
    const PushNotifications = await loadNativePush();
    const tasks = [
      PushNotifications.removeAllListeners(),
      PushNotifications.removeAllDeliveredNotifications(),
      PushNotifications.unregister(),
    ];
    if (token) {
      tasks.push((async () => {
        const { error } = await getSupabase().from("fcm_tokens").delete().eq("user_id", userId).eq("token", token);
        if (error) throw error;
      })());
    }
    const results = await Promise.allSettled(tasks);
    for (const result of results) {
      if (result.status === "rejected") console.warn("Native push cleanup failed:", result.reason);
    }
    return;
  }

  try {
    const sb = getSupabase();
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await sb.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", sub.endpoint);
        await sub.unsubscribe();
      }
    }
  } catch { /* ignore */ }
}

/** Read-only eligibility check; never opens an OS permission dialog. */
export async function canOfferPushPermission(): Promise<boolean> {
  try {
    if (Capacitor.isNativePlatform()) {
      if (!FCM_READY) return false;
      const PushNotifications = await loadNativePush();
      const { receive } = await PushNotifications.checkPermissions();
      return receive === "prompt" || receive === "prompt-with-rationale";
    }
    return !import.meta.env.DEV && !!import.meta.env.VITE_VAPID_PUBLIC_KEY &&
      "serviceWorker" in navigator && "PushManager" in window && "Notification" in window &&
      Notification.permission === "default";
  } catch { return false; }
}
