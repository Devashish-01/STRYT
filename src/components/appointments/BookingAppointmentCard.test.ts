import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import en from "@/lib/i18n/en";
import hi from "@/lib/i18n/hi";
import mr from "@/lib/i18n/mr";
import type { AppointmentRecord } from "@/types";

const mockLang = { current: "en" as "en" | "hi" | "mr" };

vi.mock("@/store", () => ({
  useApp: () => ({ showToast: vi.fn(), dataSaver: false }),
}));

vi.mock("@/lib/i18n", () => ({
  useI18n: () => {
    const dict = mockLang.current === "hi" ? hi : mockLang.current === "mr" ? mr : en;
    return {
      lang: mockLang.current,
      t: (key: string, fallback?: string) => (dict as Record<string, string>)[key] ?? fallback ?? key,
      tf: (key: string, params: Record<string, string | number>) => {
        let s = (dict as Record<string, string>)[key] ?? key;
        for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
        return s;
      },
      setLang: vi.fn(),
    };
  },
}));

import { BookingAppointmentCard } from "./BookingAppointmentCard";

function makeApt(overrides: Partial<AppointmentRecord> = {}): AppointmentRecord {
  return {
    id: "apt-b1",
    targetId: "b-1",
    targetName: "PocketKings Billiards & Arcade",
    targetType: "BUSINESS",
    customerId: "cust-1",
    customerName: "Asha",
    scheduledForISO: "2026-12-16T10:00:00.000Z",
    businessDate: "2026-12-16",
    dateLabel: "Today",
    timeLabel: "10:00 AM",
    status: "PENDING",
    packageId: "pkg-1",
    packageName: "8-Ball Pool Table (1 Hour)",
    packagePrice: 175,
    dayNo: 2,
    daySeq: 1,
    orderCode: "STRYT-16-2",
    paymentStatus: "UNPAID",
    createdAtISO: "2026-12-16T08:00:00.000Z",
    ...overrides,
  };
}

function renderCard(apt: AppointmentRecord, extra: Partial<Parameters<typeof BookingAppointmentCard>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(BookingAppointmentCard, {
      apt,
      dateDisplay: "Today",
      todayBusinessDate: "2026-12-16",
      tab: "UPCOMING",
      payable: true,
      canModify: true,
      isDismissible: false,
      busy: false,
      cancelling: false,
      openingTarget: false,
      loadingPay: false,
      onPay: vi.fn(),
      onCancel: vi.fn(),
      onReschedule: vi.fn(),
      onBookAgain: vi.fn(),
      onReview: vi.fn(),
      onDismiss: vi.fn(),
      onPreviewPhoto: vi.fn(),
      onNavigateProfile: vi.fn(),
      ...extra,
    }),
  );
}

describe("ISSUE-039 & ISSUE-045 BookingAppointmentCard compact + expandable dropdown", () => {
  it("renders a clean compact summary collapsed by default and opens full details via dropdown", () => {
    mockLang.current = "en";
    const collapsedBiz = renderCard(makeApt());
    expect(collapsedBiz).toContain('aria-expanded="false"');
    expect(collapsedBiz).toContain("Business booking");
    expect(collapsedBiz).toContain("PocketKings Billiards &amp; Arcade");
    expect(collapsedBiz).toContain("8-Ball Pool Table (1 Hour) · Today at 10:00 AM");
    expect(collapsedBiz).toContain("Pay ₹175");
    // Cluttered metadata & secondary buttons stay neatly tucked in the dropdown until opened
    expect(collapsedBiz).not.toContain("STRYT-16-2");
    expect(collapsedBiz).not.toContain("View Business");

    const expandedBiz = renderCard(makeApt(), { defaultExpanded: true });
    expect(expandedBiz).toContain('aria-expanded="true"');
    expect(expandedBiz).toContain("STRYT-16-2");
    expect(expandedBiz).toContain("#2");
    expect(expandedBiz).toContain("Reserved item");
    expect(expandedBiz).toContain("View Business");
    expect(expandedBiz).toContain("Reschedule");
    expect(expandedBiz).toContain("Cancel");

    const expandedProv = renderCard(
      makeApt({
        id: "apt-p1",
        targetId: "p-1",
        targetName: "Rohan Sharma — Senior AC & Home Appliance Technician",
        targetType: "PROVIDER",
        packageName: "Split AC Deep Cleaning Service",
        packagePrice: 499,
        dayNo: 1,
      }),
      { defaultExpanded: true },
    );
    expect(expandedProv).toContain('data-booking-target-type="PROVIDER"');
    expect(expandedProv).toContain("Provider appointment");
    expect(expandedProv).toContain("Service");
    expect(expandedProv).toContain("Split AC Deep Cleaning Service");
    expect(expandedProv).toContain("View provider");
    expect(expandedProv).toContain("border-radius:50%");
    expect(collapsedBiz).not.toContain("border-radius:50%;border:1.5px solid var(--brand-300)");
  });

  it("removes 'You're {n} here today' for every number across EN/HI/MR while keeping #dayNo and orderCode in expanded details", () => {
    for (const lang of ["en", "hi", "mr"] as const) {
      mockLang.current = lang;
      for (const n of [1, 2, 7]) {
        const html = renderCard(makeApt({ dayNo: n, orderCode: `STRYT-16-${n}` }), { defaultExpanded: true });
        expect(html).not.toContain("here today");
        expect(html).not.toContain("आपका नंबर");
        expect(html).not.toContain("तुमचा क्रमांक");
        expect(html).toContain(`#${n}`);
        expect(html).toContain(`STRYT-16-${n}`);
      }
    }
    mockLang.current = "en";
  });

  it("shows consistent pending verification, unpaid, paid, rejected, completed, and cancelled states", () => {
    const pendingHtml = renderCard(makeApt({ paymentStatus: "PENDING_CONFIRM", paymentMethod: "UPI", paymentAmount: 175 }), {
      defaultExpanded: true,
    });
    expect(pendingHtml).toContain("Awaiting confirmation");
    expect(pendingHtml).not.toContain(">Unpaid<");

    const completedHtml = renderCard(
      makeApt({ status: "COMPLETED", paymentStatus: "PAID", paymentMethod: "UPI", paymentAmount: 175 }),
      { tab: "PAST", canModify: false, defaultExpanded: true },
    );
    expect(completedHtml).toContain("Rate &amp; Review");
    expect(completedHtml).toContain("Book again");
    expect(completedHtml).toContain("Paid");

    const cancelledHtml = renderCard(makeApt({ status: "CANCELLED", paymentStatus: "UNPAID" }), {
      tab: "UPCOMING",
      payable: false,
      canModify: false,
      defaultExpanded: true,
    });
    expect(cancelledHtml).toContain("Cancelled");
    expect(cancelledHtml).not.toContain("Pay ₹175");
  });
});
