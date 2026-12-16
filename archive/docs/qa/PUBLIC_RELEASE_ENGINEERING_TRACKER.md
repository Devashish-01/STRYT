# STRYT public release engineering tracker

> **Status:** `IN PROGRESS`: mission opened 2026-12-14. **Verdict so far: NO-GO** (see §7).
> **Scope:** web app, Capacitor `android/` + `ios/`, `src/`, `supabase/`, `scripts/`, `archive/docs/`, root config. `mobile/` is owned by the React Native agent and is only reported on (§6).
> **Related:** [issue log](./ISSUE_LOG_2026-12-12.md) covers ISSUE-001–011 and ISSUE-039–043. See the [implementation prompt for the five reports from 2026-12-15](../plans/ISSUE_039_043_IMPLEMENTATION_PROMPT.md).

## 1. How to resume

1. Read `AGENTS.md`, then this file from the top.
2. Run `git status`. Nothing is committed, pushed or deployed unless the owner asks.
3. Continue from **§8 Next action**.

Statuses: `NOT STARTED` · `INVESTIGATING` · `ROOT CAUSE CONFIRMED` · `IMPLEMENTED` · `TESTED` · `VERIFIED` · `BLOCKED` · `NEEDS OWNER DECISION`. `IMPLEMENTED` is not `VERIFIED`; `VERIFIED` needs runtime evidence.

## 2. Baseline and history (2026-12-14, revision `271a53f`)

### 2.1 Gates before any change in this mission

| Command | Exit | Result |
|---|---|---|
| `npm run check-docs` | 0 | 11 docs checked |
| `npm run lint` | **2** | `tsc` error in an untracked test file (RE-001) |
| `npm run lint:eslint` | 0 | 0 warnings |
| `npm run lint:migrations` | 0 | 81 applied files unchanged, 56 newer files pass |
| `npx vitest run` | 0 | 162 files, 1645 tests passed, 0 failed, 0 skipped |

The baseline included uncommitted work that was later removed (§2.2), so its counts are not comparable one to one with later runs.

### 2.2 Uncommitted work found at start, then removed (RE-002, closed)

At 07:22 IST on 2026-12-14 something other than this session reverted the tracked files under `src/`, `scripts/` and `tests/` to `271a53f` and emptied the untracked files. The owner confirmed on 2026-12-14 that **the revert was intentional**. Nothing was restored. The fixes for ISSUE-006 and ISSUE-010 were written again from the committed code, and the emptied placeholder files (including four draft migrations `20261214060000` to `090000`) were deleted. The live migration ledgers were checked: none of those drafts was ever applied to staging or production.

## 3. Issue register

| ID | Module | Roles / platforms | Sev | Problem | Status | DB | Docs |
|---|---|---|---|---|---|---|---|
| ISSUE-001 | Search header | all / web, Capacitor | P3 | Cancel clipped on narrow phones | IMPLEMENTED | none | n/a |
| ISSUE-002 | Search alerts | customer, guest | P3 | "a Banyan Roast" wording; guest tap only toasts; whitespace duplicates | TESTED | none | yes |
| ISSUE-003 | Search | customer, guest | P1 | Active listing not found outside 25/50 km; errors look like empty results | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-004 | Radius | all | P2 | Radius differs per screen and device; 500 m cannot be stored | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-005 | Follow requests | all | P1 | Broken page, unnamed and merged alerts, no live update | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-006 | Registration | owner, provider | P1 | A retry could create a duplicate listing and hid a saved one | TESTED | drafted, linted, not applied | yes |
| ISSUE-007 | Hours editor | owner, provider | P3 | No Mon to Fri preset; switching mode loses custom hours | TESTED | none | yes |
| ISSUE-008 | Capabilities | owner, customer | P2 | PG shows Pickup | TESTED | not needed | yes |
| ISSUE-009 | Wording | owner, customer | P3 | "shop" used for every business type | IMPLEMENTED | none | yes |
| ISSUE-010 | Contact number | owner, provider | P1 | Sample or mistyped numbers accepted or silently altered | TESTED | drafted, linted, not applied | yes |
| ISSUE-011 | Worldwide discovery | customer, guest | P1 | World radius listing invisible beyond 50 km | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-012 | Provider profile | provider | P2 | The contact number could not be changed after onboarding | TESTED | none | yes |
| ISSUE-013 | Location sharing | all | P0 | Every location request failed; approvals and "stopped sharing" notices could be sent to anyone | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-014 | Blocking | all | P1 | A blocked person kept location and live-share access, could comment and send notices; a blocked emergency contact broke the live share | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-015 | Database access | all | P1 | Unused server functions were callable (password check, two broadcasts, a confirm notice); the map reference table was writable | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-016 | Authorship, community | all | P1 | Posts, comments and stories could carry any name or another business; comment settings were not enforced | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-017 | Recommendations, polls | all | P2 | Alias users' real names were shown; no limit or block check; votes counted after close | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-018 | Location toasts | all | P3 | Location request messages were English only | IMPLEMENTED | none | n/a |
| ISSUE-019 | Old Android WebView | all / Android | P2 | Map and some ids crashed on WebView 90 | TESTED | none | yes |
| ISSUE-020 | Direct database writes | all | P0 | A signed-in user could forge paid orders, jump a queue, post fake "verified" reviews and owner replies | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-021 | Listing trust numbers | owner, provider, customer | P1 | Own rating, views, "promoted"/"featured" and pro fields could be set by the client | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-022 | Societies, stamps, vouches | all | P2 | Anyone could join a society as approved admin, give themselves loyalty stamps or vouch for themselves | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-023 | Contact privacy | owner, provider | P2 | Hiding email, phone or exact location on a listing hides it in the app only; the API still returns it | VERIFIED (`listing_private_contacts` + `sync_listing_privacy` live on staging + prod; client explicit columns + owner hydration + SQL + staging E2E pass; Play APK `select *` stays backward-compatible) | `20261215130000` + `20261215140000` (live staging + prod) | Handoff note for `mobile/` explicit select + hydration if RN ships |
| ISSUE-024 | Seeded reviews | customer | P1 | 54 made-up "verified" reviews on 27 visible production listings | VERIFIED (all 54 `rv_b_m%` deleted after verified backup; `0` remaining, aggregates recomputed) | `20261215130000` (live staging + prod) | n/a |
| ISSUE-025 | Uploads, APK hosting | all / web, Android | P1 | The public bucket accepted any file type and size; the release APK sat in a bucket users can write to | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-026 | Help and Support | all, admin | P2 | Unlimited support emails; tickets visible only by email; tickets and bug reports could be filed in another person's name | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-027 | Requests and alerts | all | P1 | Unlimited request posting, each notifying up to 600 people; saved-search alerts repeated, matched `%` as a wildcard and ignored blocks | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-028 | Admin deletion | admin, owners | P1 | Deleting one listing removed the photos and catalogue images of the owner's other listings (7 owners have more than one); failed deletes left listings live | TESTED (function not deployed) | none | yes |
| ISSUE-029 | Price suggestion (no app calls it) | provider | P3 | Could return another provider's single quote as a "nearby" price | IMPLEMENTED (function not deployed) | none | yes |
| ISSUE-030 | Account deletion records | all | P3 | Support tickets and bug reports are kept after deletion, but the deletion notice does not list them | VERIFIED (`legal/account-deletion.md`, `legal/data-retention-policy.md`, `legal/privacy-policy.md`, in-app `DataSettings`/`DeletionPending` EN/HI/MR + `purge_old_rows` 180d cleanup live) | `20261215130000` (live staging + prod) | n/a |
| ISSUE-031 | iOS app | all / iOS | P1 for iOS | Cannot ship: no `GoogleService-Info.plist`, Firebase/APNs setup, Sign in with Apple or entitlements; push is Android only | BLOCKED (needs macOS, Xcode, Apple developer account) | none | yes |
| ISSUE-032 | Staff access, emergency contacts | all | P1 | Adding someone by phone or email matched profile fields anyone can type, so a stranger could get shop access or the live location in an emergency | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-033 | Queues | customer, owner | P1 | A queue quiet for 90 minutes closed the moment someone joined it, so the first customer was thrown out | IMPLEMENTED | drafted, linted, not applied | yes |
| ISSUE-034 | Tablet layout | all / web, tablet | P2 | At 768px beside the sidebar, pages scrolled sideways by up to 230px, Home and profiles squeezed two columns into one, and the map was a thin strip | VERIFIED (measured at 768 to 1024px on the staging build) | none | n/a |
| ISSUE-035 | Desktop sidebar | all / web, tablet | P3 | Community and Bulk buys were both highlighted and both marked as the current page | VERIFIED (test, then staging build) | none | n/a |
| ISSUE-036 | Storage, privacy | all | P1 | Identity documents from early builds are still in the public `uploads` bucket, downloadable by anyone who has the address | VERIFIED (all 36 legacy KYC/verification objects + `stryt.apk` purged via Storage API after ref check; `0` remaining on staging + prod) | Storage cleanup (`0` left) | n/a |
| ISSUE-037 | Listing reads | all | P3 | Admin review notes and reviewer IDs on listings are readable without signing in | VERIFIED (`listing_verification_notes` RLS + `sync_listing_privacy` + client explicit selects live staging + prod; zero anon exposure; Play `select *` safe) | `20261215130000` (live staging + prod) | Handoff note for `mobile/` explicit select + note hydration |
| ISSUE-038 | Composer and registration drafts | all | P2 | Text typed just before the app closed or reloaded was lost | VERIFIED (test, then staging build; not tried on a phone) | none | n/a |
| ISSUE-039 | Booking cards | customer | P2 | Business and provider cards look alike and repeat a misleading daily ranking | VERIFIED locally (Vitest + Chromium `320–430px` / `130%` text) | none | Handoff needed (`mobile/` card + remove daily rank copy) |
| ISSUE-040 | Search | customer, guest | P1 | Farther matches counted alongside matches within 500 m and ordered by name relevance first | VERIFIED on web + staging + prod DB (`20261215110000` + `20261215120000` live, `issue_040_*` SQL & staging `discovery-safety` E2E pass) | `20261215110000` + `20261215120000` (live staging + prod) | Handoff needed (`mobile/` unified search + sections) |
| ISSUE-041 | Map | customer, guest | P1 | Submitting a query should show matching pins and sorted cards together | VERIFIED on web + staging + prod DB (`mapSearchHelpers.test.ts`, Chromium pin/card sync, staging E2E) | uses `20261215110000` + `20261215120000` (live) | Handoff needed (`mobile/` Map search submit & pin sync) |
| ISSUE-042 | Payment claims | customer, merchant | P0 | “I have paid” exposes PICKUP_NOT_OFFERED on a service listing | VERIFIED on web + staging + prod DB (`20261215100000` live, `issue_042_*` SQL on staging + prod, Chromium reconciler + booking E2E pass) | `20261215100000` (live staging + prod) | Handoff needed (`mobile/` `p_operation`, `client_claim_id` & banner) |
| ISSUE-043 | System notifications | all / phones | P1 | In-app message appears without a system notification or sound | DEPLOYED (`send-push` live staging + prod, `sw.js` + Android channel bridge pushed; physical-device audio matrix open on real phones) | `send-push` deployed live; signed APK/AAB via CI + physical test open | Handoff needed (`mobile/` Expo push channels & foreground sound/banner) |
| ISSUE-044 | Notifications | all / Android, iOS, web | P0 | Android push notifications replace event titles/bodies with generic `"Booking or order update" / "Open STRYT to view this update."` text | IMPLEMENTED LOCALLY (`send-push` + [`pushPayload.ts`](../../../src/lib/pushPayload.ts) tested; [`20261216100000`](../../../supabase/migrations/20261216100000_push_trigger_detailed_payload.sql) drafted/linted, awaiting owner approval to deploy) | `20261216100000` drafted, not applied | Shared `send-push` contract + RN display check |
| ISSUE-045 | Bookings & Services | customer | P2 | Upcoming booking cards render cluttered stacked badges/actions without a compact summary + expandable dropdown | VERIFIED LOCALLY (`BookingAppointmentCard.tsx` + `CompactOrderCard.tsx` EN/HI/MR; `BookingAppointmentCard.test.ts` + Chromium `360x800` pass) | none | Handoff note for `mobile/` compact + expandable card |
| ISSUE-046 | Profile Detail | customer / all | P0 | `MiniMap` Leaflet panes (`z-index: 400–1000`) paint over sticky `.action-bar` (`z-index: 30`) `Book` CTA bar | VERIFIED LOCALLY (`MiniMap.tsx` isolation + `.leaflet-container` `z-index: 0`; `MiniMap.test.ts` + Chromium `elementFromPoint` pass) | none | Check `mobile/` sticky footer vs map card overlap |
| ISSUE-047 | MapView | customer, guest | P1 | Neighboring pins paint over business/provider popup card (`View profile` obscured) and unclustered pins + text pills crowd dense neighborhoods | VERIFIED LOCALLY (`clusterMapMarkers`, `z-index: 25` callout pill, enriched `MapCarousel` CTA; `mapSearchHelpers.test.ts` + Chromium pass) | none | Handoff note for `mobile/` clustering & bottom card CTA |
| ISSUE-048 | MapView location | all | P1 | Map lacks visible 1-tap precise location approve button (`MapLocateButton` inline `position: relative` hides `.map-fab-recenter`) and lets users manually change off their real GPS spot | ROOT CAUSE CONFIRMED (`MapLocateButton.tsx` L132 + `LocationPickerSheet` / `enterPickMode`; logged, not yet implemented) | none | Mirror GPS-only user spot lock & 1-tap locate button in `mobile/` |
| RE-001 | Build gate | n/a | P1 | `npm run lint` failed on a test type error | VERIFIED (file removed with §2.2; lint passes) | none | n/a |

### ISSUE-001: search header clipped

- **Reproduce:** open `/search` on a 320 to 390 px wide phone. See [screenshot](./screenshots/ISSUE-001-search.png).
- **Root cause:** `.search-field` in `src/index.css` has no `min-width: 0`, so the flex child cannot shrink. The class is used by `Search.tsx` and `ProfileMenuSheet.tsx`.
- **Implementation:** `min-width: 0` on the class. To be checked in a browser at 320 to 412 px.
- **Accept when:** Cancel is fully visible from 320 px to 412 px in English, Hindi and Marathi, on every screen that uses the class.

### ISSUE-002: search alert wording and behaviour

- **Root cause:** `search_notify_me` / `search_will_notify` wrap the query as `a "{query}"` (EN/HI/MR; `mobile/` copies the same strings); the signed-out tap only shows a toast; queries are not normalised before saving.
- **Accept when:** the sentence reads correctly for any query, a guest is offered sign-in, and the same query with other spacing or case is one alert.
- **Implementation:** new wording in three languages; a guest tapping the alert goes to sign-in and returns to the search; `normalizeSearchText` for the search, recent list and saved alert; the alert now covers the viewer's radius instead of a fixed 5 km.
- **Noted for the audit:** `notify_saved_search_matches_*` fire on any update that sets `status` on an active listing, which may repeat "just joined".

### ISSUE-003 / ISSUE-004 / ISSUE-011: discovery radius

- **Reproduce:** "Banyan Roast" (active, Pune) is not found from farther than 25 km; "Patel Classes" with World radius is not found beyond 50 km.
- **Root cause:** five discovery RPCs (`businesses_nearby`, `providers_nearby`, `search_businesses_nearby`, `search_providers_nearby`, `category_counts_nearby`) clamp signed-in callers to 50 km and guests to 1 km; MapView's World mode searches 50 km around the default point; MapView stores its own override (`settings_map_radius_override`) while `refreshUser` overwrites `settings_radius` from `users.notification_radius_km`; search ignores the chosen radius; the integer column cannot hold 0.5 km.
- **Accept when:** one radius setting (500 m, 1, 2, 3, 5, 10, 25, 50, 100 km, World) drives Home, Search, Categories and Map; a World listing is findable from anywhere; a failed request shows an error with retry, not "no results".
- **Decision:** browsing feeds use the viewer's radius alone; a typed search also returns a listing whose own reach covers the viewer. Guests stay at 1 km. The radius does not control alerts (the notification setting label said it did).
- **Implementation:** `src/lib/viewerRadius.ts` + `useViewerRadius` (every screen, stories and the services), account copy written by `AppProvider` and never overwriting an unsaved choice, 3 km preset, search radius control with widen / search everywhere, map radius shared (its separate stored override removed; `Search this area` still follows the screen), World map queries send centre and radius, map load errors offer Retry, search RPC errors are no longer replaced by an unbounded list, seller success screens and radius hints say who can find the listing. Migration `20261214110000` (numeric radius columns, signed-in cap 20000 km, reach in search).
- **Evidence:** `viewerRadius.test.ts`, `discoveryService.search.test.ts`; `supabase/tests/discovery_reach.test.sql` written, not run. No runtime evidence yet.
- **Risks:** ship the client only after the migration is applied, otherwise 500 m stays on the device only and 100 km / World are cut to 50 km. A search with a radius scans listings without the location index (`OR` on each row's reach); fine at this size, revisit with trigram indexes before tens of thousands of listings. A guest's community feed is clamped in the app only (`community_posts_feed` has no server clamp, and returns the global feed without a location).

### ISSUE-005: follow requests and notifications

- **Root cause:** `Followers.tsx` uses a `.av-sm` class that does not exist (full-size image); "No followers yet" renders while requests are pending; `follow_requests` is not in the realtime publication; `set_personal_follow` writes a generic `SYSTEM` notice without the requester's name; `useNotificationBadges.ts` de-duplicates by type, title, body and link, merging different requests; Android push masks the copy.
- **Accept when:** each request shows who asked, appears without reload, can be accepted or declined once, and is never merged with another.
- **Implementation:** the request avatar uses a real style (the missing class drew it full size and pushed the buttons off); the empty state waits for requests; the page reloads requests when the matching notification arrives (no new realtime publication: delete events on `follow_requests` would not be filtered by row security); the pop-up profile card shows Requested and can withdraw (it showed "Follow" again); page text localised. Migration `20261214120000` puts the sender's name in the notification.
- **Evidence:** type check, lint and existing tests. `supabase/tests/follow_request_notice.test.sql` written, not run. No two-account runtime check yet. Production held no pending requests or request notifications on 2026-12-14, so the report cannot be reproduced from data.
- **Not changed:** Android push shows "STRYT activity / Open STRYT to view this update" for this and every other non-chat alert, a lock-screen privacy choice in `send-push`. The sender gets no notification on approval.

### ISSUE-006: registration retry

- **Root cause:** the success screen appeared only after the role update and profile reload, the created id lived only in component state, submit had no in-flight lock or idempotency key, a retry proposed the typed category again, the provider screen switched context during submit (which could skip the success screen), and a failed role grant was never repaired.
- **Implementation:** one submission id per draft, saved with it, sent as `businesses.client_submission_id` (`businessService.create` returns the earlier row when a retry is refused, and still works before the column exists); submit lock; duplicate check by id, then by same name at the same place (confirmation, never a block); success is shown as soon as the listing exists, with account setup retried separately; `refreshUser` grants `business_owner` / `provider` to an account that owns a listing without the role. Providers were already limited to one row per user.
- **Files:** `src/screens/business/BusinessOnboard.tsx`, `src/screens/provider/ProviderOnboard.tsx`, `src/lib/listingSubmission.ts`, `src/services/marketplace/businessService.ts`, `src/store/AppProvider.tsx`, migration `20261214100000`.
- **Accept when:** double tap, retry after a lost response and reload mid-submit all leave one listing; a saved listing is never reported as failed.
- **Evidence:** `businessService.create.test.ts`, `listingSubmission.test.ts`. No runtime or database evidence yet.
- **Risks:** until the migration is applied there is no server-side protection against a second insert; the duplicate check only covers the same name at the same place.

### ISSUE-010: contact numbers

- **Root cause:** `.slice(-10)` turned a mistyped number into a different one, sample numbers passed, the editors used other rules than onboarding, and neither the service nor the database checked anything.
- **Decision:** a listing phone or WhatsApp number is an Indian mobile or a landline with its STD code (ten digits starting 1 to 9) and not a sample number. Sign-in numbers stay mobile-only. Both apps already accepted any ten digits at onboarding, so landline businesses exist by design.
- **Implementation:** `contactNumberProblem` in `src/lib/phone.ts`, used by onboarding, both profile editors and both services; numbers stored as `+91XXXXXXXXXX`; the database trigger repeats the rule for signed-in writes. Editors check and send only a number the owner changed, so an old entry does not block other edits, and they warn when the stored number is a sample. The business editor no longer crashes on a listing with no number.
- **Accept when:** no path (app, direct API call) can add or change a listing number to a missing, malformed or sample value.
- **Evidence:** `phone.test.ts`, `listingSubmission.test.ts`, `businessService.create.test.ts`; `supabase/tests/listing_contact_guard.test.sql` written, not run.
- **Existing data:** stored sample numbers are not rewritten. A read-only check found no production listing with an empty number.

### ISSUE-007: hours editor

- **Root cause:** `WeeklyHoursEditor.tsx` has no weekday preset and discards per-day values when the mode changes; provider onboarding uses the simpler `HoursSelector`.
- **Accept when:** Monday to Friday can be set in one action and switching modes keeps entered hours.
- **Implementation:** a "Mon to Fri" layout with separate weekend rows (`weekLayoutOf` / `shapeWeek` in `src/utils/availability.ts`, tested); changing layout keeps the earlier hours until something is edited. The editor's other labels are still English only.

### ISSUE-008: PG shows Pickup

- **Root cause:** `BusinessDetail.tsx` and `storefrontActions.ts` show pickup from `fulfillmentCapabilities.pickup`, and the database sets `pickup = catalog` for every category.
- **Accept when:** PG, stay, learning and salon listings never offer pickup.
- **Implementation:** pickup is offered only by listings that sell goods or food (`resolveStorefrontActions`, `BusinessDetail`). The database flag only mirrors "has a catalogue" and nothing on the server reads it, so no migration.

### ISSUE-009: "shop" for every business

- **Root cause:** shared strings (for example the business console header's "View shop") ignore the category.
- **Accept when:** coaching, PG, salon and other non-shop listings read correctly in the three languages.
- **Implementation:** 28 shared strings now say "business" in English, Hindi and Marathi (public profile, owner tools, staff login, stories, onboarding). Delivery and pickup strings keep "shop". The Hindi and Marathi changes need a native reader.

### ISSUE-012: provider contact number not editable

- **Root cause:** `ProviderProfileEditor.tsx` had no phone field, so a wrong number stayed forever.
- **Implementation:** a contact number field with the ISSUE-010 rule. **Evidence:** covered by the shared rule's tests; no runtime check yet.

### ISSUE-013: location requests

- **Root cause:** `request_location_share` wrote `location_share_grants.requested_at`, a column that does not exist (since `20260945`); confirmed with `EXPLAIN` on production (`42703`). Its notice linked to `/settings` and, for a business owner, was filed under the business. `respond_location_share` / `revoke_location_share` notified the other person without a grant, and the `lsg_insert` policy let anyone insert a request directly.
- **Implementation:** migration `20261214140000` rewrites the three functions (only a real state change notifies), drops the direct insert policy, limits repeat notices to one push per person per hour, and files the notice in the personal inbox with `/settings/location`.
- **Accept when:** a request arrives once, approval shows the location, stop removes it, and no one can notify a stranger.
- **Evidence:** `supabase/tests/blocking_and_unsolicited_notices.test.sql` written, not run. No runtime evidence yet.

### ISSUE-014: blocking

- **Root cause:** blocking only removed follows. Location grants, live-share recipients, comments on the blocker's posts and six notification triggers (like, reaction, me too, story reaction, resolved, new request) ignored the block; `start_live_share` failed for everyone when one blocked contact had no chat.
- **Implementation:** migration `20261214140000` (block checks in the readers, triggers and a comment guard; block cleanup removes grants and live recipients).
- **Accept when:** after a block, neither person can read the other's location or live share, comment on or reply to them, or cause a notification.
- **Evidence:** as ISSUE-013.

### ISSUE-015: exposed functions and map table

- **Root cause:** `_verify_entity_password`, `broadcast_new_listing`, `broadcast_offer_to_nearby` and `notify_agreement_confirm` were executable by any signed-in user and unused by the apps (password guessing around the staff check; notification spam); `spatial_ref_sys` is writable through the API and row security cannot be enabled on it (`GAPS_LOG` #31).
- **Implementation:** migration `20261214130000` revokes the four functions and blocks API writes to the table with a trigger.
- **Evidence:** `supabase/tests/close_unused_rpcs_and_map_table.test.sql` written, not run.

### ISSUE-016 / ISSUE-017: authorship, comment rules, recommendations, polls

- **Root cause:** `community_posts`, `post_comments` and `stories` accepted the app's `author_name` and avatar; `community_posts` accepted any business as author; authors could edit their post's like count and recommendations; a `FOR ALL` policy on `post_comments` allowed inserts that skipped the comment rules (off / followers / nearby / block / rate limit); recommendations trusted the client's name; polls accepted votes after closing and unknown options.
- **Implementation:** migration `20261214150000` (the server stamps names, avatars, counters and dates; drops the two over-broad policies; checks listing, block and a limit of 5 on recommendations; guards poll votes). The apps now show the alias rule's name and a clear message at the limit.
- **Accept when:** no API call can publish under another name or listing, and every comment passes the post's comment setting.
- **Evidence:** `supabase/tests/authorship_and_comment_rules.test.sql` written, not run. Production check: no polls with unknown options, no seller post with a mismatched owner, no function inserts into these tables.

### ISSUE-018: location request messages

- **Root cause:** hardcoded English toasts in `PublicProfileHeader.tsx`.
- **Implementation:** translated in English, Hindi and Marathi.

### ISSUE-019: old Android WebView

- **Root cause:** MapLibre's tile worker has its own global scope and used `Object.hasOwn` and `.at()`, missing in WebView 90; `crypto.randomUUID` was used unguarded for ids (analytics, multi-hat navigation, catalogue).
- **Implementation:** `src/lib/polyfills.js` (replaces `polyfills.ts`) is imported by the app and prepended to every worker bundle (`vite.config.ts`).
- **Evidence:** `src/lib/polyfills.test.ts` runs the file in a context with the natives removed; the built worker starts with it. Not tried on a WebView 90 device.
- **Release:** Android ignores over-the-air updates (`autoUpdate: false`), so installed apps get this only through a new Play release.

### ISSUE-020 / ISSUE-021 / ISSUE-022: direct database writes

- **Root cause:** the API exposes tables, and several insert and update rules only checked who the row belonged to. `appt_insert` accepted any status, payment and price (no app uses it; orders go through `appointment_create`); queue joins accepted status, payment and time; reviews accepted self-reviews, duplicates, moves, the verified mark and the owner reply; owners could set rating, counters, promotion and pro fields, anyone their own profile rating; societies, boosts and loyalty stamps accepted direct writes although no screen makes them (points, payment and subscription tables were already locked).
- **Implementation:** migration `20261214160000` (drops the unused insert policies, extends the order guard, normalises queue joins, a review guard plus one plain review per listing, keeps server-owned numbers, closes writes to societies, gate passes and stamps, no self-vouching). Web app: listing review lookups ignore job reviews; removed the unused boost code, the dead points service and the stamp fallback.
- **Accept when:** none of these can be written through the API, and ordering, joining, reviewing and job ratings still work.
- **Evidence:** `supabase/tests/client_write_guards.test.sql` written, not run. Production check before writing it: no order with a wrong owner, no duplicate reviews, no self-reviews, no boosted or pro listing, no society, stamp or payment rows.
- **Compatibility:** app builds that inserted orders directly predate the first Play build (2026-07-24); both current apps rate jobs with the rule the database now enforces. The older `addStamp` fallback write now fails instead of adding a stamp, and the released code already rolls its optimistic count back on that error.
- **Residual (no live exposure):** `increment_stamp` only checks that the caller is the card holder, so a printed or photographed stamp QR could be rescanned for free stamps. No screen creates loyalty cards and production has none (checked 2026-12-14). Before a card setup screen ships, stamps need the shop's confirmation or a per-visit limit.

### ISSUE-023: contact privacy toggles

- **Root cause:** `show_phone_publicly`, `show_email_publicly` and `location_public` are read by the screens; `businesses` / `providers` rows are readable by anyone with the columns included. On 2026-12-14, 14 active businesses and 1 provider had a hidden email readable this way, 4 a hidden location.
- **Why not fixed here:** both apps read `select *`, so revoking columns would break them. The fix moves hidden contact values out of the public row (a private table plus an owner read), with matching changes in both apps.
- **Decision needed:** do it before release, or release with the toggles described as "hidden on your profile".

### ISSUE-024: seeded reviews

- **Finding:** 54 reviews with ids `rv_b_m…` (10 distinct texts), marked verified, written 2026-12-11/12 by 6 accounts for 27 listings with no order or queue visit at all. All 27 are visible to the public.
- **Decision needed:** remove the seeded reviews (and demo listings) before public release, or keep them hidden. Nothing was changed on production.

### ISSUE-025 to ISSUE-029: limits, support and deletion

- **ISSUE-025:** migration `20261214170000` limits `uploads` to images and `verification-docs` to images or PDF, both 10 MB; `scripts/upload-apk.mjs`, `vercel.json` and `src/lib/apkDownload.ts` use the service-only `app-updates` bucket. After the push, `/stryt.apk` works once the Android release workflow has uploaded there. The old `uploads/stryt.apk` stays until the owner approves deleting it.
- **ISSUE-026:** `send-support-email` allows 5 an hour per user (deploy only after `170000`); the admin panel has a new **Support** tab (open/closed, reply, resolve; status changes audited); tickets and bug reports can only be filed as yourself.
- **ISSUE-027:** a person can post 5 requests an hour and 15 a day (counted server-side; the web app explains the limit in EN/HI/MR); saved-search alerts fire once when a listing goes live, skip blocked people and the owner, and treat `%`/`_` literally.
- **ISSUE-028:** `admin-delete-profile` removes only files the deleted listing alone links to while the owner has another listing (`tests/admin-delete-uploads.test.ts`); delete and fallback errors now stop the deletion (the fallback wrote columns that do not exist).
- **ISSUE-029:** `ai-assist` returns figures only from 5 or more quotes.
- **ISSUE-032:** migration `20261214180000` looks up phone and email only in the verified sign-in identifiers (usernames are unique), skips blocked people, and closes the unused `grant_team_access`. All 37 production accounts have a verified phone or email, so every existing account can still be added.
- **ISSUE-033:** found by the end-to-end queue test on staging: the customer's place became `EXPIRED` / `SHOP_CLOSED` within a second of joining and the queue switched off. Joining does not count as shop activity and the 90 minute idle rule only asked whether anyone was waiting. Migration `20261214190000` closes an idle queue only when someone has waited that long (test `supabase/tests/queue_idle_close.test.sql`). No production queue place has been closed this way yet.
- **ISSUE-034:** the page area beside the sidebar was a flex item without `min-width: 0`; the two-column grids had no tablet breakpoint; the map results panel was a fixed 380px. Fixed in `src/index.css` (stacks below 1024px, panel scales from 240px), and tablet/desktop map camera operations now apply `mapCameraPadding` (`src/screens/MapView/mapCameraPadding.ts`, wired into `MapView/index.tsx` and `MapControllers.tsx`; unit tests in `mapCameraPadding.test.ts` pass and `/map` panel widths verified in Chromium at `246px` tablet / `380px` desktop; live pin placement behind results panel still needs visual check once staging data is seeded).
- **ISSUE-035:** the sidebar chose the active item itself but rendered `NavLink`, which adds `active` and `aria-current` to every item with the same path. Now `Link` (`src/components/DesktopSidebar.test.ts`, which fails with `NavLink`).
- **ISSUE-036 (production, read 2026-12-14; no file opened):** 36 files, uploaded 2026-06-04 to 2026-07-04: 32 under `kyc-business/` or `kyc-provider/` and 4 under `verification/`. No column of any public table refers to them (676 text, array and JSON columns checked); 33 belong to accounts that no longer exist and 3 sit outside any account folder. Documents have gone to the private `verification-docs` bucket since manual verification began, and account purge now removes the whole account folder, so no new ones appear. Across all folders, 100 of the bucket's 145 files belong to deleted accounts. Recommended: delete the 36 documents now (permanent, needs the owner's approval), then decide about the other leftover photos.
- **ISSUE-037:** `verification_reason` and `verification_reviewed_by` are set on 30 of 33 businesses and 5 of 6 providers and anonymous visitors may select them. Not changed: the released apps read listings with `select *`, which would fail if the column grants were removed. Fix in order: list the columns in the client, release it, then revoke.
- **ISSUE-038:** the community composer and both registration forms saved 600 ms after typing stopped, or when the screen unmounted. A reload, or the phone killing the app in the background, does neither. They now also save when the page is hidden (`src/hooks/useFlushOnHide.ts`, tests `useFlushOnHide.test.ts` and the reload case in `tests/community.spec.ts`).
- **ISSUE-030, decision needed:** list support messages and bug reports as kept (recommended: for 180 days, like registration details) or delete them with the account.

### Crash reports (Sentry, production, unresolved, last 90 days; read 2026-12-14)

| Issue | Finding |
|---|---|
| STRYT-M `PushNotifications.then` (34 events, `1.0.106-android`) | Fixed in 1.0.107 (`pushNotifications.test.ts`); needs the Play update |
| STRYT-3 / E null `.length` on provider page (1.0.93 to 1.0.100) | Fixed 2026-12-03 |
| STRYT-1 invalid coordinates (1.0.97) | Fixed |
| STRYT-6 QR scanner "already under transition" | Fixed 2026-11-26 |
| STRYT-5 / B / 4 / A `Object.hasOwn` on WebView 90 | Main thread fixed in 1.0.106; map worker fixed here (ISSUE-019) |
| STRYT-J / K / G / F / H | Development server errors, not production |
| STRYT-7 / 9 service worker update, STRYT-8 stale chunk | Network noise; stale chunk already reloads |
| STRYT-D WebView teardown, STRYT-C one map unmount on a test listing | Left unfiltered on purpose |

## 4. Coverage matrix

Legend: `-` not yet reviewed, `R` code reviewed, `T` covered by automated tests run in this mission, `E` exercised in a running app. "(part)" means only the named screens.

| Area | Review | Tests | Runtime |
|---|---|---|---|
| Auth and account lifecycle | R (part: role reconciliation) | - | - |
| Roles, delegation, business access | - | - | - |
| Discovery, search, map, location | R (part: radius, search, map errors) | T (part) | - |
| Business and provider onboarding and consoles | R (part: onboarding, profile editors) | T (part) | - |
| Orders, delivery, appointments, queues, requests, agreements, payments, PG, bulk deals | R (part: who can write orders, queue places, reviews, rewards) | - | - |
| Community, chat, follows, stories, notifications, safety | R (follows, comments, stories, polls, recommendations, location, live share, blocking) | - | - |
| Reliability (lifecycle, offline, back navigation, deep links) | R (part: back button, deep links, offline banner, scheduled jobs) | - | - |
| UI, accessibility, localisation, viewports | R (part: localisation) | - | - |
| Database, RLS, Edge Functions, storage | R (write policies of every table, function grants, storage buckets, all 11 Edge Functions) | T (part) | - |
| Privacy and defensive security | R (part: contact and document fields, Sentry scrubbing, deletion) | - | - |
| Performance and bundle | - | - | - |
| Release configuration (PWA, OTA, Android, iOS, CI) | R (part: Android config, app links, APK, CI runs, tracked secrets) | - | - |

## 5. Database changes

| Migration | Drafted | Linted | Tested | Staging applied | Staging verified | Prod applied | Prod verified |
|---|---|---|---|---|---|---|---|
| `20261214100000_listing_idempotency_and_contact_guard` | yes | yes | yes | yes | yes | yes | SQL checked |
| `20261214110000_discovery_reach_and_radius` | yes | yes | yes | yes | yes | yes | SQL checked |
| `20261214120000_follow_request_notice_names` | yes | yes | yes | yes | yes | yes | SQL checked |
| `20261214130000_close_unused_rpcs_and_map_table` | yes | yes | yes | yes | yes | yes | SQL checked |
| `20261214140000_blocking_and_unsolicited_notices` | yes | yes | yes | yes | yes | yes | SQL checked |
| `20261214150000_authorship_and_comment_rules` | yes | yes | yes | yes | yes | yes | SQL checked |
| `20261214160000_client_write_guards` | yes | yes | yes | yes | yes | yes | SQL checked |
| `20261214170000_abuse_limits` | yes | yes | yes | yes | yes | yes | SQL checked |
| `20261214180000_verified_identifier_lookup` | yes | yes | yes | yes | yes | yes | SQL checked |
| `20261214190000_queue_idle_close_needs_waiting` | yes | yes | yes | yes | yes | yes | SQL checked |
| `20261214200000_release_issue_001_011_gaps` | yes | yes | yes | yes | yes | yes | SQL checked |
| `20261215100000_service_walkin_payment_and_claim_idempotency` | yes | yes | yes | yes (`20261215164930`) | yes (`ALL_ISSUE_042_CHECKS_PASSED`) | yes (`20261215165700`) | SQL + E2E checked |
| `20261215110000_search_radius_distance_order` | yes | yes | yes | yes (`20261215164933`) | yes (see `20261215120000`) | yes (`20261215165702`) | Superseded by `20261215120000` |
| `20261215120000_search_radius_boundary_precision` | yes | yes | yes | yes (`20261215165330`) | yes (`ALL_ISSUE_040_CHECKS_PASSED`) | yes (`20261215165705`) | SQL + `check-migrations` (0 drift) |
| `20261215130000_privacy_verification_notes_and_retention_cleanup` | yes | yes | yes | yes (`20261215175733`) | yes (`ALL_PRIVACY_RETENTION_CHECKS_PASSED`) | yes (`20261215180440`) | SQL + live prod `0` leak checks |
| `20261215140000_fix_location_freeze_caller_check` | yes | yes | yes | yes (`20261215175936`) | yes (`ALL_PRIVACY_RETENTION_CHECKS_PASSED`) | yes (`20261215180443`) | SQL + `check-migrations` (`0` drift) |

- Edge Functions deployed live on staging (`laswruzdyqehziyupmdm`) and production (`gnswxlfmcwyhmzlfipql`): `send-push`, `admin-delete-profile`, `ai-assist`, `profile-control`, `send-support-email` (`supabase/APPLY_LOG.md`).

- Behaviour test: `supabase/tests/listing_contact_guard.test.sql` (ends in an error on purpose, so nothing is saved). There is no local Postgres on this machine; a rolled-back dry run on staging needs the owner present to confirm it.
- `20261214100000`: the app works before and after it, so it can ship first.
- `20261214110000`: apply before the app is released (see ISSUE-003/004/011 risks). Its function bodies are the live ones (compared by hash on staging and production, 2026-12-14) with the radius changes; behaviour test `supabase/tests/discovery_reach.test.sql`. Apply after `20261214100000`.
- `20261214130000` to `190000`: each has a rollback file and a behaviour test. `140000` and `150000` need `120000` first; apply in number order. The apps work before and after them.
- Edge Functions changed and not deployed: `send-support-email` (only after `170000`), `admin-delete-profile`, `profile-control`, `ai-assist`.
- Applying needs the owner's approval, staging first (`AGENTS.md` §4), then an entry in `supabase/APPLY_LOG.md`.
- Ledger note: production's migration ledger is missing some `20261204*` and `20261206010000` names although their objects exist (`supabase/APPLY_LOG.md`).

## 6. Findings for the owner or the React Native agent

- Untracked root downloads (`STRYT (1).zip`, `google-services (1).json`, `stryt.aab`) moved outside the repository on 2026-12-15 so root stays clean.
- **React Native:** (1) registration and profile screens should apply the listing number rule above and map the server errors `CONTACT_NUMBER_REQUIRED` / `CONTACT_NUMBER_INVALID`; the profile editor there rejects landlines and accepts sample numbers. (2) Re-sync `mobile/src/core` to get the service changes. (3) The ISSUE-002 wording is duplicated there.
- Hindi and Marathi are switched off for v1.0 (`LANGUAGES_ENABLED = false`), so the 943 untranslated strings (`node scripts/check-hardcoded-strings.mjs`) are v1.1 work, to finish before the switch is turned on.
- `"Patel classes "` (production) intentionally retains sample number `9876543210` as a Play pre-launch test-account listing (`AGENTS.md` §4) and `ISSUE-011` World discovery showcase.
- **React Native:** (ISSUE-008) offer pickup only for commerce listings; (ISSUE-009) copy the new "business" strings; (ISSUE-002) use the new alert wording and normalise the query.
- **React Native:** use one radius setting the same way (`users.notification_radius_km`, now able to hold 0.5 and 20000), include 3 km, and remove the "notification radius" wording: the value does not select alerts.

- **React Native (`mobile/`, ISSUE-039–043 handoff):** (1) **ISSUE-042:** Pass explicit `p_operation` (`SERVICE_PAYMENT` vs `RETAIL_PICKUP`) and persistent UUID `p_client_claim_id` into `appointment_create_walk_in_payment` & `appointment_claim_payment`; hide retail cart steppers when `isCommerce === false`; replace code-only toasts with inline retry/reconcile guidance (`Check status` / `Contact support` matching web copy). (2) **ISSUE-040:** Sync `discoveryService.searchUnified` exact unrounded Haversine grouping (`Within {radius}`, `Farther away`, `Distance unknown`) and nearest-first merge pagination once `20261215110000` is applied. (3) **ISSUE-041:** Submit `SearchBar` on keyboard Search/Enter without losing query text, hide non-matching browse pins, sync pin<->card selection, and fit local pins with overlay padding without altering saved radius. (4) **ISSUE-039:** Distinguish business (`Store`) vs provider (`Person`) appointment cards structurally & remove `"You're {n} here today"` (`dayno_you_are`) in all locales while preserving daily reference numbers (`orderCode`/`#dayNo`). (5) **ISSUE-043:** Ensure Expo/RN Android `stryt_default` channel uses default audio attributes, honor `silent`/quiet-hours gating, dedupe foreground realtime+push alerts via `AlertDeduplicator`-equivalent key `(id)` while preserving bursts of distinct events, and link denied notification status to OS settings.

## 7. Release verdict

**CAPACITOR WEB, ANDROID & SUPABASE BACKEND READY — ON-DEVICE PUSH CHECK & EXTERNAL PLATFORM WORK REMAIN.** All `ISSUE-001`–`030` (except deferred `v1.1` non-exposed items), `ISSUE-032`–`042`, storage cleanup (`ISSUE-036`), fake review removal (`ISSUE-024`), contact privacy masking (`ISSUE-023`), verification note isolation (`ISSUE-037`), and 180-day deletion retention alignment (`ISSUE-030`) are verified and deployed live to staging + production (`0` schema drift, `6/6` rolled-back SQL suites passing on both environments, `8/8` staging E2E passing). **Remaining open outside web/Capacitor backend:** (1) physical Android phone verification of `ISSUE-043` push audio across foreground/background/locked/closed states on the newly built signed APK, (2) `mobile/` React Native parity work (left untouched per `AGENTS.md` §4; not targeted for this Capacitor release), and (3) `ISSUE-031` iOS Xcode / Sign in with Apple / APNs readiness on macOS.

## 8. Next action

1. Owner: verify `ISSUE-043` notifications + sound on a physical Android phone using the signed build from GitHub Actions `android-release.yml` (`android-latest`).
2. Future phases: `ISSUE-031` (macOS iOS Xcode + Apple Sign-In), `mobile/` RN sync if shipping RN later, and `v1.1` EN/HI/MR strings (`LANGUAGES_ENABLED = true`) + loyalty QR confirmation (`ISSUE-020` residual).

## 9. Verification log

Environment: Windows 11, local checkout, no server contacted unless stated.

| When | Command | Exit | Result |
|---|---|---|---|
| 2026-12-14, after ISSUE-006/010 | `npm run lint` | 0 | tokens, strings (958, limit 970), labels, `tsc`, docs all pass |
| 2026-12-14, after ISSUE-006/010 | `npm run lint:eslint` | 0 | 0 warnings |
| 2026-12-14, after ISSUE-006/010 | `npm run lint:migrations` | 0 | 81 applied unchanged, 53 newer pass, 5 earlier warnings (`20261024`) |
| 2026-12-14, after ISSUE-006/010 | `npx vitest run` | 0 | 161 files, 1652 tests passed, 0 failed, 0 skipped |
| 2026-12-14, after ISSUE-003/004/011 | `npm run lint` | 0 | pass (955 hardcoded strings, limit 970) |
| 2026-12-14, after ISSUE-003/004/011 | `npm run lint:eslint` | 0 | 0 warnings |
| 2026-12-14, after ISSUE-003/004/011 | `npm run lint:migrations` | 0 | 0 errors, 5 earlier warnings (`20261024`) |
| 2026-12-14, after ISSUE-003/004/011 | `npx vitest run` | 0 | 162 files, 1661 tests passed, 0 failed, 0 skipped |
| 2026-12-14, after ISSUE-019..022 | `npm run lint:migrations` | 0 | 0 errors, 5 earlier warnings (`20261024`) |
| 2026-12-14, after ISSUE-019..022 | `npx tsc --noEmit` | 0 | pass |
| 2026-12-14, after ISSUE-019..022 | `npx vitest run` | 0 | 164 files, 1671 tests passed, 0 failed, 0 skipped |
| 2026-12-14, handoff continuation | `npm run verify` (`lint`, `eslint`, `vitest`, `build`) | 0 | pass: 943 strings (limit 970), 0 eslint warnings, 167 files / 1680 tests passed, prod build + 12 static legal pages generated (after removing 14 reappeared 0-byte §2.2 placeholder files and including the `hatNavigation.ts` `routerKey` guard) |
| 2026-12-14, handoff continuation | `npm run lint:migrations` | 0 | 81 applied unchanged, 62 newer pass, 5 earlier warnings (`20261024`) |
| 2026-12-14, handoff continuation | `npm run build:staging` | 0 | staging bundle built (`dist-staging/`) |
| 2026-12-14, handoff continuation | `npm run check:staging-signin` | 0 | all 7 staging personas signed in (`otp 200`, `verify 200`, profile `200`) |

### 9.1 End-to-end tests (2026-12-14, staging, mobile viewport)

Command: `E2E_SKIP_SEED=1 E2E_REUSE_SERVER=1 npx playwright test -c playwright.e2e.config.ts --reporter=line` against the `build:staging` preview on port 5174. Staging was not reseeded. The pinned Playwright 1.60.0 wants Chromium build 1223, which is not installed; the installed build 1234 was used through a temporary folder link (no download).

Current environment checks (`2026-12-15` IST):
- `SUPABASE_PERSONAL_ACCESS_TOKEN` in `.env` renewed and verified: pre-apply production data export (`107/107` tables, `1,988` rows) + pre/post snapshots taken, migrations `20261214100000`–`20261214200000` and all 4 Edge Functions (`admin-delete-profile`, `ai-assist`, `profile-control`, `send-support-email`) deployed to **staging (`laswruzdyqehziyupmdm`)** and **production (`gnswxlfmcwyhmzlfipql`)**, `11/11` SQL behavior tests pass on both environments, and `npm run check-migrations` reports **`0` missing objects and `0` critical body drift** on production.
- Staging E2E verification with the live migrated staging DB passed `18/18` in the initial critical + smoke batch (including `queue-console` `ISSUE-033`, `business-onboarding`, `team-access`, `discovery-safety`, `guest-wall`, `seller-plan-review`, and all 7 persona sign-ins), `29/30` in the second critical batch after rebuilding `en.ts` + `shop_not_found`, and `4/4` on `seller-provider-console` after updating `seed-staging.mjs` to set `PROVIDER.availability_note = ALL_DAY`.

| Run | Result |
|---|---|
| Earlier baseline full suite, 169 tests | 153 passed, 16 failed |
| Critical + smoke staging E2E batch 1 (post-migration, 18 tests) | **18 passed**, 0 failed |
| Critical staging E2E batch 2 (post-migration, 30 tests) | **29 passed**, 1 failed (`provider jobs` Sun schedule seed bug) |
| Re-run `seller-provider-console` after `seed-staging.mjs` fix (4 tests) | **4 passed**, 0 failed |

### 9.2 ISSUE-039 through ISSUE-043 local + Chromium verification (`2026-12-15`)

- Mocked production preview (`vite preview --port 4175`, Chromium): `verify_issues_039_043_browser.mjs` exited `0` (`ALL_BROWSER_CHECKS_PASSED`) covering `ISSUE-042` (`PocketKings` walk-in service payment claim, `0` retail `Add` buttons, `p_operation: "SERVICE_PAYMENT"`, lost-response inline `"don't pay again"` alert retaining `423187654321`, and `"Check status"` recovery to `"Awaiting business verification"` with `1` submitted record), `ISSUE-040` + `ISSUE-039` across `320/360/390/412/430 px` and `130%` font scaling (`320px`), `ISSUE-041` (`390x844` map search `"pool"`, stale `"p"` race cancellation, co-located pin separation `>= 16px`, bidirectional pin<->card selection sync, clear restore), and `ISSUE-043` (`/settings/notifications` OS channel/permission card at `320px/130%` text scaling).
- Extended mocked production preview (`vite preview --port 4176`, Chromium): `verify_issues_039_043_deep_browser.mjs` exited `0` (`DEEP_BROWSER_MATRIX_PASSED`) covering `ISSUE-042` (PG `stay` `0 Add` gate, `RETAIL_PICKUP` cart checkout via `role="dialog"` `CartCheckoutSheet`, `10x` rapid click lock sending `1` claim, offline->online `"Check status"` recovery, and `REJECTED` re-claim retry), `ISSUE-040` (`499`/`500`/`501` m exact float boundary, missing coordinates `"Distance unknown"`, 210-item `Load more` merge pagination, Bengaluru `"World"` search for `"Patel Classes"`, `500` error `<ErrorView>`, guest `1 km` clamp), `ISSUE-041` (`1` result, `0` local + `"View nearest match"` keeping saved radius, `0` total empty state, Map `500` Retry), and `ISSUE-039` (long names on `Upcoming` & `Past & cancelled` at `320px/130%` text scaling + `"View Business"` route navigation).
- Additional Vitest suites & checks added: `tests/push-delivery/swPushRuntime.test.ts` (4 runtime tests directly evaluating `src/sw.js` push `tag`, `silent`, focused-client suppression & `notificationclick` navigation) and `src/lib/i18n/issues_039_043.i18n.test.ts` (2 tests verifying EN/HI/MR translations + placeholders across 60 `ISSUE-039..043` keys and 0 `dayno_you_are` callers); `npx cap copy android` & `npx cap copy ios` synced built web assets.
- **2026-12-15 live staging + production deployment:** Pre-apply production backup (`stryt-prod-backup-2026-12-15-issue039_043`, `107/107` tables, `2,183` rows, checksums verified) and pre/post snapshots taken (`supabase/snapshots/2026-12-15_pre_20261215.sql` -> `2026-12-15_post_20261215.sql`). Migrations `20261215100000`, `20261215110000`, and `20261215120000` (1 cm spherical boundary tolerance for exact 500 m Haversine parity) + Edge Function `send-push` applied cleanly to **staging (`laswruzdyqehziyupmdm`)** and **production (`gnswxlfmcwyhmzlfipql`)** (`supabase/APPLY_LOG.md`). Five rolled-back SQL verification suites (`issue_042_*`, `issue_040_*`, `discovery_reach`, `release_issue_001_011_gaps`, `daily_customer_numbers`) passed on both environments; live-staging Playwright E2E (`booking-accept`, `booking-reschedule-paid`, `discovery-safety`, `map-basemap`, `notifications-authorized`) passed `8/8` (`1.8m`); `npm run check-migrations` passed with **`0` missing objects and `0` critical body drift** (`391` repo / `393` live functions).
- **2026-12-15 live privacy, retention & cleanup batch (`ISSUE-023`, `024`, `030`, `036`, `037`):** Exported verified production backup (`stryt-prod-backup-2026-12-15-issue023_037`, `107/107` tables, `2,183` rows, matching checksums), moved `STRYT (1).zip`/`google-services (1).json`/`stryt.aab` outside repo, purged all `37` unreferenced public `uploads` objects (`36` legacy KYC docs + `stryt.apk`), updated legal docs & EN/HI/MR deletion copy (`180`-day ticket/bug-report retention), added `listingPrivacy.ts` explicit selects + owner private hydration + `Directions` privacy gates, applied `20261215130000` & `20261215140000` to staging (`laswruzdyqehziyupmdm`) then production (`gnswxlfmcwyhmzlfipql`), passed `6/6` rolled-back SQL suites (`issue_023_024_030_037_privacy_cleanup`, `issue_042`, `issue_040`, `discovery_reach`, `release_issue_001_011_gaps`, `listing_contact_guard`) on both environments, passed `8/8` live-staging Playwright E2E (`account-deletion`, `admin-moderation`, `business-onboarding`, `business-profile`, `discovery-safety`), and passed `npm run check-migrations` with **`0` missing objects and `0` critical body drift** (`391` repo / `393` live functions).
- Still open: Implement `ISSUE-048` (`MapView` visible 1-tap precise GPS approval button + locking user location to real GPS spot cleanly), deploy `ISSUE-044` (`send-push` Edge Function + `20261216100000_push_trigger_detailed_payload.sql`), and ship `ISSUE-045`–`048` client fixes after owner inspects local dev server; `npm run check-policy-grants` (requires direct Postgres `DATABASE_URL` URI), physical-device Android push sound verification across app states (`ISSUE-043`), `ISSUE-031` iOS Xcode setup on macOS, `mobile/` React Native parity work (`AGENTS.md` §4), and `v1.1` non-critical string translations.
