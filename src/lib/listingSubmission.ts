// Registering a business must leave the owner with one listing, however many times Submit is tapped or the
// request is retried (ISSUE-006), and with a number customers can reach (ISSUE-010).
import { distanceKm } from "@/lib/deliveryTerms";
import { contactNumberProblem, normalizePhone, type ContactNumberProblem } from "@/lib/phone";

const CONTACT_NUMBER_MESSAGES: Record<ContactNumberProblem, string> = {
  required: "Add a contact number.",
  invalid: "Enter a 10-digit mobile number, or a landline with its STD code.",
  sample: "Enter your own number — that one is an example.",
};

/** The stored form of a new listing's phone or WhatsApp number; throws when customers could not reach it. */
export function requireContactNumber(input: unknown): string {
  const value = typeof input === "string" ? input : "";
  const problem = contactNumberProblem(value);
  if (problem) throw new Error(CONTACT_NUMBER_MESSAGES[problem]);
  return normalizePhone(value);
}

/** Rewrites a number already being saved into the stored form. Invalid values pass through for the server to refuse. */
export function storedContactNumber(input: unknown): string | null {
  const value = typeof input === "string" ? input.trim() : "";
  if (!value) return null;
  return contactNumberProblem(value) ? value : normalizePhone(value);
}

/** Server refusals from the listing contact guard, as something the owner can act on. */
export function contactGuardMessage(error: { message?: string } | null | undefined): string | null {
  if (/CONTACT_NUMBER_REQUIRED/.test(error?.message ?? "")) return CONTACT_NUMBER_MESSAGES.required;
  if (/CONTACT_NUMBER_INVALID/.test(error?.message ?? "")) return CONTACT_NUMBER_MESSAGES.invalid;
  return null;
}

/**
 * Id of one registration attempt. It is saved in the form draft and sent with the insert, so a retry after a lost
 * response finds the listing the first attempt created (businesses.client_submission_id).
 */
export function newSubmissionId(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  // Android WebViews before 92 have no randomUUID; build an RFC 4122 version 4 id from getRandomValues.
  const bytes = c.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface ListingPlace {
  name: string;
  addressLine1?: string | null;
  city?: string | null;
  lat?: number | null;
  lng?: number | null;
}

/** Two pins closer than this are the same premises for duplicate detection. */
const SAME_PLACE_KM = 0.25;

// Letters, combining marks (Devanagari vowel signs) and digits are what distinguish two names.
const comparable = (value: string | null | undefined) =>
  (value ?? "").normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

function samePlace(a: ListingPlace, b: ListingPlace): boolean {
  if (a.lat != null && a.lng != null && b.lat != null && b.lng != null) {
    if (distanceKm({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }) <= SAME_PLACE_KM) return true;
  }
  const address = comparable(a.addressLine1);
  return address !== "" && address === comparable(b.addressLine1) && comparable(a.city) === comparable(b.city);
}

/**
 * The owner's listing that already has this name at this place, if any. A second branch under the same name is
 * legitimate, so this only asks for confirmation — it never blocks.
 */
export function findLikelyDuplicate<T extends ListingPlace>(existing: T[], candidate: ListingPlace): T | null {
  const name = comparable(candidate.name);
  if (!name) return null;
  return existing.find((listing) => comparable(listing.name) === name && samePlace(listing, candidate)) ?? null;
}
