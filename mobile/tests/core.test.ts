import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { appStorage, syncStore } from "../src/core/adapters/storage";
import { ApiError, cursorToRange, toPage } from "../src/core/lib/apiError";
import { toCamel, toSnake } from "../src/core/lib/caseMap";
import { parseDeepLink } from "../src/core/lib/deepLinkParser";
import { LEGAL_VERSION } from "../src/core/lib/legal";
import { cooldownRemaining, recordOtpSent } from "../src/core/lib/otpThrottle";
import { scrubString } from "../src/core/lib/scrubPii";
import { hasSellerFeature, toggleSellerFeature } from "../src/core/lib/sellerFeatures";
import { accountGate, isAuthCallbackDeepLink } from "../src/core/machines/accountGate";
import { colors, spacing } from "../src/theme/tokens";

describe("mobile core foundation", () => {
  it("converts snake_case and camelCase round-trip", () => {
    const snake = toSnake({ userId: "u1", nestedItem: { roomLabel: "A-101" } });
    assert.deepEqual(snake, { user_id: "u1", nested_item: { room_label: "A-101" } });
    const camel = toCamel(snake);
    assert.deepEqual(camel, { userId: "u1", nestedItem: { roomLabel: "A-101" } });
  });

  it("evaluates accountGate priority DELETION_PENDING -> TERMS -> ONBOARD -> READY", () => {
    assert.equal(
      accountGate({
        deletionScheduledAt: "2026-12-01T00:00:00Z",
        termsAcceptedVersion: null,
        onboardingCompletedAt: null,
      }),
      "DELETION_PENDING",
    );
    assert.equal(
      accountGate({
        deletionScheduledAt: null,
        termsAcceptedVersion: "old",
        onboardingCompletedAt: null,
      }),
      "TERMS",
    );
    assert.equal(
      accountGate({
        deletionScheduledAt: null,
        termsAcceptedVersion: LEGAL_VERSION,
        onboardingCompletedAt: null,
      }),
      "ONBOARD",
    );
    assert.equal(
      accountGate({
        deletionScheduledAt: null,
        termsAcceptedVersion: LEGAL_VERSION,
        onboardingCompletedAt: "2026-12-06T00:00:00Z",
      }),
      "READY",
    );
    assert.equal(isAuthCallbackDeepLink("stryt://auth?code=abc"), true);
    assert.equal(isAuthCallbackDeepLink("stryt://home"), false);
  });

  it("scrubs Indian phones, coords, and tokens", () => {
    const scrubbed = scrubString("Error for +91 98765 43210 at 18.53601,73.89302 token=secret123");
    assert.equal(scrubbed.includes("98765"), false);
    assert.equal(scrubbed.includes("18.53601"), false);
    assert.equal(scrubbed.includes("secret123"), false);
  });

  it("enforces seller feature catalog dependency", () => {
    const added = toggleSellerFeature([], "delivery");
    assert.deepEqual(added, ["catalog", "delivery"]);
    assert.equal(hasSellerFeature({ featuresConfigured: true, enabledFeatures: ["delivery"] }, "delivery"), false);
    assert.equal(hasSellerFeature({ featuresConfigured: true, enabledFeatures: ["catalog", "delivery"] }, "delivery"), true);
  });

  it("persists values via storage adapter fallback in Node", async () => {
    await appStorage.setItem("stryt_test_key", "ok");
    assert.equal(await appStorage.getItem("stryt_test_key"), "ok");
    await appStorage.removeItem("stryt_test_key");
    assert.equal(await appStorage.getItem("stryt_test_key"), null);
  });

  it("formats paginated Supabase envelopes and preserves STRYT design tokens", () => {
    assert.deepEqual(cursorToRange("20", 10), { from: 20, to: 29, limit: 10 });
    const page = toPage<{ userId: string }>([{ user_id: "u1" }], 5, 0, 1);
    assert.deepEqual(page, {
      data: [{ userId: "u1" }],
      page: { next_cursor: "1", has_more: true },
    });
    const err = new ApiError(400, { code: "BAD", message: "Nope" });
    assert.equal(err.code, "BAD");
    assert.equal(colors.brand500, "#8b47f5");
    assert.equal(spacing.md, 16);
  });

  it("parses internal, stryt://, stryt.in web, and external deep links accurately", () => {
    assert.deepEqual(parseDeepLink("/business/b1"), {
      kind: "route",
      screen: "BusinessDetail",
      params: { businessId: "b1" },
    });
    assert.deepEqual(parseDeepLink("stryt://business/b2/manage/queues"), {
      kind: "route",
      screen: "QueueManager",
      params: { businessId: "b2" },
    });
    assert.deepEqual(parseDeepLink("https://stryt.in/provider/p9/manage/jobs"), {
      kind: "route",
      screen: "ProviderJobs",
      params: { providerId: "p9" },
    });
    assert.deepEqual(parseDeepLink("/request/r1/propose"), {
      kind: "route",
      screen: "SubmitProposal",
      params: { requestId: "r1" },
    });
    assert.deepEqual(parseDeepLink("/delivery"), {
      kind: "route",
      screen: "DeliveryConsole",
    });
    assert.deepEqual(parseDeepLink("/explore?category=cat42"), {
      kind: "route",
      screen: "CategoryListing",
      params: { categoryId: "cat42" },
    });
    assert.deepEqual(parseDeepLink("/track/tok123"), {
      kind: "route",
      screen: "Tracking",
      params: { token: "tok123" },
    });
    assert.deepEqual(parseDeepLink("https://example.com/help"), {
      kind: "external",
      url: "https://example.com/help",
    });
    assert.deepEqual(parseDeepLink("https://example.org/help"), {
      kind: "external",
      url: "https://example.org/help",
    });
  });

  it("tracks synchronous storage and OTP resend cooldown in Node", () => {
    syncStore.setItem("sync_probe", "v1");
    assert.equal(syncStore.getItem("sync_probe"), "v1");
    syncStore.removeItem("sync_probe");
    assert.equal(syncStore.getItem("sync_probe"), null);

    const phone = "+919999900000";
    recordOtpSent(phone, 100_000, syncStore);
    assert.equal(cooldownRemaining(phone, 110_000, syncStore) > 0, true);
    assert.equal(cooldownRemaining(phone, 200_000, syncStore), 0);
  });
});
