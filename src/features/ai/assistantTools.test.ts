import { describe, expect, it } from "vitest";
import { destination, readDraft } from "./assistantTools";

describe("assistant boundary", () => {
  const go = (action: string) => ({
    action,
    query: "https://other.test/private",
  });
  it("cannot open arbitrary links or administrative pages", () => {
    for (
      const action of [
        "https://example.org",
        "/admin",
        "constructor",
        "delete",
        "none",
      ]
    ) {
      expect(destination(go(action), "customer")).toBeUndefined();
    }
    expect(destination(go("search"), "customer")).toBe("/search");
  });
  it("keeps seller actions in the active console", () => {
    expect(destination(go("appointments"), "business", "b_shop")).toBe(
      "/business/b_shop/manage/appointments",
    );
    expect(destination(go("appointments"), "provider", "p_work")).toBe(
      "/provider/p_work/manage/jobs",
    );
    expect(destination(go("catalog"), "customer")).toBeUndefined();
    expect(destination(go("dashboard"), "business", "../../admin"))
      .toBeUndefined();
    expect(destination(go("visits"), "customer")).toBe("/visits");
  });
  it("rejects incomplete or malformed model responses", () => {
    const draft = {
      ...go("none"),
      answer: "What do you offer?",
      category: "",
      items: "",
      description: "",
      name: "",
    };
    expect(readDraft(draft)).toEqual(draft);
    for (
      const invalid of [null, {}, { ...draft, name: 13 }, {
        ...draft,
        answer: "x".repeat(6001),
      }]
    ) {
      expect(() => readDraft(invalid)).toThrow();
    }
  });
});
