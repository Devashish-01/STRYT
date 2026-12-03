import { describe, it, expect, vi, beforeEach } from "vitest";

const sbMock = vi.hoisted(() => {
  const convInsertPayload = vi.fn();
  const makeQuery = (table: string) => {
    let isInsert = false;
    const q: any = {
      select: vi.fn(() => q),
      eq: vi.fn(() => q),
      is: vi.fn(() => q),
      insert: vi.fn((payload: any) => {
        isInsert = true;
        convInsertPayload(payload);
        return q;
      }),
      maybeSingle: vi.fn(async () => {
        if (table === "conversations") {
          return { error: null, data: isInsert ? state.createdConv : state.existingConv };
        }
        return { error: null, data: state.otherProfile };
      }),
    };
    return q;
  };
  const state = {
    currentUserId: "u-staff",
    existingConv: null as any,
    createdConv: null as any,
    otherProfile: { id: "u-customer", name: "Asha", alias: "Asha A.", avatar: "asha.png", show_name_publicly: true },
  };
  return {
    convInsertPayload,
    state,
    getSupabase: vi.fn(() => ({
      from: vi.fn((table: string) => makeQuery(table)),
    })),
    currentUserId: vi.fn(async () => state.currentUserId),
  };
});

vi.mock("@/lib/supabaseClient", () => ({
  getSupabase: sbMock.getSupabase,
  currentUserId: sbMock.currentUserId,
}));

import { chatService, inboxScopeFor, resolveOther } from "./chatService";
import type { Conversation } from "@/types";

/**
 * Who a chat shows as "the other side", and where its "View contact" goes. A customer who messaged a shop or a
 * provider must land on that listing's page — it used to open the owner's personal profile.
 */

const OWNER = "u-owner";
const CUSTOMER = "u-customer";

const conv = (over: Partial<Conversation> = {}): Conversation => ({
  id: "c1", participantA: CUSTOMER, participantB: OWNER, lastMessageAt: "", lastMessagePreview: "",
  hasUnreadA: false, hasUnreadB: false, createdAt: "", ...over,
});
const person = (id: string, name: string) => ({ id, name, avatar: `${id}.png` });

describe("the other side of a chat, and where its profile is", () => {
  it("a customer messaging a business sees the business, and opens the business page", () => {
    const c = conv({ subjectType: "business", subjectId: "b1", subjectName: "Test Salon", subjectAvatar: "logo.png", subjectOwnerId: OWNER });
    expect(resolveOther(c, CUSTOMER, person(OWNER, "Owner Person"))).toEqual({
      id: OWNER, name: "Test Salon", avatar: "logo.png", profilePath: "/business/b1", kind: "business",
    });
  });

  it("a customer messaging a provider opens the provider page", () => {
    const c = conv({ subjectType: "provider", subjectId: "p1", subjectName: "Ravi Plumbing", subjectOwnerId: OWNER });
    const other = resolveOther(c, CUSTOMER, person(OWNER, "Ravi"));
    expect(other).toMatchObject({ name: "Ravi Plumbing", profilePath: "/provider/p1", kind: "provider" });
  });

  it("never sends a customer to the owner's personal profile", () => {
    const c = conv({ subjectType: "business", subjectId: "b1", subjectName: "Test Salon", subjectOwnerId: OWNER });
    expect(resolveOther(c, CUSTOMER, person(OWNER, "Owner Person")).profilePath).not.toContain(OWNER);
  });

  it("the owner sees the customer, and opens the customer's profile", () => {
    const c = conv({ subjectType: "business", subjectId: "b1", subjectName: "Test Salon", subjectOwnerId: OWNER });
    expect(resolveOther(c, OWNER, person(CUSTOMER, "Asha"))).toEqual({
      id: CUSTOMER, name: "Asha", avatar: `${CUSTOMER}.png`, profilePath: `/u/${CUSTOMER}`, kind: "user",
    });
  });

  it("a plain chat between two people is unchanged", () => {
    expect(resolveOther(conv(), CUSTOMER, person(OWNER, "Friend"))).toMatchObject({
      name: "Friend", profilePath: `/u/${OWNER}`, kind: "user",
    });
  });

  it("an older listing chat with no recorded owner still opens the listing for the other side", () => {
    const c = conv({ subjectType: "provider", subjectId: "p9", subjectName: null, subjectOwnerId: null });
    expect(resolveOther(c, CUSTOMER)).toMatchObject({ name: "Provider", profilePath: "/provider/p9", kind: "provider" });
  });

  it("falls back to a generic person when the profile could not be read", () => {
    expect(resolveOther(conv(), CUSTOMER)).toEqual({
      id: OWNER, name: "STRYT user", avatar: "", profilePath: `/u/${OWNER}`, kind: "user",
    });
  });
});

describe("the chat screen uses it", () => {
  it("links the header and View contact through profilePath, not a hard-coded /u/ path", async () => {
    const { readFileSync } = await vi.importActual<typeof import("node:fs")>("node:fs");
    const src = readFileSync("src/screens/chat/ChatThread.tsx", "utf8");
    expect(src).not.toMatch(/nav\(`\/u\/\$\{other\.id\}`\)/);
    expect(src.match(/nav\(other\.profilePath\)/g)?.length).toBe(2);
  });
});

describe("delegated staff chat identity and attribution", () => {
  const STAFF = "u-staff";

  beforeEach(() => {
    sbMock.convInsertPayload.mockReset();
    sbMock.state.currentUserId = STAFF;
    sbMock.state.existingConv = null;
    sbMock.state.createdConv = {
      id: "c-staff-1",
      participant_a: CUSTOMER,
      participant_b: STAFF,
      subject_type: "business",
      subject_id: "b1",
      subject_name: "Test Salon",
      subject_avatar: "logo.png",
      subject_owner_id: OWNER,
      team_entity_id: "b1",
      last_message_at: "",
      last_message_preview: "",
      has_unread_a: false,
      has_unread_b: false,
      created_at: "",
    };
  });

  it("shows delegated staff the customer profile and routes the chat into the business inbox", () => {
    const c = conv({
      participantA: CUSTOMER,
      participantB: STAFF,
      subjectType: "business",
      subjectId: "b1",
      subjectName: "Test Salon",
      subjectOwnerId: OWNER,
    });
    expect(resolveOther(c, STAFF, person(CUSTOMER, "Asha"), ["b1"])).toEqual({
      id: CUSTOMER,
      name: "Asha",
      avatar: `${CUSTOMER}.png`,
      profilePath: `/u/${CUSTOMER}`,
      kind: "user",
    });
    expect(inboxScopeFor(c, STAFF, ["b1"])).toEqual({ scope: "BUSINESS", id: "b1" });
  });

  it("preserves the customer recipient and sets team_entity_id when delegated staff starts a chat", async () => {
    const result = await chatService.getOrCreate(
      CUSTOMER,
      { type: "business", id: "b1", name: "Test Salon", avatar: "logo.png", ownerUserId: OWNER },
      { fromSeller: true }
    );
    expect(sbMock.convInsertPayload).toHaveBeenCalledWith(
      expect.objectContaining({
        participant_a: CUSTOMER,
        participant_b: STAFF,
        subject_owner_id: OWNER,
        team_entity_id: "b1",
      })
    );
    expect(result.otherUser).toMatchObject({ id: CUSTOMER, kind: "user", profilePath: `/u/${CUSTOMER}` });
  });
});
