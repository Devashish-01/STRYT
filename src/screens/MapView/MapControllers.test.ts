import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("react-map-gl/maplibre", () => ({ useMap: () => ({ current: null }) }));
vi.mock("@/store", () => ({ useApp: () => ({ showToast: vi.fn() }) }));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ t: (k: string) => k, tf: (k: string) => k }) }));
vi.mock("@/lib/mapLocate", () => ({ getLocationPrecisionState: vi.fn(), locateWithCalibration: vi.fn() }));
vi.mock("./MapBottomDock", () => ({ default: ({ children }: { children: unknown }) => children }));

import { autoLocateOnce, resetAutoLocateForTests } from "./autoLocate";
import { LocationPinDropOverlay } from "./LocationPinDrop";

describe("autoLocateOnce", () => {
  beforeEach(() => resetAutoLocateForTests());

  it("locates on open when precise permission is already granted", async () => {
    const locate = vi.fn();
    expect(await autoLocateOnce(async () => "precise", locate)).toBe(true);
    expect(locate).toHaveBeenCalledTimes(1);
  });

  it("never locates (or prompts) when permission isn't granted yet", async () => {
    for (const state of ["prompt", "coarse", "denied"]) {
      resetAutoLocateForTests();
      const locate = vi.fn();
      expect(await autoLocateOnce(async () => state, locate)).toBe(false);
      expect(locate).not.toHaveBeenCalled();
    }
  });

  it("runs once per session, so coming back to the map keeps the user's pan", async () => {
    const locate = vi.fn();
    await autoLocateOnce(async () => "precise", locate);
    expect(await autoLocateOnce(async () => "precise", locate)).toBe(false);
    expect(locate).toHaveBeenCalledTimes(1);
  });
});

describe("LocationPinDropOverlay", () => {
  const base = { address: "MG Road", addressLoading: false, confirming: false, onConfirm: () => {}, onCancel: () => {} };

  it("offers a locate-me button in pin-drop mode", () => {
    const html = renderToStaticMarkup(createElement(LocationPinDropOverlay, { ...base, onLocateMe: () => {} }));
    expect(html).toContain('aria-label="map_recenter_aria"');
  });

  it("leaves it out when no locate handler is given", () => {
    const html = renderToStaticMarkup(createElement(LocationPinDropOverlay, base));
    expect(html).not.toContain("map_recenter_aria");
  });
});
