import { describe, expect, it } from "vitest";
import {
  buildBusinessStats,
  buildProviderStats,
  resolveStorefrontPayLabel,
  splitLiveAndHighlightedStories,
} from "./storefrontProfileHelpers";
import type { Story } from "@/types";

const t = (k: string) =>
  (
    {
      new_word: "New",
      review_suffix_one: "review",
      reviews_suffix: "reviews",
      rating_label: "Rating",
      bon_step_photos: "Photos",
      jobs_done_label: "Jobs done",
      service_area_label: "Service area",
      pay_now: "Pay now",
    } as Record<string, string>
  )[k] ?? k;

const tf = (k: string, vars: Record<string, string | number>) =>
  k === "pay_amount_now" ? `Pay ₹${vars.amount} now` : k;

function makeStory(overrides: Partial<Story> = {}): Story {
  return {
    id: "s1",
    authorName: "Shop",
    authorAvatar: "",
    authorType: "business",
    image: "https://example.com/s.jpg",
    caption: "Offer",
    postedAt: "1h ago",
    expiresInHrs: 24,
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    cta: "None",
    viewed: false,
    tapTarget: "/business/b1",
    ...overrides,
  };
}

describe("storefrontProfileHelpers", () => {
  it("splits live stories from saved highlights accurately", () => {
    const now = 1_700_000_000_000;
    const rows = [
      makeStory({ id: "live-only", expiresAt: new Date(now + 10_000).toISOString(), isHighlighted: false }),
      makeStory({ id: "both", expiresAt: new Date(now + 20_000).toISOString(), isHighlighted: true }),
      makeStory({ id: "hl-expired", expiresAt: new Date(now - 10_000).toISOString(), isHighlighted: true }),
    ];

    const { liveStories, highlights } = splitLiveAndHighlightedStories(rows, now);
    expect(liveStories.map((s) => s.id)).toEqual(["live-only", "both"]);
    expect(highlights.map((s) => s.id)).toEqual(["both", "hl-expired"]);
  });

  it("formats pay labels for settled vs unpaid balances", () => {
    expect(resolveStorefrontPayLabel({ payableAmount: 250, t, tf })).toBe("Pay ₹250 now");
    expect(resolveStorefrontPayLabel({ payableAmount: 0, t, tf })).toBe("Pay now");
    expect(resolveStorefrontPayLabel({ payableAmount: null, t, tf })).toBe("Pay now");
  });

  it("builds 3 uniform inline stats for Business and Provider", () => {
    const bizStats = buildBusinessStats(
      { catalog: [{ id: "1" } as any, { id: "2" } as any], ratingAvg: 4.8, ratingCount: 12 },
      "Products",
      5,
      t
    );
    expect(bizStats).toEqual([
      { id: "catalog", value: "2", label: "Products", tabTarget: "catalog" },
      { id: "rating", value: "4.8★", label: "12 reviews", tabTarget: "reviews" },
      { id: "photos", value: "5", label: "Photos", tabTarget: "work" },
    ]);

    const provStats = buildProviderStats(
      { jobsDone: 18, ratingAvg: 0, ratingCount: 0, serviceRadiusKm: 6 },
      t
    );
    expect(provStats).toEqual([
      { id: "jobs", value: "18", label: "Jobs done", tabTarget: "about" },
      { id: "rating", value: "New", label: "Rating", tabTarget: "reviews" },
      { id: "area", value: "6 km", label: "Service area", tabTarget: "about" },
    ]);
  });
});
