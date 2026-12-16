import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import en from "@/lib/i18n/en";

vi.mock("@/lib/i18n", () => ({
  useI18n: () => ({
    t: (key: string) => en[key as keyof typeof en] ?? key,
    lang: "en",
    setLang: vi.fn(),
  }),
}));

vi.mock("@/components/BrandLockup", () => ({
  default: () => createElement("span", null, "STRYT"),
}));

vi.mock("@/components/StreetScene", () => ({
  default: () => null,
}));

import Landing from "@/screens/Landing";

const ROOT = process.cwd();

describe("Phase 2 login-required website and routes", () => {
  it("renders Landing with Play Store, APK, login, guide and legal links using zero hardcoded feed calls", () => {
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, { initialEntries: ["/"] }, createElement(Landing)),
    );
    expect(html).toContain('href="/login"');
    expect(html).toContain("https://play.google.com/store/apps/details?id=in.stryt.app");
    expect(html).toContain("/legal/account-deletion");
    expect(html).toContain("/legal/terms-and-conditions");
    expect(html).toContain("/legal/privacy-policy");
    expect(html).toContain("/guide");

    const source = fs.readFileSync(path.join(ROOT, "src/screens/Landing.tsx"), "utf8");
    expect(source).not.toMatch(/getSupabase|discoveryService|businessService|providerService|communityService/);
  });

  it("removes GuestOrAuthLayout and routes web / to Landing, native / to Splash, and gated routes to /login", () => {
    const app = fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8");
    expect(app).not.toContain("GuestOrAuthLayout");
    expect(app).toContain('Capacitor.isNativePlatform() ? <Splash /> : <Landing />');
    expect(app).toContain('<Route path="/login" element={<Splash />} />');
    expect(app).toContain('return <Navigate to="/login" replace />;');
    expect(app).toContain('pathname === "/login"');
  });

  it("removes guest mode door from Splash, sends PhoneEntry back to /login, and disallows /login in robots.txt", () => {
    const splash = fs.readFileSync(path.join(ROOT, "src/screens/Splash.tsx"), "utf8");
    expect(splash).not.toContain("welcome_look");
    expect(splash).not.toContain('nav("/home")');

    const phone = fs.readFileSync(path.join(ROOT, "src/screens/auth/PhoneEntry.tsx"), "utf8");
    expect(phone).not.toContain('nav("/")');
    expect(phone).toContain('nav("/login")');

    const robots = fs.readFileSync(path.join(ROOT, "public/robots.txt"), "utf8");
    expect(robots).toContain("Allow: /$");
    expect(robots).toContain("Disallow: /login");
  });

  it("revokes anon user-content reads while preserving get_tracking and events insert in L12 migration", () => {
    const mig = fs.readFileSync(
      path.join(ROOT, "supabase/pending-android-update/20261216105000_revoke_anon_user_content_reads.sql"),
      "utf8",
    );
    const rb = fs.readFileSync(
      path.join(ROOT, "supabase/rollbacks/20261216105000_revoke_anon_user_content_reads.rollback.sql"),
      "utf8",
    );
    expect(mig).toContain("revoke all on table public.%I from anon");
    expect(mig).toContain("grant execute on function public.get_tracking(text) to anon, authenticated, service_role");
    expect(mig).toContain("grant insert on table public.events to anon");
    expect(rb).toContain("grant select on table public.%I to anon");
  });
});
