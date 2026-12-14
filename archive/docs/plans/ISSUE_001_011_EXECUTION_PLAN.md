# ISSUE-001 to ISSUE-011 — Production Execution Plan & Requirement Tracker

> **Status:** `DEPLOYED BACKEND & WEB READY` (database migrations `20261214100000`–`20261214200000` and 4 updated Edge Functions verified on staging `laswruzdyqehziyupmdm` and production `gnswxlfmcwyhmzlfipql`; continued from [PUBLIC_RELEASE_ENGINEERING_TRACKER.md](../qa/PUBLIC_RELEASE_ENGINEERING_TRACKER.md))
> **Scope:** Web app, Capacitor wrappers (`android/`, `ios/`), `src/`, `supabase/`, `scripts/`, `tests/`, and `archive/docs/`. (`mobile/` is owned by the React Native agent per [`AGENTS.md`](../../../AGENTS.md) §4; React Native requirements are documented for handoff only.)
> **Source Issue Log:** [ISSUE_LOG_2026-12-12.md](../qa/ISSUE_LOG_2026-12-12.md)

---

## Status Legend

- `NOT STARTED` · `INVESTIGATING` · `ROOT CAUSE CONFIRMED` · `IMPLEMENTED` · `TESTED` · `VERIFIED` · `BLOCKED` · `NEEDS OWNER DECISION`

---

## Master Tracking Matrix (`ISSUE-001` – `ISSUE-011`)

| Issue | Phase | Frontend | Backend / SQL | DB Deployment | Automated Tests | Staging / Prod Verification | Docs |
|---|---|---|---|---|---|---|---|
| `ISSUE-006` | Phase 1 | `TESTED` (`BusinessOnboard` + `ProviderOnboard` mine-first recovery; `providerService.mine()` excludes `DELETED`) | `VERIFIED` (`20261214100000` + `20261214200000` registration notification trigger) | `APPLIED` (staging + production) | `TESTED` | `VERIFIED STAGING` (`business-onboarding` E2E + SQL tests pass on staging & prod) | `SYNCED` |
| `ISSUE-010` | Phase 1 | `TESTED` (inline `role="alert"` validation on onboard + `ProfileEditor` / `ProviderProfileEditor` via `contactNumberProblem`) | `VERIFIED` (`20261214100000` `guard_listing_contact`) | `APPLIED` (staging + production) | `TESTED` | `VERIFIED STAGING` (`business-onboarding` E2E + `listing_contact_guard` SQL pass on staging & prod) | `SYNCED` |
| `ISSUE-004` | Phase 2 | `TESTED` (`Home.tsx` + `resetViewerRadius()` + unified store) | `VERIFIED` (`20261214110000` `numeric(7,1)` + `20261214200000` `20050.0` km cap) | `APPLIED` (staging + production) | `TESTED` | `SQL VERIFIED` (staging + prod SQL; multi-device live UI check next) | `SYNCED` |
| `ISSUE-011` | Phase 2 | `TESTED` (`Search.tsx` + `discoveryService.ts` signed-in no-location RPC + `MapView` World queries + `SearchBar.tsx`) | `VERIFIED` (`20261214110000` + `20261214200000` escaped/punctuation search, ranking, `20050.0` km World bound) | `APPLIED` (staging + production) | `TESTED` | `SQL VERIFIED` (`discovery_reach` + `release_issue_001_011_gaps` SQL pass on staging & prod; live Bengaluru/Pune check next) | `SYNCED` |
| `ISSUE-003` | Phase 2 | `TESTED` (`Search.tsx` normalized query, error/retry, radius hint + `"Search everywhere"` + widen; `SearchBar.tsx`) | `VERIFIED` (`20261214110000` + `20261214200000`) | `APPLIED` (staging + production) | `TESTED` | `SQL VERIFIED` (staging & prod SQL + `discovery-safety` E2E passed; live prod check next) | `SYNCED` |
| `ISSUE-005` | Phase 3 | `TESTED` (`useNotificationBadges.ts` `dedupKey`, `src/sw.js` req-3.5-safe follow-request tag, `Followers.tsx` pagination/long-name/resume sync) | `VERIFIED` (`20261214120000` + `20261214140000`) | `APPLIED` (staging + production) | `TESTED` | `PARTIAL` (SQL tests pass on staging & prod; physical-device push test next) | `SYNCED` |
| `ISSUE-007` | Phase 4 | `TESTED` (`Mon to Fri`, `Mon to Sat`, `findScheduleProblem` blocking, `HoursSelector`, i18n) | `n/a` (stored in `hours` / `availability_note` v2 JSON) | `n/a` | `TESTED` | `VERIFIED STAGING` (`HoursEditor` in `seller-provider-console` E2E passed) | `SYNCED` |
| `ISSUE-008` | Phase 4 | `TESTED` (`storefrontActions.ts` + `eligibleFeature` commerce guard) | `VERIFIED` (`20261214200000` `appointment_create` delivery + `walkin_cart` commerce guard) | `APPLIED` (staging + production) | `TESTED` | `SQL VERIFIED` (`release_issue_001_011_gaps` SQL pass on staging & prod; Ram PG live UI check next) | `SYNCED` |
| `ISSUE-009` | Phase 4 | `TESTED` (`en.ts`/`hi.ts`/`mr.ts` `3,354` keys & `0` dupes incl. `shop_not_found`; shared UI components) | `n/a` | `n/a` | `TESTED` (i18n parity + key tests + `CompactOrderCard`) | `PARTIAL` (`account-deletion` E2E passed on `"Business not found"`; native HI/MR copy sign-off next) | `SYNCED` |
| `ISSUE-001` | Phase 5 | `TESTED` (`.search-field` `min-width: 0` + Cancel button `flexShrink: 0` / `minHeight: 44`) | `n/a` | `n/a` | `TESTED` | `VERIFIED LOCAL` (Chromium v1223 `320px`–`1280px` + `24px` root font scale; real device next) | `SYNCED` |
| `ISSUE-002` | Phase 5 | `TESTED` (recommended alert wording EN/HI/MR + `normalizeSearchText` + guest auth) | `VERIFIED` (`20261214170000` `notify_saved_search_matches_*`) | `APPLIED` (staging + production) | `TESTED` | `SQL VERIFIED` (`abuse_limits` SQL pass on staging & prod + Chromium copy/guest redirect) | `SYNCED` |

---

## Subtask Audit & Remediation Checklist

### Phase 1 — Registration & Data Integrity

#### `ISSUE-006`: Duplicate business registration
- **Reported:** Submit could succeed without confirmation, causing users to retry and create duplicate businesses.
- **Root Cause:** Missing client submission idempotency key, non-atomic post-create role refresh masking confirmation, missing submit lock, and `ProviderOnboard` skipping `mine()` recovery on network failure.
- **Subtasks:**
  1. [x] Persistent `submissionId` per registration draft (`src/lib/listingSubmission.ts`, `BusinessOnboard.tsx`).
  2. [x] DB unique index `(owner_user_id, client_submission_id)` (`supabase/migrations/20261214100000_listing_idempotency_and_contact_guard.sql`).
  3. [x] In-flight `submitLock` + disabled button + `findBySubmission` recovery (`BusinessOnboard.tsx`, `businessService.ts`).
  4. [x] Decouple confirmation (`setDone(true)`) from `addRole`/`refreshUser` (`finishAccountSetup`), plus `AppProvider.tsx` role reconciliation.
  5. [x] Potential duplicate warning (`findLikelyDuplicate`) allowing legitimate second branches.
  6. [x] **Closed:** `ProviderOnboard.tsx` — checks `providerService.mine()` up front and recovers existing row on `23505` / network-error retries regardless of avatar re-upload; `providerService.mine()` (`src/services/marketplace/providerService.ts`) excludes `DELETED` status rows consistently with `businessService.mine()`.
  7. [x] **Closed:** Persistent in-app & eligible push confirmation — `AFTER INSERT` notification trigger added in `20261214200000_release_issue_001_011_gaps.sql` (one `SYSTEM` notice per listing, feeding `trg_notify_push`).
  8. [ ] **Blocked:** Apply `20261214100000` and `20261214200000` to staging → production; produce read-only duplicate reconciliation report once `SUPABASE_PERSONAL_ACCESS_TOKEN` is renewed.

#### `ISSUE-010`: Mandatory contact number
- **Reported:** Listing contact number must be mandatory, valid, and not silently mangled by `.slice(-10)`.
- **Root Cause:** `.slice(-10)` silently mutated mistyped numbers, sample numbers (`9876543210`) passed, profile editors used inconsistent rules, and server triggers did not validate listing numbers.
- **Subtasks:**
  1. [x] Shared `contactNumberProblem` (`src/lib/phone.ts`) supporting Indian mobiles and STD landlines while rejecting empty, malformed, and sample numbers; `normalizePhone` stores `+91XXXXXXXXXX`.
  2. [x] Service & DB enforcement (`businessService.ts`, `providerService.ts`, `20261214100000` `trg_validate_listing_contact`).
  3. [x] Draft restoration preserves `phone`, `whatsapp`, `whatsappSame` (`BusinessOnboard.tsx`, `ProviderOnboard.tsx`).
  4. [x] Optional WhatsApp (validated when entered) and optional email preserved; public contact toggles preserved.
  5. [x] **Closed:** Rendered inline `role="alert"` validation errors directly beneath Contact number and WhatsApp fields in `BusinessOnboard.tsx`, `ProviderOnboard.tsx`, `ProfileEditor.tsx`, and `ProviderProfileEditor.tsx`, with `aria-invalid`, and unified `ProfileEditor.tsx` onto `contactNumberProblem` / `isSamplePhone` / `normalizePhone` (replacing `.slice(-10)`).

---

### Phase 2 — Radius, Search & Worldwide Discovery

#### `ISSUE-004`: Unified radius synchronization
- **Reported:** Map, Explore, Search, Home, and Notification Settings fell out of sync; 500 m failed DB integer columns.
- **Root Cause:** Multiple storage keys (`settings_map_radius_override`, `settings_radius`), stale `refreshUser` overwrites, Explore 50 km clamp, and integer DB columns.
- **Subtasks:**
  1. [x] Single authoritative store `src/lib/viewerRadius.ts` + `useViewerRadius.ts` + `src/store/saveRadius.ts` with `UNSAVED_KEY` protection against stale `refreshUser`.
  2. [x] Unified across `Explore`, `MapView`, `Search`, `AllCategories`, `CategoryListing`, `CommunityHub`, `StoriesBar`, `NotificationSettings`.
  3. [x] Numeric DB columns (`numeric(7,1)`) for 500 m precision (`20261214110000`).
  4. [x] **Closed:** Wired `useViewerRadius()` into `Home.tsx` `nearbyBizPage` / `nearbyProvPage` query dependencies and cache keys so Home immediately updates on radius change.
  5. [x] **Closed:** Exported `resetViewerRadius()` from `src/lib/viewerRadius.ts` and invoked from `clearAccountSessionStorage()` so mounted `useViewerRadius()` subscribers clear cleanly on sign-out / account switch.

#### `ISSUE-011` & `ISSUE-003`: Worldwide discovery & Banyan Roast search
- **Reported:** Listings with World reach (`Patel classes`) hidden beyond 50 km; `Banyan Roast` missing outside 25 km / 1 km guest cap; errors masked as empty results.
- **Root Cause:** Signed-in cap of 50 km in RPCs, search ignoring listing reach (`broadcast_radius` / `service_radius_km`), MapView World using default center/50 km, and search RPC errors falling back to unbounded queries.
- **Subtasks:**
  1. [x] `20261214110000` raises signed-in cap to 20,000 km while keeping guest 1 km cap, and includes listing reach in typed searches (`char_length >= 2`); `20261214200000` sets World-reach `ST_DWithin` bound to `20050.0` km when radius `>= 20000` so antipodal Earth coordinates are covered.
  2. [x] `Search.tsx` shows `ErrorView` on failure, `RadiusDropdown`, radius-scoped empty message (`search_no_results_radius_hint`), direct `Search everywhere` button, and wider-radius buttons. `discoveryService.ts` allows signed-in search without stored coordinates to hit `search_businesses_nearby` / `search_providers_nearby` (`in_lat: undefined, in_lng: undefined`) and escapes `\`, `%`, `_` in the `.or` fallback.
  3. [x] **Closed:** In `20261214200000`, hardened `search_businesses_nearby` and `search_providers_nearby` to collapse extra whitespace, escape LIKE wildcards (`\`, `%`, `_`), match punctuation-stripped names (e.g., `Banyan Roast Bake` vs `Banyan Roast & Bake`), and rank exact/prefix name matches before distant catalog hits.
  4. [x] **Closed:** In `src/screens/MapView/SearchBar.tsx`, switched to `normalizeSearchText(query)` and replaced `"Shop"` fallback with localized business label. In `src/screens/MapView/index.tsx` and `MapControllers.tsx`, added `mapCameraPadding()` (`src/screens/MapView/mapCameraPadding.ts`) so tablet/desktop map camera operations offset for the left-docked `.map-sheet` panel.

---

### Phase 3 — Follow Requests & Notifications

#### `ISSUE-005`: Follow request experience
- **Reported:** Broken Followers page (oversized avatar, empty state over requests), generic notification without requester name, merged banners, no live updates.
- **Root Cause:** Missing `.av-sm` CSS class, `followRequests` excluded from empty-state check, `set_personal_follow` missing requester label, `useNotificationBadges` fingerprint collision, no realtime trigger on `Followers.tsx`.
- **Subtasks:**
  1. [x] Fixed `Followers.tsx` avatar (`36x36` circular `SafeImg`), empty-state guard, realtime refresh on `notifications` insert, and `20261214120000` requester label in `set_personal_follow`.
  2. [x] `respond_to_follow_request` cleans up `follow_requests` and deletes stale `/followers` notice (`private.remove_follow_request_notice`).
  3. [x] **Closed:** Fixed `useNotificationBadges.ts` `fingerprint` with `dedupKey` (`followRequesterId`) so simultaneous follow requests never suppress each other, and scoped the web service-worker notification `tag` in `src/sw.js` to `${data.type}:${data.id}` for `/followers` follow requests while keeping generic single-tag replacement for all other notification types (`tests/push-delivery/preservationProperty.test.ts`).
  4. [x] **Closed:** Added `minWidth: 0` + `ellipsis` on requester names in `Followers.tsx`, `minHeight: 44` touch targets on Accept/Decline, offset pagination (`Load more`) for >50 pending requests, and `visibilitychange`/`focus` resume sync.

---

### Phase 4 — Business Onboarding & Category Experience

#### `ISSUE-007`: Monday to Friday working hours
- **Reported:** No Mon–Fri preset in `WeeklyHoursEditor`; switching modes discards customized hours.
- **Subtasks:**
  1. [x] `weekdays` (`Mon to Fri`) layout + independent Sat/Sun rows + `keptDays` non-destructive layout switching (`WeeklyHoursEditor.tsx`, `src/utils/availability.ts`).
  2. [x] **Closed:** Added `mon_sat` (`Mon to Sat`, Sun independent) preset to `WeekLayout` / `shapeWeek` / `WeeklyHoursEditor.tsx`.
  3. [x] **Closed:** Added `findScheduleProblem()` in `src/utils/availability.ts` and blocked invalid/overlapping submissions in `BusinessOnboard.tsx`, `HoursEditor.tsx`, and `ProviderAvailability.tsx`, plus same-time validation in `HoursSelector.tsx` (`ProviderOnboard.tsx`).
  4. [x] **Closed:** Localized `WeeklyHoursEditor.tsx` labels and validation strings in `en.ts`, `hi.ts`, `mr.ts`.

#### `ISSUE-008`: Incorrect business capabilities (Ram PG Pickup)
- **Reported:** Ram PG (`stay`) displayed `Pickup` badge because DB mirrors `pickup = catalog`.
- **Subtasks:**
  1. [x] `resolveStorefrontActions` (`src/lib/storefrontActions.ts`) limits `canPickup` to commerce models (`RETAIL_COMMERCE`, `FOOD_DINING_TAKEAWAY`, `RETAIL_SHOWROOM`).
  2. [x] **Closed:** In `src/lib/sellerFeatures.ts`, restricted `eligibleFeature("business", "delivery" | "inventory", layout)` to commerce layouts (`shop`, `dining`, `takeaway`) when `layout` is known, while preserving pre-configured legacy flags.
  3. [x] **Closed:** In `20261214200000`, hardened `appointment_create` and `appointment_create_walk_in_payment` to enforce commerce and delivery capability checks server-side.

#### `ISSUE-009`: Universal business terminology
- **Reported:** `"View shop"` and other retail-only strings appeared on non-retail businesses like Patel Classes.
- **Subtasks:**
  1. [x] Fixed 28 shared strings across `en.ts`, `hi.ts`, `mr.ts` plus direct JSX copy in `Profile.tsx`, `BusinessPortfolio.tsx`, `HatSwitcherCard.tsx`, `BusinessAccess.tsx`, `ProfileEditor.tsx`, and `StoryCompose.tsx` (`"shop"` → `"business"` / `"profile"`), plus 11 remaining non-retail `"shop"` i18n keys across `en.ts`/`hi.ts`/`mr.ts`.
  2. [x] **Closed:** Rebuilt `en.ts`/`hi.ts`/`mr.ts` cleanly (`3,354` keys, `0` duplicates each; `map_view_shop` → `"View business profile"`, `view_shop` & `notif_disc_view_business` → `"View Business"`, `SELLER_FEATURES.team` → `"Staff and business access"`, all 18 missing validation/onboarding/radius keys added) and verified with `i18n.keys.test.ts` + `i18n.parity.test.ts` + `CompactOrderCard.test.ts`.

---

### Phase 5 — Search Experience & Responsiveness

#### `ISSUE-001`: Search header clipping
- **Reported:** `"Cancel"` button clipped off right edge on narrow phones.
- **Subtasks:**
  1. [x] Added `min-width: 0` on `.search-field` in `src/index.css`.
  2. [x] **Closed:** Added `flexShrink: 0, whiteSpace: "nowrap", minHeight: 44` on the Cancel button in `src/screens/Search.tsx` so narrow widths (`320px+`), large font scales, and HI/MR labels never clip or shrink.

#### `ISSUE-002`: Search notification wording
- **Reported:** `"Notify me when a 'Banyan Roast' joins nearby"` read awkwardly for business names; guest tap only toasted; whitespace created duplicates.
- **Subtasks:**
  1. [x] Normalized query (`normalizeSearchText`), guest sign-in prompt via `useRequireAuth`, viewer radius passed to `saveSearch`.
  2. [x] **Closed:** Aligned `search_notify_me` / `search_will_notify` in `en.ts` (and `hi.ts` / `mr.ts`) to `"Notify me about new matches for “{query}”"` and `"We'll notify you when new listings match “{query}”."`.

---

## Production Rollout & Verification Evidence (2026-12-15 IST)

- **Pre-apply Production Backup:** `node scripts/export-live-data.mjs .../stryt-prod-backup-2026-12-15 --verify` (`107/107` tables restored with matching checksums, `1,988` rows) + pre/post schema snapshots (`supabase/snapshots/2026-12-15_pre_2026121410_20.sql`, `2026-12-15_post_2026121410_20.sql`).
- **Staging (`laswruzdyqehziyupmdm`):** Migrations `20261214100000`–`20261214200000` applied, `11/11` SQL behavior tests (`supabase/tests/*.sql`) passed, 4 Edge Functions deployed (`verify_jwt: true`), `npm run seed:staging --reset` updated for Seller Plans (`stryt_plans` reset + grandfathered fixtures + `PROVIDER.availability_note = ALL_DAY`), and Playwright staging critical E2E specs passed (`18/18` initial critical + smoke batch incl. `ISSUE-033` `queue-console`; `29/30` follow-up batch with rebuilt `en.ts`/`shop_not_found`, followed by `4/4` `seller-provider-console` after seeding provider 24×7 staging availability).
- **Production (`gnswxlfmcwyhmzlfipql`):** Migrations `20261214100000`–`20261214200000` applied & logged in [supabase/APPLY_LOG.md](../../../supabase/APPLY_LOG.md), 4 Edge Functions deployed (`admin-delete-profile` v25, `ai-assist` v27, `profile-control` v22, `send-support-email` v26; all `verify_jwt: true`), `11/11` SQL tests passed inside rolled-back transactions, and `npm run check-migrations` passed with **`0` missing objects and `0` critical body drift**.
- **Remaining Owner / Play Store Prerequisites:** Owner live production smoke testing (`stryt.in` / `stryt-zetax.vercel.app`), `stryt.in` domain TXT verification in Vercel (`prj_sN5EehSKvjH5fhRO6gs6O5u1NqZC`), `mobile/` RN parity handoff, physical-device push & Hindi/Marathi review, and Play Console / App Signing SHA sync tracked in [PUBLIC_RELEASE_ENGINEERING_TRACKER.md](../qa/PUBLIC_RELEASE_ENGINEERING_TRACKER.md).
