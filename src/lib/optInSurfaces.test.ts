import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ENGAGEMENT_CHANGED_EVENT, needsPgData, notifyEngagementChanged, showOptIn, type EngagementSummary } from "./optInSurfaces";
import { filterProfileMenuGroups, type ProfileMenuGroup } from "./profileGrid";

const none: EngagementSummary = { hasStay: false, hasStayInvite: false, hasQueues: false, hasAgreements: false };

describe("showOptIn", () => {
  it("hides unused features", () => {
    expect(showOptIn("stay", none)).toBe(false);
    expect(showOptIn("queues", none)).toBe(false);
    expect(showOptIn("agreements", none)).toBe(false);
    expect(needsPgData(none)).toBe(false);
  });

  it("shows a feature once used — and My Stay for a pending invite too", () => {
    expect(showOptIn("stay", { ...none, hasStayInvite: true })).toBe(true);
    expect(showOptIn("stay", { ...none, hasStay: true })).toBe(true);
    expect(showOptIn("queues", { ...none, hasQueues: true })).toBe(true);
    expect(showOptIn("agreements", { ...none, hasAgreements: true })).toBe(true);
    expect(needsPgData({ ...none, hasStayInvite: true })).toBe(true);
  });

  it("shows everything while loading, for guests, or when the call failed", () => {
    for (const s of [undefined, null]) {
      expect(showOptIn("stay", s)).toBe(true);
      expect(showOptIn("queues", s)).toBe(true);
      expect(needsPgData(s)).toBe(true);
    }
  });

  it("announces first use so menus refresh", () => {
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    const spy = vi.fn();
    target.addEventListener(ENGAGEMENT_CHANGED_EVENT, spy);
    notifyEngagementChanged();
    vi.unstubAllGlobals();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("filterProfileMenuGroups with search-only rows", () => {
  const groups: ProfileMenuGroup[] = [
    {
      id: "activity",
      title: "Activity",
      rows: [
        { id: "appointments", label: "Bookings", onClick: () => {} },
        { id: "my-stay", label: "My Stay", keywords: "pg hostel", searchOnly: true, onClick: () => {} },
      ],
    },
    { id: "pg", title: "Stay", rows: [{ id: "only", label: "Rent", searchOnly: true, onClick: () => {} }] },
  ];

  it("leaves search-only rows (and groups left empty) out of the plain menu", () => {
    const out = filterProfileMenuGroups(groups, "");
    expect(out.map((g) => g.id)).toEqual(["activity"]);
    expect(out[0].rows.map((r) => r.id)).toEqual(["appointments"]);
  });

  it("still finds them by search", () => {
    const out = filterProfileMenuGroups(groups, "hostel");
    expect(out[0].rows.map((r) => r.id)).toEqual(["my-stay"]);
  });

  it("returns the same groups untouched when nothing is search-only", () => {
    const plain: ProfileMenuGroup[] = [{ id: "a", title: "A", rows: [{ id: "x", label: "X", onClick: () => {} }] }];
    expect(filterProfileMenuGroups(plain, "")).toBe(plain);
  });
});

describe("20261209020000_my_engagement_summary.sql", () => {
  const sql = readFileSync(resolve(__dirname, "../../supabase/migrations/20261209020000_my_engagement_summary.sql"), "utf8");
  it("is caller-scoped and closed to anon", () => {
    expect(sql).toMatch(/v_uid text := auth\.uid\(\)::text/);
    expect(sql).toMatch(/revoke all on function public\.my_engagement_summary\(\) from public, anon/);
    expect(sql).toMatch(/grant execute on function public\.my_engagement_summary\(\) to authenticated/);
  });
  it("reuses the invite rule instead of copying it", () => {
    expect(sql).toMatch(/exists \(select 1 from public\.pg_my_pending_invites\(\)\)/);
  });
});
