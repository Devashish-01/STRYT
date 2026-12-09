import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { syncStore } from "../adapters/storage";
import { getSupabase } from "../supabaseClient";

const NATIVE_TOKEN_KEY = "stryt_native_push_token";

export interface ForegroundPushPayload {
  id?: string;
  title: string;
  body: string;
  url: string;
  type: string;
  entity_type?: string;
  entity_id?: string;
}

let currentNativeToken: string | null = null;
let registrationGeneration = 0;
let pushAccountId: string | undefined;
let bindingWork: Promise<void> = Promise.resolve();
let subscriptionsAttached = false;

const navListeners = new Set<(url: string) => void>();
const receiveListeners = new Set<(payload: ForegroundPushPayload) => void>();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: false,
    shouldShowBanner: false,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

function queueBindingWork(work: () => Promise<void>): Promise<void> {
  const next = bindingWork.then(work);
  bindingWork = next.catch(() => undefined);
  return next;
}

export function onPushNavigate(cb: (url: string) => void): () => void {
  navListeners.add(cb);
  return () => navListeners.delete(cb);
}

export function onPushReceived(cb: (payload: ForegroundPushPayload) => void): () => void {
  receiveListeners.add(cb);
  return () => receiveListeners.delete(cb);
}

export const STRYT_DEFAULT_CHANNEL = "stryt_default";
export const STRYT_SILENT_CHANNEL = "stryt_silent";

export async function configureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync(STRYT_DEFAULT_CHANNEL, {
      name: "STRYT Updates",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: "#8b47f5",
      sound: "default",
    });
    await Notifications.setNotificationChannelAsync(STRYT_SILENT_CHANNEL, {
      name: "Quiet Activity & Status Updates",
      importance: Notifications.AndroidImportance.LOW,
      enableVibrate: false,
      lightColor: "#8b47f5",
    });
    await Notifications.setNotificationChannelAsync("default", {
      name: "STRYT Updates (Fallback)",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 120, 200],
      lightColor: "#8b47f5",
    });
  } catch {
    // Ignore on emulators or unsupported environments.
  }
}

export function extractUrlFromNotificationResponse(
  response: Notifications.NotificationResponse | null | undefined,
): string | null {
  if (!response) return null;
  const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
  const raw =
    typeof data.url === "string"
      ? data.url
      : typeof data.deepLink === "string"
        ? data.deepLink
        : "";
  return raw.trim() || null;
}

/** Handles push notification taps when the app was cold-killed cleanly via Expo's last-response API. */
export async function getInitialPushUrl(): Promise<string | null> {
  if (Platform.OS === "web") return null;
  try {
    const last = await Notifications.getLastNotificationResponseAsync();
    const url = extractUrlFromNotificationResponse(last);
    if (last) {
      void Notifications.dismissAllNotificationsAsync().catch(() => {});
    }
    return url;
  } catch {
    return null;
  }
}

export function setPushAccount(userId: string | undefined): void {
  if (pushAccountId === userId) return;
  pushAccountId = userId;
  registrationGeneration++;
}

function attachGlobalListeners(): void {
  if (subscriptionsAttached) return;
  subscriptionsAttached = true;

  Notifications.addNotificationReceivedListener((notification) => {
    const content = notification.request.content;
    const data = (content.data ?? {}) as Record<string, unknown>;
    const payload: ForegroundPushPayload = {
      id: typeof data.id === "string" ? data.id : undefined,
      title: content.title ?? "",
      body: content.body ?? "",
      url:
        typeof data.url === "string"
          ? data.url
          : typeof data.deepLink === "string"
            ? data.deepLink
            : "/notifications",
      type: String(data.type ?? "SYSTEM"),
      entity_type: typeof data.entity_type === "string" ? data.entity_type : undefined,
      entity_id: typeof data.entity_id === "string" ? data.entity_id : undefined,
    };
    receiveListeners.forEach((cb) => {
      try { cb(payload); } catch { /* ignore */ }
    });
  });

  Notifications.addNotificationResponseReceivedListener((response) => {
    void Notifications.dismissAllNotificationsAsync().catch(() => {});
    const url = extractUrlFromNotificationResponse(response);
    if (url) {
      navListeners.forEach((cb) => {
        try { cb(url); } catch { /* ignore */ }
      });
    }
  });
}

export async function registerPush(
  userId: string,
  options: { requestPermission?: boolean } = {},
): Promise<void> {
  if (pushAccountId !== userId) return;
  if (Platform.OS !== "android" || !Device.isDevice) return;

  const generation = ++registrationGeneration;
  await bindingWork;
  if (generation !== registrationGeneration) return;

  try {
    await configureAndroidNotificationChannels();
    attachGlobalListeners();

    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== "granted") {
      if (options.requestPermission === false) return;
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== "granted" || generation !== registrationGeneration) return;

    const pushToken = await Notifications.getDevicePushTokenAsync();
    const tokenValue = typeof pushToken.data === "string" ? pushToken.data : String(pushToken.data ?? "");
    if (!tokenValue || generation !== registrationGeneration) return;

    const sb = getSupabase();
    const { data } = await sb.auth.getSession();
    const session = data.session;
    if (generation !== registrationGeneration || session?.user.id !== userId) return;

    currentNativeToken = tokenValue;
    syncStore.setItem(NATIVE_TOKEN_KEY, tokenValue);

    await queueBindingWork(async () => {
      if (generation !== registrationGeneration) return;
      const { error } = await sb
        .rpc("bind_native_push_token", {
          p_token: tokenValue,
          p_platform: "android",
        })
        .setHeader("Authorization", `Bearer ${session.access_token}`);
      if (error) console.warn("Native push binding failed:", error.code);
    });
  } catch (e) {
    console.warn("Native push registration skipped/failed:", e);
  }
}

export async function clearDeliveredNotifications(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await Notifications.dismissAllNotificationsAsync();
  } catch {
    // ignore
  }
}

export async function unregisterPush(userId: string, access: string | null): Promise<void> {
  ++registrationGeneration;
  const token = currentNativeToken ?? syncStore.getItem(NATIVE_TOKEN_KEY);
  currentNativeToken = null;
  await clearDeliveredNotifications();

  if (token && userId && access) {
    await queueBindingWork(async () => {
      const { error } = await getSupabase()
        .from("fcm_tokens")
        .delete()
        .eq("user_id", userId)
        .eq("token", token)
        .setHeader("Authorization", `Bearer ${access}`);
      if (error) throw error;
    }).catch((err) => console.warn("Native push cleanup failed:", err));
  }
}

export async function canOfferPushPermission(): Promise<boolean> {
  try {
    if (Platform.OS !== "android" || !Device.isDevice) return false;
    const perm = await Notifications.getPermissionsAsync();
    return perm.status === "undetermined" || (perm.status !== "granted" && perm.canAskAgain);
  } catch {
    return false;
  }
}

