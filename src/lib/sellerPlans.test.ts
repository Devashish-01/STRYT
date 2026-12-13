import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultPlans, importPlans, optionsFor, sellerKinds, toggleOffer, tradeKeys, validatePlans } from "./sellerPlans";
import { eligibleFeature, sellerToolFeature, toggleSellerFeature } from "./sellerFeatures";

describe("seller plans", () => {
  it("starts with the same price, tool and limit decisions in SQL and the browser preview", () => {
    const migration = readFileSync("supabase/migrations/20261214010000_seller_free_year.sql","utf8");
    const seeded = JSON.parse(migration.split("$book$")[1]);
    validatePlans(seeded);
    expect(seeded).toEqual(defaultPlans());
  });
  it("validates the complete offer grid and keeps the groups independent", () => {
    const groups = defaultPlans();
    validatePlans(groups);
    expect(Object.keys(groups)).toHaveLength(32);
    for (const kind of sellerKinds) for (const trade of tradeKeys) {
      const [free, pro, premium] = groups[kind + ":" + trade];
      expect([free,pro,premium].map(p => p.id)).toEqual(["free","pro","premium"]);
      expect([free,pro,premium].every(p => !p.archived)).toBe(true);
      expect(pro.features).toEqual(expect.arrayContaining(free.features));
      expect(premium.features).toEqual(expect.arrayContaining(pro.features));
      expect(pro.price).toBe(kind === "business" ? 49900 : 19900);
      expect(premium.price).toBe(kind === "business" ? 149900 : 49900);
      expect(free.price).toBe(0);
      expect([free,pro,premium].map(p => p.staff)).toEqual(kind === "business" ? [0,3,10] : [0,0,0]);
      expect([free,pro,premium].map(p => p.items)).toEqual(kind === "business" ? [25,null,null] : [25,100,null]);
      expect([free,pro,premium].map(p => p.photos)).toEqual(kind === "business" ? [4,8,8] : [null,null,null]);
      expect(pro.assignments).toBe(kind === "business" && trade === "salon");
      expect(pro.reminders).toBe(kind === "provider" && trade === "homeservice");
      expect(premium.assignments).toBe(kind === "business" && premium.features.includes("bookings"));
      expect(premium.reminders).toBe(kind === "provider" && premium.features.includes("leads"));
      expect(optionsFor(kind, trade).includes("residents")).toBe(kind === "business" && trade === "stay");
      if (kind === "provider") expect(pro.features).not.toContain("team");
    }
    groups["business:salon"][1].price = 30000;
    expect(groups["business:shop"][1].price).toBe(49900);
  });
  it("rejects workflow grants on the wrong seller or without their required tools", () => {
    for (const [key, patch] of [
      ["business:salon", { reminders:true }],
      ["business:salon", { features:["team"] }],
      ["business:salon", { features:["bookings"], staff:0 }],
      ["provider:homeservice", { assignments:true }],
      ["provider:homeservice", { features:[] }],
      ["provider:homeservice", { reminders:"true" }],
    ] as const) {
      const groups = defaultPlans();
      Object.assign(groups[key][1],patch);
      expect(() => validatePlans(groups)).toThrow();
    }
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
      edits:{"T:posts:salon:business":{value:"Exclude"},"F:staffCal":{action:"Keep"},
        "T:team:salon:business":{value:"Exclude"},"T:leads:homeservice:provider":{value:"Exclude"}},
      pricing:{"business:salon:pro":{price:"375.25",period:"Monthly"}},
    }});
    expect(plans["business:salon"][1].price).toBe(37525);
    expect(plans["business:salon"][1].features).not.toContain("posts");
    expect(plans["business:salon"][1].features).not.toContain("staffCal");
    expect(plans["business:salon"][1].assignments).toBe(false);
    expect(plans["business:salon"][1].staff).toBe(0);
    expect(plans["provider:homeservice"][2].reminders).toBe(false);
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
