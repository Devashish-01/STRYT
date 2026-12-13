import { describe, expect, it } from "vitest";
import { defaultPlans, importPlans, optionsFor, sellerKinds, toggleOffer, tradeKeys, validatePlans } from "./sellerPlans";
import { eligibleFeature, sellerToolFeature, toggleSellerFeature } from "./sellerFeatures";

describe("seller plans", () => {
  it("validates the complete offer grid and keeps the groups independent", () => {
    const groups = defaultPlans();
    validatePlans(groups);
    expect(Object.keys(groups)).toHaveLength(32);
    for (const kind of sellerKinds) for (const trade of tradeKeys) {
      const [free, pro] = groups[kind + ":" + trade];
      expect(pro.features).toEqual(expect.arrayContaining(free.features));
      expect(pro.price).toBe(kind === "business" ? 49900 : 19900);
      expect(free.price).toBe(0);
      expect(optionsFor(kind, trade).includes("residents")).toBe(kind === "business" && trade === "stay");
      if (kind === "provider") expect(pro.features).not.toContain("team");
    }
    groups["business:salon"][1].price = 30000;
    expect(groups["business:shop"][1].price).toBe(49900);
  });
  it("round trips drafts and fails closed for malformed or unshipped offers", () => {
    const groups = defaultPlans();
    const file = {format:"stryt-plans-v1",groups};
    expect(importPlans(JSON.parse(JSON.stringify(file)))).toEqual(groups);
    for (const patch of [{price:-1},{price:1.1},{features:["staffCal"]},{features:["residents"]},{features:["delivery"]},{staff:101}]) {
      const invalid = structuredClone(file);
      Object.assign(invalid.groups["business:salon"][1], patch);
      expect(() => importPlans(invalid)).toThrow();
    }
    expect(() => importPlans({schemaVersion:2})).toThrow();
  });
  it("imports only supported monthly matrix decisions and prices", () => {
    const plans = importPlans({schemaVersion:1,state:{
      tiers:["free","pro","premium"].map(id=>({id,price:"",period:"Monthly"})),
      edits:{"T:posts:salon:business":{value:"Exclude"},"F:staffCal":{action:"Keep"}},
      pricing:{"business:salon:pro":{price:"375.25",period:"Monthly"}},
    }});
    expect(plans["business:salon"][1].price).toBe(37525);
    expect(plans["business:salon"][1].features).not.toContain("posts");
    expect(plans["business:salon"][1].features).not.toContain("staffCal");
    expect(plans["provider:salon"][1].features).toContain("posts");
  });
  it("keeps job history open, checks trade eligibility and removes dependent switches", () => {
    expect(sellerToolFeature("jobs", "provider")).toBeUndefined();
    expect(eligibleFeature("business", "bulk_deals", "salon")).toBe(false);
    expect(eligibleFeature("business", "bulk_deals", "shop")).toBe(true);
    expect(toggleOffer(["delivery","inventory","bulk_deals","catalog"], "catalog")).toEqual([]);
    expect(toggleSellerFeature([], "bulk_deals")).toEqual(["catalog","bulk_deals"]);
  });
});
