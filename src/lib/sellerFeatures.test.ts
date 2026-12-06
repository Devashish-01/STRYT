import { describe, expect, it } from "vitest";
import { hasSellerFeature, sellerFeatureOptions, sellerToolFeature, toggleSellerFeature } from "./sellerFeatures";

describe("seller features", () => {
  it("preserves the legacy caller fallback until a seller configures features", () => {
    expect(hasSellerFeature({ featuresConfigured: false }, "queue", true)).toBe(true);
    expect(hasSellerFeature({ featuresConfigured: false }, "queue", false)).toBe(false);
    expect(hasSellerFeature({ featuresConfigured: false }, "residents", false)).toBe(false);
    expect(hasSellerFeature({ featuresConfigured: true, enabledFeatures: [] }, "queue", true)).toBe(false);
  });

  it("keeps stock and delivery dependent on the catalog", () => {
    expect(toggleSellerFeature([], "inventory")).toEqual(["catalog", "inventory"]);
    expect(toggleSellerFeature(["catalog", "inventory", "delivery", "bookings"], "catalog")).toEqual(["bookings"]);
    expect(hasSellerFeature({ featuresConfigured: true, enabledFeatures: ["inventory"] }, "inventory")).toBe(false);
  });

  it("keeps shop-only tools outside provider settings and maps PG residents", () => {
    expect(sellerFeatureOptions("provider")).toEqual(["catalog", "inventory", "bookings", "leads", "payments", "portfolio", "posts"]);
    expect(sellerFeatureOptions("business")).toContain("residents");
    expect(sellerToolFeature("residents", "business")).toBe("residents");
    expect(sellerToolFeature("residents", "provider")).toBeUndefined();
  });
});
