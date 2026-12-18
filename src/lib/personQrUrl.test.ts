import { describe, expect, it } from "vitest";
import { personQrUrl } from "@/lib/personQrUrl";

describe("personQrUrl", () => {
  it("is the public profile link and nothing else", () => {
    const url = personQrUrl("9f3c2a10-7b4e-4d21-8a6c-1e5f0b7d3c42");
    expect(url).toBe("https://stryt.in/u/9f3c2a10-7b4e-4d21-8a6c-1e5f0b7d3c42");
    expect(url).not.toMatch(/\+?\d{10}/);
    expect(url).not.toContain("@");
    expect(url).not.toContain("?");
  });
});
