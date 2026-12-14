import { describe, expect, it } from "vitest";
import { contactNumberProblem, isSamplePhone, isValidPhone, normalizePhone } from "./phone";
import en from "./i18n/en";

describe("isSamplePhone / isValidPhone", () => {
  it("rejects the stock example number however it is typed", () => {
    for (const v of ["9876543210", "+91 98765 43210", "09876543210", "919876543210"]) {
      expect(isSamplePhone(v)).toBe(true);
      expect(isValidPhone(v)).toBe(false);
    }
  });

  it("rejects repeated digits, straight runs and alternating patterns", () => {
    for (const v of ["9999999999", "6789012345", "9898989898", "9876598765", "7777777777"]) {
      expect(isValidPhone(v)).toBe(false);
    }
  });

  it("still accepts ordinary numbers", () => {
    for (const v of ["9822012345", "+91 70451 88231", "06350011223"]) {
      expect(isSamplePhone(v)).toBe(false);
      expect(isValidPhone(v)).toBe(true);
    }
    expect(normalizePhone("98220 12345")).toBe("+919822012345");
  });

  it("never shows a number as the phone field's hint (test robots type the hint in)", () => {
    const strings = en as unknown as Record<string, string>;
    expect(strings.mobile_phone_placeholder).not.toMatch(/\d{6,}/);
    expect(strings.pg_field_phone_ph).not.toMatch(/\d{6,}/);
  });
});

describe("contactNumberProblem", () => {
  it("accepts a mobile or a landline with its STD code", () => {
    for (const v of ["9822012345", "+91 98220 12345", "09822012345", "0731 401 2345", "020-2612-3456"]) {
      expect(contactNumberProblem(v)).toBeNull();
    }
  });

  it("says what is wrong otherwise", () => {
    expect(contactNumberProblem("")).toBe("required");
    expect(contactNumberProblem("   ")).toBe("required");
    expect(contactNumberProblem("982201234")).toBe("invalid");
    expect(contactNumberProblem("98220123456")).toBe("invalid");
    expect(contactNumberProblem("+44 7911 123456")).toBe("invalid");
    expect(contactNumberProblem("9876543210")).toBe("sample");
  });
});
