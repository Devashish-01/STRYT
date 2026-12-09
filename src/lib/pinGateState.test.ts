import { describe, expect, it } from "vitest";
import { resolveConsolePinGate } from "./pinGateState";

describe("resolveConsolePinGate", () => {
  it("stays in loading until entity password status hydrates (no cold-reload outlet flash)", () => {
    expect(
      resolveConsolePinGate({
        passwordRequired: false,
        passwordStatusLoaded: false,
        waitedEnough: false,
        pinUnlocked: false,
      }),
    ).toBe("loading");
  });

  it("shows PIN prompt once hydrated when a password is required", () => {
    expect(
      resolveConsolePinGate({
        passwordRequired: true,
        passwordStatusLoaded: true,
        waitedEnough: false,
        pinUnlocked: false,
      }),
    ).toBe("pin");
  });

  it("unlocks immediately if PIN was already unlocked in this session", () => {
    expect(
      resolveConsolePinGate({
        passwordRequired: true,
        passwordStatusLoaded: false,
        waitedEnough: false,
        pinUnlocked: true,
      }),
    ).toBe("unlocked");
  });

  it("falls back cleanly after bounded timeout if status fetch stalls", () => {
    expect(
      resolveConsolePinGate({
        passwordRequired: false,
        passwordStatusLoaded: false,
        waitedEnough: true,
        pinUnlocked: false,
      }),
    ).toBe("unlocked");
  });
});
