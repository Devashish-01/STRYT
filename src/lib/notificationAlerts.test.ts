import { describe, expect, it } from "vitest";
import {
  AlertDeduplicator,
  isWithinQuietHours,
  shouldMuteForegroundAlertSound,
} from "./notificationAlerts";

describe("ISSUE-043 notification alerts dedup & sound gating", () => {
  it("evaluates quiet hours correctly in the user's timezone", () => {
    // 23:15 IST = 17:45 UTC (quiet); 10:15 IST = 04:45 UTC (daytime)
    const lateIst = new Date("2026-12-15T17:45:00.000Z");
    const dayIst = new Date("2026-12-15T04:45:00.000Z");

    expect(isWithinQuietHours("Asia/Kolkata", lateIst)).toBe(true);
    expect(isWithinQuietHours("Asia/Kolkata", dayIst)).toBe(false);

    expect(
      shouldMuteForegroundAlertSound({ notifSilent: false, notifQuietHours: true, timezone: "Asia/Kolkata" }, lateIst),
    ).toBe(true);
    expect(
      shouldMuteForegroundAlertSound({ notifSilent: false, notifQuietHours: true, timezone: "Asia/Kolkata" }, dayIst),
    ).toBe(false);
    expect(
      shouldMuteForegroundAlertSound({ notifSilent: true, notifQuietHours: false, timezone: "Asia/Kolkata" }, dayIst),
    ).toBe(true);
  });

  it("deduplicates Realtime + remote push replays of the same notification without suppressing distinct events close together", () => {
    const dedup = new AlertDeduplicator();
    const t0 = 1_700_000_000_000;

    // 1. Event arrives via Supabase Realtime first
    expect(
      dedup.accept(
        {
          id: "notif-101",
          type: "APPOINTMENT",
          title: "New booking from Rahul",
          body: "Pool Table at 5:00 PM",
          deepLink: "/business/b1/manage/appointments",
          entityId: "b1",
        },
        t0,
      ),
    ).toBe(true);

    // 2. Same event arrives via redacted FCM/Web push with matching id -> deduplicated
    expect(
      dedup.accept(
        {
          id: "notif-101",
          type: "APPOINTMENT",
          title: "STRYT activity",
          body: "Open STRYT to view this update.",
          deepLink: "/business/b1/manage/appointments",
          entityId: "b1",
        },
        t0 + 250,
      ),
    ).toBe(false);

    // 3. Push arrives WITHOUT notification id shortly after Realtime for same entity -> deduplicated
    expect(
      dedup.accept(
        {
          id: "push:1700000000300",
          type: "APPOINTMENT",
          title: "STRYT activity",
          body: "Open STRYT to view this update.",
          deepLink: "/business/b1/manage/appointments",
          entityId: "b1",
        },
        t0 + 500,
      ),
    ).toBe(false);

    // 4. Two distinct events close together -> BOTH accepted
    expect(
      dedup.accept(
        {
          id: "notif-102",
          type: "APPOINTMENT",
          title: "Payment verification needed",
          body: "₹175 claim",
          deepLink: "/business/b1/manage/appointments",
          entityId: "b1",
        },
        t0 + 600,
      ),
    ).toBe(true);

    // 5. Two distinct follow requesters with same name -> BOTH accepted
    expect(
      dedup.accept(
        {
          id: "notif-f1",
          type: "SYSTEM",
          title: "New follow request",
          body: "Asha wants to follow you",
          deepLink: "/followers",
          dedupKey: "requester:u1",
        },
        t0 + 700,
      ),
    ).toBe(true);
    expect(
      dedup.accept(
        {
          id: "notif-f2",
          type: "SYSTEM",
          title: "New follow request",
          body: "Asha wants to follow you",
          deepLink: "/followers",
          dedupKey: "requester:u2",
        },
        t0 + 720,
      ),
    ).toBe(true);
  });
});
