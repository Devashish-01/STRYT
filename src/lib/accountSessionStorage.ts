import { resetViewerRadius } from "@/lib/viewerRadius";

const ACCOUNT_KEYS = new Set([
  "activeContext", "activeRole", "activeContextOwner", "locationPromptShown",
  "stryt_return_to", "stryt_google_acceptance_attempt", "stryt_viewed_stories",
  "stryt_notif_explained_v1", "stryt_recently_viewed", "stryt_hidden_posts",
  "stryt_muted_authors", "stryt_profile_hold_hint_v1", "loc_synced", "settings_radius", "settings_radius_unsaved",
]);

const ACCOUNT_PREFIXES = [
  "stryt_pin_unlocked_", "stryt_delivery_console_admitted:", "stryt_12h_digest_shown:",
  "loc_synced_", "stryt:celebrated:", "stryt_community_draft:",
];

export function clearAccountSessionStorage(): void {
  for (const storage of [localStorage, sessionStorage]) {
    for (const key of Object.keys(storage)) {
      if (ACCOUNT_KEYS.has(key) || ACCOUNT_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        storage.removeItem(key);
      }
    }
  }
  resetViewerRadius();
}
