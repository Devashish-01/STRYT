import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { otpErrorKey } from "./authErrors";

/**
 * Account suspension (owner decision 2026-12-10): admin_suspend_user blocks sign-in at the auth layer and ends every
 * session. These pins keep the safety properties of the migration and the sign-in messages from drifting; the
 * behaviour itself is tested against a real database by supabase/tests/account_suspension.test.sql.
 */
const read = (p: string) => readFileSync(resolve(__dirname, "../../", p), "utf8");
const sql = read("supabase/migrations/20261210020000_account_suspension.sql");
const bridge = read("supabase/functions/firebase-phone-auth/index.ts");

describe("20261210020000_account_suspension.sql", () => {
  it("only admins can suspend or lift, never themselves and never another admin", () => {
    expect(sql.match(/not public\.is_admin\(\)/g)?.length).toBe(2);
    expect(sql).toContain("CANNOT_SUSPEND_SELF");
    expect(sql).toMatch(/roles && array\['admin', 'super_admin'\]::text\[\]/);
  });

  it("blocks sign-in with a finite date and ends every session", () => {
    expect(sql).toMatch(/banned_until = now\(\) \+ interval '100 years'/);
    expect(sql).not.toMatch(/banned_until = 'infinity'/);
    expect(sql).toMatch(/delete from auth\.sessions where user_id::text = p_user_id/);
  });

  it("is written only through the functions; signed-in users may read, anon may not run them", () => {
    expect(sql).toMatch(/revoke all on public\.account_suspensions from public, anon, authenticated;/);
    expect(sql).toMatch(/grant select on public\.account_suspensions to authenticated;/);
    expect(sql).toMatch(/revoke all on function public\.admin_suspend_user\(text, text\) from public, anon;/);
  });
});

describe("sign-in refused for a suspended account", () => {
  it("phone bridge reports account_suspended instead of a generic failure", () => {
    expect(bridge).toContain('"account_suspended"');
  });

  it("maps the phone bridge code and Supabase Auth's ban to one message", () => {
    expect(otpErrorKey({ code: "account_suspended" })).toBe("account_suspended_signin");
    expect(otpErrorKey({ code: "user_banned" })).toBe("account_suspended_signin");
    expect(otpErrorKey(new Error("User is banned"))).toBe("account_suspended_signin");
    expect(otpErrorKey({ code: "rate_limited" })).toBe("otp_err_too_many");
  });
});
