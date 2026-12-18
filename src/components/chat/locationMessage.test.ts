import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/i18n", () => ({
  useI18n: () => ({
    t: (k: string) => k,
    tf: (k: string, p: Record<string, string | number>) => `${k}:${Object.values(p).join("|")}`,
  }),
}));
vi.mock("@/lib/mapLocate", () => ({ locateWithCalibration: vi.fn() }));

import { buildLocationMeta, directionsUrl, isValidCoord, mapsUrl, readLocationMeta } from "./locationMessage";
import LocationMessageCard from "./LocationMessageCard";
import ShareLocationSheet from "./ShareLocationSheet";

describe("chat location messages", () => {
  it("rounds and keeps only what the card needs", () => {
    const meta = buildLocationMeta({ lat: 22.719568123, lng: 75.857727987, accuracyM: 12.6, label: "  Vijay Nagar  ", source: "CURRENT" });
    expect(meta).toEqual({ lat: 22.719568, lng: 75.857728, accuracyM: 13, label: "Vijay Nagar", source: "CURRENT" });
  });

  it("refuses an impossible or empty spot", () => {
    expect(() => buildLocationMeta({ lat: 0, lng: 0, source: "CURRENT" })).toThrow("INVALID_LOCATION");
    expect(() => buildLocationMeta({ lat: 95, lng: 10, source: "CURRENT" })).toThrow("INVALID_LOCATION");
    expect(isValidCoord(Number.NaN, 10)).toBe(false);
  });

  it("reads only LOCATION messages with valid coordinates", () => {
    expect(readLocationMeta("LOCATION", { lat: 22.7, lng: 75.8, source: "SHOP", label: "Shop" })).toEqual({
      lat: 22.7, lng: 75.8, accuracyM: undefined, label: "Shop", source: "SHOP",
    });
    expect(readLocationMeta("LIVE_LOCATION", { lat: 22.7, lng: 75.8 })).toBeNull();
    expect(readLocationMeta("LOCATION", { lat: "22.7", lng: 75.8 })).toBeNull();
    expect(readLocationMeta("LOCATION", null)).toBeNull();
  });

  it("links to Google Maps", () => {
    expect(mapsUrl({ lat: 22.7, lng: 75.8 })).toBe("https://www.google.com/maps/search/?api=1&query=22.7,75.8");
    expect(directionsUrl({ lat: 22.7, lng: 75.8 })).toBe("https://www.google.com/maps/dir/?api=1&destination=22.7,75.8");
  });

  it("shows directions only to the person who received it", () => {
    const loc = { lat: 22.7, lng: 75.8, accuracyM: 15, source: "CURRENT" as const };
    const theirs = renderToStaticMarkup(createElement(LocationMessageCard, { loc, isMe: false }));
    const mine = renderToStaticMarkup(createElement(LocationMessageCard, { loc, isMe: true }));
    expect(theirs).toContain("chat_loc_directions");
    expect(theirs).toContain("chat_loc_accuracy:15");
    expect(mine).not.toContain("chat_loc_directions");
    expect(mine).toContain("chat_loc_you_shared");
  });

  it("offers the shop's location only when replying as the shop", () => {
    const base = { recipientName: "Asha", onSend: vi.fn(), onClose: vi.fn() };
    const person = renderToStaticMarkup(createElement(ShareLocationSheet, { ...base, shop: null }));
    const shop = renderToStaticMarkup(createElement(ShareLocationSheet, { ...base, shop: { name: "Sharma Kirana", lat: 22.7, lng: 75.8 } }));
    expect(person).toContain("chat_loc_send_current");
    expect(person).not.toContain("chat_loc_send_shop");
    expect(shop).toContain("chat_loc_send_shop");
    expect(shop).toContain("Sharma Kirana");
  });
});
