import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: { children?: unknown }) => createElement("div", { className: "leaflet-container" }, children as any),
  TileLayer: () => createElement("div", { className: "leaflet-tile-pane" }),
  Marker: () => createElement("div", { className: "leaflet-marker-pane" }),
}));

vi.mock("@/lib/leafletIcon", () => ({
  makePinIcon: () => ({}),
}));

import MiniMap from "./MiniMap";

describe("ISSUE-046 MiniMap stacking context isolation", () => {
  it("isolates Leaflet panes at z-index: 0 so they never paint above sticky .action-bar CTAs", () => {
    const html = renderToStaticMarkup(
      createElement(MiniMap, {
        lat: 18.5204,
        lng: 73.8567,
        label: "Kasba Peth",
      }),
    );

    expect(html).toContain("isolation:isolate");
    expect(html).toContain("z-index:0");
    // Internal Directions overlay must stay bounded inside the isolated z-index:0 card (never global 1000)
    expect(html).not.toContain("z-index:1000");
  });
});
