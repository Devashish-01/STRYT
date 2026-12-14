import { describe, expect, it } from "vitest";
import { normalizeSearchText } from "./searchText";

describe("normalizeSearchText", () => {
  it("treats the same words with different spacing as one search", () => {
    expect(normalizeSearchText("  Banyan   Roast \n")).toBe("Banyan Roast");
    expect(normalizeSearchText("   ")).toBe("");
  });
});
