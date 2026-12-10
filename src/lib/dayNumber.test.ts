import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { formatDayNo, indiaBusinessDate, matchesOrderQuery, upiOrderNote } from "./dayNumber";

describe("dayNumber formatting", () => {
  it("formats the daily number", () => {
    expect(formatDayNo(7)).toBe("#7");
    expect(formatDayNo(undefined)).toBe("");
    expect(formatDayNo(0)).toBe("");
  });

  it("uses the India-time day, not UTC", () => {
    // 20:00 UTC on 9 Dec is 01:30 IST on 10 Dec.
    expect(indiaBusinessDate(new Date("2026-12-09T20:00:00Z"))).toBe("2026-12-10");
    expect(indiaBusinessDate(new Date("2026-12-09T18:29:00Z"))).toBe("2026-12-09");
  });
});

describe("matchesOrderQuery", () => {
  const order = { dayNo: 7, orderCode: "ST-7KQ2M0" };
  it("matches the daily number with or without #", () => {
    expect(matchesOrderQuery(order, "7")).toBe(true);
    expect(matchesOrderQuery(order, "#7")).toBe(true);
    expect(matchesOrderQuery(order, "17")).toBe(false);
  });
  it("matches the order code forgivingly", () => {
    expect(matchesOrderQuery(order, "ST-7KQ2M0")).toBe(true);
    expect(matchesOrderQuery(order, "7kq2mo")).toBe(true);
    expect(matchesOrderQuery(order, "kq2")).toBe(true);
    expect(matchesOrderQuery(order, "xyz")).toBe(false);
    expect(matchesOrderQuery(order, "")).toBe(false);
    expect(matchesOrderQuery({ dayNo: 7 }, "KQ2M")).toBe(false);
  });
});

describe("upiOrderNote", () => {
  it("puts the daily number first and stays short", () => {
    expect(upiOrderNote({ dayNo: 7, orderCode: "ST-7KQ2M0", fallback: "STRYT order" })).toBe("STRYT #7 ST-7KQ2M0");
    expect(upiOrderNote({ dayNo: 7, fallback: "STRYT order" })).toBe("STRYT #7");
    expect(upiOrderNote({ fallback: "STRYT order" })).toBe("STRYT order");
    expect(upiOrderNote({ fallback: "x".repeat(80) }).length).toBeLessThanOrEqual(50);
  });
});

/**
 * The migration can't run in CI (no database). This pins the properties that keep it correct
 * and cheap; supabase/tests/daily_customer_numbers.test.sql checks the behaviour against a DB.
 */
describe("20261209010000_daily_customer_numbers.sql", () => {
  const read = (p: string) => readFileSync(resolve(__dirname, "../../", p), "utf8");
  const sql = read("supabase/migrations/20261209010000_daily_customer_numbers.sql");

  it("resets at midnight India time", () => {
    expect(sql).toMatch(/at time zone 'Asia\/Kolkata'\)::date/);
  });

  it("allocates under a per-shop-per-day lock", () => {
    expect(sql).toMatch(/pg_advisory_xact_lock\(hashtext\('daily_no\|' \|\| p_target_id \|\| '\|' \|\| p_business_date::text\)\)/);
  });

  it("prunes relative to today, never to the order's date", () => {
    expect(sql).toMatch(/business_date < public\.stryt_business_date\(now\(\)\) - 1/);
    expect(sql).not.toMatch(/business_date < p_business_date/);
  });

  it("runs the numbering trigger after the existing insert validators", () => {
    expect(sql).toMatch(/create trigger zz_assign_day_number\s+before insert on public\.appointments/);
    expect(sql).toMatch(/create trigger zz_assign_day_number\s+before insert on public\.queue_tokens/);
  });

  it("gives walk-ins recorded by the shop their own number", () => {
    expect(sql).toMatch(/when coalesce\(new\.is_walk_in, false\) then null else new\.customer_user_id/);
  });

  it("keeps the number table and helpers away from the app", () => {
    expect(sql).toMatch(/revoke all on table public\.daily_customer_numbers from public, anon, authenticated/);
    expect(sql).toMatch(/revoke all on function public\.assign_daily_customer_number\(text, date, text\) from public, anon, authenticated/);
    expect(sql).toMatch(/grant execute on function public\.my_day_no_at\(text\) to authenticated/);
  });

  it("ships a rollback that removes everything it adds", () => {
    const rb = read("supabase/rollbacks/20261209010000_daily_customer_numbers.rollback.sql");
    for (const obj of ["daily_customer_numbers", "my_day_no_at", "assign_daily_customer_number", "new_order_code", "order_code", "day_no"]) {
      expect(rb).toContain(obj);
    }
  });
});
