import fs from "node:fs";
import path from "node:path";
import { test as base, expect, type Page, type Browser } from "@playwright/test";
import { PERSONAS } from "../../../scripts/staging/personas.mjs";

export const PRODUCTION_REF = "gnswxlfmcwyhmzlfipql";

export type StagingEnv = {
  VITE_SUPABASE_URL: string;
  VITE_SUPABASE_ANON_KEY: string;
  STAGING_REF: string;
  STAGING_TEST_OTP: string;
};

/** Reads .env.staging and refuses anything that isn't the staging project. */
export function loadStagingEnv(root = process.cwd()): StagingEnv {
  const file = path.join(root, ".env.staging");
  if (!fs.existsSync(file)) throw new Error("REFUSED: .env.staging is missing — run node scripts/staging/setup-staging-auth.mjs");
  const env: Record<string, string> = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2];
  }
  const e = env as StagingEnv;
  if (!e.STAGING_REF || e.STAGING_REF === PRODUCTION_REF) throw new Error("REFUSED: STAGING_REF is missing or is production");
  if (!e.VITE_SUPABASE_URL?.includes(e.STAGING_REF) || e.VITE_SUPABASE_URL.includes(PRODUCTION_REF)) {
    throw new Error("REFUSED: VITE_SUPABASE_URL in .env.staging is not the staging project");
  }
  if (!/^\d{6}$/.test(e.STAGING_TEST_OTP ?? "")) throw new Error("REFUSED: STAGING_TEST_OTP missing");
  return e;
}

export type PersonaKey = "customer1" | "customer2" | "owner1" | "staff_queue" | "staff_appointments" | "provider1" | "admin1";

export function persona(key: PersonaKey) {
  const p = PERSONAS.find((x: { key: string }) => x.key === key);
  if (!p) throw new Error(`unknown persona ${key}`);
  return p as { key: PersonaKey; id: string; phone: string; name: string; alias: string; roles: string[] };
}

/**
 * Signs a phone number in against the Staging Supabase GoTrue test-OTP endpoint
 * (configured by scripts/staging/setup-staging-auth.mjs) and hydrates the browser's
 * Supabase + tokenStore storage before navigating to any `stryt_return_to` target.
 * Keeps production runtime auth (Firebase Phone Auth) unmodified.
 */
export async function signInWithStagingPhone(
  page: Page,
  phone: string,
  opts: { allowOnboarding?: boolean } = {},
) {
  const env = loadStagingEnv();
  const headers = { apikey: env.VITE_SUPABASE_ANON_KEY, "Content-Type": "application/json" };

  const otpRes = await page.request.post(`${env.VITE_SUPABASE_URL}/auth/v1/otp`, {
    headers,
    data: { phone },
  });
  expect(otpRes.ok(), `staging otp send for ${phone}`).toBe(true);

  const verifyRes = await page.request.post(`${env.VITE_SUPABASE_URL}/auth/v1/verify`, {
    headers,
    data: { phone, token: env.STAGING_TEST_OTP, type: "sms" },
  });
  expect(verifyRes.ok(), `staging otp verify for ${phone}`).toBe(true);
  const session = await verifyRes.json();
  expect(session?.access_token, "staging session access_token").toBeTruthy();

  if (!page.url().startsWith("http://localhost:")) {
    await page.goto("/legal");
  }

  const dest = await page.evaluate(
    ({ ref, s }) => {
      localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s));
      localStorage.setItem("naya_access", s.access_token);
      if (s.refresh_token) localStorage.setItem("naya_refresh", s.refresh_token);
      const next = sessionStorage.getItem("stryt_return_to");
      sessionStorage.removeItem("stryt_return_to");
      return next && next !== "/" && next !== "/home" && !next.startsWith("/auth") ? next : "/home";
    },
    { ref: env.STAGING_REF, s: session },
  );

  await page.goto(dest);
  if (!opts.allowOnboarding) {
    await expect(page).not.toHaveURL(/\/auth\/(otp|phone|onboard|terms)/, { timeout: 30_000 });
  }
}

/** Signs a synthetic persona in on Staging and returns to any pending return_to destination. */
export async function signIn(page: Page, key: PersonaKey) {
  await signInWithStagingPhone(page, persona(key).phone);
}

/** A fresh browser context signed in as the persona (each actor gets its own storage). */
export async function personaPage(browser: Browser, key: PersonaKey, contextOptions = {}) {
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  await signIn(page, key);
  return { context, page };
}

type Personas = {
  guest: Page;
  customer: Page;
  customer2: Page;
  owner: Page;
  staffQueue: Page;
  staffAppointments: Page;
  provider: Page;
  admin: Page;
};

/**
 * Each persona signs in once per worker through the OTP screen; its storage state is saved to
 * .auth/staging-<persona>.json and reused by every test's fresh context. Sessions older than 40 minutes are
 * signed in again, so no context ever loads an expired access token and rotates a refresh token another
 * context still holds.
 */
const SESSION_MAX_AGE_MS = 40 * 60 * 1000;
const signedInAt = new Map<PersonaKey, number>();
// A reseed deletes and recreates the auth users, which invalidates every saved session.
const RESEED_MARKER = path.join(process.cwd(), ".auth", "staging-seeded-at");

export async function stateFor(browser: Browser, key: PersonaKey) {
  const file = path.join(process.cwd(), ".auth", `staging-${key}.json`);
  // Reuse a saved session across runs while it is fresh and newer than the last reseed (fewer OTP sign-ins, which
  // staging auth rate-limits).
  const savedAt = fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0;
  const seededAt = fs.existsSync(RESEED_MARKER) ? fs.statSync(RESEED_MARKER).mtimeMs : 0;
  const at = signedInAt.get(key) ?? (savedAt > seededAt ? savedAt : undefined);
  if (!at || Date.now() - at > SESSION_MAX_AGE_MS || !fs.existsSync(file)) {
    // The runner applies the project's `use` options (device, baseURL) to browser.newContext.
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await signIn(page, key);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await context.storageState({ path: file });
    await context.close();
    signedInAt.set(key, Date.now());
  }
  return file;
}

/** A fresh browser context for the persona (guest = no session). */
export async function openAs(browser: Browser, key: PersonaKey | "guest") {
  const storageState = key === "guest" ? { cookies: [], origins: [] } : await stateFor(browser, key);
  const context = await browser.newContext({ storageState });
  const page = await context.newPage();
  return { context, page };
}

function personaFixture(key: PersonaKey | "guest") {
  return async ({ browser }: { browser: Browser }, use: (p: Page) => Promise<void>) => {
    const { context, page } = await openAs(browser, key);
    await use(page);
    await context.close();
  };
}

export const test = base.extend<Personas>({
  guest: personaFixture("guest"),
  customer: personaFixture("customer1"),
  customer2: personaFixture("customer2"),
  owner: personaFixture("owner1"),
  staffQueue: personaFixture("staff_queue"),
  staffAppointments: personaFixture("staff_appointments"),
  provider: personaFixture("provider1"),
  admin: personaFixture("admin1"),
});
export { expect };

/**
 * Opens a console or delivery route, accepting the PartSwitchSheet confirmation
 * when the session currently holds a different identity hat (e.g. Personal).
 */
export async function gotoConsole(page: Page, url: string) {
  await page.goto(url);
  const switcher = page.getByRole("dialog", { name: /^Switch to / });
  const switchBtn = switcher.getByRole("button", { name: "Switch", exact: true });
  await page
    .waitForFunction(
      () =>
        document.querySelectorAll(".skel").length === 0 &&
        Boolean(document.querySelector('[role="dialog"], h1, h2, .card, .btn, header, nav')),
      null,
      { timeout: 25_000 },
    )
    .catch(() => {});
  if (await switchBtn.isVisible().catch(() => false)) {
    await switchBtn.click();
    await expect(switcher).toHaveCount(0);
  }
}

/** Dismisses the auto-opened "Last 12 hours across your hats" modal if it appears on load. */
export async function dismissRecentHatsIfOpen(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
  const recent = page.getByRole("dialog", { name: "Last 12 hours across your hats" });
  if (await recent.isVisible({ timeout: 1_500 }).catch(() => false)) {
    await page.keyboard.press("Escape");
    await expect(recent).toHaveCount(0);
  }
}

/**
 * Marks a test blocked by a known, logged bug (archive/docs/gaps/GAP_LEDGER.csv). It is reported as fixme and skipped;
 * E2E_RUN_FIXME=1 runs these tests anyway, to prove a bug still reproduces or that a fix closed it.
 */
export const knownBug = (reason: string) => test.fixme(process.env.E2E_RUN_FIXME !== "1", reason);

/**
 * Cross-person propagation: reloads `page` until `locator()` is visible. Another persona's action (often applied
 * optimistically on their screen first) reaches this persona's screen only after the server write lands.
 */
export async function expectAfterReload(
  page: Page,
  locator: () => ReturnType<Page["locator"]> | Promise<ReturnType<Page["locator"]>>,
  timeout = 60_000,
) {
  await expect
    .poll(
      async () => {
        await page.reload();
        await expect(page.locator(".skel")).toHaveCount(0, { timeout: 25_000 }).catch(() => {});
        const target = await Promise.resolve(locator()).catch(() => null);
        if (!target) return false;
        // Each attempt waits for the screen's data to arrive before deciding to reload again.
        return target.first().waitFor({ state: "visible", timeout: 10_000 }).then(() => true, () => false);
      },
      { timeout, intervals: [500, 1_000, 2_000] },
    )
    .toBe(true);
}

/** A short unique suffix so every test creates its own records. */
export const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
