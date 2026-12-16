# Public relaunch: execution prompt for an AI agent

> **Status:** `READY TO RUN`, revised 2026-12-16 with the owner's decisions and issues ISSUE-044 to ISSUE-048. Nothing in it has been done yet. Progress is tracked only in [PUBLIC_RELEASE_PROGRESS.md](./PUBLIC_RELEASE_PROGRESS.md).
> **Goal (owner, 2026-12-16):** make STRYT ready for public release. Fix every known issue, close signed-out browsing (website first, app behind login), and start production fresh: delete every account and all user data, from notifications to photos, keeping only the admin account (the "zetax" admin). The app is already public on Google Play, so nothing may break without a plan for the people who have it installed.
> **The owner has already decided every open product question** ([section 9](#9-decisions-already-made-by-the-owner-do-not-ask-again)). Do not ask them again. You stop only for the approvals in [section 10](#10-the-only-times-you-stop-for-the-owner).

## How to use this (owner)

Open a new agent session in the repository root and send this one line:

> Read `archive/docs/plans/PUBLIC_RELEASE_EXECUTION_PROMPT.md` and do all of it, in order, following every rule in it, until the app is ready for public release. Keep `archive/docs/plans/PUBLIC_RELEASE_PROGRESS.md` up to date as you go.

---

## 1. Your role and your boundaries

You are the web/backend engineer for STRYT. Your area is everything in this repository **except `mobile/`**: the web app (`src/`), the Capacitor apps (`android/`, `ios/`), `supabase/`, `scripts/`, `.github/`, `public/` and `archive/docs/`. `mobile/` (the React Native app) belongs to another agent: **never edit, stage, format or delete anything under `mobile/`**. When a change of yours affects it, write a note in the "Mobile agent handoff" section of the progress file instead.

Read [AGENTS.md](../../../AGENTS.md) before anything else. Its section 4 (owner directives) binds you.

## 2. Rules (breaking any of them is a failed task)

**No guessing**
1. Every claim you make about the code or the database cites its evidence: a `file:line` you opened in this session, or the output of a query or command you ran in this session. If you have not seen it, you do not know it. Say "not verified" instead.
2. Before you use a table, column, RPC, policy, route, i18n key, CSS token or npm script, confirm it exists: [database.types.ts](../../../src/types/database.types.ts), the latest snapshot in [supabase/snapshots/](../../../supabase/snapshots/), the live catalog (`execute_sql`, read-only), or the file itself. Never invent one.
3. A migration file existing does not mean it is applied. Check with `list_migrations`, or with `pg_get_functiondef` / `pg_policies` on the target project.
4. Re-run the inventory in [section 4](#4-facts-established-on-2026-12-16-re-verify-before-relying-on-them) before relying on any number in this file. If a fact has changed, record the new value in the progress file and adjust.

**No skipping**
5. Every item in [PUBLIC_RELEASE_PROGRESS.md](./PUBLIC_RELEASE_PROGRESS.md) ends in exactly one of: `VERIFIED` (with evidence), `BLOCKED: owner` (with the exact owner action needed), or `NOT A BUG` (with proof). `IMPLEMENTED` is not done. `TESTED` is not done for anything that runs on a device or in production.
6. Work the phases in order. Inside a phase you may reorder, but do not start Phase 5 (production) before Phases 1 to 4 are finished, and do not start Phase 6 (data reset) before Phase 5 is finished.
7. Update the progress file after every item: status, evidence, files changed, and the `Last updated` line at the top (date, time with timezone, and the item you are on). Another agent reviews this file and your diff while you work.

**Safety**
8. Every database change follows AGENTS.md: a migration file, applied to **staging (`laswruzdyqehziyupmdm`) first, then production (`gnswxlfmcwyhmzlfipql`)**, each only after the owner approves it. To keep stops few, ask in batches: one message naming every file (and every Edge Function to deploy) in apply order. See [section 10](#10-the-only-times-you-stop-for-the-owner).
9. The data reset (Phase 6) runs only after the owner types the confirmation sentence in [Phase 6, D9](#phase-6-data-reset-production-fresh-start). A "yes" or "go ahead" is not enough for that step.
10. Never print, log, commit or paste a secret: anything from `.env`, `.env.local`, `.env.staging`, service or secret keys, tokens, passwords, OTPs. Read keys from environment variables only. Never put personal data (emails, phones, names) in docs, commits or logs. Refer to the admin as "the admin account (login ID `admin`)".
11. An applied migration file is never edited. A fix goes in a new file with a later timestamp. Every migration has a rollback in [supabase/rollbacks/](../../../supabase/rollbacks/) built from the live definition, and a test (SQL in [supabase/tests/](../../../supabase/tests/) or Vitest) that fails before the fix and passes after.
12. **Git: do not commit, do not push, do not switch or create branches** until the owner says so (Phase 7). A push to `main` deploys the website (Vercel), triggers the iOS over-the-air workflow ([ota-release.yml](../../../.github/workflows/ota-release.yml)) and builds an Android release ([android-release.yml](../../../.github/workflows/android-release.yml), which also builds on any `codex/public-release-*` branch).
13. The working tree already has uncommitted changes that are part of this release: the fixes for ISSUE-044 to ISSUE-047 in `src/`, `supabase/functions/send-push/`, the migration `20261216100000_push_trigger_detailed_payload.sql` and its rollback, and docs. `mobile/` changes belong to the native agent. Never revert, stash, reset or clean anything you did not change in this session. Review those fixes as part of Phase 3 instead.
14. Fix root causes, not symptoms. No `// @ts-ignore`, no `eslint-disable`, no skipped or weakened tests, no raised lint limits, no `any` to silence types, no `try {} catch {}` that hides an error.
15. If a decision in section 9 turns out to be impossible as written (for example, it would break something the owner clearly wants), stop and explain. Otherwise follow it without asking.

## 3. Read these first, in this order

1. [AGENTS.md](../../../AGENTS.md): stack, doc-sync table, gates, owner directives.
2. [SECURITY_AUDIT_2026-12-16.md](../security/SECURITY_AUDIT_2026-12-16.md): the 41 findings with file and line evidence, abuse path and suggested fix for each. Prompt B in [SECURITY_AUDIT_PROMPT.md](../security/SECURITY_AUDIT_PROMPT.md) is the procedure for fixing one finding. Follow it for every SEC item.
3. [PUBLIC_RELEASE_ENGINEERING_TRACKER.md](../qa/PUBLIC_RELEASE_ENGINEERING_TRACKER.md): the release mission, its issue register (section 3) and current verdict (`NO-GO`), and [ISSUE_LOG_2026-12-12.md](../qa/ISSUE_LOG_2026-12-12.md), including ISSUE-044 to ISSUE-048.
4. [GUEST_MODE_PLAN.md](../design/GUEST_MODE_PLAN.md): what signed-out browsing does today, which Phase 2 removes.
5. [PRODUCTION_DATA_RESET_PLAN.md](./PRODUCTION_DATA_RESET_PLAN.md) and the kit in [data-reset/](./data-reset/): the reset prepared on 2026-10-18 and **never run**. Phase 6 reuses its method; its table lists and admin reset are out of date.
6. [APP_ACCESS.md](../launch/play-console/APP_ACCESS.md): the Google Play review accounts the reset deletes and that you recreate.
7. [supabase/APPLY_LOG.md](../../../supabase/APPLY_LOG.md): how every production change is recorded.

## 4. Facts established on 2026-12-16 (re-verify before relying on them)

Read-only queries on production on 2026-12-16 found:

| Fact | Value |
|---|---|
| Accounts | `auth.users` 42, `public.users` 42, newest sign-up 2026-12-15 |
| Admins | exactly 1: `admin_login_id = 'admin'`, created 2026-06-21, its auth email contains `zetax`. This is the account to keep. It is the same account the October plan calls the admin. |
| The admin's own content | owns 5 businesses and 1 provider profile; is the publisher, member and claimant in `stryt_plans` |
| Base tables | 110 in `public` (109 app tables plus PostGIS `spatial_ref_sys`), 5 in `private`, 12 in `stryt_plans` |
| Content volume | 335 `notifications`, 717 `events`, 188 `catalog_items`, 91 `business_portfolio_items`, 71 `leads`, 60 `business_qna`, 33 `businesses`, 6 `providers`, others 0 to 77 rows |
| Storage | `uploads` (public) 108 objects; `verification-docs` (private) 0; `app-updates` (public) 136 objects: the APK, the OTA bundles and `latest.json`. **`app-updates` must never be touched.** |
| Leftover backup | schema `wipe_backup_20261018` still exists: 97 tables, 36 profiles and 97 auth users copied on 2026-10-18 (personal data). It was due to be dropped after 30 days. API roles have no access to it (checked). |
| Legal retention | deleting a `public.users` row fires `users_keep_registration_on_delete`, which copies name, alias, phone and email to `private.deleted_account_registrations` for 180 days (IT Rules 2021 rule 3(1)(h); [20261020_retention.sql](../../../supabase/migrations/20261020_retention.sql)). **Those rows must be kept.** The `purge-old-rows` cron deletes them when `delete_after` passes. |
| Scheduled jobs | 14 `pg_cron` jobs, all kept |
| Foreign keys | `public.users.society_id` references `societies` (NO ACTION). No table references `auth.users` outside the `auth` schema; `public.users.id` is text. About 40 tables reference `public.users` with NO ACTION. |
| Profile insert | policy `ins_users` lets a signed-in session insert its own profile row (matters for T-SESSION and D11) |
| System accounts | none: no "support" or "system" user is hard-coded in `src/` or `supabase/functions/` |
| Forced update | none for the native shell. `MIN_NATIVE_VERSION` in [app-update/index.ts:110](../../../supabase/functions/app-update/index.ts#L110) only withholds OTA bundles from old shells. |
| OTA | Android: auto-update off, so **every Android change needs a new Play release**. iOS: Capgo `atBackground`. iOS is not yet released (tracker ISSUE-031). |
| Staging | 7 auth users, 1 admin (no `admin_login_id`), `uploads` 24 objects, `verification-docs` 1 |
| Play pre-launch robot phone `+919876543210` | 0 matching accounts in production |
| Uncommitted release work | ISSUE-044 (detailed push text: `send-push`, [pushPayload.ts](../../../src/lib/pushPayload.ts), migration `20261216100000`, not deployed), ISSUE-045 (booking cards), ISSUE-046 (MiniMap over the booking bar), ISSUE-047 (map clustering): fixed and unit-tested on this machine, not yet verified on a device |

## 5. Compatibility rule: the installed Android app cannot be updated over the air

People have the Play version installed and it cannot be forced to update. A database or Edge Function change reaches them immediately; a client change reaches them only after they install the next Play release.

- Treat the code at `ec143b7` (1.0.118) as the oldest client still in use. If the owner mentions the Play production version, find its commit with `git log --oneline --grep "bump version to <version>"` and use that instead.
- For every database or Edge Function change, grep that commit's `src/` (`git grep <name> ec143b7 -- src`) **and** today's `mobile/src/` for every column, RPC, argument and response field you change. Keep names and shapes where you can: return `null` or a coarser value instead of removing a column.
- Where no compatible design exists, the item is **two-phase**: phase A ships the new client code; phase B tightens the server. **Owner decision DEC-3: phase B ships together with the relaunch**, because the reset deletes every existing account anyway. Record, per item, what an old install loses until it updates, and put that list in the release notes for the owner.
- Add the minimum supported native version gate (T-GATE), so future breaking changes can require an update.

## 6. The work

The progress file lists every item below with an ID. Work them in this order.

### Phase 0: Preflight

| ID | Do this | Done when |
|---|---|---|
| P0.1 | Run `git status` and save the list of already-modified files in the progress file (so nobody later mistakes them for yours). | List recorded |
| P0.2 | Run every gate in [section 7](#7-gates) once on the untouched tree. Record each result. A gate already failing becomes item `BASE-n` and must be fixed in this task. | Baseline recorded |
| P0.3 | Re-run the inventory queries (read-only) on production and staging: row counts of every base table in `public`, `private` and `stryt_plans`; admins; `storage.objects` per bucket; schemas; cron jobs; `list_migrations` compared with [supabase/migrations/](../../../supabase/migrations/). Note every difference from section 4. | Inventory recorded |
| P0.4 | Restore point of production with [export-live-data.mjs](../../../scripts/export-live-data.mjs): `node scripts/export-live-data.mjs <folder outside the repo and outside any cloud-synced folder> --verify`. It needs `SUPABASE_PERSONAL_ACCESS_TOKEN`, which expired on 2026-12-09. If it is still expired, mark `BLOCKED: owner (renew the token)`, tell the owner once, and continue with staging work. A verified restore point is required before Phase 5. | Export verified, or blocked |

### Phase 1: Security fixes (SEC-01 to SEC-41)

For **each** ID, follow Prompt B of [SECURITY_AUDIT_PROMPT.md](../security/SECURITY_AUDIT_PROMPT.md):

1. Re-check the finding on staging and in the current code. If it is no longer true, prove that and mark `NOT A BUG` with the evidence.
2. Write the test that fails.
3. Fix it: one finding per migration file (`supabase/migrations/<YYYYMMDDHHMMSS>_sec_NN_<short_name>.sql`), with its rollback and test. Client and Edge Function changes go with the same ID.
4. Apply the compatibility rule of section 5 and record the result: `compatible` or `two-phase (A: …, B: …)`.
5. `npm run lint:migrations`, then the gates in section 7.
6. Add the file to the next staging batch (section 10). After the owner approves the batch, apply, run the test on staging, record it.
7. Update the finding in [SECURITY_AUDIT_2026-12-16.md](../security/SECURITY_AUDIT_2026-12-16.md): add a `Status:` line under its heading (`Fixed in <file>, staging <date>`, then `production <date>` in Phase 5).

Where to start (from the audit; open the audit entry for the exact lines):

| ID | Starting points | Expected compatibility (verify it) |
|---|---|---|
| SEC-01 | public `SELECT` on `requests`, `community_posts`, `stories` exposes exact `lat`/`lng`; readers in [requestService.ts](../../../src/services/engagement/requestService.ts), [communityService.ts](../../../src/services/engagement/communityService.ts), [socialService.ts](../../../src/services/engagement/socialService.ts), the map screens | Compatible if `lat`/`lng` stay readable but coarse for anyone but the author, and distance search keeps exact values server-side |
| SEC-02 | `requests.requester_user_id` on anonymous asks; [RequestCard.tsx](../../../src/components/cards/RequestCard.tsx), [AskCompose.tsx](../../../src/screens/requests/AskCompose.tsx) | Two-phase: the installed app finds "my asks" by this column |
| SEC-03 | `get_public_profile` distance output; [PublicProfile.tsx](../../../src/screens/PublicProfile.tsx) | Compatible (same shape, coarse value) |
| SEC-04 | live GPS written into `providers` by [userService.ts:300-333](../../../src/services/core/userService.ts#L300) and [AppProvider.tsx:357-361](../../../src/store/AppProvider.tsx#L357); also in `mobile/` (handoff) | Two-phase: client stops writing; server guard ships with the relaunch |
| SEC-05 | policy `upd_conversations`; client updates in [chatService.ts](../../../src/services/engagement/chatService.ts) (lines 272, 310) change only read flags | Compatible |
| SEC-06 | `reserve_catalog_items` called from `appointment_create` | Compatible |
| SEC-07 | policy `delegated_access_catalog` on `catalog_items`; require `num_nonnulls(business_id, provider_id) = 1` and ownership of that one | Compatible |
| SEC-08 | policy `ins_qna`; asker insert in [BusinessDetail.tsx:1374-1387](../../../src/screens/business/BusinessDetail.tsx#L1374) | Compatible if the asker's insert carries no answer fields (check) |
| SEC-09 | policy `insert_own_messages` (`sender_role`, `entity_id`, `entity_name`, `entity_avatar`, `staff_alias`); sender in [ChatThread.tsx:482-486](../../../src/screens/chat/ChatThread.tsx#L482) | Compatible if every real sender path still passes: test owner, staff and customer chats |
| SEC-10 | `has_business_access` ignores `business_access_sessions.scopes`; scope lists in the snapshot near line 18485 | Test every console tab for every scope |
| SEC-11 | add `switch_pin_hash`, `business_password_hash`, `provider_password_hash` and the recovery hash columns to `private.keep_server_owned_columns` ([20261214160000_client_write_guards.sql:184](../../../supabase/migrations/20261214160000_client_write_guards.sql#L184)) | Compatible only if no client writes these columns directly: grep `ec143b7` |
| SEC-12 | [purge-deleted-accounts/index.ts:441-463](../../../supabase/functions/purge-deleted-accounts/index.ts#L441) trusts client-writable timestamps | Compatible |
| SEC-13 | storage paths not checked against the owner: [verification-review](../../../supabase/functions/verification-review/index.ts), [admin-delete-profile](../../../supabase/functions/admin-delete-profile/index.ts), [purge-deleted-accounts](../../../supabase/functions/purge-deleted-accounts/index.ts) | Compatible |
| SEC-14 | `auth_user_id_by_phone` ignores `phone_confirmed_at`; [firebase-phone-auth/index.ts:176-224](../../../supabase/functions/firebase-phone-auth/index.ts#L176). The code fix makes the account safe whatever the dashboard setting is (DEC-6). | Compatible |
| SEC-15 to SEC-22 | see each audit entry. SEC-21 touches [adminAuth.ts](../../../src/lib/adminAuth.ts) and [AdminLogin.tsx](../../../src/screens/admin/AdminLogin.tsx); SEC-16 touches [walletService.ts](../../../src/services/engagement/walletService.ts) and [QrScannerSheet.tsx](../../../src/components/QrScannerSheet.tsx); SEC-18 changes where customers read a UPI ID | SEC-18 is likely two-phase; the others are expected compatible |
| SEC-23 | `stories.allowed_user_ids` / `hidden_user_ids` readable; [socialService.ts:73-74, 339](../../../src/services/engagement/socialService.ts#L73) | Two-phase (column reads) |
| SEC-24 | `poll_votes` `SELECT` is `USING (true OR true)` | Two-phase if the installed app counts votes from rows |
| SEC-25 | [ota-release.yml](../../../.github/workflows/ota-release.yml) publishes every push to `main`; [publish-ota-update.mjs](../../../scripts/publish-ota-update.mjs) does not sign bundles | DEC-7: make the workflow manual (`workflow_dispatch` only) and add Capgo bundle signing |
| SEC-26 to SEC-41 | the "Low findings" table in the audit lists the file and fix for each | Expected compatible. SEC-38 (FileProvider) and SEC-39 (pin the GitHub Action to a full SHA) change native or CI files. SEC-40: update the parent package or add an override, then run `npm audit --omit=dev`. SEC-41: also revoke in default privileges. |

### Phase 2: Login required (website first, app behind login)

Owner decision 2026-12-16 (AGENTS.md §4): on the web, a signed-out visitor sees the STRYT website and reaches the app by logging in. The Capacitor apps open on the login screen, never on the website. No settings or credentials change.

| ID | Do this | Done when |
|---|---|---|
| L1 | **Website.** New `src/screens/Landing.tsx`, web only, shown at `/` when signed out: what STRYT is and does, primary button **Log in** (`/login`), **Get it on Google Play** (`https://play.google.com/store/apps/details?id=in.stryt.app`), the existing APK link ([apkDownload.ts](../../../src/lib/apkDownload.ts)), links to Terms, Privacy, Account deletion ([legal.ts](../../../src/lib/legal.ts) `LEGAL_ROUTES`) and the Guide. Text in [en.ts](../../../src/lib/i18n/en.ts), [hi.ts](../../../src/lib/i18n/hi.ts) and [mr.ts](../../../src/lib/i18n/mr.ts) (no hardcoded strings); colours and spacing from the tokens in [index.css](../../../src/index.css); headings, landmarks and labels accessible; works from 320 px to desktop; no feed data loaded. | Renders signed out on web; lint passes |
| L2 | **Routes** in [App.tsx](../../../src/App.tsx): `/login` renders the existing login chooser ([Splash.tsx](../../../src/screens/Splash.tsx)) inside `PublicOnlyLayout`. `/` renders `Landing` on the web and `Splash` on native (`Capacitor.isNativePlatform()`), both inside `PublicOnlyLayout`, so a signed-in visitor is still sent home. | Route tests pass |
| L3 | Remove `GuestOrAuthLayout` (around [App.tsx:289-330](../../../src/App.tsx#L289)) and move every route it wraps (around lines 804-835: `/home`, `/explore`, `/requests`, `/request/:id`, `/business/:id`, `/provider/:id`, `/place/:id`, `/bulk`, `/community/activity`, `/search`, `/categories`, `/category/:id`, `/map`, `/community-hub`, `/community/:id`) under `ProtectedLayout`. Signed-out visits remember the path (`returnTo`) and go to `/login`; after login the user lands on that path. | E2E: each former guest route redirects to `/login` and returns after login |
| L4 | These stay public and must keep working signed out: `/track/:token`, `/admin/login`, `/auth/phone`, `/auth/otp`, `/auth/suspended`, `/legal`, `/legal/:slug`, `/guide`, `/guide/:slug`, and the static pages served by [vercel.json](../../../vercel.json) (including `/legal/account-deletion`, which Google Play links to). | E2E checks each one signed out |
| L5 | Remove the guest door: the "Look around first" button in [Splash.tsx](../../../src/screens/Splash.tsx) (around line 119) and its `welcome_look` key in all three locale files. [PhoneEntry.tsx](../../../src/screens/auth/PhoneEntry.tsx) back and brand buttons (lines 69, 103, 113) go to `/login`. Check every `nav("/")` after sign-out (DesktopSidebar, ProfileMenuSheet, ProfileLoadError, AccountSettings, DeletionPending, TermsAccept, UserOnboard, BusinessHome, BusinessHub, BusinessProfileHub, BusinessSettings, ProviderProfileHub, ProviderSettings): on web that is the website, on native the login chooser. Confirm both. | Manual check on web and a native build |
| L6 | Remove guest mode as dead code: [guestMode.ts](../../../src/lib/guestMode.ts), `GuestRadiusNotice`, `GuestSignInPrompt`, [useGuestLocation.ts](../../../src/store/useGuestLocation.ts), guest branches in [useRequireAuth.ts](../../../src/hooks/useRequireAuth.ts) and in the other files `grep -rli guest src` lists (80 on 2026-12-16, including tests). Remove a branch only when `tsc`, ESLint and the tests prove it is dead. Signed-in behaviour must not change. List every file you changed in the progress file. | `grep -rni "guest" src` returns only intentional uses (each explained); all gates pass |
| L7 | The radius clamp for guests (1 km, `clampRadiusForViewer`) goes away with guest mode. Signed-in radius behaviour must stay exactly as it is ([PRODUCT_SCREEN_ATLAS.md](../product/PRODUCT_SCREEN_ATLAS.md) "Discovery radius"). | Radius tests pass |
| L8 | Tests: replace [guest-wall.spec.ts](../../../tests/e2e/critical/guest-wall.spec.ts) with a login-wall spec (website at `/` on web, redirect plus `returnTo` for each former guest route, public routes stay public). Update every other test that used guest mode (2026-12-16: `account-deletion`, `map-basemap`, `queue`, `fixtures/staging.ts`, `flows/accessibility`, `flows/screens`, [geofence-discovery-hardening.test.ts](../../../tests/geofence-discovery-hardening.test.ts), `guestMode.test.ts`). | All suites pass |
| L9 | SEO and PWA: keep `/` indexable ([robots.txt](../../../public/robots.txt), [sitemap.xml](../../../public/sitemap.xml)); add `/login` to the disallow list; the meta tags in `index.html` describe the website. Keep the PWA `start_url` and `scope` in [vite.config.ts](../../../vite.config.ts) unchanged, so installed PWAs keep their identity. | Build passes; robots and sitemap checked |
| L10 | Shared links (`/business/:id`, `/provider/:id`, `/request/:id`, `/community/:id`) now open the login page with `returnTo`. Make sure the share text still makes sense. | Checked |
| L11 | Native: a fresh Android debug build (`npx cap sync android` and a Gradle debug build, if the Android SDK is installed) opens on the login chooser, never on the website; the deep links handled around [App.tsx:628-647](../../../src/App.tsx#L628) still work after login. | Device or emulator evidence, or `BLOCKED: owner` with the exact test list |
| L12 | **DEC-4: revoke anonymous API reads of user content** in one migration that ships with the relaunch. First list every query the signed-out paths still need (phone and Google sign-in, the `firebase-phone-auth` bridge, `/track/:token`, `/admin/login`, `app-update`, the website, legal and guide pages) and keep exactly those; revoke `anon` `SELECT` (and its policies) on every user-content table. Old installs in guest mode will then show nothing until the user signs in: list that in the release notes. | Migration with test; e2e of every public route passes signed out |

### Phase 3: Every other open release item

| ID | Do this |
|---|---|
| T-044 | ISSUE-044, detailed push text. Review the uncommitted fix ([send-push/index.ts](../../../supabase/functions/send-push/index.ts), [pushPayload.ts](../../../src/lib/pushPayload.ts), [20261216100000_push_trigger_detailed_payload.sql](../../../supabase/migrations/20261216100000_push_trigger_detailed_payload.sql) and its rollback) against the issue's acceptance list: every notification type has a specific title and body, and OTPs, emails, phones and UPI IDs are stripped. Put the migration and the function in the staging batch, then the production batch. On a real Android phone (owner, V6) the lock-screen notification shows the real event. |
| T-045, T-046, T-047 | ISSUE-045 (booking cards), ISSUE-046 (MiniMap over the booking bar), ISSUE-047 (map clustering and the popup under markers): fixed and unit-tested on this machine. Review each diff against its acceptance list in the issue log, then verify in a 360 × 800 browser and on the Android build (V6). Note the React Native parity work for the mobile agent. |
| T-048 | ISSUE-048, your-location control on `/map`, implemented per **DEC-8**. (a) Fix [MapLocateButton.tsx](../../../src/components/MapLocateButton.tsx) so its inline `position: "relative"` no longer overrides `.map-fab-recenter`, and show a clear one-tap "Use my current location" control that calls `locateWithCalibration` ([mapLocate.ts](../../../src/lib/mapLocate.ts)), asks for permission, centres on the GPS fix and saves it without extra steps. (b) On `/map`, the user's own spot comes only from GPS: remove long-press and right-click pin-drop (`enterPickMode` in [MapControllers.tsx](../../../src/screens/MapView/MapControllers.tsx)), the "Adjust pin" action on the drift banner, and any `/map` path that changes the user's own saved location by hand ([LocationPickerSheet](../../../src/components/LocationPickerSheet.tsx) opened from [MapView/index.tsx](../../../src/screens/MapView/index.tsx)). (c) GPS denied or unavailable: say so plainly with a button to turn location on; the user may still browse another area by searching it, labelled "Browsing <area>", which is **never** saved as their own location and never fakes coordinates. (d) Keep "Search this area": it searches the visible map and never moves the user's own spot. (e) Unchanged: a seller setting their shop or service location in their own settings, and a delivery address at checkout. Tests for each of (a) to (d). |
| T-REG | Every other row of the issue register in [PUBLIC_RELEASE_ENGINEERING_TRACKER.md](../qa/PUBLIC_RELEASE_ENGINEERING_TRACKER.md) §3 that is not `VERIFIED`, and every open entry in [ISSUE_LOG_2026-12-12.md](../qa/ISSUE_LOG_2026-12-12.md). On 2026-12-16 that was ISSUE-001 to ISSUE-033 in `IMPLEMENTED` or `TESTED` (they need runtime evidence), ISSUE-028 and ISSUE-029 (Edge Function not deployed), ISSUE-031 (iOS: needs a Mac, `BLOCKED: owner`), ISSUE-043 (real-phone sound matrix), and the Sentry rows STRYT-1 to STRYT-9. Copy each into the progress file as its own `T-` item and drive it to a final status. Update the tracker and the issue log as each closes. |
| T-GATE | Minimum supported native version (DEC-11): the app checks its native version against a server value at start and shows a blocking "Update from Google Play" screen below it (Play In-App Updates API, or a screen that opens the Play listing). The value can be changed without a release; its first value is the relaunch version. |
| T-SESSION | When a signed-in account is deleted on the server (as the reset does to everyone), the client must end up signed out on the login screen: no crash, no loop, and no new profile row created by the stale session (policy `ins_users` allows a self-insert). Reproduce on staging: sign in, delete that user server-side, use the app. Fix whatever the test shows (for example, confirm with `auth.getUser()` before onboarding re-creates a profile). |
| T-DOCS | Every living doc in the AGENTS.md table matches the code: [PRODUCT_SCREEN_ATLAS.md](../product/PRODUCT_SCREEN_ATLAS.md) (routes, login wall, website, map location), [ARCHITECTURE.md](../engineering/ARCHITECTURE.md) (route guards, security changes), [CODEBASE_MAP.md](../engineering/CODEBASE_MAP.md) (Landing added, guest mode removed), [DATABASE_STRUCTURE.md](../database/DATABASE_STRUCTURE.md) (every migration), [README.md](../../../README.md), [STRYT_PITCH_DECK_MASTER_PLAYBOOK.md](../marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md) (launch status; metrics restart at zero after the reset), [GUEST_MODE_PLAN.md](../design/GUEST_MODE_PLAN.md) (status banner: retired 2026-12-16 and why), [PRODUCTION_DATA_RESET_PLAN.md](./PRODUCTION_DATA_RESET_PLAN.md) (status banner: superseded by Phase 6 of this prompt), AGENTS.md §4 (mark the login decision implemented), and the [docs index](../README.md) for any doc you add. |

### Phase 4: Verification (all on staging and locally)

| ID | Do this |
|---|---|
| V1 | All gates in section 7 pass on the final tree. Paste the summary lines (test counts, exit codes). |
| V2 | `npm run e2e` against staging ([playwright.e2e.config.ts](../../../playwright.e2e.config.ts), staging values in `.env.staging`): all specs pass, including the new login-wall spec. A failing spec is fixed, never skipped. |
| V3 | Supabase advisors (`get_advisors`, security and performance) on staging: no new `ERROR`; every new `WARN` explained or fixed. |
| V4 | `npm audit --omit=dev`: no high or critical; the moderate `protobufjs` advisory (SEC-40) is gone. |
| V5 | Staging rehearsal of the whole data reset (Phase 6, D3 and D4, on staging), then sign up a new user by phone and by Google, complete onboarding, create a business and a provider, place and accept an order, chat, push, live share, delivery flow, account deletion. Every step works on a database that starts empty except the admin and the reference data. |
| V6 | A written test list for the owner's real phones (Android: the Play build from CI; web: desktop and phone browsers), covering the website, login, every hat (customer, shop owner, staff, delivery partner, provider, admin), notifications with sound and full text (T-044), booking cards (T-045), profile pages (T-046), the map (T-047, T-048), location sharing, and deletion. |
| V7 | `git diff --stat` reviewed by you line by line for leftovers: debug code, `console.log`, commented-out code, TODOs you added, stray files at the repository root. |

### Phase 5: Production rollout

| ID | Do this |
|---|---|
| R1 | Restore point (P0.4) exists and was verified today. No restore point means no production change. |
| R2 | Ask the owner for the production batch approval (section 10): every migration file in apply order and every Edge Function to deploy, including the phase B items (DEC-3) and `20261216100000`. |
| R3 | Apply with `apply_migration`, named exactly after each file, in order. After each: compare the live definition to the file, `notify pgrst, 'reload schema'`, run its test where it can run on production without writing user data, and add a row to [APPLY_LOG.md](../../../supabase/APPLY_LOG.md). |
| R4 | Deploy the changed Edge Functions (`deploy_edge_function`); check each one responds. |
| R5 | Production advisors: no new `ERROR`. |
| R6 | Smoke test production with the admin account on the current website (read-only actions). |

### Phase 6: Data reset (production fresh start)

Goal (owner, 2026-12-16): delete every account and all of its data, from notifications to photos, and keep only the admin account (login ID `admin`, the "zetax" admin). **DEC-1:** the admin's own 5 businesses, its provider profile and all its content are deleted too ("start fresh"). The admin keeps its sign-in (id, name, alias, email, phone, `admin_login_id`, Google identity, admin password, accepted terms, finished onboarding) and is reset to a fresh profile, as in the October plan.

**Keep (never emptied):** `public.categories`, `public.moderation_settings`, `public.spatial_ref_sys`, `public.admin_actions` (admin audit trail), `private.admin_action_logs`, `private.deleted_account_registrations` (180-day legal copy; the reset **adds** rows to it, keep them), `stryt_plans.control`, `stryt_plans.versions`, `stryt_plans.publishers`, `stryt_plans.audit`, all of `cron`, `vault`, `net`, `realtime`, `supabase_migrations`, the `auth` schema apart from other users, and the `app-updates` bucket.
**Keep only the admin's rows:** `public.users`, `public.terms_acceptances`, `public.customer_onboarding_state`, `private.notification_digest_state`.
**Empty everything else** in `public`, `private` and `stryt_plans` (on 2026-12-16: 103 tables in `public`, `private.notice_cooldowns`, `private.request_post_log`, and `stryt_plans.assignments`, `billing_events`, `claims`, `followups`, `members`, `orders`, `reminders`, `shifts`), every other auth user, and every object in `uploads` and `verification-docs`.
**If the live inventory shows a table in none of these lists, stop and ask the owner.** Never decide its fate yourself.

| ID | Do this | Done when |
|---|---|---|
| D1 | Write the kit in `archive/docs/plans/data-reset/2026-12-16/`: `01_backup_in_database.sql` (copies every table of `public`, `private` and `stryt_plans`, plus `auth.users` and `auth.identities`, into schema `wipe_backup_20261216`, access revoked from `public`, `anon` and `authenticated`, and prints source against copy row counts), `02_reset.sql` (below), `03_verify.sql` (read-only checks of the result). Base them on the October files in [data-reset/](./data-reset/), updated for today's schema. | Files written |
| D2 | `02_reset.sql`, one transaction. (a) Find the admin by query, never by a pasted id: exactly one `public.users` row with `'admin' = any(roles)`; on production also `admin_login_id = 'admin'` and an auth email containing `zetax` (assert, do not print it); otherwise `raise exception`. (b) Assert the backup schema exists with matching counts. (c) `update public.users set society_id = null`. (d) `TRUNCATE` every table on the empty list in one statement, **never `CASCADE`** (cascade would follow foreign keys into kept tables). If Postgres refuses because a kept table references one of them, empty that table with `DELETE` instead, as the October file does for `societies`. (e) Delete the non-admin rows of the keep-only-admin tables. (f) `delete from public.users where id <> admin` (this fires the legal-retention trigger, which is intended), then `delete from auth.users where id::text <> admin`. (g) Reset the admin profile to defaults: re-derive the column list from today's `users` table. The October list is a starting point, not the answer. (h) Assertions: 1 profile, 1 auth user, the admin keeps `admin`, categories unchanged (61 on 2026-12-16), every emptied table has 0 rows, every kept table has its pre-reset count, `deleted_account_registrations` grew by the number of deleted profiles. (i) The file ends in `rollback;` (rehearsal). The production copy, `02_reset_PRODUCTION.sql`, ends in `commit;`. | Reviewed |
| D3 | Staging rehearsal (part of the staging batch approval): run `01`, then `02` (with `rollback;`), then `02` for real, then `03`. Record every error and fix it in the files. | Clean staging run recorded |
| D4 | Storage with [wipe-storage.mjs](../../../scripts/ops/wipe-storage.mjs). Keys (DEC-14): pass the key as an environment variable for one command only, never into a file or the output. Before using `SUPABASE_SERVICE_ROLE_KEY` from `.env`, confirm without printing it that it belongs to the project you are targeting (the `ref` claim of the key's payload, or a read-only call). On staging, run the storage wipe only if a staging key is available; otherwise run the script's dry run against production (read-only listing) and record that staging storage was not rehearsed. The script refuses `app-updates`: keep that guard. If the kept admin's avatar or cover points into `uploads`, skip those objects (add that to the script with a test if needed). | Staging buckets empty, or dry run recorded |
| D5 | V5 (fresh-database end-to-end test) passes on staging after D3. | Recorded |
| D6 | Production dry run (read-only): run `03_verify.sql` as a "before" report. List the exact counts that will be deleted per table and per bucket, the admin's own content that goes with it, and what is kept. | Report in the progress file |
| D7 | Production backups: `01_backup_in_database.sql` (verify counts); the storage backup (`wipe-storage.mjs --backup-dir`, dry run first) to a folder outside the repository and outside any cloud-synced folder; and P0.4's export. | Three backups verified |
| D8 | Old backup: `wipe_backup_20261018` holds personal data from October and is two months past its 30-day limit. Its drop is part of the D9 confirmation; run `drop schema wipe_backup_20261018 cascade;` after D10 succeeds. | Dropped |
| D9 | **Typed confirmation.** Post the D6 report and ask the owner to reply with exactly: `I confirm the permanent deletion of all STRYT production accounts and data except the admin account`. Anything else means stop. Remind them it cannot be undone except from the D7 backups, and that real people (Play users) lose their accounts. | Exact sentence received in chat |
| D10 | Run `02_reset_PRODUCTION.sql`, then storage `--confirm` on production (`uploads`, `verification-docs`), then `03_verify.sql`, then D8. Record each in [APPLY_LOG.md](../../../supabase/APPLY_LOG.md) with counts before and after. | Verify output: 1 profile and 1 auth user, all emptied tables 0, `app-updates` unchanged (136 on 2026-12-16) |
| D11 | After the reset: the admin signs in at `/admin/login` and with Google; a brand-new phone sign-up and a brand-new Google sign-up both onboard; a session from before the reset ends at login with no ghost profile (T-SESSION). | Recorded |
| D12 | **DEC-2:** recreate the Google Play review accounts exactly as [APP_ACCESS.md](../launch/play-console/APP_ACCESS.md) describes (customer; shop owner with "Sharma General Store" and home delivery; delivery partner on its team; the emergency-contact link for the background-location review), using the fixed test numbers listed there. Update APP_ACCESS.md if anything differs. | Each account signs in and passes its instruction set |
| D13 | **DEC-9:** Firebase Authentication still lists the old phone and Google users (project `zetax-52843`). Ask the owner to delete them in Firebase Console → Authentication → Users, keeping the admin's Google user and the review test numbers. | Owner informed |
| D14 | `wipe_backup_20261216` holds personal data: it must be dropped 30 days after D10. Record the drop date in the progress file and in APPLY_LOG, and tell the owner the date. | Date recorded |

### Phase 7: Release and handoff

| ID | Do this |
|---|---|
| H1 | Version: check how earlier releases were numbered (the `chore: bump version` commits, and whether [android-release.yml](../../../.github/workflows/android-release.yml) bumps it). Follow the same pattern. |
| H2 | Update the tracker verdict (§7 of the tracker) from `NO-GO` to `GO`, or list exactly what still blocks it. |
| H3 | Release notes for the owner: what changed for users, what old installs lose until they update (section 5), and the Play staged rollout (DEC-10). |
| H4 | Commit plan: logical commits, each with its exact file list, **never including `mobile/`**, messages ending with the attribution line your environment requires. Ask the owner the single question "commit and push now?" and do it only on their yes. |
| H5 | After the push: Vercel deploys the website at once; the OTA workflow is now manual (DEC-7); the Android workflow builds a signed AAB that **the owner uploads to Play Console** with a staged rollout. |
| H6 | Final progress-file update: every item final, the `STATUS:` line set to `COMPLETE` (or `COMPLETE EXCEPT OWNER ACTIONS`, listing them). |

## 7. Gates

Run all of these and paste the summary lines into the progress file:

```bash
npm run check-docs
npm run lint
npm run lint:eslint
npm run verify:ci:test
npm run verify            # build: the app bundle, PWA and service worker change
npm run lint:migrations   # any migration added
```

`npm run check-migrations` and `npm run check-policy-grants` need `DATABASE_URL`, which is not in `.env`. Use it if the owner provides it as an environment variable; otherwise record them as `BLOCKED: owner` and compare live definitions with `execute_sql` instead.

## 8. Reporting

- After each phase, tell the owner in plain language what changed, what was tested and how, and what is waiting for them. Keep it short.
- Never say something works unless you saw it work. "Tests pass" means you ran them and saw the counts.
- If you run out of context, the next session continues from the progress file. Make sure it is current before every long step.

## 9. Decisions already made by the owner (do not ask again)

On 2026-12-16 the owner accepted the recommended option for every open question (AGENTS.md §4).

| ID | Decision |
|---|---|
| DEC-1 | The reset deletes the admin's own businesses, provider profile and content too. The admin keeps only its sign-in and is reset to a fresh profile. |
| DEC-2 | Recreate the Google Play review accounts after the reset (D12). |
| DEC-3 | Two-phase server changes (phase B) ship together with the relaunch. Old installs that lose a feature must update; list what they lose. |
| DEC-4 | Revoke anonymous API reads of user content with the relaunch (L12), keeping only what signed-out pages need. |
| DEC-5 | Login required: website first on the web, login first in the apps (Phase 2). |
| DEC-6 | SEC-14 is fixed in code regardless of the dashboard phone-confirmation setting. The owner may check that setting; it is not a blocker. |
| DEC-7 | iOS over-the-air updates become manual (`workflow_dispatch` only) and signed. Generate the signing key pair, keep the private key outside the repository, and give the owner the one command to add it as a GitHub secret. Not a blocker: iOS is not yet released. |
| DEC-8 | ISSUE-048: one-tap "Use my current location" on `/map`; the user's own spot comes only from GPS; with GPS off the user may browse another area that is never saved as their location; "Search this area" stays and never moves the user's spot; seller location settings and checkout delivery addresses are unchanged (T-048). |
| DEC-9 | After the reset, delete old Firebase Authentication users (owner console action, D13). |
| DEC-10 | Play release as a staged rollout: 20% first, then 100% after 24 hours without new crashes in Sentry. |
| DEC-11 | Add the minimum supported native version gate; its first value is the relaunch version (T-GATE). |
| DEC-12 | Treat `ec143b7` (1.0.118) as the oldest client in use unless the owner names the Play production version. |
| DEC-13 | ISSUE-044 to ISSUE-047 fixes ship in this release, after review and device verification (T-044 to T-047). |
| DEC-14 | Storage keys: use the production key in `.env` only after confirming it belongs to production; rehearse staging storage only if a staging key is available (D4). |

## 10. The only times you stop for the owner

1. **Staging batches.** AGENTS.md requires the owner's approval before each database change, staging included. Group the changes: when a set of migrations (and Edge Functions) has passed its tests locally, send one message listing every file in apply order and ask to apply them to staging. Keep working on other items while you wait.
2. **One production batch** (R2): every file and function, in order.
3. **The typed reset sentence** (D9).
4. **"Commit and push now?"** (H4).

Owner-only actions to mention once, at the moment they are needed, without blocking other work: renew `SUPABASE_PERSONAL_ACCESS_TOKEN` (needed for P0.4, so before Phase 5), add the OTA signing secret (DEC-7), delete old Firebase users (DEC-9), test on real phones (V6), and upload the AAB to Play Console with the staged rollout (DEC-10).

## 11. Done means

- Every item in the progress file is final (section 2, rule 5), with evidence.
- All gates pass; e2e passes on staging; advisors are clean.
- Production has every approved migration and function, recorded in APPLY_LOG.
- Production holds only the admin account plus kept reference data and the recreated Play review accounts; `uploads` and `verification-docs` are empty; `app-updates` is intact; the old October backup is gone.
- The website is what signed-out web visitors see; the apps open on login; no signed-out route or anonymous API call shows user content.
- ISSUE-044 to ISSUE-048 are verified on a device or in a browser at phone size, as each requires.
- Living docs match the code; the security audit shows a status for all 41 findings; the tracker shows `GO` or names its blockers.
- Nothing is committed or pushed until the owner says so.
