import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Business, Provider } from "@/types";

const state = {
  uid: "owner-1" as string | null,
  contacts: [] as Record<string, unknown>[],
  notes: [] as Record<string, unknown>[],
  contactsError: null as { code: string; message: string } | null,
  notesError: null as { code: string; message: string } | null,
};

vi.mock("@/lib/supabaseClient", () => ({
  currentUserId: async () => state.uid,
  getSupabase: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: () => builder,
        in: async (_col: string, ids: string[]) => {
          if (table === "listing_private_contacts") {
            if (state.contactsError) return { data: null, error: state.contactsError };
            return { data: state.contacts.filter((r) => ids.includes(String(r.target_id))), error: null };
          }
          if (table === "listing_verification_notes") {
            if (state.notesError) return { data: null, error: state.notesError };
            return { data: state.notes.filter((r) => ids.includes(String(r.target_id))), error: null };
          }
          return { data: [], error: null };
        },
      };
      return builder;
    },
  }),
}));

import {
  BUSINESS_PUBLIC_COLUMNS,
  PROVIDER_PUBLIC_COLUMNS,
  hydrateOwnedBusinessesPrivacy,
  hydrateOwnedProvidersPrivacy,
} from "./listingPrivacy";

beforeEach(() => {
  state.uid = "owner-1";
  state.contacts = [];
  state.notes = [];
  state.contactsError = null;
  state.notesError = null;
});

describe("listingPrivacy", () => {
  it("omits sensitive admin and legacy KYC columns from public select lists", () => {
    for (const forbidden of [
      "verification_reason",
      "verification_reviewed_by",
      "rejection_reason",
      "pending_lat",
      "pending_lng",
      "upi_id",
      "verification_documents",
      "verification_document_url",
      "aadhaar_doc_url",
      "pan_doc_url",
    ]) {
      expect(BUSINESS_PUBLIC_COLUMNS).not.toContain(forbidden);
      expect(PROVIDER_PUBLIC_COLUMNS).not.toContain(forbidden);
    }
  });

  it("hydrates hidden contacts and rejection notes for the owner only", async () => {
    state.contacts = [
      {
        target_id: "b_owned",
        phone: "+919822012345",
        whatsapp: "+919822012345",
        email: "hidden@shop.in",
        address_line1: "42 Secret Lane",
        lat: 18.52041,
        lng: 73.85672,
      },
      {
        target_id: "b_other",
        phone: "+919822099999",
        whatsapp: null,
        email: "leak@other.in",
        address_line1: "Should Never Merge",
        lat: 12.97,
        lng: 77.59,
      },
    ];
    state.notes = [
      {
        target_id: "b_owned",
        verification_reason: "Blurry trade licence scan",
        verification_reviewed_by: "admin-1",
        verification_reviewed_at: "2026-12-15T10:00:00Z",
      },
    ];

    const owned = {
      id: "b_owned",
      ownerUserId: "owner-1",
      phone: "",
      email: "",
      addressLine1: "",
      lat: 18.52,
      lng: 73.86,
      showPhonePublicly: false,
      showEmailPublicly: false,
      locationPublic: false,
    } as unknown as Business;

    const other = {
      id: "b_other",
      ownerUserId: "owner-2",
      phone: "",
      email: "",
      addressLine1: "",
      lat: 12.97,
      lng: 77.59,
    } as unknown as Business;

    const [hOwned, hOther] = await hydrateOwnedBusinessesPrivacy([owned, other]);
    expect(hOwned.phone).toBe("+919822012345");
    expect(hOwned.email).toBe("hidden@shop.in");
    expect(hOwned.addressLine1).toBe("42 Secret Lane");
    expect(hOwned.lat).toBe(18.52041);
    expect((hOwned as any).verificationReason).toBe("Blurry trade licence scan");

    expect(hOther.email).toBe("");
    expect(hOther.addressLine1).toBe("");
  });

  it("hydrates provider private fields and degrades cleanly if migration tables are missing", async () => {
    state.contactsError = { code: "PGRST205", message: "missing table" };
    const prov = { id: "p_1", userId: "owner-1", email: "", phone: "" } as unknown as Provider;
    const [res] = await hydrateOwnedProvidersPrivacy([prov]);
    expect(res.id).toBe("p_1");
    expect(res.email).toBe("");

    state.contactsError = null;
    state.contacts = [
      { target_id: "p_1", phone: "+919822011111", whatsapp: null, email: "p@stryt.in", address_line1: null, lat: 18.5234, lng: 73.8543 },
    ];
    const [hydrated] = await hydrateOwnedProvidersPrivacy([prov]);
    expect(hydrated.phone).toBe("+919822011111");
    expect(hydrated.email).toBe("p@stryt.in");
    expect(hydrated.lat).toBe(18.5234);
  });
});
