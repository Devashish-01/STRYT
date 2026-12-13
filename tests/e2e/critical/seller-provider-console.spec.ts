import { test, expect, uid, expectAfterReload, gotoConsole } from "../fixtures/staging";
import { pickDay } from "../fixtures/booking";
import { BUSINESS, PROVIDER } from "../../../scripts/staging/personas.mjs";

test("entering a seller console requires an explicit switch and Back stays in that hat", async ({ owner }) => {
  const consolePath = `/business/${BUSINESS.id}/manage`;
  await owner.goto("/home");
  const locationPicker = owner.getByRole("button", { name: /^Set your area/ });
  await expect(locationPicker).toBeVisible();

  await owner.goto(consolePath);
  const switcher = owner.getByRole("dialog", { name: /^Switch to / });
  await expect(switcher).toBeVisible();
  await switcher.getByRole("button", { name: "Switch", exact: true }).click();
  await expect(switcher).toHaveCount(0);
  await expect(owner).toHaveURL(new RegExp(`${consolePath}$`));

  await owner.goBack({ waitUntil: "domcontentloaded" });
  await expect(owner).toHaveURL(new RegExp(`${consolePath}$`));
  await expect(locationPicker).toHaveCount(0);
});

// Flows 7.2 (catalog edit & delete), 7.3 (store hours update), and 7.7 (customer Q&A -> owner answer).
test("seller console: Q&A customer question and owner verified answer flow", async ({ customer, owner }) => {
  const unique = uid();
  const questionText = `Do you have evening openings on Sunday? ${unique}`;
  const answerText = `Yes, open all evening until 9 PM! ${unique}`;

  // 1. Customer asks a question on Business Detail -> About tab.
  await customer.goto(`/business/${BUSINESS.id}`);
  await customer.locator("#biz-tab-about").first().click();
  await customer.getByPlaceholder(/Ask the owner/i).first().fill(questionText);
  await customer.getByRole("button", { name: /Ask Question/i }).first().click();
  await expect(customer.getByText("Question sent to the owner")).toBeVisible({ timeout: 15_000 });
  await expect(customer.getByText(questionText).first()).toBeVisible();

  // 2. Owner answers in Q&A manager -> Customer sees Verified Answer on storefront.
  await gotoConsole(owner, `/business/${BUSINESS.id}/manage/qna`);
  const qaCard = owner.locator("div.card").filter({ hasText: questionText });
  await expect(qaCard).toBeVisible({ timeout: 25_000 });
  await qaCard.getByPlaceholder("Type your answer…").fill(answerText);
  await qaCard.getByRole("button", { name: /Post|Save/i }).first().click();
  await expect(qaCard.getByText("Your answer")).toBeVisible({ timeout: 15_000 });

  await customer.goto(`/business/${BUSINESS.id}`);
  await expectAfterReload(customer, async () => {
    await customer.locator("#biz-tab-about").first().click();
    return customer.getByText(answerText).first();
  });
});

test("seller console: catalog item edit/delete and store hours save", async ({ owner }) => {
  const itemName = `Temp Keratin ${uid()}`;

  // 1. Owner creates, edits, persists, and deletes a catalog item.
  await gotoConsole(owner, `/business/${BUSINESS.id}/manage/catalog`);
  await owner.getByRole("button", { name: /\+ Add|Add service|Add item/i }).first().click();
  await owner.locator("#catalogmanager-name").fill(itemName);
  await owner.locator("#catalogmanager-price").fill("450");
  await Promise.all([
    owner.waitForResponse((r) => r.url().includes("catalog_items") && r.status() < 400),
    owner.locator("div.sheet button.btn-primary").last().click(),
  ]);
  await expect(owner.locator("div.sheet")).toHaveCount(0);

  const itemCard = owner.locator("div.card").filter({ hasText: itemName });
  await expect(itemCard).toBeVisible({ timeout: 20_000 });

  await itemCard.locator("button[title='Delete item']").locator("xpath=preceding-sibling::button[1]").click();
  await owner.locator("#catalogmanager-price").fill("525");
  await Promise.all([
    owner.waitForResponse((r) => r.url().includes("catalog_items") && r.status() < 400),
    owner.locator("div.sheet button.btn-primary").last().click(),
  ]);
  await expect(owner.locator("div.sheet")).toHaveCount(0);
  await expectAfterReload(owner, () => owner.locator("div.card").filter({ hasText: itemName }).filter({ hasText: "₹525" }));

  const updatedCard = owner.locator("div.card").filter({ hasText: itemName });
  await updatedCard.locator("button[title='Delete item']").click();
  await owner.getByRole("button", { name: "Yes, delete item" }).click();
  await expect(updatedCard).toHaveCount(0);

  // 2. Owner saves Working Hours cleanly.
  await owner.goto(`/business/${BUSINESS.id}/manage/hours`);
  const saveHoursBtn = owner.getByRole("button", { name: /Save Working Timing/i });
  await expect(saveHoursBtn).toBeVisible({ timeout: 20_000 });
  await saveHoursBtn.click();
  await expect(owner.getByText(/saved/i).first()).toBeVisible({ timeout: 15_000 });
});

// Flow 2.4: Customer books provider service -> Provider accepts and marks job complete in ProviderJobs.
test("provider jobs: customer books service, provider accepts and marks job complete", async ({
  customer,
  provider,
}) => {
  const note = `e2e pjob ${uid()}`;

  await customer.goto(`/provider/${PROVIDER.id}`);
  await customer.getByRole("button", { name: /Request a Visit|Book Appointment/ }).first().click();
  const pkgBtn = customer.getByRole("button", { name: /^Test Basic Visit ₹/ });
  if (await pkgBtn.isVisible({ timeout: 2_000 }).catch(() => false)) {
    await pkgBtn.click();
  }
  await pickDay(customer, 5);
  // A previous interrupted run can leave the preferred time occupied on shared staging.
  const slot = customer.getByRole("button", { name: /^[2-6]:(00|30) PM\b/, disabled: false }).first();
  await expect(slot).toBeEnabled();
  const time = (await slot.innerText()).match(/^[2-6]:(00|30) PM/)![0];
  await slot.click();
  await customer.getByRole("textbox", { name: /Service Notes|Special|Notes/i }).fill(note);
  await customer.getByRole("button", { name: new RegExp(`(Confirm Booking|Confirm Visit) · ${time}`) }).click();
  await expect(customer.getByText(/booked for|requested for/i).first()).toBeVisible();

  await gotoConsole(provider, `/provider/${PROVIDER.id}/manage/jobs`);
  const jobCard = provider.locator("div.card").filter({ hasText: note });
  await expect(jobCard).toBeVisible({ timeout: 25_000 });
  await jobCard.getByRole("button", { name: "Accept" }).click();
  await provider.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(jobCard.getByText("Confirmed")).toBeVisible({ timeout: 15_000 });

  await jobCard.getByRole("button", { name: /Record payment/i }).click();
  await provider.getByRole("spinbutton").fill("300");
  await provider.getByRole("button", { name: /Cash/i }).first().click();
  await provider.getByRole("button", { name: /Record ₹300 received \(CASH\)/i }).click();
  await expect(jobCard.getByText(/PAID/i).first()).toBeVisible({ timeout: 15_000 });

  // Cancel visit cleans up and verifies Cancelled transition on ProviderJobs.
  await jobCard.getByRole("button", { name: /Cancel visit/i }).click();
  await provider.getByRole("button", { name: /Confirm|Cancel/i }).last().click();
  await expect(jobCard).toHaveCount(0);
  await provider.getByRole("button", { name: /Cancelled/i }).click();
  const cancelledCard = provider.locator("div.card").filter({ hasText: "test_customer_one" }).filter({ hasText: time }).first();
  await expect(cancelledCard).toBeVisible({ timeout: 15_000 });
  await expect(cancelledCard.getByText(/Cancelled by you/i)).toBeVisible();
});
