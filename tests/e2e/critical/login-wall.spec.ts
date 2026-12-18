import { test, expect, signIn } from "../fixtures/staging";
import { BUSINESS, PROVIDER } from "../../../scripts/staging/personas.mjs";

const B = `/business/${BUSINESS.id}`;
const P = `/provider/${PROVIDER.id}`;

test.describe("Login wall (website first, app behind login)", () => {
  test("web / shows STRYT landing page with zero guest feed calls, /login has no guest door", async ({ guest }) => {
    const supabaseFeedCalls: string[] = [];
    guest.on("request", (req) => {
      const url = req.url();
      if (/\/rest\/v1\/(?:rpc\/)?(?:businesses|providers|requests|community_posts|stories)/.test(url)) {
        supabaseFeedCalls.push(url);
      }
    });

    await guest.goto("/");
    await expect(guest.getByRole("heading", { level: 1, name: /Your street/i })).toBeVisible();
    await expect(guest.getByRole("link", { name: "Log in" }).first()).toBeVisible();
    const storeLinks = guest.getByRole("link", { name: /Get it on Google Play/i });
    await expect(storeLinks).toHaveCount(2);
    for (const link of await storeLinks.all()) {
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute("href", "https://play.google.com/store/apps/details?id=in.stryt.app");
    }
    await expect(guest.getByRole("link", { name: /Account Deletion/i })).toBeVisible();
    expect(supabaseFeedCalls, "landing page must not load feed data").toEqual([]);

    await guest.getByRole("link", { name: "Log in" }).first().click();
    await expect(guest).toHaveURL(/\/login$/);
    await expect(guest.getByRole("button", { name: /Continue with Google/i })).toBeVisible();
    await expect(guest.getByRole("button", { name: /Continue with phone/i })).toBeVisible();
    await expect(guest.getByRole("button", { name: /Look around first/i })).toHaveCount(0);
  });

  test("former guest routes redirect signed-out visitors to /login and preserve returnTo", async ({ guest }) => {
    const gatedRoutes = [
      "/home",
      "/explore",
      "/requests",
      "/search",
      "/categories",
      "/category/c-beauty-salon",
      "/map",
      "/community-hub",
      "/community/activity",
      "/appointments",
      "/visits",
      P,
    ];
    for (const route of gatedRoutes) {
      await guest.goto(route);
      await expect(guest, `${route} must redirect to /login`).toHaveURL(/\/login$/);
    }

    // Open shop detail link while signed out, then sign in and confirm returnTo restores the shop.
    await guest.goto(B);
    await expect(guest).toHaveURL(/\/login$/);
    await expect(guest.getByRole("button", { name: /Continue with Google/i })).toBeVisible();

    await signIn(guest, "customer2");
    await expect(guest).toHaveURL(new RegExp(`${B}$`));
    await expect(guest.getByRole("heading", { name: "Test Salon One" })).toBeVisible();
  });

  test("public routes stay reachable while signed out", async ({ guest }) => {
    const publicRoutes = [
      "/",
      "/login",
      "/auth/phone",
      "/auth/suspended",
      "/legal",
      "/legal/terms-and-conditions",
      "/legal/privacy-policy",
      "/legal/account-deletion",
      "/guide",
      "/admin/login",
      "/track/nonexistent-e2e-token",
    ];
    for (const route of publicRoutes) {
      await guest.goto(route);
      if (route.endsWith("/login")) await expect(guest, `${route} must remain public`).toHaveURL((url) => url.pathname === route);
      else await expect(guest, `${route} must remain public`).not.toHaveURL(/\/login$/);
      if (route !== "/") {
        await expect(guest.locator("#root")).not.toBeEmpty();
      }
    }
  });
});
