import { test, expect, uid, expectAfterReload, gotoConsole } from "../fixtures/staging";
import { SHOP, BUSINESS } from "../../../scripts/staging/personas.mjs";

// Flows 5.1, 5.2, 5.3: owner turns on delivery, customer places a cart home-delivery order,
// owner accepts with ETA, packs & assigns self-delivery, rider picks up -> arrives,
// customer reads live tracking + 6-digit handoff code on Store Orders, rider verifies code + collects cash -> delivers.
test("delivery: customer orders, owner dispatches self-delivery, rider completes with live handoff code", async ({
  customer,
  owner,
}) => {
  test.setTimeout(150_000);
  const note = `e2e dlv ${uid()}`;

  // 1. Owner enables home delivery on Test Kirana One.
  await gotoConsole(owner, `/business/${SHOP.id}/manage/settings`);
  const dlvSwitch = owner.getByRole("switch", { name: "Offer home delivery" });
  await expect(dlvSwitch).toBeVisible({ timeout: 25_000 });
  if ((await dlvSwitch.getAttribute("aria-checked")) !== "true") {
    await dlvSwitch.click();
    await expect(dlvSwitch).toHaveAttribute("aria-checked", "true");
  }

  // 2. Customer adds Rice 5kg to cart, picks Home delivery ASAP, and confirms order.
  await customer.goto(`/business/${SHOP.id}`);
  await expect(customer.getByText("Test Basmati Rice 5kg").first()).toBeVisible({ timeout: 25_000 });
  await customer.getByRole("button", { name: "ADD", exact: true }).first().click();
  await customer.locator(".storefront-cart-cta").click();
  await customer.getByRole("button", { name: /Home delivery/i }).click();

  const addrInput = customer.getByPlaceholder("Flat / house no., street, landmark");
  await expect(addrInput).toBeVisible();
  if (!(await addrInput.inputValue()).trim()) {
    await addrInput.fill(`14 Linking Road, ${note}`);
  }
  await customer.getByPlaceholder(/Order.*pickup|Add pack size|Delivery instructions|special instructions/i).first()
    .fill(note)
    .catch(() => {});

  const confirmBtn = customer.getByRole("button", { name: /Confirm Order · / });
  await expect(confirmBtn).toBeEnabled({ timeout: 15_000 });
  await confirmBtn.click();
  await expect(customer.getByText(/delivery in about|Order placed/i).first()).toBeVisible({ timeout: 20_000 });

  // 3. Customer sees the live order on My Deals -> Store Orders.
  await customer.goto("/agreements?section=orders&tab=active");
  const orderCard = customer.locator("div.card").filter({ hasText: "Test Kirana One" }).filter({ hasText: "Pending" }).first();
  await expect(orderCard).toBeVisible({ timeout: 25_000 });

  // 4. Owner accepts with ETA, marks packed, and assigns self-delivery in Store Orders / Appointments console.
  await owner.goto(`/business/${SHOP.id}/manage/appointments`);
  const ownerCard = owner.locator("div.card").filter({ hasText: "Test Customer One" }).filter({ hasText: "Accept" }).first();
  await expect(ownerCard).toBeVisible({ timeout: 25_000 });
  await ownerCard.getByRole("button", { name: "Accept" }).click();
  await owner.getByRole("button", { name: "30 min", exact: true }).click();
  await owner.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(owner.getByRole("button", { name: "Confirm", exact: true })).toHaveCount(0);

  const acceptedCard = owner.locator("div.card").filter({ hasText: "Test Customer One" }).filter({ hasText: /Mark packed/i }).first();
  await expect(acceptedCard).toBeVisible({ timeout: 20_000 });
  await Promise.all([
    owner.waitForResponse((r) => r.url().includes("mark_order_ready") && r.status() < 400),
    acceptedCard.getByRole("button", { name: /Mark packed/i }).click(),
  ]);

  const readyCard = owner.locator("div.card").filter({ hasText: "Test Customer One" }).filter({ hasText: /Assign delivery/i }).first();
  await expect(readyCard).toBeVisible({ timeout: 20_000 });
  await readyCard.getByRole("button", { name: /Assign delivery/i }).click();
  const selfBtn = owner.locator("div.card").filter({ hasText: "Test Customer One" }).getByRole("button", { name: /Deliver Myself/i }).first();
  await expect(selfBtn).toBeVisible({ timeout: 15_000 });
  await selfBtn.click();
  await expect(owner.getByText(/Assigned/i).first()).toBeVisible({ timeout: 20_000 });

  // 5. Owner opens Rider Console (/delivery): pick up -> start delivery -> arrive.
  await gotoConsole(owner, "/delivery");
  await owner.getByRole("button", { name: /^Assigned/ }).click();
  await owner.getByRole("button", { name: "Picked up from shop" }).first().click();

  await owner.getByRole("button", { name: /^Active/ }).click();
  await owner.getByRole("button", { name: "Start delivery" }).first().click();
  await owner.getByRole("button", { name: "I've arrived" }).first().click();

  // 6. Customer sees live tracker & 6-digit handoff code on Store Orders.
  await customer.goto("/agreements?section=orders&tab=active");
  const trackingSummary = customer.locator("div.card").filter({ hasText: "Test Kirana One" }).first();
  await expect(trackingSummary).toBeVisible({ timeout: 25_000 });
  const collapsed = trackingSummary.locator('[role="button"][aria-expanded="false"]');
  if (await collapsed.count()) await collapsed.first().click();

  const codeBox = customer.locator(".trk-code").first();
  await expectAfterReload(customer, async () => {
    const toggle = customer.locator("div.card").filter({ hasText: "Test Kirana One" }).first().locator('[role="button"][aria-expanded="false"]');
    if (await toggle.count()) await toggle.first().click();
    return codeBox;
  });
  const ariaDigits = (await codeBox.getAttribute("aria-label")) ?? "";
  const code = ariaDigits.replace(/\D/g, "");
  expect(code).toMatch(/^\d{6}$/);

  // 7. Rider enters 6-digit handoff code, confirms handoff, collects cash, and finishes delivery.
  const codeInputs = owner.locator('input[inputmode="numeric"]');
  await expect(codeInputs.first()).toBeVisible({ timeout: 20_000 });
  await codeInputs.first().fill(code);
  await owner.getByRole("button", { name: "Confirm handoff" }).click();

  const collectCash = owner.getByRole("button", { name: /Collect ₹.* cash/i });
  await expect(collectCash).toBeVisible({ timeout: 25_000 });
  await collectCash.click();
  await expect(owner.getByText(/Delivered ✓|all caught up/i).first()).toBeVisible({ timeout: 45_000 });

  // 8. Customer verifies order completed on Store Orders -> History.
  await customer.goto("/agreements?section=orders&tab=completed");
  await expect(customer.getByRole("button", { name: /^History \(/ })).toBeVisible({ timeout: 20_000 });
  await expect(customer.locator("div.card").filter({ hasText: "Test Kirana One" }).first()).toBeVisible({ timeout: 20_000 });
  await expect(customer.getByText(/Delivered/i).first()).toBeVisible();
});

// Keep BUSINESS unaffected as a clean control check (multi-business owner verification).
test("delivery: owner console shows Live dispatch board tab for deliveries", async ({ owner }) => {
  await gotoConsole(owner, `/business/${BUSINESS.id}/manage/appointments?tab=deliveries`);
  await expect(owner.getByRole("button", { name: /Live/i })).toBeVisible({ timeout: 20_000 });
});
