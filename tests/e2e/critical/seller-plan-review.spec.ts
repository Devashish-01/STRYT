import { test, expect, gotoConsole } from "../fixtures/staging";
import { BUSINESS, PROVIDER } from "../../../scripts/staging/personas.mjs";

test("business and provider can review the free year without starting it", async ({ owner, provider }) => {
  for (const [page, kind, id, pro, premium] of [
    [owner, "business", BUSINESS.id, "499", "1,499"],
    [provider, "provider", PROVIDER.id, "199", "499"],
  ] as const) {
    let writes = 0;
    page.on("request", request => { if (request.url().includes("/rpc/seller_select_plan")) writes++; });
    await gotoConsole(page, `/${kind}/${id}/manage/features#plans`);
    const section = page.locator("#plans");
    await expect(section).toBeVisible();
    if (!await section.getByRole("article").count()) await section.getByRole("button", { name: /Compare plans/ }).click();
    await expect(section.getByText(`₹${pro}/month`, { exact: true })).toBeVisible();
    await expect(section.getByText(`₹${premium}/month`, { exact: true })).toBeVisible();
    for (const name of ["Pro","Premium"]) {
      await section.getByRole("button", {name:"Choose " + name,exact:true}).click();
      await expect(section.getByText("First year free",{exact:true})).toBeVisible();
      await expect(section.getByText("₹0 due today")).toBeVisible();
      await expect(section.getByRole("button",{name:"Activate " + name + " for ₹0"})).toBeEnabled();
      await section.getByRole("button",{name:"Cancel",exact:true}).click();
    }
    expect(writes).toEqual(0);
  }
});
