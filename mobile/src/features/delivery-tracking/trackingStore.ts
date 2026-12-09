import { useSyncExternalStore } from "react";

export type TrackingStatus = "idle" | "starting" | "on" | "declined" | "lost" | "offline";

export interface TrackingState {
  status: TrackingStatus;
  lastFixAt: number | null;
  consoleOpen: boolean;
}

let state: TrackingState = { status: "idle", lastFixAt: null, consoleOpen: false };
let lastFix: { lat: number; lng: number; heading?: number; at: number } | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function getTrackingState(): TrackingState {
  return state;
}

export function setTrackingState(patch: Partial<TrackingState>): void {
  const next = { ...state, ...patch };
  if (next.status === state.status && next.lastFixAt === state.lastFixAt && next.consoleOpen === state.consoleOpen) return;
  state = next;
  emit();
}

export function subscribeTracking(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function useTrackingState(): TrackingState {
  return useSyncExternalStore(subscribeTracking, getTrackingState, getTrackingState);
}

export function recordFix(f: { lat: number; lng: number; heading?: number }): void {
  lastFix = { lat: f.lat, lng: f.lng, heading: f.heading, at: Date.now() };
}

export function lastKnownFix(maxAgeMs = 60_000): { lat: number; lng: number; heading?: number } | null {
  if (!lastFix || Date.now() - lastFix.at > maxAgeMs) return null;
  return { lat: lastFix.lat, lng: lastFix.lng, heading: lastFix.heading };
}

export const trackingControl: { retry: () => void } = { retry: () => {} };

export function clearDeliveryTracking(): void {
  lastFix = null;
  trackingControl.retry = () => {};
  setTrackingState({ status: "idle", lastFixAt: null, consoleOpen: false });
}
