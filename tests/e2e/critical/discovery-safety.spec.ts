import { test, expect, uid, expectAfterReload } from "../fixtures/staging";
import { BUSINESS, PROVIDER, PERSONAS } from "../../../scripts/staging/personas.mjs";

const CUSTOMER2 = PERSONAS.find((p: { key: string }) => p.key === "customer2");

// Flows 1.3 (Map), 1.4 (Categories), 9.4 (Vouch toggle), and 9.5 (Bookmarks & Custom Lists).
test("discovery & trust: categories browse, map canvas filters, vouch toggle, and bookmark/list save", async ({
  customer,
}) => {
  test.slow();
  const listName = `E2E List ${uid()}`;

  // 1.4 Categories -> category listing shows Test Salon One.
  await customer.goto("/categories");
  const catBtn = customer.locator("button.card-interactive").filter({ hasText: /Beauty|Salon/i }).first();
  await expect(catBtn).toBeVisible({ timeout: 25_000 });
  await catBtn.click();
  await expect(customer).toHaveURL(/\/category\//);
  await expect(customer.getByText("Test Salon One").first()).toBeVisible({ timeout: 25_000 });

  // 1.3 Map -> MapLibre canvas mounts and filter strip switches cleanly.
  await customer.goto("/map");
  await expect(customer.locator("canvas.maplibregl-canvas")).toBeVisible({ timeout: 25_000 });
  const filterTrigger = customer.getByRole("button", { name: /All|Shops|People/i }).first();
  if (await filterTrigger.isVisible().catch(() => false)) {
    await filterTrigger.click();
    const shopsOpt = customer.getByRole("button", { name: "Shops", exact: true });
    if (await shopsOpt.isVisible().catch(() => false)) await shopsOpt.click();
  }

  // 9.4 Vouch -> Customer vouches for Test Provider One, persists across reload, then cleans up.
  await customer.goto(`/provider/${PROVIDER.id}`);
  const vouchBtn = customer.getByRole("button", { name: /^Vouch(ed)?$/i }).first();
  await expect(vouchBtn).toBeVisible({ timeout: 25_000 });
  const wasVouched = (await vouchBtn.getAttribute("aria-pressed")) === "true";
  if (!wasVouched) {
    const [vouchRes] = await Promise.all([
      customer.waitForResponse((r) => r.url().includes("/vouches") && r.request().method() === "POST"),
      vouchBtn.click(),
    ]);
    expect(vouchRes.status(), "POST /vouches should succeed").toBeLessThan(400);
    await expectAfterReload(customer, () => customer.getByRole("button", { name: /^Vouched$/i }).first());
    // Clean up vouch so staging state remains reusable.
    await Promise.all([
      customer.waitForResponse((r) => r.url().includes("/vouches") && r.request().method() === "DELETE"),
      customer.getByRole("button", { name: /^Vouched$/i }).first().click(),
    ]);
    await expect(customer.getByRole("button", { name: /^Vouch$/i }).first()).toBeVisible();
  }

  // 9.5 Bookmarks & Lists -> Favorite Heart + Add to custom list, verified on /bookmarks and /lists.
  await customer.goto(`/business/${BUSINESS.id}`);
  const favBtn = customer.locator('button[aria-pressed][aria-label="Save"]').first();
  await expect(favBtn).toBeVisible({ timeout: 25_000 });
  if ((await favBtn.getAttribute("aria-pressed")) !== "true") {
    const [bmRes] = await Promise.all([
      customer.waitForResponse((r) => r.url().includes("/bookmarks") && r.request().method() === "POST"),
      favBtn.click(),
    ]);
    expect(bmRes.status(), "POST /bookmarks should succeed").toBeLessThan(400);
    await expect(favBtn).toHaveAttribute("aria-pressed", "true");
  }

  await customer.goto("/bookmarks");
  await expect(customer.getByText("Test Salon One").first()).toBeVisible({ timeout: 20_000 });

  await customer.goto(`/business/${BUSINESS.id}`);
  await customer.locator('button[aria-label="Save"]:not([aria-pressed])').first().click();
  await customer.getByRole("button", { name: /New list/i }).click();
  await customer.getByPlaceholder(/List name/i).fill(listName);
  await customer.getByRole("button", { name: "Create & save" }).click();
  await expect(customer.getByRole("button", { name: "Create & save" })).toHaveCount(0);

  await customer.goto("/lists");
  await expect(customer.getByText(listName)).toBeVisible({ timeout: 20_000 });
});

// Flows 10.1 (Emergency Contacts add & remove) and 11.4 (Entity console password set & remove).
test("safety & security: add/remove emergency contact and set/remove business console password", async ({
  customer,
  owner,
}) => {
  // 10.1 Emergency contact add -> reload persistence -> clean remove.
  await customer.goto("/safety/contacts");
  await expect(customer.getByRole("heading", { name: "Emergency contacts" }).or(customer.getByText("Emergency contacts")).first()).toBeVisible({ timeout: 20_000 });
  await customer.getByRole("button", { name: /Add a contact/i }).first().click();
  await customer.locator("#emergency-identifier").fill(CUSTOMER2.phone);
  await customer.getByRole("button", { name: "Add", exact: true }).click();
  await expect(customer.getByText(/added as an emergency contact/i)).toBeVisible({ timeout: 15_000 });

  const addedCard = customer.locator("div.card").filter({ hasText: new RegExp(`${CUSTOMER2.alias}|${CUSTOMER2.name}`, "i") });
  await expectAfterReload(customer, () => addedCard);

  await addedCard.getByRole("button", { name: "Remove" }).click();
  await customer.getByRole("button", { name: /Remove|Delete|Yes/i }).last().click();
  await expect(addedCard).toHaveCount(0);

  // 11.4 Entity PIN lock: owner sets Business Console password + recovery question, verifies "Protected", then removes.
  await owner.goto("/settings/security");
  await expect(owner.getByText("Business password")).toBeVisible({ timeout: 30_000 });
  const setBtn = owner.getByRole("button", { name: /Set password|Change password/ }).first();
  await setBtn.click();

  const sheet = owner.locator("div.sheet");
  await sheet.getByPlaceholder("Password").fill("123456");
  await sheet.getByRole("button", { name: /Continue|Next/i }).click();
  await sheet.getByPlaceholder("Password").fill("123456");
  await sheet.getByRole("button", { name: /Continue|Next|Set password/i }).click();

  await sheet.locator("#recovery-answer").fill("pune salon");
  await sheet.locator("#recovery-confirm").fill("pune salon");
  await sheet.getByRole("button", { name: "Save & protect console" }).click();
  await expect(owner.getByText("Protected").first()).toBeVisible({ timeout: 15_000 });

  await owner.getByRole("button", { name: "Remove" }).first().click();
  await sheet.getByPlaceholder("Password").fill("123456");
  await sheet.getByRole("button", { name: /Confirm|Verify|Continue/i }).last().click();
  await expect(owner.getByText("Business password removed")).toBeVisible({ timeout: 15_000 });
});
