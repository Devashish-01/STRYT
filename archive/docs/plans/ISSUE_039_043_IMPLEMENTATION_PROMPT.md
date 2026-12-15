# STRYT implementation prompt for ISSUE-039 through ISSUE-043

> **Status · 2026-12-15 · Client, SQL migrations (`20261215100000`–`120000`), and `send-push` Edge Function deployed & verified on staging + production (`0` schema drift, `8/8` staging E2E); Android CI release build + physical-device `ISSUE-043` push testing remain open after push.**

## Assignment

Act as the engineer accountable for these five customer journeys. Read [AGENTS.md](../../../AGENTS.md), the [five reports and their acceptance criteria](../qa/ISSUE_LOG_2026-12-12.md#issue-039--distinguish-business-and-provider-bookings) and the [release tracker](../qa/PUBLIC_RELEASE_ENGINEERING_TRACKER.md). Implement every requirement below and in the five reports. Keep the original evidence intact. Check current code and deployed behaviour before assuming a cause. The screenshot filenames refer to the owner’s original attachments. These instructions are usable without them.

Work in the web, Capacitor and backend areas. Identify the affected build before diagnosing device behaviour. Hand React Native findings and test cases to the owner for the dedicated agent. Leave `mobile/` untouched. Preserve unrelated edits. Do not commit, push, deploy or change live data without the appropriate authorization.

Track each checkbox with a test name, a measured result or a specific blocker. Start with the payment failure. Implement the search contract before connecting the map. Continue independent work while approvals or devices are pending.

## 1. ISSUE-042 · Allow service payment claims safely · 21.jpeg

- [x] Reproduce on staging with a synthetic service venue, a customer and a merchant (`scratch/staging_repro_042.mjs`: booked `OK:PENDING_CONFIRM`, itemized walk-in service `ERR:PICKUP_NOT_OFFERED`, retail pickup `OK:PENDING_CONFIRM`, unsupported PG stay `ERR:PICKUP_NOT_OFFERED`).
- [x] Inspect both `appointment_create` and `appointment_create_walk_in_payment`; validate operation (`p_operation: "SERVICE_PAYMENT" | "RETAIL_PICKUP"`), seller capability, ownership, amount and item identities in [`paymentClaims.ts`](../../../src/lib/paymentClaims.ts), [`appointmentService.ts`](../../../src/services/engagement/appointmentService.ts), [`WalkInPaySheet.tsx`](../../../src/components/WalkInPaySheet.tsx), [`BusinessDetail.tsx`](../../../src/screens/business/BusinessDetail.tsx), and drafted migration [`20261215100000_service_walkin_payment_and_claim_idempotency.sql`](../../../supabase/migrations/20261215100000_service_walkin_payment_and_claim_idempotency.sql).
- [x] Separate UPI transfer, customer claim (`client_claim_id`), and merchant verification (`PENDING_CONFIRM`), with pre-retry reconciliation (`usePaymentClaimController.ts`, `createPaymentClaimEngine`).
- [x] Replace the code-only toast with [`PaymentClaimStatusBanner.tsx`](../../../src/components/PaymentClaimStatusBanner.tsx) (`role="alert"` / `role="status"`), unknown-outcome copy + `Check status` / `Contact support` actions, `"Awaiting business verification"` post-save only, and `sanitizePaymentDiagnostic`.
- [x] Verify end-to-end on live staging/production (`20261215100000` applied to staging `laswruzdyqehziyupmdm` + production `gnswxlfmcwyhmzlfipql`, [`issue_042_service_payment_claims.test.sql`](../../../supabase/tests/issue_042_service_payment_claims.test.sql) passed `ALL_ISSUE_042_CHECKS_PASSED` on both, live-staging `booking-accept` + `booking-reschedule-paid` E2E passed, `paymentClaims.test.ts` + Chromium reconciler checks passed).

## 2. ISSUE-040 · Make the selected radius meaningful · 23.jpeg

- [x] Trace [Search](../../../src/screens/Search.tsx), [discoveryService](../../../src/services/marketplace/discoveryService.ts) and RPCs; use single origin + unrounded `haversineExactKm` for inclusion and sorting (`searchResults.ts`, `discoveryService.searchUnified`).
- [x] Show `"Within {radius} ({count})"` / `"No matches within {radius}"`, `"Farther away ({count})"` and `"Distance unknown ({count})"` explicitly in `Search.tsx`.
- [x] Merge matching businesses and providers nearest-first across full loaded frontier (`partitionSearchListings`), applying filters consistently and preserving worldwide discovery, saved alerts and guest limit.
- [x] Apply & verify [`20261215110000_search_radius_distance_order.sql`](../../../supabase/migrations/20261215110000_search_radius_distance_order.sql) + [`20261215120000_search_radius_boundary_precision.sql`](../../../supabase/migrations/20261215120000_search_radius_boundary_precision.sql) + [`issue_040_search_distance_order.test.sql`](../../../supabase/tests/issue_040_search_distance_order.test.sql) on staging (`laswruzdyqehziyupmdm`) & production (`gnswxlfmcwyhmzlfipql`) (`ALL_ISSUE_040_CHECKS_PASSED` on both, `0` drift, staging `discovery-safety` E2E passed, `searchResults.test.ts` 9 tests, `discoveryService.search.test.ts` 8 tests, Chromium `320–430px` + `130%` text pass).

## 3. ISSUE-041 · Turn suggestions into map results · 22.jpeg

- [x] Separate typing debounce/stale cancellation (`reqSeqRef`) from immediate Go/Enter/Search form submit in [`SearchBar.tsx`](../../../src/screens/MapView/SearchBar.tsx) and [`MapView/index.tsx`](../../../src/screens/MapView/index.tsx).
- [x] Keep `"pool"` visible, dismiss keyboard/suggestions, replace unrelated layers with matching venues/providers ordered via ISSUE-040 without shifting search origin or saved radius.
- [x] Fit local matches with `mapSearchCameraPadding()`, deconflict overlapping pins (`deconflictMarkerPositions`), sync pins <-> cards (`MapMarkers.tsx`, `MapCarousel.tsx`, `AvatarPin.tsx`), expose farther matches, and restore prior layers on Clear.
- [x] Verify in `mapSearchHelpers.test.ts` (2 tests) and Chromium `390x844` (stale `"p"` vs `"pool"`, co-located pin separation, bidirectional pin<->card selection, Clear restore).

## 4. ISSUE-039 · Make bookings recognizable at a glance · 24.jpeg

- [x] Separate business bookings (`<Store>` rounded-square, `"Business booking"`, `"Reserved item"`, `"View Business"`) vs provider appointments (`<User>` circle, `"Provider appointment"`, `"Service"`, `"View provider"`) in [`BookingAppointmentCard.tsx`](../../../src/components/appointments/BookingAppointmentCard.tsx), [`bookingPresentation.ts`](../../../src/components/appointments/bookingPresentation.ts), [`CompactOrderCard.tsx`](../../../src/components/appointments/CompactOrderCard.tsx), and [`MyAppointments.tsx`](../../../src/screens/requests/MyAppointments.tsx).
- [x] Remove localized `"You're {n} here today"` (`dayno_you_are`) from card UI while keeping `DayNumberBadge` (`#dayNo`, `orderCode`) and real queue positions; fix `PENDING_CONFIRM` top badge.
- [x] Verify in `BookingAppointmentCard.test.ts` (3 tests, EN/HI/MR), `CompactOrderCard.test.ts`, and Chromium `320–430px` + `130%` text scaling.

## 5. ISSUE-043 · Deliver system notifications with sound · No screenshot

- [x] Trace notification creation -> [`send-push`](../../../supabase/functions/send-push/index.ts) -> FCM/APNs/Web Push -> [`src/sw.js`](../../../src/sw.js) / [`pushNotifications.ts`](../../../src/lib/pushNotifications.ts) -> `useNotificationBadges.ts` / `AppProvider.tsx` -> [`NotificationSettings.tsx`](../../../src/screens/settings/NotificationSettings.tsx).
- [x] Implement Web Push `silent` flag, distinct event `tag`s (preserving burst delivery without duplicates), quiet-hours/silent sound gating (`notificationAlerts.ts`), Android channel read-only status & OS settings opener (`NotificationChannelSettingsPlugin.java`, `MainActivity.java`), and iOS APNs delegate forwarding (`AppDelegate.swift`, `capacitor.config.ts`).
- [ ] Deploy updated [`send-push`](../../../supabase/functions/send-push/index.ts) (DONE: live on staging + prod), rebuild native Android/iOS apps (CI builds signed Android `.aab`/`.apk` on push; iOS requires macOS/Xcode), and execute physical-device testing across foreground/background/locked/closed/reconnect/logout/burst/replay (physical hardware tests remain `BLOCKED` until tested on phones; Vitest/SW tests, Chromium `/settings/notifications`, and staging `notifications-authorized.spec.ts` pass).

## Completion and handoff

- [x] Reproduce defects before fixing where feasible; add Vitest/SW/SQL/Chromium regression suites across EN/HI/MR i18n, `320–430px`, `130%` text, keyboard & ARIA checks.
- [x] Apply SQL migrations (`20261215100000`, `20261215110000`, `20261215120000`) with verified production restore point, staging-then-prod sequence, `check-migrations` (`0` drift), and `APPLY_LOG.md` recording.
- [x] Update living docs, tracker, issue log, execution plan, and status banner, and pass `check-docs`, `lint`, `lint:eslint`, `lint:migrations`, `verify:ci:test`, and `npm run verify`.
- [ ] Return complete engineering handoff table with root cause, files, test results, deployment state, `mobile/` RN handoff, and open blockers (physical-device `ISSUE-043` push testing & Play Console store promotion remain open on phone hardware).
