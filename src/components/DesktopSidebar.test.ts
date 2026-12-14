import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import en from "@/lib/i18n/en";

vi.mock("@/store", () => ({
  useApp: () => ({
    user: { id: "u1", name: "Asha", area: "Kharadi" },
    activeContext: { type: "customer", id: "u1", name: "Asha" },
    chatUnread: 0,
    notifUnread: 0,
    signOut: vi.fn(),
    manageableBusinessIds: [],
    ownedProviderId: null,
    isGuest: false,
  }),
}));
vi.mock("@/lib/i18n", () => ({ useI18n: () => ({ t: (key: string) => en[key as keyof typeof en] ?? key }) }));
vi.mock("@/hooks/useRequireAuth", () => ({ useRequireAuth: () => (run: () => void) => run }));
vi.mock("@/features/ambient/useAmbientTheme", () => ({ useAmbientTheme: () => ({ lampGlow: false }) }));
vi.mock("@/hooks/useApi", () => ({ useQuery: () => ({ data: undefined }) }));
vi.mock("@/lib/businessAccess", () => ({ useSidebarBusinessAccess: () => undefined }));
vi.mock("@/services", () => ({ businessService: {}, deliveryService: {}, notificationService: {}, providerService: {} }));
vi.mock("@/components/RoleSwitcher", () => ({ default: () => null }));
vi.mock("@/components/BrandLockup", () => ({ default: () => null }));
vi.mock("@/components/common", () => ({ SafeImg: () => null }));

import DesktopSidebar from "./DesktopSidebar";

/** The labels the sidebar marks as the current page, at a given address. */
function currentItems(address: string): string[] {
  const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [address] }, createElement(DesktopSidebar)));
  return [...html.matchAll(/<a [^>]*aria-current="page"[^>]*>.*?<span class="grow text-left">([^<]+)<\/span>/g)].map((m) => m[1]);
}

describe("DesktopSidebar", () => {
  it("marks only Community on the community feed", () => {
    expect(currentItems("/community-hub")).toEqual(["Community"]);
  });

  it("marks only bulk buys on the bulk buys view", () => {
    expect(currentItems("/community-hub?view=deals")).toEqual(["Bulk &amp; group buys"]);
  });
});
