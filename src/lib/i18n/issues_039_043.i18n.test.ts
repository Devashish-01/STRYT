import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import en from "./en";
import hi from "./hi";
import mr from "./mr";

const ISSUE_KEYS = [
  // ISSUE-042
  "pay_status_checking",
  "pay_status_awaiting_verification",
  "pay_status_confirmed",
  "pay_status_saved_detail",
  "pay_status_saved_generic",
  "pay_status_not_recorded",
  "pay_err_unknown_outcome",
  "pay_err_pickup_not_offered",
  "pay_err_service_pay_unavailable",
  "pay_err_payments_disabled",
  "pay_err_catalog_disabled",
  "pay_err_owner_self_pay",
  "pay_err_already_claimed",
  "pay_err_price_changed",
  "pay_err_item_unavailable",
  "pay_err_item_missing",
  "pay_err_invalid_quantity",
  "pay_err_invalid_amount",
  "pay_err_invalid_state",
  "pay_err_target_unavailable",
  "pay_err_signin_required",
  "pay_err_claim_conflict",
  "pay_err_generic_rejected",
  "pay_ref_retained_note",
  "pay_action_check_status",
  "pay_action_contact_support",
  "pay_action_send_report",
  "pay_action_view_status",
  "pay_banner_pending_recovery",
  "pay_preview_disabled",
  // ISSUE-040 & ISSUE-041
  "distance_unknown",
  "search_within_radius_count",
  "search_within_radius_loaded",
  "search_no_matches_within",
  "search_farther_away_count",
  "search_farther_away_loaded",
  "search_unknown_location_count",
  "search_location_unavailable_banner",
  "search_set_location_cta",
  "search_all_matches_count",
  "search_all_matches_loaded",
  "map_search_submit_aria",
  "map_pan_to_nearest",
  "map_search_farther_badge",
  "map_search_local_badge",
  // ISSUE-039
  "booking_type_business",
  "booking_type_provider",
  "booking_reserved_item",
  "booking_service_label",
  "payment_rejected_short",
  // ISSUE-043
  "notif_delivery_section",
  "notif_status_granted_sound",
  "notif_status_muted_channel",
  "notif_status_channel_blocked",
  "notif_status_prompt",
  "notif_status_denied_web",
  "notif_status_unsupported",
  "notif_enable_btn",
  "notif_open_device_settings_btn",
  "notif_open_settings_hint",
] as const;

function placeholders(s: string): string[] {
  return [...s.matchAll(/\{[a-zA-Z0-9_]+\}/g)].map((m) => m[0]).sort();
}

describe("ISSUE-039..043 EN/HI/MR translations & removed daily rank copy", () => {
  it("translates every ISSUE-039..043 key into HI and MR with matching placeholders", () => {
    for (const key of ISSUE_KEYS) {
      const enVal = en[key];
      const hiVal = hi[key];
      const mrVal = mr[key];

      expect(typeof enVal, `missing EN for ${key}`).toBe("string");
      expect(typeof hiVal, `missing HI for ${key}`).toBe("string");
      expect(typeof mrVal, `missing MR for ${key}`).toBe("string");

      expect(enVal.trim().length, `empty EN for ${key}`).toBeGreaterThan(0);
      expect(hiVal.trim().length, `empty HI for ${key}`).toBeGreaterThan(0);
      expect(mrVal.trim().length, `empty MR for ${key}`).toBeGreaterThan(0);

      // Genuine localized translations (not untranslated English strings copied over)
      expect(hiVal, `HI left untranslated for ${key}`).not.toBe(enVal);
      expect(mrVal, `MR left untranslated for ${key}`).not.toBe(enVal);

      // Every template placeholder must exist in both translations
      expect(placeholders(hiVal), `HI placeholder mismatch for ${key}`).toEqual(placeholders(enVal));
      expect(placeholders(mrVal), `MR placeholder mismatch for ${key}`).toEqual(placeholders(enVal));
    }
  });

  it("ensures deprecated dayno_you_are ('You're {n} here today') has zero code consumers in src/", () => {
    const srcRoot = path.resolve(process.cwd(), "src");
    const matches: string[] = [];

    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (/\.(ts|tsx)$/.test(entry.name) && !full.includes(`${path.sep}lib${path.sep}i18n${path.sep}`)) {
          const text = fs.readFileSync(full, "utf8");
          if (text.includes("dayno_you_are")) matches.push(full);
        }
      }
    }

    walk(srcRoot);
    expect(matches).toEqual([]);
  });
});
