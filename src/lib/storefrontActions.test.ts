import { describe, it, expect } from "vitest";
import { resolveStorefrontActions } from "./storefrontActions";
import type { Business } from "@/types/marketplace";

describe("Dynamic Storefront Action Engine", () => {
  const dummyT = (k: string) => k;

  it("resolves grocery / kirana shop as commerce with delivery / pickup and no appointment text", () => {
    const kirana: Business = {
      id: "biz-kirana-1",
      name: "Sharma General Store",
      categoryName: "Groceries & Essentials",
      subCategory: "Daily Needs",
      deliveryEnabled: true,
      isOpenNow: true,
      catalog: [{ id: "item-1", name: "Amul Milk 1L", price: 30, stockStatus: "IN_STOCK" }],
    } as unknown as Business;

    const res = resolveStorefrontActions(kirana, dummyT);

    expect(res.isCommerce).toBe(true);
    expect(res.operatingModel).toBe("RETAIL_COMMERCE");
    expect(res.canDeliver).toBe(true);
    expect(res.canBookSlot).toBe(false);
    expect(res.ctaIcon).toBe("cart");
    expect(res.ownerManagementLabel).toBe("orders_and_fulfillment");
    expect(res.ownerManagementPath).toBe("/business/biz-kirana-1/manage/deliveries");
  });

  it("resolves salon / beauty parlour as service appointment with time booking", () => {
    const salon: Business = {
      id: "biz-salon-1",
      name: "Looks Unisex Salon",
      categoryName: "Beauty & Personal Care",
      subCategory: "Salon",
      isOpenNow: true,
      bookingsEnabled: true,
      catalog: [{ id: "srv-1", name: "Haircut", price: 250, stockStatus: "IN_STOCK" }],
    } as unknown as Business;

    const res = resolveStorefrontActions(salon, dummyT);

    expect(res.isCommerce).toBe(false);
    expect(res.operatingModel).toBe("SERVICE_APPOINTMENT");
    expect(res.canBookSlot).toBe(true);
    expect(res.ctaIcon).toBe("clock");
    expect(res.ownerManagementLabel).toBe("view_appointments");
    expect(res.ownerManagementPath).toBe("/business/biz-salon-1/manage/appointments");
  });

  it("resolves retail boutique as commerce with product ordering", () => {
    const boutique: Business = {
      id: "biz-boutique-1",
      name: "Kala Clothing Studio",
      categoryName: "Retail Shops",
      subCategory: "Clothing",
      isOpenNow: true,
      deliveryEnabled: true,
      catalog: [{ id: "item-2", name: "Cotton Kurta", price: 999, stockStatus: "IN_STOCK" }],
    } as unknown as Business;

    const res = resolveStorefrontActions(boutique, dummyT);

    expect(res.isCommerce).toBe(true);
    expect(res.operatingModel).toBe("RETAIL_COMMERCE");
    expect(res.canDeliver).toBe(true);
    expect(res.canBookSlot).toBe(false);
  });
});

describe("configured shop features", () => {
  it("removes pickup, delivery, bookings, and queue even when old flags are enabled", () => {
    const listing = {
      id: "shop-1", packageKey: "shop", featuresConfigured: true, enabledFeatures: [],
      bookingsEnabled: true, deliveryEnabled: true,
      fulfillmentCapabilities: { delivery: true, pickup: true, queue: true },
    } as unknown as Business;
    const actions = resolveStorefrontActions(listing, (key) => key);
    expect(actions).toMatchObject({ canPickup: false, canDeliver: false, canBookSlot: false, canJoinQueue: false });
  });

  it("allows selected bookings and pickup for a configured shop", () => {
    const listing = {
      id: "shop-2", packageKey: "shop", featuresConfigured: true, enabledFeatures: ["bookings", "catalog"],
    } as unknown as Business;
    const actions = resolveStorefrontActions(listing, (key) => key);
    expect(actions).toMatchObject({ canPickup: true, canDeliver: false, canBookSlot: true, canJoinQueue: false });
  });

  it("resolves stay / PG listings as visit-booking storefronts rather than retail delivery", () => {
    const pg = {
      id: "pg-1",
      name: "Sunrise Boys PG",
      categoryId: "c-stay-boys",
      packageKey: "stay",
      featuresConfigured: true,
      enabledFeatures: ["catalog", "bookings", "payments", "residents", "qna", "portfolio"],
    } as unknown as Business;
    const actions = resolveStorefrontActions(pg, (key) => key);
    expect(actions).toMatchObject({
      isCommerce: false,
      operatingModel: "SERVICE_APPOINTMENT",
      canBookSlot: true,
      canDeliver: false,
      primaryCtaLabel: "Schedule a Visit",
    });
  });
});

describe("pickup", () => {
  const withCatalogue = (packageKey: string, operatingModel: string) => ({
    id: "b1", packageKey, operatingModel, featuresConfigured: true, enabledFeatures: ["catalog", "bookings"],
    fulfillmentCapabilities: { pickup: true },
  }) as unknown as Business;

  it.each([
    ["stay", "SERVICE_APPOINTMENT"], ["learning", "BATCH_OR_SESSION"], ["salon", "SERVICE_APPOINTMENT"],
  ])("is not offered by a %s listing even though the database marks it", (packageKey, model) => {
    expect(resolveStorefrontActions(withCatalogue(packageKey, model), (key) => key).canPickup).toBe(false);
  });

  it("is offered by a listing that sells food or goods", () => {
    expect(resolveStorefrontActions(withCatalogue("dining", "FOOD_DINING_TAKEAWAY"), (key) => key).canPickup).toBe(true);
    expect(resolveStorefrontActions(withCatalogue("shop", "RETAIL_COMMERCE"), (key) => key).canPickup).toBe(true);
  });
});
