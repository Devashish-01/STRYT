import { describe, it, expect, vi, beforeEach } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import en from "@/lib/i18n/en";

const mockNav = vi.fn();
const mockAppState = {
  ownedBusinessIds: [] as string[],
  ownedProviderId: null as string | null,
};

vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNav,
}));

vi.mock("@/store", () => ({
  useApp: () => mockAppState,
}));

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

vi.mock("@/components/AccountSwitcher", () => ({
  default: () => null,
}));

vi.mock("react", async (orig) => {
  const mod = await orig<typeof import("react")>();
  return {
    ...mod,
    useState: <T,>(init: T) => [typeof init === "function" ? (init as () => T)() : init, vi.fn()] as const,
  };
});

import FooterProfileTab from "./FooterProfileTab";

describe("FooterProfileTab", () => {
  beforeEach(() => {
    mockAppState.ownedBusinessIds = [];
    mockAppState.ownedProviderId = null;
    (globalThis as any).localStorage = {
      getItem: () => null,
      setItem: () => {},
    };
  });

  it("renders circular user avatar and active ring cleanly for single-account users", () => {
    const html = renderToStaticMarkup(
      createElement(FooterProfileTab, {
        profilePath: "/profile",
        active: true,
        avatarUrl: "https://example.com/u.jpg",
        avatarName: "Rajesh Sharma",
      })
    );
    expect(html).toContain("footer-profile-ring is-active");
    expect(html).toContain("https://example.com/u.jpg");
    expect(html).not.toContain("footer-profile-switch-dot");
    expect(html).not.toContain("Hold to switch");
  });

  it("shows multi-account switch badge, aria hint, and first-time pill for business/provider owners", () => {
    mockAppState.ownedBusinessIds = ["biz-1"];
    const html = renderToStaticMarkup(
      createElement(FooterProfileTab, {
        profilePath: "/business/biz-1/manage/profile",
        active: false,
        avatarName: "Sharma General Store",
        fallbackKind: "business",
      })
    );
    expect(html).toContain("footer-profile-switch-dot");
    expect(html).toContain("Hold to switch");
    expect(html).toContain("hold to switch account");
    expect(html).toContain(">S<");
  });

  it("applies green ring tone when rendered in provider console", () => {
    mockAppState.ownedProviderId = "prov-1";
    const html = renderToStaticMarkup(
      createElement(FooterProfileTab, {
        profilePath: "/provider/prov-1/manage/profile",
        active: true,
        fallbackKind: "provider",
        tone: "green",
      })
    );
    expect(html).toContain("is-active");
    expect(html).toContain("is-green");
    expect(html).toContain("footer-profile-switch-dot is-green");
  });
});
