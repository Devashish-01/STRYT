import type { Locator, Page } from "@playwright/test";
import { expect } from "./staging";

/**
 * Opens a business or provider page and books `item` through the real booking sheet.
 * `dayOffset` 2–6 picks a date in the sheet's strip (0 = Today, 1 = Tomorrow); specs use different
 * day/time pairs so they never compete for the same slot capacity.
 */
export async function bookSlot(page: Page, opts: { target: string; item: string; dayOffset: number; time: string; note: string }): Promise<string> {
  await page.goto(opts.target);
  const bookBtn = page.getByRole("button", { name: /Book Appointment/ }).first();
  await expect(bookBtn).toBeVisible({ timeout: 25_000 });
  await bookBtn.click();
  await page.getByRole("button", { name: new RegExp(`^${escapeRe(opts.item)} ₹`) }).click();
  await pickDay(page, opts.dayOffset);
  const preferred = page.getByRole("button", { name: new RegExp(`^${escapeRe(opts.time)}\\b`) });
  await expect(preferred).toBeVisible({ timeout: 15_000 });
  let chosenTime = opts.time;
  if (await preferred.isDisabled()) {
    const open = page.locator("button:not([disabled])").filter({ hasText: /^\d+:\d+ [AP]M\b/ }).first();
    await expect(open).toBeVisible({ timeout: 15_000 });
    chosenTime = ((await open.innerText()).match(/^\d+:\d+ [AP]M/) ?? [opts.time])[0];
    await open.click();
  } else {
    await preferred.click();
  }
  await page.getByPlaceholder(/Describe your requirement|Stylist preference/i).fill(opts.note);
  await page.getByRole("button", { name: new RegExp(`^Confirm Booking · ${escapeRe(chosenTime)}`) }).click();
  return chosenTime;
}

export async function pickDay(page: Page, dayOffset: number) {
  if (dayOffset < 2) {
    await page.getByRole("button", { name: dayOffset === 0 ? "Today" : "Tomorrow", exact: true }).click();
    return;
  }
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const label = `${d.getDate()} ${d.toLocaleDateString("en-US", { weekday: "short" })}`;
  await page.getByRole("button", { name: label, exact: true }).click();
}

/** "Mon, Sep 21" as the app writes date labels. */
export function dateLabel(dayOffset: number) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** The owner console's card for one booking, found by the customer's unique note. */
export const bookingCard = (page: Page, note: string) => page.locator("div.card.queue-row-enter").filter({ hasText: note });

export async function expectToast(page: Page, text: string | RegExp) {
  await expect(page.getByText(text).first()).toBeVisible();
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A customer's booking card on /appointments. Cards are collapsed by default and the note is inside the
 * dropdown, so open every collapsed card until the one with this note is on screen.
 */
export async function customerBooking(page: Page, note: string, alsoText?: string): Promise<Locator> {
  let card = page.locator("div.card.queue-row-enter").filter({ hasText: note });
  if (alsoText) card = card.filter({ hasText: alsoText });
  await expect(async () => {
    const collapsed = page.locator('div.card.queue-row-enter [role="button"][aria-expanded="false"]');
    for (let left = await collapsed.count(); left > 0; left--) await collapsed.first().click({ timeout: 3_000 });
    await expect(card.last()).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 25_000 });
  return card.last();
}
