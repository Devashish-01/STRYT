# STRYT Execution Plan — ISSUE-039 through ISSUE-043

> **Status · 2026-12-15 · Web/client, Supabase migrations (`20261215100000`–`120000`), and `send-push` Edge Function deployed & verified on staging + production; CI/OTA/Android `.aab`/`.apk` pipeline + physical-device push checks remain after push.**
> Parent sources: [Issue Log §ISSUE-039–043](../qa/ISSUE_LOG_2026-12-12.md#issue-039--distinguish-business-and-provider-bookings) · [Implementation Prompt](./ISSUE_039_043_IMPLEMENTATION_PROMPT.md) · [Release Tracker](../qa/PUBLIC_RELEASE_ENGINEERING_TRACKER.md)

Status legend (per directive): `NOT STARTED` · `INVESTIGATING` · `ROOT CAUSE CONFIRMED` · `IMPLEMENTED` · `TESTED` · `VERIFIED` · `BLOCKED` · `NEEDS OWNER DECISION`.

---

## Executive Audit Matrix (`ISSUE-039`–`ISSUE-043`)

| Issue | Priority | Primary Area | Confirmed Root Cause Summary | Current Status | DB Migration Needed? |
|---|---|---|---|---|---|
| **ISSUE-042** | P0 Blocker | `BusinessDetail`, `WalkInPaySheet`, `CartCheckoutSheet`, `PaymentSheet`, `CustomPaySheet`, `QueuePaymentSheet`, `PaymentMethodPanel`, `PaymentClaimStatusBanner`, `paymentClaims`, `appointmentService`, `appointment_create`, `appointment_create_walk_in_payment`, `appointment_claim_payment` | `appointment_create_walk_in_payment` treats ALL itemized claims (`p_items`) as retail pickup via `not private.business_supports_commerce(p_target_id) -> PICKUP_NOT_OFFERED`, blocking itemized walk-in service claims (e.g. `PocketKings`, `SERVICE_APPOINTMENT`); client lacked explicit `p_operation` (`SERVICE_PAYMENT` vs `RETAIL_PICKUP`), showed retail cart steppers on `generic` service listings, lacked persistent `client_claim_id` idempotency/reconciliation or unknown-outcome guidance, and `WalkInPaySheet` showed raw DB codes via dark toast covering the button | `VERIFIED` (client, Chromium, staging E2E & staging/prod SQL checks passed) | Live staging + prod (`20261215100000`) |
| **ISSUE-040** | P1 Major | `Search`, `searchResults`, `discoveryService`, `search_businesses_nearby`, `search_providers_nearby` | Search RPCs returned local (<= radius) + farther (`broadcast_radius`/`service_radius_km`) matches ordered by text tier BEFORE `ST_Distance`, and `discoveryService.search` queried businesses & providers independently without partitioning exact unrounded `Within {radius}` vs `Farther away` vs unknown distance across the merged sorted set | `VERIFIED` (client, Chromium, staging E2E & staging/prod SQL checks passed) | Live staging + prod (`20261215110000` + `20261215120000`) |
| **ISSUE-041** | P1 Major | `MapView/SearchBar`, `MapView/index`, `MapView/MapMarkers`, `MapView/MapCarousel`, `MapView/AvatarPin`, `MapView/mapSearchHelpers` | `SearchBar.tsx` only displayed a 5-item dropdown and reset on pick, with no Enter/Go/search submit, no multi-pin results overlay, no card<->pin bidirectional sync, no pin deconfliction, and no local-fit/farther-match carousel synced with `ISSUE-040` | `VERIFIED` (client + `mapSearchHelpers.test.ts` + Chromium `390x844` + live-staging E2E + live DB) | Uses `ISSUE-040` (`20261215110000` + `20261215120000`, live) |
| **ISSUE-039** | P2 Minor | `MyAppointments`, `BookingAppointmentCard`, `CompactOrderCard`, `bookingPresentation`, `i18n/{en,hi,mr}.ts` | Business bookings and provider appointments rendered near-identical card layout/hierarchy with footer-only `"view_shop"`/`"view_profile"`, mapped `PENDING_CONFIRM` top badge to `"UNPAID"`, and displayed `dayno_you_are` (`"You're #N here today"`) above `DayNumberBadge` | `VERIFIED` (`BookingAppointmentCard.test.ts`, `CompactOrderCard.test.ts`, headless Chromium `320–430px` & `130%` text scaling) | None |
| **ISSUE-043** | P1 Major | `send-push`, `pushNotifications.ts`, `notificationAlerts.ts`, `sw.js`, `useNotificationBadges`, `AppProvider`, `NotificationSettings`, `Notifications`, `MainActivity.java`, `NotificationChannelSettingsPlugin.java`, `AppDelegate.swift`, `capacitor.config.ts` | Foreground push suppressed OS notification & sound; distinct bursts collided on `type`-only `tag` (`sw.js` & `send-push`); `send-push` ignored iOS APNs / `silent` flag; no read-only OS channel status or sound-gating settings guidance | `DEPLOYED` / `PARTIAL VERIFIED` (`send-push` live on staging + prod; Vitest, SW tests, Chromium & staging E2E pass; signed Android binary build + physical-device audio matrix open) | None (Edge Function `send-push` live; signed Android build via CI + physical-device verification required) |

---

## Phase A — `ISSUE-042` · Allow service payment claims safely (`21.jpeg`)

### Audit Record
- **Reported:** Tapping `"I have paid"` on `PocketKings Billiards & Arcade` shows a dark toast `"PICKUP_NOT_OFFERED"` covering the button.
- **Expected:** Eligible service venues support itemized walk-in service payment claims cleanly with UPI/Cash reconciliation, duplicate protection, persistent status banners (never raw DB codes), and pending merchant verification; unsupported retail pickup (e.g. PG `stay`, pickup-disabled listings) still fails before payment.
- **Verified Live Prod / Staging Evidence (before changes):**
  - Prod `businesses` row `b_mk_9333_pool` (`PocketKings`): `operating_model = SERVICE_APPOINTMENT`, `package_key = generic`, `enabled_features = [bookings, catalog, leads, payments, portfolio, posts, qna, queue, team]`, `delivery_enabled = false`, `bookings_enabled = true`, `upi_id = pocketkings@okhdfcbank`.
  - Staging synthetic reproduction (`laswruzdyqehziyupmdm`, rolled back transaction):
    - Booked service (`appointment_create` + `appointment_claim_payment`): `OK:PENDING_CONFIRM`
    - Itemized walk-in service on `SERVICE_APPOINTMENT` (`appointment_create_walk_in_payment` with `p_items`): **`ERR:PICKUP_NOT_OFFERED`**
    - Retail pickup on `RETAIL_COMMERCE` (`appointment_create_walk_in_payment`): `OK:PENDING_CONFIRM`
    - Unsupported pickup on PG `stay` (`appointment_create_walk_in_payment`): `ERR:PICKUP_NOT_OFFERED`
- **Additional Bugs Uncovered in Audit:**
  1. `appointment_create_walk_in_payment` does not check `b.status = 'ACTIVE'`, `b.owner_enabled = true`, `b.deleted_at is null`, `seller_feature_enabled_for_write('business', p_target_id, 'payments')`, `catalog` feature, item ownership (`ci.business_id = p_target_id`), stock status (`OUT_OF_STOCK`), or server-side pricing (`PRICE_CHANGED`).
  2. `appointment_create` checks `p_package_id = 'walkin_cart'` only (not `'cart'` sent by `BusinessDetail.checkout()`), and does not price-verify `p_items` on `IN_STORE` cart/service bookings.
  3. `require_seller_feature_on_insert` and `stryt_plans.guard_addition` map only `package_id = 'walkin_cart'` to `'payments'` (must also cover `'walkin_service'`).
  4. `notify_on_appointment_created` sends `"New booking request"` with `ACCEPT/DECLINE` actions for walk-in payment claims instead of `"Payment claim to verify"` linking to `/manage/payments`, and skips `notify_on_appointment_status` because `payment_status` starts at `'PENDING_CONFIRM'` on `INSERT`.
  5. `BusinessDetail.tsx` renders catalog `ADD` steppers whenever `bizTheme.showCartStepper` is true (which is true for `generic` service venues like PocketKings even when `sfActions.isCommerce === false`), and `CartCheckoutSheet` shows `"Buy in place"` even if `payments` is turned off.
  6. Client payment sheets (`WalkInPaySheet`, `CartCheckoutSheet`, `PaymentSheet`) have no `client_claim_id` draft persistence, no unknown-outcome reconciliation (`Check status` / `Contact support`), no double-tap/concurrent submit lock persisting across reloads, and show error codes in dark toasts over the button.

### Execution Checklist (`ISSUE-042`)

| # | Subtask | Layers | Status | Verification / Blocker |
|---|---|---|---|---|
| 042.1 | Staging reproduction of booked service, walk-in service, retail pickup, unsupported pickup | Staging DB | `VERIFIED` | `scratch/staging_repro_042.mjs` (`REPRO_RESULT` measured) |
| 042.2 | Backend RPC + trigger hardening: new migration (`client_claim_id` unique index, `appointment_create_walk_in_payment` explicit `p_operation` `'RETAIL_PICKUP' \| 'SERVICE_PAYMENT'` + capability/item/price/active guards + idempotent retry lock, `appointment_claim_payment` `p_client_claim_id` idempotency, `appointment_create` `'cart'` pickup & item validation, trigger updates + payment claim alert on insert) + SQL test | `supabase/migrations/`, `supabase/tests/` | `VERIFIED` (live on staging + prod) | `20261215100000_service_walkin_payment_and_claim_idempotency.sql` + rollback + `supabase/tests/issue_042_service_payment_claims.test.sql` (`ALL_ISSUE_042_CHECKS_PASSED` on staging `laswruzdyqehziyupmdm` + prod `gnswxlfmcwyhmzlfipql`) |
| 042.3 | Client payment claim & reconciliation service (`paymentClaims.ts` / `usePaymentClaimController.ts` / `appointmentService`: persistent `clientClaimId`, operation validation, pre-retry server reconciliation, unknown vs deterministic error classification, sanitized diagnostics) | Frontend Service | `VERIFIED` | `src/lib/paymentClaims.test.ts` + `src/services/engagement/appointmentService.ts` |
| 042.4 | Eligibility gating before exposing payment/pickup actions (`BusinessDetail`, `WalkInPaySheet`, `CartCheckoutSheet` w/ `role="dialog"` + `aria-modal`, `PaymentSheet`, `CustomPaySheet`, `QueuePaymentSheet`, `storefrontActions` — hide retail cart stepper on non-commerce venues, disable pickup on non-commerce/PG, check eligibility on preview/guest/disabled) | Frontend UI | `VERIFIED` | Verified `0` `Add` buttons on `PocketKings` & PG `stay`, `RETAIL_PICKUP` vs `SERVICE_PAYMENT` in Chromium |
| 042.5 | Replace error toast covering button with accessible inline status banners (`PaymentClaimStatusBanner` `role="status"` / `role="alert"`), unknown-outcome copy + non-overlapping `Check status` & `Contact support` (`/support`), `"Awaiting business verification"` only after confirmed save, EN/HI/MR translations | Frontend UI + i18n | `VERIFIED` | `PaymentClaimStatusBanner.tsx`, `PaymentMethodPanel.tsx`, `issues_039_043.i18n.test.ts` (EN/HI/MR), Chromium `390x844` check |
| 042.6 | Unit, component & browser tests: booked vs walk-in service vs supported pickup vs unsupported PG pickup, double tap, 10x rapid click, concurrent claims, lost response + reload reconciliation, offline return from UPI, merchant confirm & reject + re-claim | Vitest + SQL + Playwright | `VERIFIED` (unit + Chromium + staging SQL + staging E2E + prod SQL pass) | `paymentClaims.test.ts`, Chromium `verify_issues_039_043_browser.mjs` + `verify_issues_039_043_deep_browser.mjs` (`10x` tap lock, offline->online reconcile, `REJECTED` retry), staging E2E `booking-accept` + `booking-reschedule-paid`, `issue_042_service_payment_claims.test.sql` (`ALL_ISSUE_042_CHECKS_PASSED` on staging + prod) |

---

## Phase B — `ISSUE-040` · Unified radius & Local vs Farther Search (`23.jpeg`)

| # | Subtask | Layers | Status | Verification / Blocker |
|---|---|---|---|---|
| 040.1 | Trace `Search.tsx`, `discoveryService.ts`, and `search_businesses_nearby` / `search_providers_nearby` (origin, unrounded km, radius vs reach filtering, full-set nearest-first sorting before pagination) | Audit | `VERIFIED` | Traced RPC SQL + `discoveryService.ts` + `Search.tsx` |
| 040.2 | Implement exact unrounded radius partitioning (`Within {radius}` vs `Farther away` vs `Distance unknown`), combined nearest-first business+provider deterministic ordering across full result set & merge-frontier pages, consistent filters (`Open now`, active/enabled/not-deleted, guest clamp, World discovery) | Backend + Service + UI | `VERIFIED` (live on staging + prod) | `searchResults.ts`, `discoveryService.searchUnified`, `Search.tsx`, `geocode.ts` (`haversineExactKm`), `format.ts`; `20261215110000` + `20261215120000` (`0.01 m` Haversine boundary tolerance) + `issue_040_search_distance_order.test.sql` (`ALL_ISSUE_040_CHECKS_PASSED` on staging + prod) |
| 040.3 | Tests: 499 / 500 / 501 m boundary, exact screenshot distances (`0.7, 0.9, 0.9, 1.2, 1.3`), equal-distance tie-break, missing coordinates, mixed types, page 2+ ordering, mid-flight radius switch, offline/error vs empty state, EN/HI/MR & 320–430px | Vitest + SQL + Playwright | `VERIFIED` (Vitest + Chromium + staging SQL + staging E2E + prod SQL pass) | `src/lib/searchResults.test.ts` (9 tests incl. analytic float 500m boundary + `BOUNDARY_EPSILON_KM`), `src/services/marketplace/discoveryService.search.test.ts` (8 tests), `issues_039_043.i18n.test.ts`, both Chromium suites, live-staging `discovery-safety.spec.ts`, and `issue_040_search_distance_order.test.sql` on staging + prod |

---

## Phase C — `ISSUE-041` · Map Search & Synced Pins/Cards (`22.jpeg`)

| # | Subtask | Layers | Status | Verification / Blocker |
|---|---|---|---|---|
| 041.1 | Separate typing debounce/cancellation from immediate Submit (Enter/Go/Search button) in `SearchBar.tsx` + `MapView/index.tsx` (keep `"pool"` visible, dismiss keyboard & suggestion dropdown) | Frontend UI | `VERIFIED` | `<form role="search">` + `reqSeqRef` stale cancellation in `SearchBar.tsx` |
| 041.2 | Render matching pins + nearest-first cards synced with ISSUE-040 origin, radius, filters, grouping & ordering without shifting origin or saved radius; cluster/separate overlapping pins; fit local results with HUD padding; accessible farther matches; clear restores normal browse | Frontend UI | `VERIFIED` | `mapSearchHelpers.ts`, `MapMarkers.tsx`, `AvatarPin.tsx`, `MapCarousel.tsx`, `MapView/index.tsx`, `mapCameraPadding.ts`, `src/index.css` |
| 041.3 | Tests: `"pool"` at 2 km, 1 result, 0 local + farther, all empty, rapid edits & out-of-order responses, Search/Map ID parity, pin<->card bidirectional selection, clear/back, error state, 320–430px narrow viewports | Vitest + Playwright | `VERIFIED` | `src/screens/MapView/mapSearchHelpers.test.ts` (2 tests) + both Chromium suites (`390x844` stale race, pin separation `>=16px`, pin<->card sync, 1-result, 0-local `"View nearest match"`, 0-total empty, `500` Retry, Clear) |

---

## Phase D — `ISSUE-039` · Distinguish Business vs Provider Bookings (`24.jpeg`)

| # | Subtask | Layers | Status | Verification / Blocker |
|---|---|---|---|---|
| 039.1 | Redesign booking card header & hierarchy in `MyAppointments.tsx`: distinct venue icon (`<Store>` rounded-square) + Business label + venue name + `"Reserved item"` + `"View Business"` vs person icon (`<User>` circle) + Provider label + provider name + `"Service"` + `"View provider"`; fix `PENDING_CONFIRM` badge `"Awaiting confirmation"` | Frontend UI + i18n | `VERIFIED` | `bookingPresentation.ts`, `BookingAppointmentCard.tsx`, `MyAppointments.tsx`, `CompactOrderCard.tsx` |
| 039.2 | Remove localized `"You're {n} here today"` (`dayno_you_are`) from card UI across EN/HI/MR while preserving `DayNumberBadge` (`orderCode`, `#dayNo`, real queue positions) and stored data | Frontend UI + i18n | `VERIFIED` | Removed `dayno_you_are` block & `formatDayNo` display from `MyAppointments.tsx`; preserved `DayNumberBadge` |
| 039.3 | Verify side-by-side cards (upcoming, completed, cancelled, unpaid, pending verification), long names, large text, Pay/Cancel/Reschedule/navigation actions, and `CompactOrderCard` non-regression | Vitest + Playwright | `VERIFIED` | `BookingAppointmentCard.test.ts` (3 tests), `CompactOrderCard.test.ts`, `issues_039_043.i18n.test.ts`, both Chromium suites (`320–430px` + `130%` text scaling, long names, Upcoming & Past/Cancelled tabs, route navigation) |

---

## Phase E — `ISSUE-043` · System Notifications with Sound

| # | Subtask | Layers | Status | Verification / Blocker |
|---|---|---|---|---|
| 043.1 | Trace end-to-end push lifecycle (`notifications` -> `send-push` -> FCM/APNs/Web -> `pushNotifications.ts` / `sw.js` / `MainActivity.java`) and audit channel IDs, permission flow, quiet hours, deduplication, foreground presentation, tap routing & lock-screen privacy | Full Stack Audit | `VERIFIED` | Audited `send-push`, `sw.js`, `pushNotifications.ts`, `useNotificationBadges.ts`, `MainActivity.java`, `AppDelegate.swift` |
| 043.2 | Fix web / Edge Function / Capacitor foreground/background local-system alert consistency & deduplication without bypassing muted channels or quiet hours; add clear settings guidance/deep-link; document Android native vs iOS APNs requirements (`mobile/` handed to RN owner separately) | Web + Edge Fn + Capacitor | `DEPLOYED` (`send-push` live staging + prod; CI signed APK/AAB build after push) | Updated `send-push/index.ts` (deployed to staging + prod), `sw.js`, `pushNotifications.ts`, `notificationAlerts.ts`, `useNotificationBadges.ts`, `AppProvider.tsx`, `NotificationSettings.tsx`, `Notifications.tsx`, `NotificationChannelSettingsPlugin.java`, `MainActivity.java`, `AppDelegate.swift`, `capacitor.config.ts` |
| 043.3 | Tests & device matrix: unit/Edge-Fn push payload & dedup tests, PWA service-worker tests, exact physical-device matrix with untested states explicitly marked open | Vitest + Edge + Device Log | `PARTIAL VERIFIED` (`BLOCKED` on physical device matrix) | `notificationAlerts.test.ts` (2 tests), `pushNotifications.test.ts` (3 tests), `tests/push-delivery/*` (incl. `swPushRuntime.test.ts` 4 SW tests), Chromium `/settings/notifications` at `320px/130%`, staging `notifications-authorized.spec.ts`; physical Android/iOS/PWA tests remain open on real hardware |

---

## Cross-Cutting Release Gate Checklist

- [x] `npm run check-docs` (verified after final doc updates)
- [x] `npm run lint` (verified after final doc updates)
- [x] `npm run lint:eslint` (verified `--max-warnings 0`)
- [x] `npm run lint:migrations` (verified 0 errors, 5 pre-existing `20261024` warnings)
- [x] `npm run verify:ci:test` (verified after final edits)
- [x] `npm run verify` (`vite build` + `sw.js` + static legal pages)
- [x] `npm run check-migrations` & `npm run check-policy-grants` (`check-migrations` passed on live production `gnswxlfmcwyhmzlfipql`: `0` missing objects, `0` critical body drift; `check-policy-grants` skipped cleanly without `DATABASE_URL` URI)
- [x] Living docs synced (`ISSUE_LOG_2026-12-12.md`, `PUBLIC_RELEASE_ENGINEERING_TRACKER.md`, `PRODUCT_SCREEN_ATLAS.md`, `ARCHITECTURE.md`, `CODEBASE_MAP.md`, `DATABASE_STRUCTURE.md`, `archive/docs/README.md`, `ISSUE_039_043_IMPLEMENTATION_PROMPT.md`, `supabase/APPLY_LOG.md`)
- [x] Native (`mobile/`) handoff prepared without editing `mobile/` (recorded in `PUBLIC_RELEASE_ENGINEERING_TRACKER.md` §6)
