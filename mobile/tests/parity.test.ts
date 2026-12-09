import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  AGREEMENT_CLOSED,
  agreementClosedFilter,
  isAgreementClosed,
} from "@/core/machines/agreement";
import {
  APPOINTMENT_TERMINAL,
  AUTO_COMPLETE_AFTER_MS,
  DONE_EARLY_MS,
  autoCompletesNow,
  isTerminalAppointment,
  visitOutcomeActions,
} from "@/core/machines/appointment";
import {
  generateWorkingSlots,
  isWorkingDay,
  parseHoursValue,
  serializeHoursValue,
} from "@/core/utils/availability";
import {
  dialRadius,
  dialSlot,
  snapOffset,
  stepOffset,
} from "@/core/lib/quickDial";
import { buildDialItems } from "@/core/lib/businessDial";
import {
  ALL_LEGAL_DOCS,
  LEGAL_DOCS,
  getLegalDoc,
} from "@/core/generated/legalDocs";
import {
  ALL_GUIDE_DOCS,
  getGuideDoc,
  guideDocsForRole,
} from "@/core/generated/guideDocs";
import { WEB_APP_VERSION } from "@/core/generated/webMeta";
import {
  buildBusinessStats,
  buildProviderStats,
  splitLiveAndHighlightedStories,
} from "@/core/lib/storefrontProfileHelpers";
import { parseDeepLink } from "@/core/lib/deepLinkParser";
import {
  effectivePartForLocation,
  samePart,
  switchTarget,
} from "@/core/lib/partNavigation";

describe("web parity core & generated modules", () => {
  it("enforces agreement & appointment FSM transitions matching Postgres authority", () => {
    assert.deepEqual(AGREEMENT_CLOSED, ["COMPLETED", "CANCELLED", "DISPUTED"]);
    assert.equal(isAgreementClosed("COMPLETED"), true);
    assert.equal(isAgreementClosed("DISPUTED"), true);
    assert.equal(isAgreementClosed("IN_PROGRESS"), false);
    assert.equal(agreementClosedFilter(), '("COMPLETED","CANCELLED","DISPUTED")');

    assert.equal(isTerminalAppointment("NO_SHOW"), true);
    assert.equal(isTerminalAppointment("ACCEPTED"), false);
    assert.deepEqual(APPOINTMENT_TERMINAL, ["COMPLETED", "CANCELLED", "REJECTED", "NO_SHOW"]);

    const base = Date.UTC(2026, 5, 10, 10, 0, 0);
    const iso = new Date(base).toISOString();

    assert.deepEqual(
      visitOutcomeActions({ status: "ACCEPTED", fulfillmentType: "IN_STORE", scheduledForISO: iso }, base - DONE_EARLY_MS - 1),
      { done: false, noShow: false },
    );
    assert.deepEqual(
      visitOutcomeActions({ status: "ACCEPTED", fulfillmentType: "IN_STORE", scheduledForISO: iso }, base - DONE_EARLY_MS + 1000),
      { done: true, noShow: false },
    );
    assert.deepEqual(
      visitOutcomeActions({ status: "ACCEPTED", fulfillmentType: "IN_STORE", scheduledForISO: iso }, base),
      { done: true, noShow: true },
    );
    assert.deepEqual(
      visitOutcomeActions({ status: "ACCEPTED", fulfillmentType: "DELIVERY", scheduledForISO: iso }, base),
      { done: false, noShow: false },
    );
    assert.deepEqual(
      visitOutcomeActions({ status: "COMPLETED", fulfillmentType: "IN_STORE", scheduledForISO: iso }, base),
      { done: false, noShow: true },
    );

    assert.equal(
      autoCompletesNow({ status: "ACCEPTED", fulfillmentType: "IN_STORE", scheduledForISO: iso }, base + AUTO_COMPLETE_AFTER_MS),
      true,
    );
    assert.equal(
      autoCompletesNow({ status: "ACCEPTED", fulfillmentType: "DELIVERY", scheduledForISO: iso }, base + AUTO_COMPLETE_AFTER_MS),
      false,
    );
  });

  it("parses, serializes, and generates working day slots cleanly", () => {
    const legacy = "Mon–Fri from 09:00 AM to 01:00 PM|duration=60";
    const parsed = parseHoursValue(legacy);
    assert.equal(parsed.v, 2);
    assert.equal(parsed.slotDurationMin, 60);
    assert.equal(parsed.days.Mon.open, true);
    assert.equal(parsed.days.Sun.open, false);

    const serialized = serializeHoursValue(parsed);
    const reparsed = parseHoursValue(serialized);
    assert.deepEqual(reparsed, parsed);

    // Pick a known future Monday & Sunday far in the future so slots remain in the future
    const monday = new Date(2030, 0, 7, 0, 0, 0, 0); // 2030-01-07 is Monday
    const sunday = new Date(2030, 0, 13, 0, 0, 0, 0); // 2030-01-13 is Sunday

    assert.equal(isWorkingDay(serialized, monday), true);
    assert.equal(isWorkingDay(serialized, sunday), false);

    const slots = generateWorkingSlots(serialized, monday, [], []);
    assert.equal(slots.length, 4); // 09:00, 10:00, 11:00, 12:00 (1 hour each up to 13:00)
    assert.equal(slots.every((s) => s.isAvailable), true);

    const withCapacity = generateWorkingSlots(
      serialized,
      monday,
      [],
      [],
      { capacity: 3, usedByIso: { [slots[0].isoTimestamp]: 2 } },
    );
    assert.equal(withCapacity[0].remaining, 1);
    assert.equal(withCapacity[0].isAvailable, true);
  });

  it("computes quickDial snapping, radii, and business dial items", () => {
    const count = 8;
    const r = dialRadius(390);
    assert.equal(r >= 104 && r <= 150, true);

    const slot = dialSlot(0, 0, count, r);
    assert.equal(slot.focused, true);
    assert.equal(slot.visible, true);
    assert.equal(slot.opacity, 1);

    assert.equal(snapOffset(-0.4, count), 0);
    assert.equal(snapOffset(-0.6, count), 7);
    assert.equal(stepOffset(0, count, 1), 1);
    assert.equal(stepOffset(0, count, -1), 7);
    assert.equal(stepOffset(0, 5, 1), 0);

    const items = buildDialItems({
      businessId: "biz_1",
      base: "/business/biz_1/manage",
      isOwner: true,
      hasScope: () => true,
      bookingsOn: true,
      queueUsed: true,
      queueWaiting: 2,
      deliveryOn: true,
      deliveryEnabled: true,
      hasActiveDeliveries: true,
      storeLabel: "Menu",
      residentsOn: false,
      consoleOrder: ["bookings", "queue", "catalog", "payments", "hours"],
      consoleLabels: { bookings: "Consultations" },
    });
    assert.equal(Array.isArray(items), true);
    assert.equal(items.length > 0, true);
    const apptsItem = items.find((i) => i.id === "appointments");
    assert.equal(apptsItem?.label, "Consultations");
  });

  it("bundles offline legal & guide docs and web meta version", () => {
    assert.equal(ALL_LEGAL_DOCS.length > 0, true);
    assert.equal(LEGAL_DOCS.length, ALL_LEGAL_DOCS.length);
    const firstLegal = getLegalDoc(LEGAL_DOCS[0].slug);
    assert.ok(firstLegal && firstLegal.content.length > 20);

    assert.equal(ALL_GUIDE_DOCS.length > 0, true);
    const custGuides = guideDocsForRole("customer");
    assert.equal(custGuides.length > 0, true);
    const firstGuide = getGuideDoc(custGuides[0].slug);
    assert.ok(firstGuide && firstGuide.content.length > 20);

    assert.match(WEB_APP_VERSION, /^\d+\.\d+\.\d+/);
  });

  it("splits live vs highlighted stories and formats storefront stat tiles", () => {
    const now = Date.UTC(2026, 6, 1, 12, 0, 0);
    const future = new Date(now + 3600_000).toISOString();
    const past = new Date(now - 3600_000).toISOString();

    const { liveStories, highlights } = splitLiveAndHighlightedStories(
      [
        { id: "s1", expiresAt: future, isHighlighted: false } as any,
        { id: "s2", expiresAt: past, isHighlighted: true } as any,
        { id: "s3", expiresAt: future, isHighlighted: true } as any,
      ],
      now,
    );
    assert.deepEqual(
      liveStories.map((s) => s.id),
      ["s1", "s3"],
    );
    assert.deepEqual(
      highlights.map((s) => s.id),
      ["s2", "s3"],
    );

    const t = (k: string) => k;
    const bStats = buildBusinessStats(
      { catalog: [{ id: "1" }, { id: "2" }] as any, ratingAvg: 4.5, ratingCount: 12 },
      "Menu",
      5,
      t,
    );
    assert.equal(bStats[0].value, "2");
    assert.equal(bStats[1].value, "4.5★");
    assert.equal(bStats[2].value, "5");

    const pStats = buildProviderStats(
      { jobsDone: 18, ratingAvg: 4.9, ratingCount: 1, serviceRadiusKm: 10 },
      t,
    );
    assert.equal(pStats[0].value, "18");
    assert.equal(pStats[2].value, "10 km");
  });

  it("parses tracking, docs, console profile/portfolio, and handle deep links", () => {
    assert.deepEqual(parseDeepLink("https://stryt.in/track/tok_999"), {
      kind: "route",
      screen: "Tracking",
      params: { token: "tok_999" },
    });
    assert.deepEqual(parseDeepLink("/guide"), {
      kind: "route",
      screen: "GuideIndex",
      params: undefined,
    });
    assert.deepEqual(parseDeepLink("/guide/customer-start"), {
      kind: "route",
      screen: "GuideDoc",
      params: { slug: "customer-start" },
    });
    assert.deepEqual(parseDeepLink("/legal"), {
      kind: "route",
      screen: "LegalIndex",
    });
    assert.deepEqual(parseDeepLink("/legal/privacy"), {
      kind: "route",
      screen: "LegalDoc",
      params: { slug: "privacy" },
    });
    assert.deepEqual(parseDeepLink("/business/biz_1/manage/profile/edit"), {
      kind: "route",
      screen: "BusinessProfileEditor",
      params: { businessId: "biz_1" },
    });
    assert.deepEqual(parseDeepLink("/provider/prov_1/manage/portfolio"), {
      kind: "route",
      screen: "ProviderPortfolio",
      params: { providerId: "prov_1" },
    });
    assert.deepEqual(parseDeepLink("/u/ravi_shop"), {
      kind: "route",
      screen: "PublicProfile",
      params: { userId: "ravi_shop" },
    });
    assert.deepEqual(parseDeepLink("/business/biz_1/manage/queue"), {
      kind: "route",
      screen: "QueueManager",
      params: { businessId: "biz_1" },
    });
    assert.deepEqual(parseDeepLink("/business/biz_1/manage/edit-profile"), {
      kind: "route",
      screen: "BusinessProfileEditor",
      params: { businessId: "biz_1" },
    });
    assert.deepEqual(parseDeepLink("/business/biz_1/manage/broadcast"), {
      kind: "route",
      screen: "BroadcastRadius",
      params: { businessId: "biz_1" },
    });
    assert.deepEqual(parseDeepLink("/provider/prov_1/manage/availability"), {
      kind: "route",
      screen: "ProviderAvailability",
      params: { providerId: "prov_1" },
    });
    assert.deepEqual(parseDeepLink("/provider/prov_1/manage/inbox"), {
      kind: "route",
      screen: "ProviderLeadsInbox",
      params: { providerId: "prov_1", entityType: "PROVIDER" },
    });
    assert.deepEqual(parseDeepLink("/provider/prov_1/manage/reviews"), {
      kind: "route",
      screen: "ProviderReviews",
      params: { providerId: "prov_1", entityType: "PROVIDER" },
    });
    assert.deepEqual(parseDeepLink("/community-hub"), {
      kind: "route",
      screen: "CommunityHub",
    });
    assert.deepEqual(parseDeepLink("/settings/muted-stories"), {
      kind: "route",
      screen: "SettingsDetail",
      params: { section: "muted" },
    });
    assert.deepEqual(parseDeepLink("/chats?scope=BUSINESS&id=biz_1"), {
      kind: "route",
      screen: "ConversationList",
      params: { scope: "BUSINESS", entityId: "biz_1" },
    });
  });

  it("resolves active console part navigation and switch targets", () => {
    const custPart = { type: "customer" as const };
    const bizPart = { type: "business" as const, id: "biz_1" };
    const bizPart2 = { type: "business" as const, id: "biz_2" };
    const provPart = { type: "provider" as const, id: "prov_1" };
    const delivPart = { type: "delivery" as const };

    assert.equal(samePart(custPart, { type: "customer" }), true);
    assert.equal(samePart(bizPart, bizPart2), false);

    const custCtx = { type: "customer", id: null };
    const bizCtx = { type: "business", id: "biz_1" };

    assert.deepEqual(effectivePartForLocation(custCtx, "/business/biz_1/manage"), bizPart);
    assert.deepEqual(effectivePartForLocation(custCtx, "/provider/prov_1/manage"), provPart);
    assert.deepEqual(effectivePartForLocation(custCtx, "/delivery"), delivPart);
    assert.deepEqual(effectivePartForLocation(bizCtx, "/home"), custPart);

    assert.deepEqual(switchTarget(custCtx, "/business/biz_1/manage"), bizPart);
    assert.deepEqual(switchTarget(custCtx, "/provider/prov_1/manage"), provPart);
    assert.deepEqual(switchTarget(custCtx, "/delivery"), delivPart);
    assert.deepEqual(switchTarget(custCtx, "/chats?scope=PROVIDER&entityId=prov_1"), provPart);
    assert.equal(switchTarget(custCtx, "/home"), null);
    assert.equal(switchTarget(bizCtx, "/business/biz_1/manage/queue"), null);
  });
});
