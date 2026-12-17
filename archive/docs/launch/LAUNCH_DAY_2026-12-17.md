# Launch day, 17 December 2026: state of the product and the owner's morning steps

**Written overnight 2026-12-16/17 by the web/backend agent** for the owner's review after 10:00. The app goes public
in the morning with the launch reel and the first customer. Production is the Azure backend (`api.stryt.in`), which
started fresh (no data migrated; `AGENTS.md` §4).

## Verdict

**Ready for release. TypeSafe (automatic text check) is ON since 2026-12-17.** Everything that
blocked a public release is done and checked on the live server. Items below "This week" have deadlines but do not
stop the launch.

## Done overnight, with evidence

| Item | Result | Evidence |
|---|---|---|
| Six held security fixes (anonymous requests, UPI ID hiding, story audiences, poll votes, PG invite codes, no reading user content without login) | Live on staging and on Azure production | Staging: dry run with tests and rollbacks, applied, 6/6 SQL tests; critical end-to-end suite 46/46 (two needed a re-run because of staging's sign-in rate limit). Azure: backup first, applied, 6/6 SQL tests. Live probe signed out: shops, requests, users, categories refused (401); order-tracking link works. [`APPLY_LOG.md`](../../../supabase/APPLY_LOG.md) |
| Backups every 6 hours | Running | `~/backups/backup.sh` in the server's crontab (05:45, 11:45, 17:45, 23:45 IST). Restore drill into a scratch database matched the live data |
| Backup copy off the server | Running | Every backup is copied to Azure storage `strytbackup1217ci` (geo-redundant: Central India plus South India, 14-day undelete, kept 30 days). The off-server copy's checksum matched the local file. The server writes with its own Azure identity; no storage key exists anywhere |
| Account deletions completed after the grace period | Running daily at 08:00 IST | `purge-deleted-accounts` was never called on Azure (the GitHub job calls the old project). Now in the server's crontab; test call answered 200 |
| Expired story photos removed | Running daily at 09:15 IST | `purge-expired-stories`, same fix, test call answered 200 |
| Support messages | Working; email alert needs one password | Every message is saved in the admin **Support** tab. The email alert goes to `support@stryt.in` (an alias of the Hostinger mailbox `contact@stryt.in`) once the mailbox password is set (step 3) |
| Push notifications | Working on Azure | Android token binding (`bind_native_push_token`) answered 204; web push subscriptions saved |
| Play build | Very likely the Azure build | Google Play's own test devices (a OnePlus 8 Pro and an Android 16 emulator) used the app against `api.stryt.in` overnight; nobody has used the old server since the switch. Confirm in step 1 |
| Website | Live | `stryt.in` 200, service worker registers in Chrome. Its "Download Android APK" link serves the build uploaded 16 Dec 19:22 UTC, which uses Azure |
| Code checks | Pass | See the gate results at the end of this file |

## Morning steps for the owner (in order)

1. **Play Console, 1 minute.** Open the latest production release and check that its version code is **173**. If it
   shows 172 or lower, upload `stryt.aab` from the GitHub release `android-latest` (built from `bfb333b`) before
   promoting the launch: an older build would sign people up on the old server.
2. **TypeSafe key: done 2026-12-17.** The owner set `TYPESAFE_API_KEY`; a direct test judged a lost-dog note `none` and an OTP prize message `scam`; the check is ON, and re-checking the live post, comment and request through the database trigger path returned 200 `pass` for each. Original step: On the laptop, in PowerShell:

   ```powershell
   ssh -i ~/.ssh/stryt_azure_ed25519 stryt@20.198.0.76
   ```

   then on the server:

   ```
   ~/bin/set-function-secret.sh TYPESAFE_API_KEY
   ~/bin/content-check.sh on
   ```

   The first command asks for the key and hides it as you type; nothing is shown or logged. The second refuses to
   switch on until the key is there, then prints the status. If you would rather hand this to the agent, open the
   session and say so: the agent runs the commands and you type only the key into the hidden prompt. Then post one
   test comment in the app and run `~/bin/content-check.sh status` to see the check answer.
3. **Support email alert: done 2026-12-17.** The owner set `SMTP_PASS`; a test sent from the server signed in to Hostinger and was accepted for `support@stryt.in`. The stryt.in mail is on Hostinger: `contact@stryt.in` is the
   mailbox, and `support@`, `grievance@` and `admin@` are aliases that land in it. The support mailer now sends from
   `support@stryt.in` through `smtp.hostinger.com` and puts the customer's address in Reply-To. Hostinger has no app
   passwords: the server signs in with the mailbox's own password (hPanel → Emails → Mailboxes → `contact@stryt.in` →
   change password, if you do not know it). Then, on the server: `~/bin/set-function-secret.sh SMTP_PASS`. Until then
   support messages still arrive in the admin Support tab.
4. **Phone test, 15 minutes,** on a real Android phone with the Play build:
   - [ ] Sign up with a phone number and the SMS code; sign out lands on the login screen.
   - [ ] Sign in with Google.
   - [ ] Register a shop (or provider) with a UPI ID; it appears in Explore for a second account nearby.
   - [ ] As the second account, open the shop, book or order, and reach the payment screen: the shop's UPI ID shows
     there (it is hidden everywhere else by design).
   - [ ] Post an anonymous ask; it shows as yours in your own list, not with your name to others.
   - [ ] Chat between the two accounts; a push notification arrives with the app in the background.
   - [ ] Account → Delete account shows the grace period.
5. **Release:** promote the Play release, post the reel, onboard the first customer.

## This week (deadlines, not launch blockers)

| Item | Who | Deadline |
|---|---|---|
| Upgrade the Azure subscription from free trial to pay-as-you-go. When the trial credit ends the subscription is disabled and **both the backend and the website stop**. Free tiers stay free after the upgrade | Owner (payment details) | Before ~2027-01-15 |
| Play review accounts on the new server. [`APP_ACCESS.md`](play-console/APP_ACCESS.md) promises three onboarded accounts (customer, "Sharma General Store" owner, delivery partner). On the fresh database they sign in as new, empty users. Decision needed: recreate the demo shop (it would show to real customers near its address) or rewrite the App access text to "register a test shop" | Owner decides, agent implements | Before the next Play update is submitted |
| Remove the three Firebase "phone numbers for testing" after Google's review, as `APP_ACCESS.md` says | Owner | After approval |
| OTA signing secret `CAPGO_PRIVATE_KEY` (iOS only; Android has OTA off) | Owner | Before any iOS release |
| Photo checking (no images are checked today). Recommended: Azure AI Content Safety, free up to 5,000 photos a month | Owner decides, agent implements | When ready |
| React Native app (`mobile/`): must follow the handoff list in [`PUBLIC_RELEASE_PROGRESS.md`](../plans/PUBLIC_RELEASE_PROGRESS.md#mobile-agent-handoff) before it ships against `api.stryt.in` (the six fixes above are now live) | Native agent | Before its release |
| Retire Vercel (project, `vercel.json`, its parity test) | Agent | ~2026-12-31 |
| Commit tonight's repository changes (not committed; the owner asks for commits) | Owner asks, agent commits | At review |

## Changed overnight (for the review)

- Database: the six migrations above, moved from `supabase/pending-android-update/` to `supabase/migrations/`
  `20261217100100`–`20261217100600` (content unchanged), with renamed rollbacks and tests; the SEC-18 test fixture
  now enables bookings on its test shop as the owner. Not applied to the hosted project `gnswxlfmcwyhmzlfipql`.
- Azure server: crontab (backups every 6 hours, two daily purges), `~/backups/offsite-copy.sh`,
  `~/bin/set-function-secret.sh`, `~/bin/content-check.sh`; VM managed identity; storage account
  `strytbackup1217ci`.
- Docs: `AGENTS.md` (fresh-start directive, login-wall status), `APPLY_LOG.md`, `ARCHITECTURE.md` (backups,
  maintenance jobs, helper scripts), `DATABASE_STRUCTURE.md`, `PRODUCT_SCREEN_ATLAS.md`, `PUBLIC_RELEASE_PROGRESS.md`,
  `GUEST_MODE_PLAN.md`, the pitch playbook, `supabase/pending-android-update/README.md`, this file.

## Gate results

Run on the final tree, 2026-12-17 (IST morning):

- `npm run verify:ci:test`: exit 0 (lint, `tsc --noEmit`, `check-docs`, ESLint 0 warnings, Vitest 189/189 files, 1,774/1,774 tests).
- `npm run verify`: exit 0 (production build, service worker, legal pages).
- `npm run lint:migrations`: exit 0 (0 errors, the 5 known warnings).
- `npm run check-docs` and `npm run lint:eslint` re-run after the last doc edits: both pass.
- Not run: `check-migrations` / `check-policy-grants` (they need `DATABASE_URL`; the hosted project would also report the six migrations as unapplied, which is intended).
