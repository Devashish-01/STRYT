// The one "how far do you want to look" setting (ISSUE-003 / ISSUE-004). Home, Search, Categories, Map and the
// community feeds all read it here; `users.notification_radius_km` is its copy on the account, so it follows the
// person between devices. It does not decide which alerts are delivered (those use the sender's distance).
//
// A choice stays "unsaved" until the account accepts it, and an unsaved choice is never overwritten by the value
// loaded from the profile: a person who was offline, or whose value the server rejected, keeps what they picked.
import { WORLD_RADIUS_KM } from "@/utils/constants";

export const DEFAULT_VIEWER_RADIUS_KM = 5;
export const MIN_RADIUS_KM = 0.5;

const KEY = "settings_radius";
const UNSAVED_KEY = "settings_radius_unsaved";

const listeners = new Set<() => void>();
const choiceListeners = new Set<(km: number) => void>();

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** A usable radius in km, or undefined. Keeps one decimal; World is the ceiling. */
export function parseRadiusKm(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number.parseFloat(value) : NaN;
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.min(WORLD_RADIUS_KM, Math.max(MIN_RADIUS_KM, Math.round(n * 10) / 10));
}

export function savedRadiusKm(): number | undefined {
  return parseRadiusKm(storage()?.getItem(KEY));
}

export function currentRadiusKm(): number {
  return savedRadiusKm() ?? DEFAULT_VIEWER_RADIUS_KM;
}

export function hasUnsavedRadius(): boolean {
  return storage()?.getItem(UNSAVED_KEY) === "1";
}

function emit() {
  for (const listener of listeners) listener();
}

/** The person picked a radius. Applies on this device at once; whoever owns the account copy is told. */
export function chooseRadiusKm(km: number): number {
  const next = parseRadiusKm(km) ?? DEFAULT_VIEWER_RADIUS_KM;
  storage()?.setItem(KEY, String(next));
  storage()?.setItem(UNSAVED_KEY, "1");
  emit();
  for (const listener of choiceListeners) listener(next);
  return next;
}

/** The profile loaded. Its radius wins unless this device holds a choice the account has not taken yet. */
export function adoptProfileRadiusKm(km: unknown): void {
  const next = parseRadiusKm(km);
  if (next === undefined || hasUnsavedRadius() || next === savedRadiusKm()) return;
  storage()?.setItem(KEY, String(next));
  emit();
}

/** The account accepted this value. A newer choice made meanwhile stays unsaved. */
export function markRadiusSaved(km: number): void {
  if (savedRadiusKm() === km) storage()?.removeItem(UNSAVED_KEY);
}

/** Clears cached radius on sign-out/account switch and notifies active subscribers immediately. */
export function resetViewerRadius(): void {
  storage()?.removeItem(KEY);
  storage()?.removeItem(UNSAVED_KEY);
  emit();
}

export function subscribeRadius(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function onRadiusChosen(listener: (km: number) => void): () => void {
  choiceListeners.add(listener);
  return () => { choiceListeners.delete(listener); };
}

export function formatRadius(km: number, worldLabel: string): string {
  if (km >= WORLD_RADIUS_KM) return worldLabel;
  return km < 1 ? `${Math.round(km * 1000)}m` : `${km} km`;
}
