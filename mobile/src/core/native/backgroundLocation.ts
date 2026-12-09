import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

export interface Fix {
  lat: number;
  lng: number;
  accuracy?: number;
  heading?: number;
  speed?: number;
  timestamp?: number;
  simulated?: boolean;
}

type FixCb = (f: Fix) => void;
export type LocationOwner = "live-share" | "delivery";

export interface ForegroundNotice {
  title: string;
  message: string;
}

export const LIVE_SHARE_NOTICE: ForegroundNotice = {
  title: "STRYT live location",
  message: "Sharing your live location with My People until you stop. Open STRYT to stop sharing.",
};

const BG_TASK_NAME = "STRYT_BACKGROUND_LOCATION_TASK";
const MIN_INTERVAL_MS = 12_000;
const JOIN_FIX_MAX_AGE_MS = 30_000;

type Mode = "background" | "foreground" | "web";

interface Sub {
  onFix: FixCb;
  notice: ForegroundNotice;
  lastPush: number;
}

const subs = new Map<LocationOwner, Sub>();
let runningMode: Mode | null = null;
let runningNotice: ForegroundNotice | null = null;
let lastFix: { fix: Fix; at: number } | null = null;
let fgSub: Location.LocationSubscription | null = null;
let bgActive = false;
let queue: Promise<unknown> = Promise.resolve();

function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

function deliver(sub: Sub, f: Fix, now: number) {
  if (now - sub.lastPush < MIN_INTERVAL_MS) return;
  sub.lastPush = now;
  try {
    sub.onFix(f);
  } catch (err) {
    console.warn("[backgroundLocation] listener threw:", err);
  }
}

function dispatch(f: Fix) {
  const now = Date.now();
  lastFix = { fix: f, at: now };
  for (const sub of subs.values()) deliver(sub, f, now);
}

try {
  if (!TaskManager.isTaskDefined(BG_TASK_NAME)) {
    TaskManager.defineTask(BG_TASK_NAME, async ({ data, error }) => {
      if (error || !data) return;
      const locations = (data as { locations?: Location.LocationObject[] }).locations;
      const latest = locations?.[locations.length - 1];
      if (!latest) return;
      dispatch({
        lat: latest.coords.latitude,
        lng: latest.coords.longitude,
        accuracy: latest.coords.accuracy ?? undefined,
        heading: latest.coords.heading ?? undefined,
        speed: latest.coords.speed ?? undefined,
        timestamp: latest.timestamp ?? Date.now(),
        simulated: Boolean((latest as { mocked?: boolean }).mocked),
      });
    });
  }
} catch {
  // Ignore task registration errors inside non-RN Node test environments.
}

function pickNotice(): ForegroundNotice {
  return subs.get("live-share")?.notice ?? subs.values().next().value?.notice ?? LIVE_SHARE_NOTICE;
}

const sameNotice = (a: ForegroundNotice | null, b: ForegroundNotice) =>
  !!a && a.title === b.title && a.message === b.message;

export async function ensureLocationNotificationPermission(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.status !== "granted") {
      await Notifications.requestPermissionsAsync();
    }
  } catch {
    // Optional notification permission check.
  }
}

async function startWatcher(notice: ForegroundNotice): Promise<Mode> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== Location.PermissionStatus.GRANTED) {
    throw new Error("Location permission is required.");
  }

  if (Platform.OS !== "web") {
    await ensureLocationNotificationPermission();
    try {
      const bg = await Location.requestBackgroundPermissionsAsync();
      if (bg.status === Location.PermissionStatus.GRANTED) {
        await Location.startLocationUpdatesAsync(BG_TASK_NAME, {
          accuracy: Location.Accuracy.High,
          timeInterval: MIN_INTERVAL_MS,
          distanceInterval: 15,
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: notice.title,
            notificationBody: notice.message,
            notificationColor: "#8b47f5",
          },
        });
        bgActive = true;
        return "background";
      }
    } catch (err) {
      console.warn("[backgroundLocation] background service unavailable, using foreground:", err);
      bgActive = false;
    }
  }

  fgSub = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.High,
      timeInterval: 8000,
      distanceInterval: 15,
    },
    (pos) => {
      dispatch({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy ?? undefined,
        heading: pos.coords.heading ?? undefined,
        speed: pos.coords.speed ?? undefined,
        timestamp: pos.timestamp ?? Date.now(),
        simulated: Boolean((pos as { mocked?: boolean }).mocked),
      });
    },
  );
  return Platform.OS === "web" ? "web" : "foreground";
}

async function stopWatcher(): Promise<void> {
  if (bgActive) {
    try {
      const started = await Location.hasStartedLocationUpdatesAsync(BG_TASK_NAME);
      if (started) await Location.stopLocationUpdatesAsync(BG_TASK_NAME);
    } catch {
      // ignore
    }
    bgActive = false;
  }
  if (fgSub) {
    try {
      fgSub.remove();
    } catch {
      // ignore
    }
    fgSub = null;
  }
  runningMode = null;
  runningNotice = null;
}

export const backgroundLocation = {
  start(
    onFix: FixCb,
    notice: ForegroundNotice = LIVE_SHARE_NOTICE,
    owner: LocationOwner = "live-share",
  ): Promise<Mode> {
    return serial(async () => {
      const sub: Sub = { onFix, notice, lastPush: 0 };
      subs.set(owner, sub);
      const wanted = pickNotice();
      try {
        if (runningMode && !sameNotice(runningNotice, wanted)) await stopWatcher();
        if (!runningMode) {
          runningMode = await startWatcher(wanted);
          runningNotice = wanted;
        } else if (lastFix && Date.now() - lastFix.at <= JOIN_FIX_MAX_AGE_MS) {
          deliver(sub, lastFix.fix, Date.now());
        }
        return runningMode;
      } catch (err) {
        subs.delete(owner);
        throw err;
      }
    });
  },

  stop(owner: LocationOwner = "live-share"): Promise<void> {
    return serial(async () => {
      subs.delete(owner);
      if (subs.size === 0) {
        await stopWatcher();
        lastFix = null;
      } else {
        const wanted = pickNotice();
        if (runningMode && !sameNotice(runningNotice, wanted)) {
          await stopWatcher();
          runningMode = await startWatcher(wanted);
          runningNotice = wanted;
        }
      }
    });
  },

  isActive(owner?: LocationOwner): boolean {
    return owner ? subs.has(owner) : subs.size > 0;
  },

  stopAll(): Promise<void> {
    return serial(async () => {
      subs.clear();
      await stopWatcher();
      lastFix = null;
    });
  },
};
