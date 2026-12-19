import { afterEach, describe, expect, it, vi } from "vitest";
import {
  consentPreference,
  overview,
  paragraphs,
  suggestions,
} from "./experience";
import en from "@/lib/i18n/en";
import hi from "@/lib/i18n/hi";
import mr from "@/lib/i18n/mr";

describe("STRYT AI experience", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("persists only a choice for the signed-in account, with withdrawal", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k),
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    expect(consentPreference("one")).toBe(false);
    consentPreference("one", true);
    expect(consentPreference("one")).toBe(true);
    expect(consentPreference("two")).toBe(false);
    expect([...store.values()]).toEqual(["yes"]);
    consentPreference("one", false);
    expect(consentPreference("one")).toBe(false);
  });
  it("requires fresh consent when the device cannot store the choice", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(consentPreference("one")).toBe(false);
    expect(consentPreference("one", true)).toBe(true);
    expect(consentPreference("one")).toBe(false);
  });
  it.each([
    "What can I do in it?",
    "What can I do here?",
    "what can you do",
    "what is STRYT",
    "main kya kar sakta hu",
  ])(
    "recognises a general introduction: %s",
    (question) => expect(overview(question)).toBe(true),
  );
  it.each([
    "What can I do about my booking?",
    "Show my orders",
    "Help me add to my menu",
  ])(
    "keeps specific intent: %s",
    (question) => expect(overview(question)).toBe(false),
  );
  it("provides translated starter prompts and product help for each role", () => {
    for (const strings of [en, hi, mr]) {
      for (
        const key of [
          "sub_customer",
          "sub_seller",
          "sub_profile",
          "period_today",
          "period_tomorrow",
          "period_week",
          "period_month",
          ...[
            "business",
            "provider",
            "orders",
            "appointments",
            "visits",
            "notifications",
            "support",
            "dashboard",
            "earnings",
            "inventory",
            "reviews",
            "settings",
            "availability",
            "catalog",
            "search",
          ].map((action) => "open_" + action),
        ]
      ) expect(strings["ai_" + key]).toBeTruthy();
      for (const [mode, choices] of Object.entries(suggestions)) {
        expect(strings["ai_intro_" + mode]).toBeTruthy();
        for (const key of choices) expect(strings["ai_" + key]).toBeTruthy();
        expect(
          strings["ai_guide_" + (mode.startsWith("new") ? "profile" : mode)],
        ).toBeTruthy();
      }
      expect(
        Object.entries(strings).filter(([key]) => key.startsWith("ai_")).some((
          [, s],
        ) => /gemini/i.test(s)),
      ).toBe(false);
    }
  });
  it("splits inline steps while preserving prices", () => {
    expect(paragraphs("Start here: 1. Pick a cook. 2. Choose 8 AM.")).toEqual([
      "Start here:",
      "1. Pick a cook.",
      "2. Choose 8 AM.",
    ]);
    expect(paragraphs("Tea ₹21.50 for 1. Next item.")).toEqual([
      "Tea ₹21.50 for 1. Next item.",
    ]);
  });
  it("formats plain answers without HTML injection", () => {
    expect(paragraphs("## Your order\n\n- **Check** the status")).toEqual([
      "Your order",
      "• Check the status",
    ]);
  });
});
