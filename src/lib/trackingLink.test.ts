import { describe, expect, it } from "vitest";
import { publicTrackingPosition, trackingUrl } from "./trackingLink";

describe("trackingUrl", () => {
  it("builds the link from the public host", () => {
    expect(trackingUrl("abc-123", "https://stryt.in")).toBe("https://stryt.in/track/abc-123");
  });
  it("tolerates a trailing slash on the host", () => {
    expect(trackingUrl("t", "https://stryt.in/")).toBe("https://stryt.in/track/t");
  });
  it("never produces the WebView's own origin", () => {
    expect(trackingUrl("t")).not.toContain("localhost");
  });
  it("encodes anything unusual in the token", () => {
    expect(trackingUrl("a b/c", "https://stryt.in")).toBe("https://stryt.in/track/a%20b%2Fc");
  });
});

describe("publicTrackingPosition", () => {
  const coordinates = { provider_lat: 18.52, provider_lng: 73.85 };
  it.each([{ is_delivery: true }, { stops_before: 0 }])("discards legacy delivery coordinates", (kind) => {
    expect(publicTrackingPosition({ ...coordinates, ...kind })).toEqual({ delivery: true, lat: null, lng: null });
  });
  it("preserves the location shared for an agreement", () => {
    expect(publicTrackingPosition({ ...coordinates, is_delivery: false })).toEqual({ delivery: false, lat: 18.52, lng: 73.85 });
  });
});
