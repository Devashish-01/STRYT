import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import en from "@/lib/i18n/en";

vi.mock("@/lib/i18n", () => ({
  useI18n: () => ({
    t: (k: string) => en[k] ?? k,
    tf: (k: string, params: Record<string, string | number>) => {
      let s = en[k] ?? k;
      for (const [pk, pv] of Object.entries(params)) s = s.replace(`{${pk}}`, String(pv));
      return s;
    },
  }),
}));

vi.mock("@/store", () => ({
  useApp: () => ({ isOffline: false }),
}));

vi.mock("@/components/GuestSignInPrompt", () => ({
  default: ({ message }: { message: string }) => createElement("div", null, message),
}));

import AvatarRing from "@/components/AvatarRing";
import BusinessHeaderCard from "./BusinessHeaderCard";
import ProviderHeaderCard from "./ProviderHeaderCard";
import { Briefcase, Package } from "@/components/Icons";

describe("Distinct Business and Provider profile headers", () => {
  it("supports circular default and rounded-square storefront radius on AvatarRing", () => {
    const circleHtml = renderToStaticMarkup(
      createElement(AvatarRing, { size: 78, children: createElement("span", null, "C") })
    );
    expect(circleHtml).toContain("border-radius:50%");

    const squareHtml = renderToStaticMarkup(
      createElement(AvatarRing, {
        size: 72,
        ringPadding: 3,
        radius: 19,
        children: createElement("span", null, "B"),
      })
    );
    expect(squareHtml).toContain("border-radius:19px");
    expect(squareHtml).toContain("border-radius:16px");
  });

  it("renders BusinessHeaderCard with storefront cover, rounded-square badge, scorecard, offer & fulfillment chips", () => {
    const html = renderToStaticMarkup(
      createElement(BusinessHeaderCard, {
        title: "Fresh Oven Bakery",
        category: "Cafe & Bakery",
        coverImage: "https://example.com/cover.jpg",
        logoUrl: "https://example.com/logo.jpg",
        isVerified: true,
        statusPill: { open: true, label: "Open now", pulse: true },
        locationLine: "MG Road, Pune · 0.6 km",
        hoursLine: "8:00 AM - 10:00 PM",
        offerText: "20% off sourdough after 6 PM",
        fulfillmentChips: [
          { id: "delivery", label: "Free delivery", icon: createElement(Package, { size: 11 }) },
        ],
        bio: "Wood-fired neighborhood bakery.",
        tags: ["Fresh Bread", "Cakes"],
        hasLiveStory: true,
        stats: [
          { id: "catalog", value: "24", label: "Menu", tabTarget: "catalog" },
          { id: "rating", value: "4.9★", label: "42 reviews", tabTarget: "reviews" },
          { id: "photos", value: "8", label: "Photos", tabTarget: "work" },
        ],
        onSelectStatTab: vi.fn(),
        quickTags: [],
        isGuest: false,
        isOwner: false,
        following: false,
        onToggleFollow: vi.fn(),
        onMessage: vi.fn(),
        conversionCta: { label: "Order Now", icon: createElement(Package, { size: 15 }), onClick: vi.fn() },
      })
    );

    expect(html).toContain("pf-biz-head");
    expect(html).toContain("pf-biz-cover");
    expect(html).toContain("border-radius:19px");
    expect(html).toContain("pf-biz-scorecard");
    expect(html).toContain("20% off sourdough after 6 PM");
    expect(html).toContain("Free delivery");
    expect(html).toContain("Order Now");
    expect(html).not.toContain("pf-prov-head");
    expect(html).not.toContain("pf-ig-head");
  });

  it("renders ProviderHeaderCard with trust band, presence dot, rate, credential tiles, skills & vouches", () => {
    const html = renderToStaticMarkup(
      createElement(ProviderHeaderCard, {
        title: "Ramesh Kulkarni",
        category: "Electrician • Wiring",
        avatarUrl: "https://example.com/pro.jpg",
        isVerified: true,
        isOnline: true,
        statusPill: { open: true, label: "⚡ Free till 5:00 PM", pulse: true },
        startingPriceLabel: "From ₹299",
        responseTime: "Replies in 15m",
        locationLine: "Serves within 6 km",
        hoursLine: "9 AM - 8 PM",
        bio: "Licensed electrician with 10+ years of home repair experience.",
        skills: ["MCB Repair", "Inverter Setup", "Fan Install", "Concealed Wiring", "Earthing", "Lighting"],
        vouchCount: 7,
        vouchAvatars: [{ id: "u1", avatar: "https://example.com/u1.jpg" }],
        hasLiveStory: false,
        stats: [
          { id: "jobs", value: "64", label: "Jobs done", tabTarget: "about" },
          { id: "rating", value: "4.8★", label: "19 reviews", tabTarget: "reviews" },
          { id: "area", value: "6 km", label: "Service area", tabTarget: "about" },
        ],
        onSelectStatTab: vi.fn(),
        quickTags: [],
        isGuest: false,
        isOwner: false,
        following: true,
        onToggleFollow: vi.fn(),
        onMessage: vi.fn(),
        conversionCta: { label: "Manage jobs", icon: createElement(Briefcase, { size: 15 }), onClick: vi.fn() },
      })
    );

    expect(html).toContain("pf-prov-head");
    expect(html).toContain("pf-prov-band");
    expect(html).toContain("pf-prov-presence is-online");
    expect(html).toContain("From ₹299");
    expect(html).toContain("Replies in 15m");
    expect(html).toContain("pf-prov-credentials");
    expect(html).toContain("MCB Repair");
    expect(html).toContain("+1 more");
    expect(html).toContain("7 neighbors vouch for Ramesh");
    expect(html).not.toContain("pf-biz-cover");
    expect(html).not.toContain("pf-ig-head");
  });

  it("omits starting rate pill when startingPriceLabel is absent and renders up to 6 vouch avatars", () => {
    const html = renderToStaticMarkup(
      createElement(ProviderHeaderCard, {
        title: "Meera Kulkarni",
        category: "Personal Trainer",
        startingPriceLabel: undefined,
        hasLiveStory: false,
        vouchCount: 6,
        vouchAvatars: Array.from({ length: 7 }, (_, i) => ({
          id: `u${i + 1}`,
          avatar: `https://example.com/u${i + 1}.jpg`,
        })),
        stats: [
          { id: "jobs", value: "12", label: "Jobs done", tabTarget: "about" },
          { id: "rating", value: "New", label: "Reviews", tabTarget: "reviews" },
          { id: "area", value: "5 km", label: "Service area", tabTarget: "about" },
        ],
        onSelectStatTab: vi.fn(),
        quickTags: [],
        isGuest: false,
        isOwner: false,
        following: false,
        onToggleFollow: vi.fn(),
        onMessage: vi.fn(),
      })
    );

    expect(html).not.toContain("pf-prov-rate-pill");
    expect(html.match(/pf-prov-vouch-avatar(?=["\s])/g)?.length).toBe(6);
    expect(html).toContain("u6.jpg");
    expect(html).not.toContain("u7.jpg");
  });
});
