import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_VIEWER_RADIUS_KM, adoptProfileRadiusKm, chooseRadiusKm, currentRadiusKm, formatRadius, hasUnsavedRadius,
  markRadiusSaved, onRadiusChosen, parseRadiusKm, resetViewerRadius, savedRadiusKm, subscribeRadius,
} from "./viewerRadius";
import { WORLD_RADIUS_KM } from "@/utils/constants";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); },
});

beforeEach(() => store.clear());

describe("the app-wide radius", () => {
  it("keeps 500 m, rounds to one decimal and stops at World", () => {
    expect(parseRadiusKm("0.5")).toBe(0.5);
    expect(parseRadiusKm(3.25)).toBe(3.3);
    expect(parseRadiusKm(0.1)).toBe(0.5);
    expect(parseRadiusKm(999999)).toBe(WORLD_RADIUS_KM);
    for (const junk of [null, undefined, "", "World", 0, -2, Number.NaN]) expect(parseRadiusKm(junk)).toBeUndefined();
  });

  it("is 5 km until the person chooses", () => {
    expect(savedRadiusKm()).toBeUndefined();
    expect(currentRadiusKm()).toBe(DEFAULT_VIEWER_RADIUS_KM);
  });

  it("applies a choice at once and tells whoever saves it to the account", () => {
    const seen: number[] = [];
    const changes = vi.fn();
    const offChoice = onRadiusChosen((km) => seen.push(km));
    const offChange = subscribeRadius(changes);
    chooseRadiusKm(0.5);
    offChoice(); offChange();
    chooseRadiusKm(10);
    expect(seen).toEqual([0.5]);
    expect(changes).toHaveBeenCalledTimes(1);
    expect(currentRadiusKm()).toBe(10);
  });

  it("does not let the profile overwrite a choice the account has not accepted", () => {
    chooseRadiusKm(0.5);
    expect(hasUnsavedRadius()).toBe(true);
    adoptProfileRadiusKm(5);
    expect(currentRadiusKm()).toBe(0.5);

    markRadiusSaved(0.5);
    expect(hasUnsavedRadius()).toBe(false);
    adoptProfileRadiusKm(25);
    expect(currentRadiusKm()).toBe(25);
  });

  it("stays unsaved when an older value is confirmed after a newer choice", () => {
    chooseRadiusKm(10);
    chooseRadiusKm(50);
    markRadiusSaved(10);
    expect(hasUnsavedRadius()).toBe(true);
    expect(currentRadiusKm()).toBe(50);
  });

  it("ignores an empty profile value", () => {
    adoptProfileRadiusKm(10);
    adoptProfileRadiusKm(null);
    expect(currentRadiusKm()).toBe(10);
  });

  it("labels metres, kilometres and World", () => {
    expect(formatRadius(0.5, "World")).toBe("500m");
    expect(formatRadius(3, "World")).toBe("3 km");
    expect(formatRadius(WORLD_RADIUS_KM, "World")).toBe("World");
  });

  it("clears cached and unsaved radius on sign-out and notifies listeners", () => {
    chooseRadiusKm(25);
    expect(hasUnsavedRadius()).toBe(true);
    const listener = vi.fn();
    const unsub = subscribeRadius(listener);
    resetViewerRadius();
    unsub();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(savedRadiusKm()).toBeUndefined();
    expect(hasUnsavedRadius()).toBe(false);
    expect(currentRadiusKm()).toBe(DEFAULT_VIEWER_RADIUS_KM);
  });
});
