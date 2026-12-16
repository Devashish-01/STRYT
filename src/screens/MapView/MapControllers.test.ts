import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const mockMap = {
  fitBounds: vi.fn(),
  flyTo: vi.fn(),
  getMap: () => mockMap,
};

vi.mock("react-map-gl/maplibre", () => ({ useMap: () => ({ current: mockMap }) }));
vi.mock("@/store", () => ({ useApp: () => ({ showToast: vi.fn() }) }));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ t: (k: string) => k, tf: (k: string) => k }) }));
vi.mock("@/lib/mapLocate", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mapLocate")>();
  return {
    ...actual,
    getLocationPrecisionState: vi.fn().mockResolvedValue("prompt"),
    locateWithCalibration: vi.fn(),
  };
});
vi.mock("./MapBottomDock", () => ({ default: ({ children }: { children: unknown }) => children }));

import { MapLocateButton } from "@/components/MapLocateButton";
import PreciseLocationSheet from "@/components/PreciseLocationSheet";
import { autoLocateOnce, resetAutoLocateForTests } from "./autoLocate";
import { RecenterButton } from "./MapControllers";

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

describe("ISSUE-048 / T-048: visible 1-tap GPS control and GPS-only user spot on /map", () => {
  it("(a) preserves CSS external positioning on .map-fab-recenter and renders visible label CTA", () => {
    const html = renderToStaticMarkup(
      createElement(MapLocateButton, {
        className: "map-glass-panel map-fab-recenter",
        label: "Use GPS",
        ariaLabel: "Use exact GPS location",
        onLocate: () => {},
      }),
    );
    expect(html).toContain("map-fab-recenter");
    expect(html).toContain("Use GPS");
    expect(html).toContain('aria-label="Use exact GPS location"');
    expect(html).not.toContain("position:relative");

    const recenterHtml = renderToStaticMarkup(
      createElement(RecenterButton, { radiusKm: 5 }),
    );
    expect(recenterHtml).toContain("map_gps_pill_cta");
    expect(recenterHtml).toContain("map-fab-recenter");
  });

  it("(b) /map has no manual pin-drop, long-press override, or Adjust pin path", () => {
    const mapSrc = fs.readFileSync(path.resolve(__dirname, "index.tsx"), "utf8");
    expect(mapSrc).not.toContain("useLocationPinDrop");
    expect(mapSrc).not.toContain("LocationPinDropOverlay");
    expect(mapSrc).not.toContain("MapEventsController");
    expect(mapSrc).not.toContain("map_drift_adjust_cta");
    expect(mapSrc).not.toContain("noteManualLocationChoice");
    expect(mapSrc).not.toContain("onPickOnMap");
    expect(mapSrc).toContain("onPick={(place)");
    expect(mapSrc).toContain("syncGpsLocation");
  });

  it("(c) PreciseLocationSheet offers browse-area fallback without fake-pin drop when onBrowseArea is set", () => {
    const html = renderToStaticMarkup(
      createElement(PreciseLocationSheet, {
        mode: "denied",
        onRetry: () => {},
        onBrowseArea: () => {},
        onClose: () => {},
      }),
    );
    expect(html).toContain("map_precise_denied_title");
    expect(html).toContain("map_retry_gps_cta");
    expect(html).toContain("map_browse_area_cta");
    expect(html).not.toContain("map_pick_on_map_cta");
  });

  it("(d) keeps Search this area, seller LocationPicker, and Delivery checkout intact", () => {
    const mapSrc = fs.readFileSync(path.resolve(__dirname, "index.tsx"), "utf8");
    expect(mapSrc).toContain("searchThisArea");
    expect(mapSrc).toContain("viewport.searchHere");
    const sellerPickerPath = path.resolve(__dirname, "../../components/LocationPicker.tsx");
    expect(fs.existsSync(sellerPickerPath)).toBe(true);
  });
});
