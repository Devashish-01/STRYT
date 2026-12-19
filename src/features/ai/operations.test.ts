import { describe, expect, it, vi } from "vitest";
import type { AppointmentRecord } from "@/types/console";
import type { Draft } from "./assistantTools";
import {
  checkedMenu,
  inPeriod,
  matchingRows,
  menuRows,
  paidTotal,
  privateTranscript,
} from "./operations";

// 2026-12-18 12:00 IST (a Friday).
const NOW = Date.parse("2026-12-18T06:30:00Z");

describe("AI catalogue rows", () => {
  it("reads one item per line or comma and keeps only whole rupee prices", () => {
    expect(menuRows("Tea|20\nCoffee | ₹30\nSamosa|\nThali|12.5")).toEqual([
      { name: "Tea", price: "20" },
      { name: "Coffee", price: "30" },
      { name: "Samosa", price: "" },
      { name: "Thali", price: "" },
    ]);
    expect(menuRows("Tea|20, Coffee|INR 30; Lassi|40")).toEqual([
      { name: "Tea", price: "20" },
      { name: "Coffee", price: "30" },
      { name: "Lassi", price: "40" },
    ]);
  });

  it("drops a price when a line has extra fields and caps the list at 20", () => {
    expect(menuRows("Tea|20|extra")).toEqual([{ name: "Tea", price: "" }]);
    const many = Array.from({ length: 30 }, (_, i) => `Item ${i}|${i + 1}`);
    expect(menuRows(many.join("\n"))).toHaveLength(20);
  });

  it("accepts only complete, unique, positive rows", () => {
    expect(checkedMenu([{ name: " Tea ", price: "20" }])).toEqual([
      { name: "Tea", price: 20 },
    ]);
    for (
      const rows of [
        [],
        [{ name: "", price: "20" }],
        [{ name: "Tea", price: "" }],
        [{ name: "Tea", price: "0" }],
        [{ name: "Tea", price: "2.5" }],
        [{ name: "Tea", price: "1000001" }],
        [{ name: "x".repeat(101), price: "5" }],
        [{ name: "Tea", price: "5" }, { name: "tea", price: "6" }],
      ]
    ) {
      expect(() => checkedMenu(rows)).toThrow();
    }
  });
});

describe("AI record periods (IST)", () => {
  it("matches today, tomorrow, week and month in India time", () => {
    expect(inPeriod("2026-12-18T18:00:00Z", "today", NOW)).toBe(true); // 23:30 IST
    expect(inPeriod("2026-12-18T19:00:00Z", "today", NOW)).toBe(false); // 00:30 IST next day
    expect(inPeriod("2026-12-18T19:00:00Z", "tomorrow", NOW)).toBe(true);
    expect(inPeriod("2026-12-14T00:00:00Z", "week", NOW)).toBe(true); // Monday
    expect(inPeriod("2026-12-13T12:00:00Z", "week", NOW)).toBe(false); // Sunday before
    expect(inPeriod("2026-12-01T00:00:00Z", "month", NOW)).toBe(true);
    expect(inPeriod("2026-11-30T12:00:00Z", "month", NOW)).toBe(false);
    expect(inPeriod("2020-01-01T00:00:00Z", "all", NOW)).toBe(true);
  });

  it("filters by status or payment state and sums only paid amounts", ({ onTestFinished }) => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(NOW);
    onTestFinished(() => { clock.mockRestore(); });
    const row = (over: Partial<AppointmentRecord>) =>
      ({
        scheduledForISO: new Date(NOW).toISOString(),
        status: "PENDING",
        paymentStatus: "UNPAID",
        paymentAmount: null,
        ...over,
      }) as AppointmentRecord;
    const rows = [
      row({ status: "COMPLETED", paymentStatus: "PAID", paymentAmount: 250 }),
      row({ status: "PENDING" }),
      row({ status: "COMPLETED", paymentStatus: "PAID", paymentAmount: 100 }),
    ];
    const draft = (filter: string) =>
      ({ period: "today", filter } as Draft);
    expect(matchingRows(rows, draft("PAID"))).toHaveLength(2);
    expect(matchingRows(rows, draft("PENDING"))).toHaveLength(1);
    expect(matchingRows(rows, draft(""))).toHaveLength(3);
    expect(paidTotal(rows)).toBe(350);
  });
});

describe("saved AI history", () => {
  it("keeps only the last ten prompts and model drafts", () => {
    const turns = Array.from({ length: 12 }, (_, i) => ({
      prompt: "q" + i,
      draft: { answer: "a" + i } as Draft,
      records: ["private booking"],
      cards: [{ name: "x", path: "/x" }],
    }));
    const saved = privateTranscript(turns);
    expect(saved).toHaveLength(10);
    expect(saved[0].prompt).toBe("q2");
    expect(JSON.stringify(saved)).not.toContain("private booking");
  });
});
