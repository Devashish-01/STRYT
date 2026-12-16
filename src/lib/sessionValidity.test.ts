import { describe, expect, it } from "vitest";
import { isAuthSessionDeadError, SessionDeadError } from "./sessionValidity";

describe("isAuthSessionDeadError (T-SESSION)", () => {
  it("recognizes SessionDeadError and GoTrue sub-claim-deleted errors", () => {
    expect(isAuthSessionDeadError(new SessionDeadError())).toBe(true);
    expect(
      isAuthSessionDeadError({
        name: "AuthApiError",
        status: 403,
        message: "User from sub claim in JWT does not exist",
      }),
    ).toBe(true);
    expect(
      isAuthSessionDeadError({
        name: "AuthApiError",
        code: "user_not_found",
        status: 404,
        message: "User not found",
      }),
    ).toBe(true);
  });

  it("recognizes PostgREST PROFILE_NOT_FOUND from customer_onboarding", () => {
    expect(
      isAuthSessionDeadError({
        code: "P0001",
        message: "PROFILE_NOT_FOUND",
      }),
    ).toBe(true);
  });

  it("never misclassifies offline or transient network errors as dead sessions", () => {
    expect(
      isAuthSessionDeadError({
        name: "AuthRetryableFetchError",
        status: 0,
        message: "Failed to fetch",
      }),
    ).toBe(false);
    expect(isAuthSessionDeadError(new TypeError("Failed to fetch"))).toBe(false);
    expect(isAuthSessionDeadError({ status: 503, message: "Service Unavailable" })).toBe(false);
  });
});
