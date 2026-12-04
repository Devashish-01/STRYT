import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../fixtures/staging";
import { BUSINESS, PROVIDER } from "../../../scripts/staging/personas.mjs";

async function openConsoleSettings(page: Page, base: string, home: Locator) {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(`${base}/settings`);
  const switcher = page.getByRole("dialog", { name: /^Switch to / });
  await expect(switcher.or(home).first()).toBeVisible();
  if (await switcher.isVisible()) await switcher.getByRole("button", { name: "Switch", exact: true }).click();
  await expect(home).toBeVisible();
  await page.evaluate(() => document.documentElement.style.setProperty("--safe-area-bottom", "24px"));
  await page.addStyleTag({ content: ".manage-home-label, .provider-nav-home-label { font-size: 16px; }" });
}

async function expectSeparatedLabel(home: Locator, icon: Locator, label: Locator) {
  const [hit, picture, caption] = await Promise.all([home.boundingBox(), icon.boundingBox(), label.boundingBox()]);
  if (!hit || !picture || !caption) throw new Error("Home has no visible icon, label or tap target");
  expect(caption.y - (picture.y + picture.height)).toBeGreaterThanOrEqual(4);
  expect(caption.y + caption.height).toBeLessThanOrEqual(hit.y + hit.height);
  expect(hit.height).toBeGreaterThanOrEqual(44);
}

test("Business Home label clears the raised button on a narrow screen", async ({ owner }) => {
  const base = `/business/${BUSINESS.id}/manage`;
  const home = owner.locator(".manage-home-hit");
  await openConsoleSettings(owner, base, home);
  await expectSeparatedLabel(home, home.locator(".manage-home-circle"), home.getByText("Home", { exact: true }));
});

test("Provider Home label clears the icon on a narrow screen", async ({ provider }) => {
  const base = `/provider/${PROVIDER.id}/manage`;
  const home = provider.getByRole("navigation", { name: "Provider console" }).getByRole("button", { name: "Home", exact: true });
  await openConsoleSettings(provider, base, home);
  await expectSeparatedLabel(home, home.locator(".provider-nav-icon"), home.getByText("Home", { exact: true }));
});
