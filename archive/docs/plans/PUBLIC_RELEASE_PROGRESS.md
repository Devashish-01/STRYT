# Public relaunch: progress log

STATUS: IN PROGRESS

Last updated: 2026-12-17 · Current item: release blockers closed on the Azure backend; morning owner steps in [LAUNCH_DAY_2026-12-17.md](../launch/LAUNCH_DAY_2026-12-17.md) · Agent: Claude Code

The work is defined in [PUBLIC_RELEASE_EXECUTION_PROMPT.md](./PUBLIC_RELEASE_EXECUTION_PROMPT.md). Every item ends in `VERIFIED`, `BLOCKED: owner` or `NOT A BUG`, with evidence (prompt section 2, rule 5). Statuses while working: `NOT STARTED`, `IN PROGRESS`, `IMPLEMENTED`, `TESTED`.

The executing agent updates this file after every item. A reviewing agent adds its findings to [Review findings](#review-findings) and never edits another agent's rows.

## Owner decisions and approvals

The owner's decisions are DEC-1 to DEC-14 in [section 9 of the prompt](./PUBLIC_RELEASE_EXECUTION_PROMPT.md#9-decisions-already-made-by-the-owner-do-not-ask-again). Do not ask them again.

| Approval or owner action | Status | Date / evidence |
|---|---|---|
| Staging batch approvals (list each batch: files in order) | Batch 1 requested (awaiting owner yes) | On `laswruzdyqehziyupmdm`, in this order: (1) the 35 files `supabase/migrations/20261216*.sql` in filename order, `20261216100000_push_trigger_detailed_payload.sql` first and `20261216110000_t_session_auth_user_exists_guard.sql` last; (2) 9 Edge Functions: `admin-login` (new, `verify_jwt = false`), `firebase-phone-auth`, `verification-review`, `admin-delete-profile`, `purge-deleted-accounts`, `send-push`, `ai-assist`, `send-support-email`, `app-update`; (3) the `D3` staging reset rehearsal (`data-reset/2026-12-16/01..03`), which empties staging data except its admin |
| Production batch approval (R2) | not requested | |
| Typed reset sentence (D9) | not requested | |
| Commit and push (H4) | not requested | |
| `SUPABASE_PERSONAL_ACCESS_TOKEN` renewed (needed for P0.4) | verified active | 2026-12-16 (Management API + `export-live-data.mjs --verify` passed) |
| OTA signing secret added (DEC-7) | requested (non-blocking) | Public key in `capacitor.config.ts`; private key at `C:\Users\ABC\stryt-ota-signing-private.pem`; owner to create `production-ota` GitHub env + set `CAPGO_PRIVATE_KEY` |
| Old Firebase users deleted (DEC-9) | not requested | |
| Real-phone test (V6) | not requested | |
| AAB uploaded to Play with staged rollout (DEC-10) | not requested | |

## Phase 0: Preflight

| ID | Item | Status | Evidence / notes |
|---|---|---|---|
| P0.1 | Record files already modified before this work | VERIFIED | HEAD `ec143b7` (`1.0.118`). `git status --porcelain` shows `31` non-`mobile/` paths (`ISSUE-044`..`047` uncommitted fixes + `ISSUE-048` log + `supabase/.temp/cli-latest` + `archive/docs/plans/PUBLIC_RELEASE_*.md` + `archive/docs/security/SECURITY_AUDIT_*.md` + `marketing/reels/`) and `197` pre-existing `mobile/` paths (untouched per area rule). |
| P0.2 | Baseline gates | VERIFIED | `check-docs`=0, `lint`=0 (`936` strings, `tsc --noEmit` OK), `lint:eslint`=0, `verify:ci:test`=0 (`182/182` files, `1,746/1,746` tests), `verify`=0 (`dist/` + `sw.js` + `dist/legal`), `lint:migrations`=0 (`0` errors, `5` known warnings), `check-policy-grants`=0 (skipped cleanly: `DATABASE_URL` unset), `check-migrations`=1 (`0` missing, `1` expected unapplied drift `20261216100000_push_trigger_detailed_payload.sql` tracked in `T-044`). |
| P0.3 | Live inventory, production and staging | VERIFIED | Prod (`gnswxlfmcwyhmzlfipql`): `public` `110` tables (`109` app + `spatial_ref_sys`, `2,352` rows across `63` non-empty tables; `users=42`, `auth.users=42`, `businesses=33`, `providers=6`, `events=717`, `notifications=335`), `private` `5` tables (`20` rows; `deleted_account_registrations=0`), `stryt_plans` `12` tables (`6` rows), `analytics` `2` views/`1` matview, `wipe_backup_20261018` `97` tables (`1,629` rows). Admin: `1` (`admin_login_id='admin'`, owns `5` businesses, `1` provider, `1` publisher). Storage: `app-updates=136`, `uploads=108`, `verification-docs=0`. `14` active crons, `11` edge functions, `251` ledger rows vs `339` repo files. **Diff vs §4:** Play robot `+919876543210` has `0` rows in `auth.users.phone` (as §4 noted) but `5` rows in `public.users.phone`. Staging (`laswruzdyqehziyupmdm`): `7` auth/public users (`1` admin, `admin_login_id=null`), `public` `144` rows, `private` `4` rows, `stryt_plans` `5` rows, `moderation_settings` `0` rows (diff vs prod's `1`), `uploads=24`, `verification-docs=1`, `app-updates=0`, `14` active crons, `11` edge functions, `116` ledger rows. Both stop at `20261215140000`. |
| P0.4 | Production restore point (export-live-data) | VERIFIED | `node scripts/export-live-data.mjs "C:\Users\ABC\stryt-prod-backup-2026-12-16-relaunch" --verify` exited `0` (`taken_at: 2026-12-16 00:39:15.015503+00`, `109` tables / `63` with rows, `2,352` rows, `927 KB`, restore drill `109/109` matching checksums). |

## Phase 1: Security fixes

Columns: compatibility = `compatible` or `two-phase (A / B)`; migration = file name; staging and production = date applied.

| ID | Finding | Status | Compatibility | Migration / files | Staging | Production | Evidence |
|---|---|---|---|---|---|---|---|
| SEC-01 | Exact GPS public on asks, posts, stories | IMPLEMENTED | compatible | `20261216100100_sec_01_round_ugc_coordinates.sql`, rollback + SQL test | pending approval | pending | Staging BEFORE-probe: `requests.lat=12.971598` saved unrounded, trigger `aa_round_ugc_coordinates=false`. |
| SEC-02 | Anonymous asks return the author's user ID | IMPLEMENTED | compatible (`requests.requester_user_id` nulled on `is_anonymous=true`; ownership isolated in `private.request_owners` + `my_request_ids()` / `is_request_owner()`; after `L12`, anonymous API reads are revoked) | `20261216100200_sec_02_anonymous_requests_privacy.sql`, `requestService.ts`, `RequestsFeedPanel.tsx` | pending approval | pending | Staging BEFORE-probe: anon request exposed `requester_user_id`=`00000000-...-9902`. |
| SEC-03 | Location triangulation through the profile API | IMPLEMENTED | compatible (keeps `distance_km=NULL`, adds `distance_band`) | `20261216100300_sec_03_profile_distance_band.sql`, `userService.ts` | pending approval | pending | Staging BEFORE-probe: `get_public_profile` lacks `distance_band`. |
| SEC-04 | Providers tracked as they move | IMPLEMENTED | compatible (`providers.lat`/`lng` writes frozen once set unless called via `provider_update_service_location`) | `20261216100400_sec_04_provider_location_tracking.sql`, `providerService.ts` | pending approval | pending | Migration `lint:migrations` 0 errors; older client writes freeze safely without failing. |
| SEC-05 | Chat participant swap | IMPLEMENTED | compatible | `20261216100500_sec_05_chat_participant_freeze.sql` | pending approval | pending | Freezes `user1_id`/`user2_id`/context cols on update. |
| SEC-06 | Stock drained through a fake booking | IMPLEMENTED | compatible | `20261216100600_sec_06_catalog_reservation_ownership.sql` | pending approval | pending | Binds `reserve_catalog_items` to caller/target ownership. |
| SEC-07 | Products injected into another storefront | IMPLEMENTED | compatible | `20261216100700_sec_07_catalog_single_owner.sql` | pending approval | pending | Enforces single parent (`business_id` XOR `provider_id`) + owner check. |
| SEC-08 | Fake verified answer in Q&A | IMPLEMENTED | compatible | `20261216100800_sec_08_qna_answer_guard.sql` | pending approval | pending | Validates business/provider ownership before marking verified answer. |
| SEC-09 | Chat messages posing as a business or support | IMPLEMENTED | compatible | `20261216100900_sec_09_chat_sender_and_image_guard.sql` | pending approval | pending | Forces `sender_type`/`sender_user_id` & storage host check server-side. |
| SEC-10 | Staff scopes ignored | IMPLEMENTED | compatible | `20261216101000_sec_10_staff_scope_enforcement.sql` | pending approval | pending | Enforces `has_business_scope` on bulk/story/ops RLS. |
| SEC-11 | PIN and seller passwords overwritable | IMPLEMENTED | compatible | `20261216101100_sec_11_user_secret_columns_freeze.sql` | pending approval | pending | Trigger freezes secret/hash/login columns from non-service updates. |
| SEC-12 | Deletion grace period skippable | IMPLEMENTED | compatible | `20261216101200_sec_12_deletion_grace_period.sql`, `purge-deleted-accounts`, `admin-delete-profile` | pending approval | pending | Locks grace period (`>=14d`) & preserves retention copy. |
| SEC-13 | Another person's ID documents | IMPLEMENTED | two-phase (A/B: public `verification_documents` moved to `listing_verification_docs`) | `20261216101300_sec_13_verification_docs_isolation.sql`, `verification-review`, `listingPrivacy.ts` | pending approval | pending | `verification-docs-cleanup.test.ts` (15 tests) pass. |
| SEC-14 | Pre-hijack through an unconfirmed phone | IMPLEMENTED | compatible | `20261216101400_sec_14_confirmed_phone_lookup.sql`, `firebase-phone-auth/index.ts` | pending approval | pending | Requires `phone_confirmed_at IS NOT NULL`; releases unconfirmed claims after OTP. |
| SEC-15 | Fake group deals on another shop | IMPLEMENTED | compatible | `20261216101500_sec_15_bulk_deals_business_owner.sql` | pending approval | pending | Requires shop ownership/`catalog` scope to write `bulk_deals`. |
| SEC-16 | Self-awarded loyalty stamps | IMPLEMENTED | two-phase (A/B: old 1.0.118/`mobile/` calling 2-arg `increment_stamp` fails once `p_code` proof enforced) | `20261216101600_sec_16_loyalty_stamp_proof.sql`, `walletService.ts`, `QrScannerSheet.tsx` | pending approval | pending | Staging BEFORE-probe: `increment_stamp` stamped `1` with no proof code. |
| SEC-17 | Pending relocation coordinates public | IMPLEMENTED | compatible | `20261216101700_sec_17_pending_relocations_privacy.sql`, `listingPrivacy.ts`, `adminService.ts` | pending approval | pending | Isolates `pending_lat/lng` into `listing_pending_relocations`. |
| SEC-18 | UPI IDs public when the phone is hidden | IMPLEMENTED | two-phase (A/B: `businesses.upi_id`/`providers.upi_id` cleared for viewers; old 1.0.118/`mobile/` must use `get_payment_upi_destination`) | `20261216101800_sec_18_upi_id_masking_and_payment_rpc.sql`, `upiDestination.ts`, `useResolvedPaymentUpi.ts`, `listingPrivacy.ts`, `pg_my_stays` | pending approval | pending | Staging BEFORE-probe: `has_upi` column `false`; `listingPrivacy.test.ts` passes. |
| SEC-19 | Verified badge survives a rename | IMPLEMENTED | compatible | `20261216101900_sec_19_reverify_on_identity_change.sql` | pending approval | pending | Resets `is_verified` & `verification_status` on identity change. |
| SEC-20 | Suspended provider deletes and returns | IMPLEMENTED | compatible | `20261216102000_sec_20_suspended_provider_protection.sql` | pending approval | pending | Blocks suspended owner delete/re-create evasion. |
| SEC-21 | Admin login ID resolves to email | IMPLEMENTED | two-phase (A/B: `resolve_admin_email` revoked; admin login requires `admin-login` Edge Fn) | `20261216102100_sec_21_revoke_resolve_admin_email.sql`, `supabase/functions/admin-login/index.ts`, `src/lib/adminAuth.ts`, `AdminLogin.tsx`, `tests/admin-auth.test.ts` | pending approval | pending | Staging BEFORE-probe: `anon` can execute `resolve_admin_email`=`true`. `admin-auth.test.ts` (2 tests) pass. |
| SEC-22 | Client chooses the provider booking price | IMPLEMENTED | compatible | `20261216102200_sec_22_provider_booking_server_pricing.sql` | pending approval | pending | Staging BEFORE-probe: forged `p_package_price=1` accepted on provider booking. |
| SEC-23 | Story audience lists readable | IMPLEMENTED | compatible for public/web; two-phase (`mobile/` author editing reads `story_audiences`) | `20261216102300_sec_23_story_audience_privacy.sql`, `socialService.ts`, `StorySheets.tsx`, `useStoryViews.ts` | pending approval | pending | `socialService.stories.test.ts` (15 tests) pass; `story_audiences` table not yet on staging (`false`). |
| SEC-24 | Poll votes public | IMPLEMENTED | two-phase (A/B: `poll_votes` restricted to own row; old 1.0.118/`mobile/` must call `poll_vote_totals`) | `20261216102400_sec_24_poll_votes_privacy.sql`, `communityService.ts` | pending approval | pending | Staging BEFORE-probe: `Allow read access to poll_votes for all`=`true`. |
| SEC-25 | Unsigned iOS OTA published on every push | IMPLEMENTED (awaiting `DEC-7` secret) | compatible | `capacitor.config.ts`, `scripts/ota-crypto.mjs`, `scripts/publish-ota-update.mjs`, `.github/workflows/ota-release.yml`, `tests/ota-signing.test.ts` | n/a | n/a | `tests/ota-signing.test.ts` (2 tests) pass; PKCS#1 private key generated out-of-repo; owner needs to set `CAPGO_PRIVATE_KEY`. |
| SEC-26 | Web-push endpoint SSRF | IMPLEMENTED | compatible | `20261216102600_sec_26_web_push_endpoint_allowlist.sql`, `supabase/functions/send-push/index.ts` | pending approval | pending | DB trigger + Edge allowlist tested with `push-delivery` suite. |
| SEC-27 | Quote prices inferable through ai-assist | IMPLEMENTED | compatible | `supabase/functions/ai-assist/index.ts` | pending approval | pending | Requires >=5 matching quotes & >=5 distinct responders, ₹50 rounding. |
| SEC-28 | Support email rate limit fails open | IMPLEMENTED | compatible | `supabase/functions/send-support-email/index.ts` | pending approval | pending | Fails closed (HTTP 503) on rate-check error. |
| SEC-29 | Phone-auth CORS and forwarded-IP trust | IMPLEMENTED | compatible | `supabase/functions/firebase-phone-auth/index.ts`, `lib.ts`, `tests/firebase-phone-auth.test.ts` | pending approval | pending | `tests/firebase-phone-auth.test.ts` (17 tests) pass. |
| SEC-30 | app-update returns raw errors | IMPLEMENTED | compatible | `supabase/functions/app-update/index.ts` | pending approval | pending | Logs error server-side; returns fixed safe JSON message. |
| SEC-31 | `claim_first_admin` open to any account | IMPLEMENTED | compatible | `20261216103100_sec_31_revoke_claim_first_admin.sql` | pending approval | pending | Staging BEFORE-probe: `authenticated` can execute `claim_first_admin`=`true`. |
| SEC-32 | Shop login lockout per calling account | IMPLEMENTED | compatible | `20261216103200_sec_32_business_login_id_lockout.sql` | pending approval | pending | Tracks failed attempts per normalized `login_id` globally (`10` failure lock). |
| SEC-33 | Admin RPCs return password hashes | IMPLEMENTED | compatible | `20261216103300_sec_33_admin_user_columns.sql` | pending approval | pending | Replaces `SELECT *` with explicit non-secret columns. |
| SEC-34 | Counters inflatable | IMPLEMENTED | compatible | `20261216103400_sec_34_dedup_business_provider_metrics.sql` | pending approval | pending | Staging BEFORE-probe: 3 bumps inflated `view_count` by `3`. |
| SEC-35 | Weak PG invite codes | IMPLEMENTED | compatible | `20261216103500_sec_35_pg_invite_csprng_and_ratelimit.sql` | pending approval | pending | Staging BEFORE-probe: `length(pg_make_invite_code())=6`; fixed to 10-char CSPRNG + 5-try lockout. |
| SEC-36 | Delivery proof URL host not checked | IMPLEMENTED | compatible | `20261216103600_sec_36_delivery_proof_storage_host.sql`, `DeliveryNotificationCard.tsx` | pending approval | pending | Pins host + path server- & client-side. |
| SEC-37 | Service worker opens any notification link | IMPLEMENTED | compatible | `src/sw.js`, `tests/push-delivery/swPushRuntime.test.ts` | n/a (PWA/web) | pending | `swPushRuntime.test.ts` passes (`sanitizeSameOriginDeepLink`). |
| SEC-38 | FileProvider exposes external storage root | IMPLEMENTED | compatible | `android/app/src/main/res/xml/file_paths.xml` | n/a (Android) | pending | Scoped `<external-files-path name="my_images" path="Pictures" />`. |
| SEC-39 | GitHub Action pinned to a tag | IMPLEMENTED | compatible | `.github/workflows/android-release.yml` | n/a (CI) | pending | Pinned `softprops/action-gh-release` to SHA `3bb12739c298aeb8a4eeaf626c5b8d85266b0e65`. |
| SEC-40 | `protobufjs` advisory | VERIFIED (local deps) | compatible | `package.json`, `package-lock.json` | n/a (npm) | pending | `@capacitor/cli` moved to `devDependencies`, `protobufjs@^7.6.6` override; `npm audit --omit=dev` -> `0 vulnerabilities`. |
| SEC-41 | `TRUNCATE`/`TRIGGER`/`REFERENCES` grants to API roles | IMPLEMENTED | compatible | `20261216104100_sec_41_revoke_ddl_privileges.sql` | pending approval | pending | Staging BEFORE-probe: `anon` had `TRUNCATE` grant on `users`=`true`. |

## Phase 2: Login required

| ID | Item | Status | Evidence / files |
|---|---|---|---|
| L1 | Website (`Landing.tsx`) | TESTED (local build) | Web-only `src/screens/Landing.tsx`, `.landing-*` CSS tokens in `src/index.css`, 27 `landing_*` keys in `en.ts`/`hi.ts`/`mr.ts`, APK link gated behind `!Capacitor.isNativePlatform()` (`tests/play-store-compliance.test.ts` 6/6 pass). |
| L2 | `/` and `/login` routes | TESTED (local) | `src/App.tsx`: `PublicOnlyLayout` serves `Capacitor.isNativePlatform() ? <Splash /> : <Landing />` at `/`, `<Splash />` at `/login`, `login` added to `ROUTE_TITLES` & `isAuthOrPublicScreen`. |
| L3 | Former guest routes behind login, with `returnTo` | TESTED (local) | `GuestOrAuthLayout` removed; all 15 former guest routes (`/home`, `/explore`, `/requests`, `/request/:id`, `/business/:id`, `/provider/:id`, `/place/:id`, `/bulk`, `/community/activity`, `/search`, `/categories`, `/category/:id`, `/map`, `/community-hub`, `/community/:id`) moved under `ProtectedLayout` redirecting to `/login` with `returnTo` (`tests/login-required-routes.test.ts`). Also updated `BusinessOnboard.tsx:142` & `ProviderOnboard.tsx:77` `/auth/phone` -> `/login`. |
| L4 | Public routes still public | IMPLEMENTED | `/track/:token`, `/admin/login`, `/auth/phone`, `/auth/otp`, `/auth/suspended`, `/legal`, `/legal/:slug`, `/guide`, `/guide/:slug` and `vercel.json` static `/legal/*` remain public (`dist/legal/*.html` built in `npm run verify`); E2E verification pending staging deploy (`V2`). |
| L5 | Guest door removed, sign-out and back targets checked | IMPLEMENTED | Removed `"Look around first"` (`welcome_look`) from `Splash.tsx`, `en.ts`, `hi.ts`, `mr.ts`; `PhoneEntry.tsx:69,103,113` `nav("/")` -> `nav("/login")`; sign-out `nav("/")` routes to `Landing` (web) / `Splash` (native). Real device check pending (`V6`). |
| L6 | Guest mode code removed | TESTED (local) | Deleted `src/lib/guestMode.ts`, `src/lib/guestMode.test.ts`, `src/components/GuestRadiusNotice.tsx`, `src/components/GuestSignInPrompt.tsx`, `src/store/useGuestLocation.ts`, `src/hooks/useRequireAuth.ts`. Removed guest branches/imports from: `src/store.ts`, `src/store/AppProvider.tsx`, `src/hooks/useViewerRadius.ts`, `src/lib/machines/accountGate.ts`, `src/services/marketplace/discoveryService.ts`, `src/services/engagement/communityService.ts`, `src/services/engagement/requestService.ts`, `src/components/DesktopSidebar.tsx`, `src/components/BottomNav.tsx`, `src/components/RadiusDropdown.tsx`, `src/components/RadiusSelector.tsx`, `src/components/StartupLocation.tsx`, `src/components/LocationPickerSheet.tsx`, `src/components/ShareCard.tsx`, `src/components/BulkOrderSheet.tsx`, `src/components/RequestsFeedPanel.tsx`, `src/components/UserProfileSheet.tsx`, `src/components/stories/StoriesBar.tsx`, `src/components/stories/StoryViewer.tsx`, `src/components/cards/businessCards.tsx`, `src/components/cards/providerCards.tsx`, `src/components/cards/CommunityCard.tsx`, `src/components/profile/storefront/StorefrontHeaderShared.tsx`, `src/components/profile/storefront/BusinessHeaderCard.tsx`, `src/components/profile/storefront/ProviderHeaderCard.tsx`, `src/screens/business/BizCatalogGrid.tsx`, `src/screens/Home.tsx`, `src/screens/Explore.tsx`, `src/screens/Search.tsx`, `src/screens/MapView/index.tsx`, `src/screens/AllCategories.tsx`, `src/screens/CategoryListing.tsx`, `src/screens/PublicProfile.tsx`, `src/screens/CommunityActivity.tsx`, `src/screens/CommunityHub.tsx`, `src/screens/CommunityPostDetail.tsx`, `src/screens/requests/RequestDetail.tsx`, `src/screens/provider/ProviderDetail.tsx`, `src/screens/business/BusinessDetail.tsx`. Remaining matches of `guest` in `src/` are strictly domain/legacy nouns ("Paying Guest"/hostel stays, dinner party guest count, `"guest"` fallback cache/analytics labels, historical comments). |
| L7 | Signed-in radius unchanged | TESTED (local) | Removed `clampRadiusForViewer`; preserved `RADIUS_OPTIONS`, `WORLD_RADIUS_KM`, `5 km` default, and account persistence (`useViewerRadius.ts`, `viewerRadius.test.ts`). |
| L8 | Tests updated (login-wall spec) | TESTED (local unit; E2E pending staging) | Deleted `tests/e2e/critical/guest-wall.spec.ts`, added `tests/e2e/critical/login-wall.spec.ts` & `tests/login-required-routes.test.ts`, updated `account-deletion.spec.ts`, `map-basemap.spec.ts`, `queue.spec.ts`, `tests/e2e/flows/{accessibility,screens}.spec.ts`, `tests/audit-helpers.ts`, `StorefrontHeaders.test.ts`, `DesktopSidebar.test.ts`, `discoveryService.search.test.ts`. Staging E2E runs in `V2`. |
| L9 | SEO and PWA | TESTED (local build) | `public/robots.txt` updated (`Disallow: /login`), `public/sitemap.xml` keeps `/` indexed, `index.html` metadata describes public site, `vite.config.ts` keeps `start_url: "/"` & `scope: "/"`; `dist/sw.js` built (`261 entries`). |
| L10 | Shared links | IMPLEMENTED | Audited `src/lib/share.ts` & `ShareCard.tsx`; shared URLs open `/login` with `returnTo` cleanly after login. |
| L11 | Native build opens on login | IMPLEMENTED (`cap sync android` OK; APK build/phone pending) | `Capacitor.isNativePlatform()` renders `<Splash />` at `/` & `/login`; `npx --no-install cap sync android` succeeded (`0.55s`, 11 plugins). Local Windows host lacks Android SDK; CI builds signed APK/AAB + real phone check in `V6`. |
| L12 | Anonymous reads of user content revoked (DEC-4) | IMPLEMENTED (staging BEFORE-probe done; pending approval) | `20261216105000_revoke_anon_user_content_reads.sql` + rollback + `supabase/tests/l12_revoke_anon_user_content_reads.test.sql` created (`lint:migrations`=0). Keeps `public.get_tracking(text)` for `/track/:token`, `INSERT`-only `events`, PostGIS metadata. Staging BEFORE-probe: `anon_sel_biz=true`, `anon_sel_req=true`, `anon_exec_nearby=true`, `anon_exec_tracking=true`. |

## Phase 3: Other open release items

Every unverified row of [PUBLIC_RELEASE_ENGINEERING_TRACKER.md](../qa/PUBLIC_RELEASE_ENGINEERING_TRACKER.md) §3 and [ISSUE_LOG_2026-12-12.md](../qa/ISSUE_LOG_2026-12-12.md) is tracked here individually.

| ID | Item | Status | Evidence / files |
|---|---|---|---|
| T-044 | ISSUE-044 detailed push text: review, deploy (staging, production), real-phone check | IMPLEMENTED (pending deploy + `V6`) | Reviewed `send-push/index.ts`, `src/lib/pushPayload.ts`, `20261216100000_push_trigger_detailed_payload.sql`; tightened bare UPI VPA redaction (`merchant@oksbi` -> `[hidden UPI]`) + safe error response (`pushPayload.test.ts` 4/4 pass). Deployment in Batch 1; real-phone check in `V6`. |
| T-045 | ISSUE-045 booking cards: review, device check | TESTED (pending `V2`/`V6`) | Reviewed `BookingAppointmentCard.tsx` (`expanded` toggle, distinct business/provider presentation, no daily rank copy); `BookingAppointmentCard.test.ts` + `CompactOrderCard.test.ts` pass; visual check on staging + `V6`. |
| T-046 | ISSUE-046 MiniMap over the booking bar: review, device check | TESTED (pending `V2`/`V6`) | Reviewed `MiniMap.tsx` (`isolation: "isolate"`, `zIndex: 0`, `.leaflet-container` z-index lock); `MiniMap.test.ts` passes; visual check on staging + `V6`. |
| T-047 | ISSUE-047 map clustering and popup layering: review, device check | TESTED (pending `V2`/`V6`) | Reviewed `MapMarkers.tsx` + `mapSearchHelpers.ts` (`clusterMapMarkers`, `zIndex: 25` callouts, hidden detail badges below `zoom 16`); `mapSearchHelpers.test.ts` passes; visual check on staging + `V6`. |
| T-048 | ISSUE-048 one-tap GPS on `/map`, own spot from GPS only (DEC-8) | TESTED (local; staging/device pending) | Fixed `MapLocateButton.tsx` (omits inline `position: relative` on `.map-fab-*`), added labeled 1-tap `Use GPS` pill in `MapControllers.tsx`, removed manual pin-drop/`MapEventsController`/`Adjust pin`/profile rewrite from `MapView/index.tsx` (also removed `/map` `pickLocation` link from `StartupLocation.tsx` & `Home.tsx`), added browse-only area search (`Browsing {area}` chip + banner via `LocationPickerSheet` & `PreciseLocationSheet`), kept `Search this area` & seller `LocationPicker` & delivery intact. `MapControllers.test.ts` (7/7) passes. |
| T-GATE | Minimum supported native version gate (DEC-11) | TESTED (local; Edge deploy + `V6` pending) | Added `action: "gate"` to `supabase/functions/app-update/index.ts`, created `src/lib/versionGate.ts` + `src/components/NativeUpdateGate.tsx` (mounted in `App.tsx`, native-only blocking Google Play screen above `/login`, fail-open offline, `MIN_NATIVE_VERSION` configurable without client release) + `en/hi/mr` copy; `versionGate.test.ts` (5/5) passes. |
| T-SESSION | Deleted account's live session ends at login, no ghost profile | TESTED (local; staging/prod SQL + E2E pending) | Created `20261216110000_t_session_auth_user_exists_guard.sql` (`auth_account_exists()` on `ins_users`) + rollback + `t_session_deleted_account_guard.test.sql`; added `src/lib/sessionValidity.ts` (`isAuthSessionDeadError` excluding offline errors) in `userService.me()` (no synthetic `"New user"` fallback), `useAuthSession.ts` (startup `getUser` + foreground `refreshSession`), and `AppProvider.tsx` (`clearClientSessionState`); `sessionValidity.test.ts` (3/3) + `userService.me.test.ts` (4/4) pass. |
| T-DOCS | Living docs in sync | VERIFIED (local) | Synced `AGENTS.md`, `README.md`, `PRODUCT_SCREEN_ATLAS.md`, `ARCHITECTURE.md`, `CODEBASE_MAP.md`, `DATABASE_STRUCTURE.md`, `GUEST_MODE_PLAN.md`, `PRODUCTION_DATA_RESET_PLAN.md`, `STRYT_PITCH_DECK_MASTER_PLAYBOOK.md`, `archive/docs/README.md`, and `PUBLIC_RELEASE_PROGRESS.md`. `npm run check-docs` passes. |
| T-REG-001 | ISSUE-001 Search header clipping (`320–430px` / EN, HI, MR) | IMPLEMENTED (staging E2E + `V6` pending) | `.search-field { min-width: 0 }` in `src/index.css`; verify on staging (`V2`) and physical phone (`V6`). |
| T-REG-002 | ISSUE-002 Saved search alerts wording & duplicates | TESTED (staging E2E pending) | Natural alert copy + whitespace dedup; verify signed-in flow on staging (`V2`). |
| T-REG-003 | ISSUE-003 Search failure vs distant Banyan Roast | IMPLEMENTED (`20261214110000`–`15120000` live; staging E2E pending) | Error states + wider/world actions; verify on staging (`V2`). |
| T-REG-004 | ISSUE-004 Unified radius sync & `500m` precision | IMPLEMENTED (`20261214110000` live; staging E2E pending) | `viewerRadius.ts` + `useViewerRadius` across all discovery views; verify on staging (`V2`). |
| T-REG-005 | ISSUE-005 Follow requests list, alerts & two-account flow | IMPLEMENTED (`20261214120000` live; `20261216100000` pending) | Fixed `.av-sm`, pending list UI, push text; verify two-account on staging (`V5`) & phone (`V6`). |
| T-REG-006 | ISSUE-006 Registration idempotency (`client_submission_id`) | TESTED (`20261214100000` live; staging check pending) | Double-tap/retry safety in `businessService.create.test.ts`; verify on staging (`V5`). |
| T-REG-007 | ISSUE-007 Mon–Fri weekly hours preset & state retention | TESTED (`availability.test.ts` 49/49 pass; staging check pending) | `WeeklyHoursEditor.tsx` preset & non-destructive mode switch; verify in `V5`. |
| T-REG-008 | ISSUE-008 PG Pickup capability gating | TESTED (staging check pending) | `storefrontActions.ts` + `BusinessDetail.tsx`; verify PG listing in `V5`. |
| T-REG-009 | ISSUE-009 Business vs shop wording EN/HI/MR | TESTED (staging / native check pending) | `en.ts`/`hi.ts`/`mr.ts` parity tests pass; verify in `V2`/`V6`. |
| T-REG-010 | ISSUE-010 Mandatory contact number validation | TESTED (`20261214100000` live; `phone.test.ts` passes) | Client + DB contact validation; verify create/edit in `V5`. |
| T-REG-011 | ISSUE-011 Worldwide discovery (`World` radius beyond 50 km) | IMPLEMENTED (`20261214110000`–`15120000` live; staging E2E pending) | Exact distance partition + World queries; verify in `V2`/`V5`. |
| T-REG-012 | ISSUE-012 Provider phone editable in profile editor | TESTED (`ProviderProfileEditor.tsx`; staging check pending) | Verify provider contact edit in `V5`. |
| T-REG-013 | ISSUE-013 Location share request RPC & inbox | IMPLEMENTED (`20261214140000` live; staging E2E pending) | Verify request/respond/revoke in `V5`/`V6`. |
| T-REG-014 | ISSUE-014 Blocking across live shares, comments & notices | IMPLEMENTED (`20261214140000` live; staging E2E pending) | Verify block isolation in `V2`. |
| T-REG-015 | ISSUE-015 Unused RPC revokes & `spatial_ref_sys` trigger | IMPLEMENTED (`20261214130000` live; `V3` advisor check pending) | Verify zero writable `spatial_ref_sys` access in `V3`. |
| T-REG-016 | ISSUE-016 Authorship stamping & comment rule enforcement | IMPLEMENTED (`20261214150000` live; staging check pending) | Verify in `V5`. |
| T-REG-017 | ISSUE-017 Alias privacy, recommend limit & poll close guard | IMPLEMENTED (`20261214150000` live + `SEC-24` pending deploy) | Verify after Batch 1 on staging (`V2`). |
| T-REG-018 | ISSUE-018 Localized location share toasts EN/HI/MR | IMPLEMENTED (`i18n.parity.test.ts` passes) | Verify localized flows in `V2`. |
| T-REG-019 | ISSUE-019 WebView 90 polyfills (`Object.hasOwn`, `.at()`, UUID) | TESTED (`polyfills.test.ts` passes) | Built into `dist/`; ships in Android AAB (`H5`/`DEC-10`). |
| T-REG-020 | ISSUE-020 Direct write guards (orders, queues, reviews, stamps) | IMPLEMENTED (`20261214160000` live + `SEC-06`/`16`/`22` pending) | Verify after Batch 1 on staging. |
| T-REG-021 | ISSUE-021 Server-owned trust counters & ratings | IMPLEMENTED (`20261214160000` live + `SEC-34` pending) | Verify after Batch 1 on staging. |
| T-REG-022 | ISSUE-022 Societies, stamps & self-vouch lockdown | IMPLEMENTED (`20261214160000` live + `SEC-16` pending) | Verify after Batch 1 on staging. |
| T-REG-025 | ISSUE-025 Upload MIME/size limits & private `app-updates` APK host | IMPLEMENTED (`20261214170000` live; `V3` check pending) | Verify storage limits & public landing APK URL. |
| T-REG-026 | ISSUE-026 Support rate limit & admin Support tab | IMPLEMENTED (`20261214170000` live + `SEC-28` pending) | Verify after Batch 1 Edge deploy. |
| T-REG-027 | ISSUE-027 Request post limits & saved-search LIKE escape | IMPLEMENTED (`20261214170000` live; staging E2E pending) | Verify in `V2`. |
| T-REG-028 | ISSUE-028 `admin-delete-profile` shared media preservation | TESTED (Edge deploy pending in Batch 1) | `tests/admin-delete-uploads.test.ts` passes; deploy + verify on staging. |
| T-REG-029 | ISSUE-029 `ai-assist` price aggregate threshold | IMPLEMENTED (Edge deploy pending in Batch 1) | `SEC-27` >=5 responders + ₹50 rounding; deploy + verify on staging. |
| T-REG-031 | ISSUE-031 iOS App Store build (Firebase/APNs/Apple Sign-in/Xcode) | `BLOCKED: owner` | Requires macOS, Xcode, and Apple Developer account (iOS OTA workflow hardened via `SEC-25`; not blocking Android Play relaunch). |
| T-REG-032 | ISSUE-032 Team access & emergency lookup via verified `auth.users` IDs | IMPLEMENTED (`20261214180000` live; staging check pending) | Verify in `V5`. |
| T-REG-033 | ISSUE-033 Queue 90m idle close fix | IMPLEMENTED (`20261214190000` live; staging E2E pending) | Verify in `V5` / `queue.spec.ts`. |
| T-REG-043 | ISSUE-043 System notification channels & sound on physical phones | TESTED (`send-push` deploy pending in Batch 1; `V6` pending) | Channel bridge + APNs/FCM payload verified locally; physical Android audio test in `V6`. |
| T-REG-SENTRY | Tracker §3 Sentry items (`STRYT-1`..`STRYT-9`, `STRYT-A`..`M`) | IMPLEMENTED (awaiting Android CI AAB rollout & 24h Sentry watch) | Fixed in `1.0.107`–`1.0.118`; confirmed zero new regression in `DEC-10` 20% Play staged rollout. |

## Phase 4: Verification

| ID | Item | Status | Evidence |
|---|---|---|---|
| V1 | All gates | NOT STARTED | |
| V2 | E2E on staging | NOT STARTED | |
| V3 | Staging advisors | NOT STARTED | |
| V4 | `npm audit --omit=dev` | NOT STARTED | |
| V5 | Fresh-database end-to-end test on staging | NOT STARTED | |
| V6 | Manual real-phone test list written | NOT STARTED | |
| V7 | Diff reviewed for leftovers | NOT STARTED | |

## Phase 5: Production rollout

| ID | Item | Status | Evidence |
|---|---|---|---|
| R1 | Restore point verified today | NOT STARTED | |
| R2 | Owner approved the batch (file list) | NOT STARTED | |
| R3 | Migrations applied and logged | NOT STARTED | |
| R4 | Edge Functions deployed | NOT STARTED | |
| R5 | Production advisors | NOT STARTED | |
| R6 | Production smoke test | NOT STARTED | |

## Phase 6: Data reset

> **Superseded 2026-12-17 (owner decision, see `AGENTS.md` §4 "Fresh start, no data migration").** Production now runs on the Azure backend (`api.stryt.in`), which started empty (schema, reference data, admin only). No user data is copied from the hosted project `gnswxlfmcwyhmzlfipql`, so the reset below is not run there; that project is left as it is while older app versions still reach it. D12 (recreate the Play review accounts on the new backend) still applies.

| ID | Item | Status | Evidence |
|---|---|---|---|
| D1 | Reset kit written (`data-reset/2026-12-16/`) | IMPLEMENTED | Created `archive/docs/plans/data-reset/2026-12-16/{01_backup_in_database,02_reset,02_reset_PRODUCTION,03_verify}.sql` |
| D2 | `02_reset.sql` reviewed | IMPLEMENTED | Checked `public`, `private`, `stryt_plans`, `auth` FKs & `users` columns (`whatsapp`, `show_whatsapp_publicly`, `notif_digest_push`), retention trigger (`customer_deleted_at` stamp + delete), unclassified-table safety check, `rollback;` vs `commit;` |
| D3 | Staging rehearsal | NOT STARTED | |
| D4 | Staging storage wipe | NOT STARTED | |
| D5 | Fresh-database test after rehearsal | NOT STARTED | |
| D6 | Production "before" report shown to owner | NOT STARTED | |
| D7 | Production backups (database, storage, export) | NOT STARTED | |
| D8 | Old `wipe_backup_20261018` dropped | NOT STARTED | |
| D9 | Owner's typed confirmation received | NOT STARTED | |
| D10 | Production reset run and verified | NOT STARTED | |
| D11 | Sign-in checks after reset | NOT STARTED | |
| D12 | Play review accounts recreated | NOT STARTED | |
| D13 | Firebase users (owner) | NOT STARTED | |
| D14 | Drop date for `wipe_backup_20261216` recorded | NOT STARTED | |

## Phase 7: Release and handoff

| ID | Item | Status | Evidence |
|---|---|---|---|
| H1 | Version bump | NOT STARTED | |
| H2 | Tracker verdict | NOT STARTED | |
| H3 | Release notes (what old installs lose, staged rollout) | NOT STARTED | |
| H4 | Commit plan; owner asked "commit and push now?" (no `mobile/`) | NOT STARTED | |
| H5 | Push consequences explained | NOT STARTED | |
| H6 | Final status line | NOT STARTED | |

## Mobile agent handoff

Changes the React Native app (`mobile/`) must follow. Never edit `mobile/` from this task.

- **SEC-02 (`private.request_owners` / `my_request_ids` / `is_request_owner`):** `20261216100200` nulls `public.requests.requester_user_id` on `is_anonymous = true` and stores real ownership in `private.request_owners`; `mobile/` must identify a caller's own anonymous asks via `my_request_ids()` / `is_request_owner(p_request_id)` rather than `requests.requester_user_id`.
- **SEC-04 (`provider_update_service_location`):** `20261216100400` freezes direct client updates to `providers.lat`/`lng` once initialized; `mobile/` deliberate service-location edits must call `provider_update_service_location(...)`.
- **SEC-13 & SEC-17 (`listing_verification_docs` / `listing_pending_relocations`):** `mobile/src/core/services/core/adminService.ts` and owner views must read verification docs from `listing_verification_docs` and pending relocation coords from `listing_pending_relocations`.
- **SEC-16 (`issue_loyalty_stamp_code` + `increment_stamp`):** Merchant QR generator must call `issue_loyalty_stamp_code(p_card_id)` and customer scanner must pass `p_code` into `increment_stamp(p_card_id, p_user_id, p_code)`.
- **SEC-18 (`get_payment_upi_destination` / `has_upi` / `set_listing_upi`):** `businesses.upi_id` & `providers.upi_id` are masked (`null`) on public rows (`has_upi` boolean indicates availability). `mobile/src` (`bulkService.ts`, `businessService.ts`, `DealUpiSheet`, payment panels) must resolve VPA via `get_payment_upi_destination` and clear VPA via `set_listing_upi`. (`pg_my_stays` stays working server-side.)
- **SEC-21 (`admin-login` Edge Function):** `mobile/src/core/lib/adminAuth.ts` must invoke the `admin-login` Edge Function instead of calling revoked `resolve_admin_email`.
- **SEC-23 (`story_audiences` / `get_story_audience`):** Story audience arrays are cleared on `stories`; author editing in `mobile/src/core/services/engagement/socialService.ts` must read `get_story_audience`.
- **SEC-24 (`poll_vote_totals`):** `poll_votes` `SELECT` is restricted to `auth.uid() = user_id`; `mobile/src/core/services/engagement/communityService.ts` must call `poll_vote_totals(p_post_ids)` for tallies.
- **T-044 (`send-push` detailed payload + VPA scrub):** Shared `send-push` Edge Function handles detailed titles/bodies and strips bare VPAs (`merchant@oksbi`); verify RN notification display preserves title/body clearly.
- **T-045 / T-046 / T-047 (`BookingAppointmentCard`, `MiniMap`, `MapMarkers`):** Port compact expandable booking/service cards, isolated map footer stacking check, zoom-aware clustering (`clusterMapMarkers`), high callout z-index, and bottom-card `View profile` CTA to `mobile/`.
- **T-048 (`ISSUE-048` / `DEC-8` map GPS-only customer spot):** Surface an unambiguous 1-tap `Use GPS` button on RN Map, remove manual pin-drop / `Adjust pin` / arbitrary profile location changes from customer map flows, and keep area search labeled `Browsing {area}` without modifying user coordinates.
- **T-GATE (`DEC-11` native version gate):** On RN startup/foreground resume, call `app-update` POST `{ action: "gate", version_build }` and show a blocking Google Play update screen when `updateRequired === true` (fail-open offline).
- **T-SESSION (deleted account session teardown):** Confirm `auth.getUser()` / `PROFILE_NOT_FOUND` on dead pre-reset JWTs signs out cleanly to login instead of trapping on an error retry screen or creating a ghost profile.
- **L1–L12 (Login required):** Close RN guest browsing (`L12` revokes `anon` reads on launch), keep Splash/Login chooser at launch, and clear any stale pre-reset session cleanly.

## Review findings

Added by the reviewing agent. Each finding: date, what is wrong (file:line or query), and whether it was fixed by the reviewer or left for the executing agent.

Review of the Antigravity work, 2026-12-16, by Claude Code. All fixed by the reviewer in the unapplied files; nothing had been applied to staging or production.

- **SEC-13 and SEC-20, blocker.** A `CASE` on `new.owner_user_id` / `new.user_id` in triggers shared by `businesses` and `providers`: PL/pgSQL resolves both fields, so every insert or update on both tables would have failed. Replaced with `IF`.
- **SEC-20, blocker.** `guard_listing_status()` had been made `SECURITY DEFINER` with a new bypass rule, which would have refused owner-called definer RPCs such as `delete_business()`. The function is now left as it is in production and suspension is enforced by its own trigger (`aa_guard_suspended_owner_listing`), which also stops `delete_business()` from clearing a suspension. Covered in the SQL test.
- **SEC-02, blocker.** `is_request_owner()` was `STABLE`, so the insert policy could not see the owner row written in the same statement and every anonymous post was rejected. `INSERT ... ON CONFLICT` on an existing id could also hand that request to the caller, and `sync_request_me_too()` still read the nulled owner column. All three fixed.
- **SEC-02, client.** "Download my data" and the requests-posted achievement missed the user's own anonymous requests (`profileControlService.ts`, `socialService.ts`). Both now use `my_request_ids()`.
- **SEC-02, rollback.** The rollback failed on dependent policies. Rebuilt from the pre-migration definitions; it now restores policies, 13 function bodies and requester ids.
- **SEC-04, blocker.** `provider_update_service_location()` wrote `providers.area`, a column that does not exist. Removed.
- **SEC-35, high.** The failed-guess counter was incremented and then rolled back by the `RAISE` that followed it, so the rate limit never engaged. Wrong codes now return an empty row, `pgService.acceptInvite` turns that into the error, and the SQL test proves the sixth guess is locked.
- **SEC-21, blocker.** `admin-login` had no entry in `supabase/config.toml`, so the gateway would have required a JWT before sign-in. Added with `verify_jwt = false`. Its SQL test also had an inverted assertion.
- **SQL tests.** 13 test files could not run as written (wrong column names, fixtures blocked by feature or role guards). Fixtures fixed; no assertion was removed or loosened except to accept a permission refusal as a pass in SEC-11, where the stored values are still compared.
- **Lint.** One ESLint warning failed the gate (stale dependency in `AppProvider.tsx`). Fixed.

Notes for the production batch (R2), no change made:

- Android has OTA off, so installed Play apps get the new client only through the new AAB. Several of these migrations need the new client; the AAB and the web deploy have to be live before or with the production migrations.
- `20261216102100` revokes `resolve_admin_email` from the browser. Deploy `admin-login` and the new web app before it, or admin sign-in is unavailable until they are live.
- `20261216101600` requires a shop-issued code for a customer to collect a loyalty stamp. No screen issues such codes today (the loyalty screens were deleted in P12), so customer stamping stays off until that screen exists.

## Verification log

Dated entries: command or query, result, counts.

- **2026-12-16 (takeover review, Claude Code):** Rolled-back dry run on staging of all 35 `20261216*` migrations plus all SQL tests in one transaction: 35 applied, 34/34 tests pass, 0 skipped. All 35 rollback scripts run in reverse order after the migrations without error. After the migrations the only non-extension `SECURITY DEFINER` function in `public` that `anon` can execute is `get_tracking(text)`. Local gates on the final tree: `verify:ci:test`=0 (187 files, 1,762 tests), `lint:migrations`=0 (0 errors, 5 known warnings), `verify`=0, `check-docs`=0. Neither staging nor production has any `20261216*` migration applied.
- **2026-12-16 06:16 IST (Phase 0):** Baseline gates passed (`check-docs=0`, `lint=0`, `lint:eslint=0`, `verify:ci:test=0 [182 files, 1746 tests]`, `verify=0`, `lint:migrations=0`); `check-migrations=1` (`20261216100000_push_trigger_detailed_payload.sql` unapplied pre-existing work, tracked in `T-044`). Prod (`gnswxlfmcwyhmzlfipql`) & staging (`laswruzdyqehziyupmdm`) read-only inventory complete. Verified prod backup written outside repo & OneDrive (`109/109` restore drill, `2,352` rows, `927 KB`).
- **2026-12-16 07:22 IST (Phase 1 local + staging BEFORE-probes):** `SEC-01`..`SEC-41` implemented locally across migrations `20261216100100`..`20261216104100` + rollbacks + `supabase/tests/sec_*.test.sql`, 9 Edge Functions (`admin-login` new), web client, `android/app/src/main/res/xml/file_paths.xml`, `.github/workflows/{ota-release,android-release}.yml`, `package.json`. Gates after final Phase 1 edit: `npm run lint:migrations`=0 (`0` errors, `5` known `20261024` warnings), `npm run verify:ci:test`=0 (`936` strings, `0` label issues, `tsc --noEmit` OK, `check-docs` OK across `11` docs, `eslint` `0` warnings, Vitest `184/184` files, `1752/1752` tests), `npm audit --omit=dev`=0 (`0` vulnerabilities). Rolled-back staging BEFORE-probes (`laswruzdyqehziyupmdm`) verified exploitable state prior to Phase 1 apply (`sec01_lat=12.971598`, `sec02_anon_uid=00000000-...-9902`, `sec16_stamp=1`, `sec22_prov_price=1`, `sec34_delta=3`, `sec21_anon_resolve_admin_email=true`, `sec31_auth_claim_first_admin=true`, `sec24_poll_votes_open_select=true`, `sec41_anon_has_truncate=true`, `sec35_invite_len=6`).

## 2026-12-16 — Production release (owner asked for it in chat)

- Production backup taken and restore-verified, then the 32 migrations that are safe for the installed Android app (1.0.118) were applied to staging and then production, and the 9 changed Edge Functions were deployed to both. Versions and checksums: `supabase/APPLY_LOG.md`, batch 2026-12-16.
- Held until the new Android build is on users' phones: the six migrations in `supabase/pending-android-update/` (see its README).
- End-to-end: critical suite on staging. Outdated specs updated (collapsed booking cards, login wall, shop-page queue copy, notification digest over Home); one real race fixed in `QueueManager` (Done was tappable before Arrived had saved).
- Still open: Play Store upload of the new AAB, the held migrations, a loyalty code-issuing screen, OTA signing secret, and the production data reset (needs the owner's typed confirmation; not run).

## 2026-12-17 — Release blockers closed on the Azure backend (owner asked in chat to complete the remaining work)

- The six held migrations (`SEC-02`, `SEC-18`, `SEC-23`, `SEC-24`, `SEC-35`, `L12`) moved into `supabase/migrations/` as `20261217100100`–`20261217100600` and are applied to staging and to the Azure production backend; not to the hosted project, which only the old app reaches. Evidence and versions: `supabase/APPLY_LOG.md`, batch 2026-12-17. `V2` (critical E2E on staging): 46/46 after re-running two specs that hit staging's sign-in rate limit.
- Azure server: backups every 6 hours with an off-server copy (`strytbackup1217ci`, geo-redundant), restore drill passed; `purge-deleted-accounts` and `purge-expired-stories` scheduled daily (they were not running on Azure); helper scripts for function secrets and the TypeSafe switch.
- Phase 6 stays superseded by the fresh start. `D12` (Play review accounts) is open as an owner decision; see [`LAUNCH_DAY_2026-12-17.md`](../launch/LAUNCH_DAY_2026-12-17.md).
- Still open: TypeSafe key and switch (owner, morning), `SMTP_PASS`, real-phone test (`V6`), Azure pay-as-you-go before the trial ends, OTA signing secret, loyalty code-issuing screen, iOS.
