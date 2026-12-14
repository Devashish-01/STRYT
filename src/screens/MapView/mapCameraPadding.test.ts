import { afterEach, describe, expect, it, vi } from "vitest";
import { mapCameraPadding } from "./mapCameraPadding";

describe("mapCameraPadding", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns uniform padding when no docked panel exists", () => {
    expect(mapCameraPadding(48)).toEqual({ top: 48, right: 48, bottom: 48, left: 48 });
  });

  it("adds left clearance when .map-sheet is docked as a full-height sidebar", () => {
    vi.stubGlobal("window", { innerWidth: 1280, innerHeight: 800 });
    vi.stubGlobal("document", {
      querySelector: () => ({
        getBoundingClientRect: () => ({ left: 0, right: 380, width: 380, height: 800 }),
      }),
    });
    expect(mapCameraPadding(48)).toEqual({ top: 48, right: 48, bottom: 48, left: 404 });
  });

  it("keeps mobile bottom-sheet padding symmetric", () => {
    vi.stubGlobal("window", { innerWidth: 390, innerHeight: 844 });
    vi.stubGlobal("document", {
      querySelector: () => ({
        getBoundingClientRect: () => ({ left: 0, right: 390, width: 390, height: 140 }),
      }),
    });
    expect(mapCameraPadding(48)).toEqual({ top: 48, right: 48, bottom: 48, left: 48 });
  });
});
