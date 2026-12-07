import { describe, it, expect } from "vitest";
import {
  getBusinessTheme,
  resolvePackage,
  resolveTradeId,
  resolveTradeCopy,
  detectPackageMismatch,
  BUSINESS_PACKAGES,
  PACKAGE_KEYS,
  TRADE_COPY,
} from "./businessPackages";
import { englishStrings } from "./i18n";

/**
 * Cases below use the real category names from the live `categories` table
 * (supabase/legacy/seed_core.sql) — every seeded category should resolve to
 * a specific package, none should fall through to "generic" (that would mean
 * a real business is silently missing the system entirely).
 */

describe("getBusinessTheme maps every seeded category to its package", () => {
  it.each([
    "Restaurant", "Café & Bakery", "Food & Beverage",
  ])("%s -> dining", (name) => {
    expect(getBusinessTheme(name)).toBe("dining");
  });

  it.each([
    "Tiffin / Home Kitchen", "Sweet Shop", "Juice Bar", "Ice Cream",
  ])("%s -> takeaway", (name) => {
    expect(getBusinessTheme(name)).toBe("takeaway");
  });

  it.each([
    "Barber Shop", "Unisex Salon", "Spa & Massage", "Nail Studio",
    "Makeup Artist", "Pet Grooming", "Beauty & Personal Care",
  ])("%s -> salon", (name) => {
    expect(getBusinessTheme(name)).toBe("salon");
  });

  it.each([
    "Kirana / Grocery", "Clothing", "Mobile & Electronics", "Footwear",
    "Books & Stationery", "Pet Shop", "Retail Shops",
  ])("%s -> shop", (name) => {
    expect(getBusinessTheme(name)).toBe("shop");
  });

  it.each([
    "Plumber", "Electrician", "Carpenter", "AC Repair", "Cleaning Service",
    "Pest Control", "Home & Repair",
  ])("%s -> homeservice", (name) => {
    expect(getBusinessTheme(name)).toBe("homeservice");
  });

  it.each([
    "Coaching / Tuition", "Music", "Dance", "Private Tutor", "Education & Tutoring",
  ])("%s -> learning", (name) => {
    expect(getBusinessTheme(name)).toBe("learning");
  });

  it.each([
    "Gym", "Yoga Studio", "Personal Trainer", "Fitness & Wellness",
  ])("%s -> fitness", (name) => {
    expect(getBusinessTheme(name)).toBe("fitness");
  });

  it.each([
    "Lawyer", "CA / Tax", "Designer / Developer", "Professional Services",
  ])("%s -> professional", (name) => {
    expect(getBusinessTheme(name)).toBe("professional");
  });

  it.each([
    "Event Planner", "Decorator", "Caterer", "Home Cook / Chef",
    "Mehndi Artist", "Photographer", "Events & Personal",
  ])("%s -> events", (name) => {
    expect(getBusinessTheme(name)).toBe("events");
  });

  it.each([
    "PG & Hostels", "Boys PG", "Girls PG", "Co-living & Shared", "Student Hostel",
  ])("%s -> stay", (name) => {
    expect(getBusinessTheme(name)).toBe("stay");
  });

  it("every live category resolves to a specific package, not the fallback", () => {
    // Mirrors categoryLabels.test.ts's own version of this guard — the whole
    // point of a 13-package catalogue is that real categories don't fall
    // through to generic.
    const live = [
      "Restaurant", "Café & Bakery",
      "Tiffin / Home Kitchen", "Sweet Shop", "Juice Bar", "Ice Cream",
      "Food & Beverage", "Barber Shop", "Unisex Salon", "Spa & Massage",
      "Nail Studio", "Makeup Artist", "Pet Grooming", "Beauty & Personal Care",
      "Kirana / Grocery", "Clothing", "Mobile & Electronics", "Footwear",
      "Books & Stationery", "Pet Shop", "Retail Shops", "Plumber",
      "Electrician", "Carpenter", "AC Repair", "Cleaning Service",
      "Pest Control", "Home & Repair", "Coaching / Tuition", "Music", "Dance",
      "Private Tutor", "Education & Tutoring", "Gym", "Yoga Studio",
      "Personal Trainer", "Fitness & Wellness", "Lawyer", "CA / Tax",
      "Designer / Developer", "Professional Services", "Event Planner",
      "Decorator", "Caterer", "Home Cook / Chef", "Mehndi Artist",
      "Photographer", "Events & Personal",
      "PG & Hostels", "Boys PG", "Girls PG", "Co-living & Shared", "Student Hostel",
    ];
    for (const name of live) {
      expect(getBusinessTheme(name), `${name} fell through to generic`).not.toBe("generic");
    }
  });
});

describe("fallbacks and precedence", () => {
  it("an unmatched category falls back to generic, not a guess", () => {
    expect(getBusinessTheme("Astrologer")).toBe("generic");
    expect(getBusinessTheme(null)).toBe("generic");
    expect(getBusinessTheme(undefined, undefined)).toBe("generic");
  });

  it("the more specific sub-category wins over the category", () => {
    expect(getBusinessTheme("Retail Shops", "Café & Bakery")).toBe("dining");
    expect(getBusinessTheme("Retail Shops", "Unisex Salon")).toBe("salon");
  });

  it("is case-insensitive", () => {
    expect(getBusinessTheme("RESTAURANT")).toBe("dining");
    expect(getBusinessTheme("  yoga studio  ")).toBe("fitness");
  });
});

describe("resolvePackage — the one resolution path every consumer should use", () => {
  it("an explicit stored packageKey wins over the category, in either direction", () => {
    // Owner explicitly opted OUT of the suggested package.
    expect(resolvePackage({ packageKey: "generic", categoryName: "Restaurant" })).toBe("generic");
    // Owner explicitly opted INTO a package the category text wouldn't suggest.
    expect(resolvePackage({ packageKey: "dining", categoryName: "Retail Shops" })).toBe("dining");
  });

  it("falls back to derivation when packageKey is null, undefined, or unknown", () => {
    expect(resolvePackage({ packageKey: null, categoryName: "Restaurant" })).toBe("dining");
    expect(resolvePackage({ categoryName: "Restaurant" })).toBe("dining");
    expect(resolvePackage({ packageKey: "not-a-real-key", categoryName: "Restaurant" })).toBe("dining");
  });

  it("with no packageKey and no matching category, resolves to generic", () => {
    expect(resolvePackage({ categoryName: "Astrologer" })).toBe("generic");
    expect(resolvePackage({})).toBe("generic");
  });
});

describe("BUSINESS_PACKAGES.generic matches today's exact literals", () => {
  // The mechanism that keeps every untouched category byte-for-byte
  // identical: "generic" must equal exactly what was hardcoded before this
  // system existed.
  it("uses today's exact CTA and section copy", () => {
    const g = BUSINESS_PACKAGES.generic;
    expect(g.primaryCtaLabel).toBe("Book appointment");
    expect(g.bookingClosedLabel).toBe("Not accepting appointments right now");
    expect(g.catalogItemCta).toEqual({ show: true, label: "📅 Book appointment" });
    expect(g.hoursLabel).toBe("Hours");
    expect(g.catalogNoun).toBe("Catalogue");
    expect(g.catalogEmptyText).toBe("Nothing listed here yet.");
    expect(g.slotCapacityLabel).toBe("Bookings at the same time");
    expect(g.itemNounSingular).toBe("listing");
    expect(g.itemNamePlaceholder).toBe("e.g. Classic Haircut, Phone Case, Sofa Repair");
    expect(g.showCartStepper).toBe(true);
    expect(g.showSlotCapacitySection).toBe(true);
    expect(g.catalogRenderMode).toBe("list");
    expect(g.foodToggleMode).toBe("manual");
    expect(g.bookingsDefault).toBe(true);
    expect(g.onboardSubcategoryHint).toBeUndefined();
    expect(g.onboardPhotoHint).toBeUndefined();
    expect(g.vocabulary).toEqual({
      noun: "appointment",
      nounCap: "Appointment",
      nounPlural: "appointments",
      sheetTitleNew: "Schedule Appointment",
      sheetTitleReschedule: "Reschedule Appointment",
      bookedVerb: "Appointment scheduled",
    });
  });

  // Same guarantee, extended to the owner console: an unmapped ("Plain page")
  // business must see the checklist wording it already had, in the order it
  // already had, or the "nothing changes for anyone unmapped" property this
  // whole file rests on is silently broken.
  it("keeps the owner console's day-one checklist exactly as it was", () => {
    const c = BUSINESS_PACKAGES.generic.console;
    expect(c).toBeDefined();
    expect(c!.setupTitle).toBe("Finish setting up your shop");
    expect(c!.setup.map((s) => s.label)).toEqual([
      "Add a catalog item",
      "Set your hours",
      "Upload verification",
      "Post your first update",
    ]);
    expect(c!.storeTabLabel).toBe("Store");
  });
});

describe("owner console configs", () => {
  it("food packages speak the kitchen's words, not the generic ones", () => {
    const dining = BUSINESS_PACKAGES.dining.console!;
    expect(dining.storeTabLabel).toBe("Menu");
    expect(dining.actions.map((a) => a.label)).toEqual([
      "Menu", "Reservations", "Waitlist", "Delivery",
    ]);
    expect(dining.setup[0].label).toContain("dishes");
  });

  it("takeaway leads with orders/delivery and never offers reservations", () => {
    const takeaway = BUSINESS_PACKAGES.takeaway.console!;
    expect(BUSINESS_PACKAGES.takeaway.bookingsDefault).toBe(false);
    const ids = [...takeaway.setup, ...takeaway.actions].map((s) => s.id);
    expect(ids).not.toContain("bookings");
    expect(ids).toContain("delivery");
  });

  it("every package now carries its own authored console", () => {
    const authored = PACKAGE_KEYS.filter((k) => BUSINESS_PACKAGES[k].console);
    expect(authored.sort()).toEqual([...PACKAGE_KEYS].sort());
  });
});

describe("catalogue completeness", () => {
  it("every package key has a config entry with a matching `key` field", () => {
    for (const key of PACKAGE_KEYS) {
      expect(BUSINESS_PACKAGES[key]).toBeDefined();
      expect(BUSINESS_PACKAGES[key].key).toBe(key);
    }
  });
});

describe("granular trade copy & mismatch guard", () => {
  it.each([
    [{ categoryId: "c-retail-kirana", packageKey: "shop" }, "grocery"],
    [{ categoryId: "c-retail-cloth", packageKey: "shop" }, "fashion"],
    [{ categoryId: "c-retail-mobile", packageKey: "shop" }, "electronics"],
    [{ categoryId: "c-retail-books", packageKey: "shop" }, "shop"],
    [{ categoryId: "c-pro-law", packageKey: "professional" }, "pro_consult"],
    [{ categoryId: "c-pro-design", packageKey: "professional" }, "pro_services"],
    [{ categoryId: "c-stay-boys", packageKey: "stay" }, "stay"],
    [{ categoryName: "Unknown Custom Trade", packageKey: null }, "generic"],
  ] as const)("resolves sub-trade %o -> %s", (entity, expected) => {
    expect(resolveTradeId(entity)).toBe(expected);
  });

  it("never leaks service/appointment/sizing/listing words into grocery or takeaway copy slots", () => {
    const forbidden = /\b(?:appointments?|sizing|alteration|listings?|haircut)\b/i;
    for (const tradeId of ["grocery", "takeaway"] as const) {
      const bundle = TRADE_COPY[tradeId];
      for (const [slot, key] of Object.entries(bundle)) {
        const text = englishStrings[key];
        expect(text, `${tradeId}.${slot} (${key}) = "${text}"`).not.toMatch(forbidden);
      }
    }
  });

  it("resolves every slot cleanly for all categoryId x packageKey pairs without crashing", () => {
    const sampleCategoryIds = [
      "c-retail-kirana",
      "c-retail-cloth",
      "c-retail-mobile",
      "c-food-rest",
      "c-fit-gym",
      "c-pro-design",
      "prop_custom",
    ];
    for (const categoryId of sampleCategoryIds) {
      for (const packageKey of PACKAGE_KEYS) {
        const copy = resolveTradeCopy({ categoryId, packageKey });
        expect(englishStrings[copy.catalogTitle]).toBeTruthy();
        expect(englishStrings[copy.addItem]).toBeTruthy();
      }
    }
  });

  it("detectPackageMismatch flags clear retail->salon drift while staying silent on unknown/dismissed/restaurant pairs", () => {
    const bad = detectPackageMismatch({
      id: "b_test",
      categoryId: "c-retail-kirana",
      categoryName: "Retail Shops",
      subCategory: "Kirana / Grocery",
      packageKey: "salon",
    });
    expect(bad).toMatchObject({ current: "salon", suggested: "shop" });

    expect(
      detectPackageMismatch({
        id: "b_test",
        categoryId: "c-retail-kirana",
        categoryName: "Retail Shops",
        subCategory: "Kirana / Grocery",
        packageKey: "salon",
        packageMismatchDismissedCategory: bad!.signature,
      })
    ).toBeNull();

    expect(
      detectPackageMismatch({
        id: "b_dining",
        categoryId: "c-food-rest",
        packageKey: "takeaway",
      })
    ).toBeNull();

    expect(
      detectPackageMismatch({
        id: "b_unknown",
        categoryName: "Astrologer",
        packageKey: "shop",
      })
    ).toBeNull();
  });

  it("maps PG, Girls PG, Hostel & Co-living category variations cleanly to stay with gallery target", () => {
    for (const label of ["PG & Hostels", "Boys PG", "Girls PG", "Co-living & Shared", "Student Hostel", "Paying Guest", "PG"]) {
      expect(getBusinessTheme(label)).toBe("stay");
    }
    expect(getBusinessTheme("Hostel", undefined, "c-stay-boys", "boys-pg")).toBe("stay");
    expect(BUSINESS_PACKAGES.stay.photoManagerTarget).toBe("gallery");
    expect(BUSINESS_PACKAGES.stay.foodToggleMode).toBe("auto-nonfood");
  });
});
