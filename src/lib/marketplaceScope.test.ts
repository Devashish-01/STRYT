import { describe, expect, it, vi } from "vitest";
import type { Category } from "@/types";

vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => "android" } }));

import { filterMarketplaceCategories, isExcludedMarketplaceEntry, MARKETPLACE_PACKAGE_KEYS } from "./marketplaceScope";

const category = (id: string, name: string, parentId: string | null = null): Category => ({
  id, name, parentId, slug: id, kind: "BOTH", icon: "", color: "",
});

describe("Non-medical marketplace scope", () => {
  it("offers only non-medical page types during onboarding and settings (while keeping fitness)", () => {
    expect(MARKETPLACE_PACKAGE_KEYS).toEqual([
      "dining", "takeaway", "salon", "shop", "homeservice",
      "learning", "fitness", "professional", "events", "stay", "generic",
    ]);
  });

  it("excludes medical categories and all descendants, while keeping fitness and retail", () => {
    const rows = [
      category("leaf", "General consultation", "middle"),
      category("middle", "Consultations", "c-health"),
      category("c-health", "Health & Medical"),
      category("gym", "Fitness & Wellness"),
      category("retail", "Retail"),
      category("grocery", "Kirana", "retail"),
    ];
    expect(filterMarketplaceCategories(rows).map((row) => row.id)).toEqual(["gym", "retail", "grocery"]);
  });

  it.each([
    { categoryId: "c-health-medical" },
    { packageKey: "clinic", categoryName: "Services" },
    { packageKey: "diagnostics" },
    { operatingModel: "HEALTHCARE_CONSULT" },
    { name: "CarePlus Pharmacy", categoryName: "Retail shops" },
    { displayName: "Amanora Dental Centre" },
    { subCategory: "Telemedicine" },
    { name: "Paracetamol 500mg" },
    { name: "Prescription medication pack" },
  ])("excludes healthcare and medication listings identified by distinct source fields: %j", (row) => {
    expect(isExcludedMarketplaceEntry(row)).toBe(true);
  });

  it.each([
    { name: "Sharma General Store", packageKey: "shop" },
    { name: "Hadapsar Hospitality", categoryName: "Hotels" },
    { displayName: "Priya's Bakery", categoryName: "Food & Beverage" },
    { categoryName: "Beauty & Personal Care", packageKey: "salon" },
    { name: "PowerHouse Gym", categoryName: "Fitness & Wellness", packageKey: "fitness" },
    { name: "Android Tablet 10-inch", categoryName: "Mobile & Electronics" },
    { name: "Rose Syrup 500ml", categoryName: "Kirana / Grocery" },
    { name: "Lakshmi Boys PG", categoryName: "PG & Hostels", packageKey: "stay" },
  ])("keeps general shopping, fitness, and service listings: %j", (row) => {
    expect(isExcludedMarketplaceEntry(row)).toBe(false);
  });
});
