import { expect, test } from "../fixtures/staging";
import { BUSINESS } from "../../../scripts/staging/personas.mjs";

test("owner saves a feature and sees it under Your services", async ({ owner }) => {
  test.slow();
  const home = `/business/${BUSINESS.id}/manage`;
  const services = owner.getByRole("region", { name: "Your services" });
  const portfolioFeature = owner.getByRole("checkbox", { name: "Work portfolio" });
  const portfolioTile = services.getByRole("button", { name: "Work portfolio" });

  const addFeatures = owner.getByRole("link", { name: "Add features", exact: true }).first();
  async function openHome() {
    await owner.goto(home);
    const switchHat = owner.getByRole("button", { name: "Switch", exact: true });
    await expect(addFeatures.or(switchHat).first()).toBeVisible({ timeout: 45_000 });
    if (await switchHat.isVisible()) await switchHat.click();
    await expect(addFeatures).toBeVisible({ timeout: 45_000 });
    await expect(services).toBeVisible();
    await expect(owner.getByText("Suggested for you", { exact: true })).toHaveCount(0);
  }

  async function openFeatures() {
    await openHome();
    await addFeatures.click();
    await expect(portfolioFeature).toBeVisible();
  }

  async function savePortfolio(enabled: boolean) {
    await portfolioFeature.setChecked(enabled);
    const saved = owner.waitForResponse((response) =>
      response.request().method() === "PATCH" && response.url().includes("/rest/v1/businesses") && response.ok());
    await owner.getByRole("button", { name: "Save features" }).click();
    await saved;
    await expect(owner.getByText("Features saved", { exact: true })).toBeVisible();
  }

  await openFeatures();
  const wasEnabled = await portfolioFeature.isChecked();
  try {
    if (wasEnabled) {
      await savePortfolio(false);
      await openHome();
      await expect(portfolioTile).toHaveCount(0);
      await openFeatures();
    }
    await savePortfolio(true);
    await openHome();
    await expect(portfolioTile).toBeVisible();
  } finally {
    await openFeatures();
    if (await portfolioFeature.isChecked() !== wasEnabled) await savePortfolio(wasEnabled);
  }
});
