import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Registration must leave the owner with one business, with a number customers can reach (ISSUE-006, ISSUE-010):
 * the number is checked before anything is sent, a retried attempt returns the listing the first one created, and
 * the app keeps working before migration 20261214100000 is applied.
 */

type Row = Record<string, unknown>;
type DbError = { code?: string; message: string };

const state = {
  inserts: [] as Row[],
  insertResults: [] as { data: Row | null; error: DbError | null }[],
  existing: null as Row | null,
  lookups: [] as [string, unknown][][],
};

vi.mock("@/lib/supabaseClient", () => ({
  currentUserId: async () => "user-1",
  getSupabase: () => ({
    rpc: () => ({ maybeSingle: async () => ({ data: { lat: 18.52, lng: 73.85 }, error: null }) }),
    from: (table: string) => {
      const filters: [string, unknown][] = [];
      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: (column: string, value: unknown) => { filters.push([column, value]); return builder; },
        neq: (column: string, value: unknown) => { filters.push([`${column}!=`, value]); return builder; },
        maybeSingle: async () => {
          if (table !== "businesses") return { data: { area: "Kothrud" }, error: null };
          state.lookups.push(filters);
          return { data: state.existing, error: null };
        },
        insert: (row: Row) => {
          state.inserts.push({ ...row });
          const result = state.insertResults.shift() ?? { data: { id: "b_new", ...row }, error: null };
          return { select: () => ({ maybeSingle: async () => result }) };
        },
      };
      return builder;
    },
  }),
}));
vi.mock("./catalogService", () => ({
  requireMarketplaceEntry: async () => {},
  visibleMarketplaceEntries: async (entries: unknown[]) => entries,
}));

import { businessService } from "./businessService";

const draft = { name: "Banyan Roast", addressLine1: "3 Test Lane", city: "Pune", phone: "98220 12345" };
const submissionId = "7f6c1a52-3b0e-4d3c-9a2f-1c2d3e4f5a6b";

beforeEach(() => {
  state.inserts = [];
  state.insertResults = [];
  state.existing = null;
  state.lookups = [];
});

describe("businessService.create", () => {
  it("sends the number in stored form with the attempt id", async () => {
    const created = await businessService.create({ ...draft, whatsapp: "0731 401 2345" }, { submissionId });
    expect(created.id).toBe("b_new");
    expect(state.inserts).toHaveLength(1);
    expect(state.inserts[0]).toMatchObject({
      phone: "+919822012345",
      whatsapp: "+917314012345",
      client_submission_id: submissionId,
      status: "PENDING",
      owner_user_id: "user-1",
    });
  });

  it("refuses a missing or sample number before writing anything", async () => {
    await expect(businessService.create({ ...draft, phone: "" })).rejects.toThrow("Add a contact number.");
    await expect(businessService.create({ ...draft, phone: "9876543210" })).rejects.toThrow("that one is an example");
    await expect(businessService.create({ ...draft, whatsapp: "12345" })).rejects.toThrow("10-digit mobile number");
    expect(state.inserts).toHaveLength(0);
  });

  it("returns the listing an earlier attempt created when the retry is refused", async () => {
    state.insertResults = [{ data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } }];
    state.existing = { id: "b_first", name: "Banyan Roast", client_submission_id: submissionId };
    const created = await businessService.create(draft, { submissionId });
    expect(created.id).toBe("b_first");
    expect(state.lookups[0]).toEqual([["owner_user_id", "user-1"], ["client_submission_id", submissionId], ["status!=", "DELETED"]]);
  });

  it("finds it even when the refusal is the five-business limit", async () => {
    state.insertResults = [{ data: null, error: { code: "P0001", message: "BUSINESS_OWNER_LIMIT_REACHED" } }];
    state.existing = { id: "b_fifth", client_submission_id: submissionId };
    expect((await businessService.create(draft, { submissionId })).id).toBe("b_fifth");
  });

  it("reports the limit and the server's number refusal in words the owner can act on", async () => {
    state.insertResults = [{ data: null, error: { code: "P0001", message: "BUSINESS_OWNER_LIMIT_REACHED" } }];
    await expect(businessService.create(draft, { submissionId })).rejects.toThrow("limit of 5 businesses");
    state.insertResults = [{ data: null, error: { code: "P0001", message: "CONTACT_NUMBER_INVALID" } }];
    await expect(businessService.create(draft, { submissionId })).rejects.toThrow("10-digit mobile number");
  });

  it("still registers before the attempt-id column exists", async () => {
    state.insertResults = [{ data: null, error: { code: "PGRST204", message: "Could not find the 'client_submission_id' column of 'businesses' in the schema cache" } }];
    const created = await businessService.create(draft, { submissionId });
    expect(created.id).toBe("b_new");
    expect(state.inserts).toHaveLength(2);
    expect(state.inserts[1]).not.toHaveProperty("client_submission_id");
    expect(state.lookups).toHaveLength(0);
  });

  it("leaves a single listing across ten repeated concurrent retries with one submission id", async () => {
    state.insertResults = [
      { data: { id: "b_single", name: "Banyan Roast", client_submission_id: submissionId }, error: null },
      ...Array.from({ length: 9 }, () => ({
        data: null,
        error: { code: "23505", message: "duplicate key value violates unique constraint" },
      })),
    ];
    state.existing = { id: "b_single", name: "Banyan Roast", client_submission_id: submissionId };
    const results = await Promise.all(
      Array.from({ length: 10 }, () => businessService.create(draft, { submissionId })),
    );
    expect(new Set(results.map((r) => r.id))).toEqual(new Set(["b_single"]));
  });
});
