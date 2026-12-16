import { test, expect } from "../fixtures/staging";

// The map screen can look healthy — pins, cards, the range circle's label — over a basemap that never draws. The
// breadth check (flows/screens.spec.ts) passed through exactly that after maplibre-gl 6, whose tile worker wasn't in
// the build. Vector tiles are only ever fetched by that worker, so a tile download is proof the basemap is drawing.
const VECTOR_TILE = /\.(pbf|mvt)(\?|$)/;

test("Home location picker lets a signed-in member pick a location", async ({ customer }) => {
  await customer.goto("/home");
  // Earlier specs leave this persona unread notifications, and Home then opens the digest sheet over the header.
  const area = customer.getByRole("button", { name: /Test Nagar|Set your area/ }).first();
  await expect(area).toBeVisible();
  const digest = customer.getByRole("button", { name: "Mark all seen" });
  if (await digest.waitFor({ timeout: 4_000 }).then(() => true, () => false)) await digest.click();
  await area.click();
  const picker = customer.getByRole("dialog", { name: "Select Area" });
  await expect(picker.getByRole("searchbox")).toBeVisible();
});

test("map: the basemap's vector tiles load", async ({ customer }) => {
  test.slow();
  const pageErrors: string[] = [];
  customer.on("pageerror", (e) => pageErrors.push(e.message));
  const tile = customer.waitForResponse((r) => VECTOR_TILE.test(r.url()) && r.ok(), { timeout: 45_000 });

  await customer.goto("/map");
  await expect(customer.locator("canvas.maplibregl-canvas").first()).toBeVisible({ timeout: 20_000 });
  const response = await tile;
  expect(response.status()).toBe(200);

  // Pan and zoom: react-map-gl reads the camera on every move, which is what broke with the maplibre-gl 6 upgrade.
  const box = (await customer.locator("canvas.maplibregl-canvas").first().boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 3;
  await customer.mouse.move(x, y);
  await customer.mouse.down();
  await customer.mouse.move(x - 100, y + 40, { steps: 10 });
  await customer.mouse.up();
  await customer.mouse.wheel(0, -300);
  await customer.waitForTimeout(1_000);
  expect(pageErrors, "page errors").toEqual([]);
});
