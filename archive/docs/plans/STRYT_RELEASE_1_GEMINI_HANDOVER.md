# STRYT Release 1 Handover for Gemini

Prepared 5 December 2026, India Standard Time.

Finish the STRYT Release 1 candidate for independent review. The work consists of one confirmed database permissions fix, a full staging browser rerun, and physical Android notification verification. Return the candidate commit and the evidence from those checks so Codex can review the change before production rollout or Play submission.

## Time remaining

The **3–6 hour estimate** is active engineering and verification time. It assumes access to the existing staging project, two physical Android phones, and Play Console. The first two work items can start with the repository and staging access.

| Work | Estimated time | Completion evidence |
| --- | --- | --- |
| Protect lead identity, add regression coverage, and run CI and signing | 45–90 minutes | New migration, role-based SQL results, passing CI, and an APK and AAB tied to the new commit |
| Rerun staging browser coverage and investigate failures | 1–3 hours | Full report with counts, traces for failures, and targeted reruns after any fixes |
| Test Android notification delivery and check the Play Console submission prerequisites | About 1 hour | Two-device verification record and a record of Play Console readiness or specific missing access |

Device availability, staging connectivity, and newly discovered defects can change the estimate. Google Play review is a separate calendar wait. Google says processing can take a few hours to seven days, occasionally longer. If a new personal developer account still needs production access, the applicable closed test requires at least 12 opted-in testers for 14 consecutive days. The STRYT account's current eligibility has not been verified. [Google Play review timing](https://support.google.com/googleplay/android-developer/answer/9859654) · [Closed-testing requirements](https://support.google.com/googleplay/android-developer/answer/14151465)

## Baseline and access

| Item | Recorded state |
| --- | --- |
| Repository | `Devashish-01/STRYT` at `F:\zetax\name\STRYT` on the Windows workstation |
| Candidate branch | `codex/public-release-1` |
| Candidate commit | `0ac670e99c70ae86d4c3d0987068d5105b969669` |
| Staging Supabase project | `laswruzdyqehziyupmdm` |
| Production Supabase project | `gnswxlfmcwyhmzlfipql` |
| Android candidate | Build 151 from the candidate commit. The APK and AAB are the previous signed reference build. |

[Candidate branch](https://github.com/Devashish-01/STRYT/tree/codex/public-release-1) · [GitHub Actions run](https://github.com/Devashish-01/STRYT/actions/runs/47382617319) · [Signed AAB](https://github.com/Devashish-01/STRYT/actions/runs/47382617319/artifacts/15866640407) · [Signed APK](https://github.com/Devashish-01/STRYT/actions/runs/47382617319/artifacts/15865780592)

- Fetch and verify the branch and commit before editing. Use a separate worktree or a new branch from the candidate if the existing checkout carries local work. The previous checkout had a modified `archive/docs/README.md` and an untracked `archive/docs/plans/PRE_RELEASE_2_REMEDIATION_PLAN.md`. Preserve those files and stage only edits for this handover.
- Keep this task's database and Edge Function changes on staging. Use synthetic accounts and record the project reference before each remote change. Keep production rollout and Play submission pending independent review and an owner release decision.
- Use `.env.staging`, existing connector access, and repository-managed secrets in their intended environments. Share only sanitized reports and logs. Keep credentials, OTPs, auth storage state, device tokens, Firebase service account contents, and signing keys out of the handover back to Codex.

### Checks already completed

- Candidate CI passed **1,571 tests** across 149 files, plus lint, TypeScript checks, the production web build, and static legal-page generation. The dependency audit at that time reported zero known advisories.
- Android build 151 produced a signed APK and AAB. CI verified APK identity, signature, and alignment on that run.
- Staging verified all seven sign-ins and both Home layouts. A customer created a booking, the owner accepted it through the business inbox, and the customer saw confirmation with the calendar action. A seller saved a Portfolio feature, saw it under **Your services**, and restored the original state.
- Rollback-only staging checks covered the four-hour notification cooldown, booking receipts and reschedule deduplication, private follow requests and blocking, login-phone and WhatsApp privacy, category review history, and rejection of new leads with two sellers.
- The broad browser run had timeouts. The separate passing flows above give positive evidence for those paths. Physical Android tray delivery, Play Console access, and the lead-update fix are open.

## 1. Make existing lead identities immutable

### Confirmed database gap

The final review confirmed that the authenticated role has effective `UPDATE` privileges on `public.leads.business_id`, `provider_id`, and `from_user_id`. An existing seller policy can permit updates on a lead that seller already manages. The seller inboxes update the `handled` field. The existing single-seller and block guards cover new lead inserts.

| Area | Repository path |
| --- | --- |
| New lead target guard | `supabase/migrations/20261204032300_require_single_lead_target.sql` |
| New interaction block rules | `supabase/migrations/20261204031000_personal_follow_requests_and_blocks.sql` |
| Login-phone and Provider inbox privacy | `supabase/migrations/20261204032000_private_login_phone_and_whatsapp.sql` |
| Business and Provider inbox reads and handled updates | `src/services/marketplace/businessService.ts` and `src/services/marketplace/providerService.ts` |
| Leads created through business Q&A | `supabase/migrations/20260708_lead_trends_live.sql` and the active `qna_to_lead` definition |
| Existing rollback fixture | `supabase/tests/personal_follow_privacy.test.sql` |

### Implementation and acceptance

1. Add a forward migration. `20261204032400` is a proposed timestamp, subject to a fresh check for collisions. A narrowly scoped `BEFORE UPDATE OF business_id, provider_id, from_user_id` trigger is the preferred approach. Compare the old and proposed values with `IS DISTINCT FROM`, including transitions involving `NULL`. Reject any actual identity change with a clear database error.
2. Keep the existing authorization model for reads and for changing `handled`. Verify that same-value legacy patches, valid new Business and Provider leads, Q&A-generated leads, and seller deletion cascades continue to work. Review migration history and the active database definition before introducing any exception for trusted internal callers.
3. Extend the existing rollback fixture if practical. Use synthetic rows and the effective authenticated roles for assertions. Run the fixture after the new migration on staging, with explicit transaction rollback and an observable pass result. Verify that no fixture changes persist.

| Regression check | Expected result |
| --- | --- |
| Business owner marks an authorized Business lead handled | Update succeeds, targeting and source stay intact |
| Provider owner marks an authorized Provider lead handled | Update succeeds, targeting and source stay intact |
| Authorized existing-lead update changes any of the three identity fields | Database rejects it and stored fields stay intact |
| Owner supplies the existing identity values with a legitimate handled update | Update succeeds |
| An unrelated signed-in user or guest tries to update a lead | Authorization rejects the update or exposes zero updatable rows under the existing policy |
| Valid single-seller inserts, blocked inserts, and malformed dual-target inserts | Existing insert behavior passes its current tests |
| Provider inbox and seller deletion | Login-phone privacy and existing cascade behavior pass the relevant regression checks |

Run the release checks from the repository root on Windows. CI is the final reference for the pushed commit if the local host has timeouts.

```powershell
npm.cmd run verify
npm.cmd run lint:migrations
npm.cmd audit
git diff --check
```

Use a candidate branch matching `codex/public-release-*` if signed artifacts are needed. `.github/workflows/android-release.yml` signs candidates and uploads downloadable artifacts on those branches. The direct APK upload and GitHub publication steps are gated to `main`. Verify the actual workflow steps and the artifact's source commit in the run summary.

## 2. Finish the staging browser pass

Use the staging fixture configuration and existing synthetic personas. `tests/e2e/global-setup.ts` invokes a reset by default. Start with `E2E_SKIP_SEED=1` to preserve the shared staging fixtures. Use an isolated test environment for any deliberate reset. The active browser fixture establishes synthetic sessions through the staging Supabase OTP API, so a browser sign-in pass does not replace native phone sign-in verification.

Run the highest-priority checks first, then run the full suite against the same fresh staging build. The default preview uses port 5174. If a preview is already running, verify the bundle revision before opting into reuse.

```powershell
$env:E2E_SKIP_SEED = '1'
npm.cmd run e2e -- tests/e2e/smoke/personas-signin.spec.ts tests/e2e/critical/booking-accept.spec.ts tests/e2e/critical/notifications-authorized.spec.ts tests/e2e/critical/seller-feature-home.spec.ts tests/e2e/critical/console-home-spacing.spec.ts --workers=1
npm.cmd run e2e -- --workers=1
```

- Confirm customer and seller booking receipts, accept and decline, paid rescheduling, and the existing order and delivery flow. Check the notifications page and actions in the correct customer, Business, Provider, and delegated staff contexts.
- Confirm the existing account deletion, admin moderation, and role-switch paths in the broader pass. Inspect traces for selector failures or startup delays. The previous browser logs showed intermittent DNS problems and slow profile loading. An isolated booking test verified creation, business inbox receipt, acceptance, and customer confirmation after the longer combined spec timed out.
- For each failure, capture the test file, first failing action, environment, and sanitized trace. Identify whether the evidence shows an app defect, fixture issue, or connectivity problem. Fix reproducible launch regressions and rerun their affected paths within scope. Keep existing assertions and account for skips and incomplete cases in the final report. Temporary DNS workaround files from the prior run were removed.

## 3. Verify Android system notifications on two phones

Build or obtain an APK configured for staging and verify the embedded backend target before creating test orders. Check that the Android Firebase app matches the FCM credentials used by staging. The candidate signing workflow uses repository environment secrets, so verify those endpoints before treating a signed candidate APK as a staging build. Test with a customer and a Business or Provider on different devices, then use the same account on two devices for cooldown and duplication checks.

At the previous check, `send-push` was deployed on staging as version 5. Its unauthenticated request check passed. Staging had `pg_cron` and `pg_net` but lacked the Vault entries used to relay push requests, and digest dispatch was inactive. Verify current configuration through trusted access using presence checks. The relevant names are `functions_url` and `service_role_key` in Supabase Vault, `FIREBASE_SERVICE_ACCOUNT` for `send-push`, and `notification_digest_dispatch_v1` for optional Android digest scheduling.

1. Verify authorized dispatch and FCM configuration for staging, then test ordinary transactional notifications first. Confirm native notification permission, Android channel settings, and the correct account binding. Use supported staging app and auth configuration and synthetic records.
2. On the two phones, create a booking or order, accept or change its status, and exercise an applicable payment or delivery transition. Check the inbox event and Android notification separately for the customer and the relevant seller. Record foreground presentation and the notification-tray behavior while backgrounded or locked. Verify the intended app screen opens on tap, lock-screen copy stays generic, and old-account notifications stop after switching accounts or signing out.
3. After verifying the staging Edge Function and its authenticated push path, test the optional digest scheduler with a controlled staging audience. Enable `notification_digest_dispatch_v1` only for that verified staging exercise, then restore the original staging activation state. The scheduler runs at 15-minute intervals. Confirm the permanent **Last 12 hours** screen, opt-in, quiet hours, one Android reminder across two devices, and the four-hour account-level cooldown. Use isolated staging fixtures and the existing SQL tests to exercise the clock window within this work estimate. Evidence from a seeded clock state and evidence from actual device display should be recorded separately.
4. Capture build and commit, backend environment, Android models and versions, roles, app states, expected and actual outcomes, and timestamps. A Supabase inbox row, an accepted FCM response, and an observed Android system notification are separate checks. Report any unavailable check explicitly.

Useful code paths are `src/lib/pushNotifications.ts`, `src/components/RecentHatsNotifications.tsx`, `src/services/engagement/notificationService.ts`, `supabase/functions/send-push/index.ts`, `supabase/migrations/20261204020300_recent_notification_digest_push.sql`, and `supabase/tests/release_notification_receipts.test.sql`.

## 4. Return the evidence for Codex review

Supply the following in one release summary alongside the patch or branch link.

- **Code.** The baseline and new commit, migration name, files changed, and how sender and seller identity stays fixed while `handled` updates remain authorized.
- **Database.** Staging project ref, migration and rollback-test results, and proof that existing lead activity, privacy, and account-scoped notifications still behave as expected.
- **Software checks.** CI link, unit and lint results, full browser totals for passed, failed, skipped, and interrupted tests, and the trace or explanation for every unresolved launch-critical case.
- **Android.** Links to the newly signed APK and AAB, the native device-test matrix, and the current staging digest activation state. If device or Firebase access is missing, record the exact prerequisite.
- **Store and release gates.** Record whether Play Console access, production track eligibility, app access instructions, Data safety, background location disclosures, privacy-policy and deletion URLs, and the grievance contact are confirmed. Record what remains for the owner before rollout. The previous session's Chrome access to Play Console was denied by its desktop permission check.

The independent review starts from the branch diff and this evidence. A candidate is ready for a public rollout decision when the lead invariant is verified at the database, release-critical browser journeys pass, Android tray delivery is observed, and the applicable Play gates are confirmed.
