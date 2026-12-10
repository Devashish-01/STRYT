import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * New PG owners could not add rooms: the app always counts a PG's beds (CatalogManager
 * `trackCapacity = inventoryOn || isStay`), onboarding gives a PG `residents` but not `inventory`,
 * and the database accepted a FINITE item only with `inventory`. These pins keep the app and the
 * database agreeing on that rule (the migration itself can't run in CI: no database).
 */
const read = (p: string) => readFileSync(resolve(__dirname, "../../", p), "utf8");
const sql = read("supabase/migrations/20261210010000_pg_room_counts_without_stock_tracking.sql");
const rollback = read("supabase/rollbacks/20261210010000_pg_room_counts_without_stock_tracking.rollback.sql");

describe("20261210010000_pg_room_counts_without_stock_tracking.sql", () => {
  it("accepts a counted item on a business with residents as well as with stock tracking", () => {
    expect(sql).toMatch(/seller_feature_enabled_for_write\('business', new\.business_id, 'inventory'\)\s*and not public\.seller_feature_enabled_for_write\('business', new\.business_id, 'residents'\)/);
  });

  it("keeps providers on the stock-tracking rule (they have no residents feature)", () => {
    expect(sql).toMatch(/new\.provider_id is not null and not public\.seller_feature_enabled_for_write\('provider', new\.provider_id, 'inventory'\)/);
  });

  it("refuses to turn off the last feature covering counted items", () => {
    expect(sql).toMatch(/v_counts_before and not v_counts_after/);
    expect(sql).toMatch(/v_business and 'residents' = any\(new\.enabled_features\)/);
  });

  it("keeps both functions closed to app roles, and ships a rollback restoring the old rule", () => {
    expect(sql).toMatch(/revoke all on function public\.guard_seller_catalog_inventory_mode\(\) from public, anon, authenticated;/);
    expect(sql).toMatch(/revoke all on function public\.verify_seller_feature_disable\(\) from public, anon, authenticated;/);
    expect(rollback).toMatch(/create or replace function public\.guard_seller_catalog_inventory_mode\(\)/);
    expect(rollback).not.toMatch(/'residents'/);
  });

  it("matches what the app assumes: a PG counts beds without stock tracking, and onboarding gives it residents", () => {
    const catalog = read("src/screens/business/manage/CatalogManager.tsx");
    expect(catalog).toMatch(/const trackCapacity = inventoryOn \|\| isStay;/);
    const onboard = read("src/screens/business/BusinessOnboard.tsx");
    expect(onboard).toMatch(/isStay \? \(\["residents"/);
  });
});
