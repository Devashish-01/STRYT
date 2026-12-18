import { test, expect, gotoConsole, persona } from "../fixtures/staging";
import { BUSINESS, PROVIDER } from "../../../scripts/staging/personas.mjs";

test("Home stays quiet and opens My People and My QR on tap", async ({ customer }) => {
  await customer.goto("/home");
  const people = customer.getByRole("button", { name: "My People", exact: true }).first();
  await expect(people).toBeVisible();
  // The old permission explainer used a two-second delay after Home became useful.
  await customer.waitForTimeout(2500);
  await expect(customer.locator(".overlay .sheet")).toHaveCount(0);
  await people.click();
  const sheet = customer.getByRole("dialog", { name: "My People" });
  await expect(sheet.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await customer.getByRole("button", { name: /^Scan QR/ }).first().click();
  await customer.getByRole("tab", { name: "My QR" }).click();
  await expect(customer.locator(".myqr-card svg")).toBeVisible();
  await customer.goto("/community-hub");
  await expect(customer.locator(".sr-rail").first()).toBeVisible();
  await customer.goto("/home");
  await expect(people).toBeVisible();
  await expect(customer.locator(".overlay .sheet")).toHaveCount(0);
});

test("a customer can inspect plans and open chat sharing without sending a location", async ({ customer }) => {
  await customer.goto("/appointments");
  await customer.getByRole("button", { name: "Regular visits", exact: true }).first().click();
  await expect(customer).toHaveURL(/\/visits$/);
  await expect(customer.getByText("Regular visits", { exact: true }).first()).toBeVisible();
  await customer.goto(`/business/${BUSINESS.id}`);
  await customer.getByRole("button", { name: "Message", exact: true }).click();
  await customer.getByRole("button", { name: "Share location", exact: true }).click();
  await expect(customer.getByText("Send my current location", { exact: true })).toBeVisible();
  await expect(customer.getByText("Send the shop's location", { exact: true })).toHaveCount(0);
});

test("provider consent and both seller visit settings load", async ({ provider, owner }) => {
  await gotoConsole(provider, `/provider/${PROVIDER.id}/manage`);
  await expect(provider.getByRole("switch", { name: "Posts and stories travel with me" })).toBeVisible();
  await gotoConsole(provider, `/provider/${PROVIDER.id}/manage/visits`);
  await expect(provider.getByRole("switch", { name: "Offer regular visits" })).toBeEnabled();
  await gotoConsole(owner, `/business/${BUSINESS.id}/manage/visits`);
  await expect(owner.getByRole("switch", { name: "Offer regular visits" })).toBeEnabled();
});

test("another signed-in customer can scan the actual generated QR image", async ({ customer, customer2 }) => {
  await customer.goto("/home");
  await customer.getByRole("button", { name: /^Scan QR/ }).first().click();
  await customer.getByRole("tab", { name: "My QR" }).click();
  const buffer = await customer.locator(".myqr-card").screenshot();
  await customer2.goto("/home");
  await customer2.getByRole("button", { name: /^Scan QR/ }).first().click();
  await customer2.getByRole("button", { name: "Upload Image" }).click();
  await customer2.locator('.sheet input[type="file"]').setInputFiles({ name: "profile.png", mimeType: "image/png", buffer });
  const id = persona("customer1").id;
  await expect(customer2).toHaveURL(new RegExp("/u/" + id + "$"));
});
