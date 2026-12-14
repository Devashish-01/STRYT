import { afterEach, describe, expect, it, vi } from "vitest";
import {
  contactGuardMessage,
  findLikelyDuplicate,
  newSubmissionId,
  requireContactNumber,
  storedContactNumber,
} from "./listingSubmission";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => vi.unstubAllGlobals());

describe("requireContactNumber", () => {
  it("stores a mobile or a landline with its STD code as +91", () => {
    expect(requireContactNumber("98220 12345")).toBe("+919822012345");
    expect(requireContactNumber("+91 98220-12345")).toBe("+919822012345");
    expect(requireContactNumber("09822012345")).toBe("+919822012345");
    expect(requireContactNumber("0731 401 2345")).toBe("+917314012345");
    expect(requireContactNumber("020 2612 3456")).toBe("+912026123456");
  });

  it("refuses a missing, short, long or sample number instead of reshaping it", () => {
    expect(() => requireContactNumber("")).toThrow("Add a contact number.");
    expect(() => requireContactNumber(undefined)).toThrow("Add a contact number.");
    // Cutting an eleven-digit typo to its last ten digits used to save a different person's number.
    expect(() => requireContactNumber("98220123456")).toThrow("10-digit mobile number");
    expect(() => requireContactNumber("12345")).toThrow("10-digit mobile number");
    expect(() => requireContactNumber("+44 7911 123456")).toThrow("10-digit mobile number");
    expect(() => requireContactNumber("9876543210")).toThrow("that one is an example");
  });
});

describe("storedContactNumber", () => {
  it("normalizes a valid number, clears a blank one and leaves the rest for the server to refuse", () => {
    expect(storedContactNumber("98220 12345")).toBe("+919822012345");
    expect(storedContactNumber("  ")).toBeNull();
    expect(storedContactNumber(undefined)).toBeNull();
    expect(storedContactNumber("12345")).toBe("12345");
  });
});

describe("contactGuardMessage", () => {
  it("turns the database refusals into something the owner can act on", () => {
    expect(contactGuardMessage({ message: "CONTACT_NUMBER_REQUIRED" })).toBe("Add a contact number.");
    expect(contactGuardMessage({ message: "CONTACT_NUMBER_INVALID" })).toMatch(/10-digit mobile number/);
    expect(contactGuardMessage({ message: "permission denied" })).toBeNull();
    expect(contactGuardMessage(null)).toBeNull();
  });
});

describe("newSubmissionId", () => {
  it("returns a new version 4 id every time", () => {
    const first = newSubmissionId();
    expect(first).toMatch(UUID_V4);
    expect(newSubmissionId()).not.toBe(first);
  });

  it("still returns one where randomUUID does not exist (old Android WebView)", () => {
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: real.getRandomValues.bind(real) });
    expect(newSubmissionId()).toMatch(UUID_V4);
  });
});

describe("findLikelyDuplicate", () => {
  const shop = { id: "b1", name: "Banyan Roast", addressLine1: "3 Test Lane, Test Nagar", city: "Pune", lat: 18.5204, lng: 73.8567 };

  it("matches the same name at the same pin or the same address, ignoring case and punctuation", () => {
    expect(findLikelyDuplicate([shop], { name: "banyan  roast!", lat: 18.5205, lng: 73.8567 })).toBe(shop);
    expect(findLikelyDuplicate([shop], { name: "Banyan Roast", addressLine1: "3, Test Lane - Test Nagar", city: "PUNE" })).toBe(shop);
  });

  it("does not match a second branch or a different shop next door", () => {
    expect(findLikelyDuplicate([shop], { name: "Banyan Roast", addressLine1: "9 Other Road", city: "Pune", lat: 18.56, lng: 73.9 })).toBeNull();
    expect(findLikelyDuplicate([shop], { name: "Banyan Books", addressLine1: shop.addressLine1, city: "Pune", lat: shop.lat, lng: shop.lng })).toBeNull();
    expect(findLikelyDuplicate([shop], { name: "Banyan Roast" })).toBeNull();
    expect(findLikelyDuplicate([shop], { name: "  " })).toBeNull();
  });

  it("tells Devanagari names apart by their vowel signs", () => {
    const hindi = { ...shop, name: "चाय घर" };
    expect(findLikelyDuplicate([hindi], { name: "चाय घर", lat: shop.lat, lng: shop.lng })).toBe(hindi);
    expect(findLikelyDuplicate([hindi], { name: "चाय घोर", lat: shop.lat, lng: shop.lng })).toBeNull();
  });
});
