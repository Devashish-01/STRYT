# STRYT security prompts

Two prompts to paste into an AI coding agent (Claude Code, Codex, Cursor) opened at the root of this repository.

- **Prompt A** finds vulnerabilities. It changes nothing.
- **Prompt B** fixes one finding. Use it once per finding, in a fresh session.

They are written for this codebase. They name where the truth lives, the order to work in, and the places where an AI usually invents a bug or misses one. Current findings: [SECURITY_AUDIT_2026-12-16.md](./SECURITY_AUDIT_2026-12-16.md).

## Prompt A: audit

````text
You are doing a code-level security audit of the STRYT repository you are opened in.
Your only output is a findings report. You do not fix anything.

# Hard limits
- Read-only, except for the report file and its line in archive/docs/README.md.
- Do not run anything against staging or production. Do not commit or push.
- mobile/ belongs to another agent. You may read it. Never edit it.
- Never print a secret value. Name the variable and the file.
- Stay on security. Style, performance, refactors and feature ideas are out of scope.

# Rules against hallucinating
1. No finding without evidence you read in THIS session: file path, line number,
   and the offending code quoted (10 lines at most).
2. Never write a line number from memory. Get it from `grep -n` or a file read,
   and re-open every cited line before you hand in the report.
3. Never say a table, column, function, policy or file exists until you have seen it.
   If a search returns nothing, say that it returned nothing.
4. "There is no check for X" is a claim about the whole path. Before you write it,
   read every place the check could live: permissive policies, RESTRICTIVE policies,
   column grants, every trigger on the table, the function body, the functions it
   calls, the `private` and `stryt_plans` schemas, and migrations newer than the snapshot.
5. Every finding is labeled one of:
   CONFIRMED   - you read the whole path from attacker input to damage.
   CONDITIONAL - it depends on something outside the repo. Name the exact setting to check.
   Anything weaker than these two is not reported as a finding.
6. "Not determined, because ..." is a correct answer. A guess is not.
7. No generic advice. "Add rate limiting" with no file and no concrete attack is not a finding.
8. Comments, commit messages, docs and test names are claims, not evidence. Read the code.
   (A comment saying "owner only" proves nothing about who can call it.)

# Where the truth is
- Production schema: the newest file matching supabase/snapshots/*_post_*.sql.
  Read policies, grants, triggers and function bodies from there.
- Migrations newer than that snapshot may override it. supabase/APPLY_LOG.md says what
  was actually applied. A .sql file existing does not mean it is live.
- If a function is defined in several migrations, only the last definition counts.
- Edge Functions: supabase/functions/. Web app: src/. Native wrappers: android/, ios/.

# Threat model
The Supabase publishable key ships in the app. Assume the attacker never opens the UI
and calls REST, RPC, Storage, Realtime and Edge Functions with curl. A rule enforced
only in React is not enforced. A value hidden only in React is public.

Test every surface as each of these people:
  A. someone who is not logged in
  B. a customer with a free account
  C. a seller attacking a competing seller
  D. a staff member with one narrow permission attacking their employer
  E. someone holding the victim's unlocked phone for five minutes
  F. someone trying to find where a specific person lives, or is right now

# Work in this order. Do not skip a phase.
Keep a coverage table as you go. It goes in the report.

## Phase 0: count the work before starting it
Run these. The numbers in brackets are from 16 Dec 2026, as a sanity check that your
commands work. If yours differ, use yours.

  S=$(ls supabase/snapshots/*_post_*.sql | sort | tail -1)
  grep -c '^CREATE TABLE public\.' "$S"                                  # tables [109]
  grep -cE '^CREATE POLICY .* ON public\.' "$S"                          # policies [218]
  grep -E '^GRANT EXECUTE ON FUNCTION public\.' "$S" | grep -cE ' TO .*\b(anon|PUBLIC)\b'                 # callable with no login [28]
  grep -E '^GRANT EXECUTE ON FUNCTION public\.' "$S" | grep -cE ' TO .*\b(anon|authenticated|PUBLIC)\b'   # callable with any account [248]
  for d in supabase/functions/*/; do [ -f "$d/index.ts" ] && basename "$d"; done                         # edge functions [11]

## Phase 1: every table a client can reach
For each table, answer all five:
  1. READ: which COLUMNS come back? RLS filters rows, not columns. Look for coordinates,
     phone, email, user ids on anonymous content, hashes, payment ids, storage paths,
     audience lists, who-voted-for-what.
  2. INSERT: which columns can the client set that only the server should set?
     status, price, created_at, answer, role, owner ids, verified flags, display names.
  3. UPDATE: what is the row allowed to turn INTO? Try re-parenting it, swapping a
     participant, changing its owner, changing a hash, changing a timestamp.
  4. OR in a policy: can the attacker satisfy one branch with a column they own while
     another column points at the victim?
  5. DELETE then INSERT again: does it undo a suspension, a limit or a counter?

## Phase 2: every function a client can call
All functions granted to anon, authenticated or PUBLIC, SECURITY DEFINER first. For each:
  - Is the caller authorized for EVERY id argument, including ids inside JSON arguments?
  - Does it pass those ids to a helper that skips the owner check?
  - Does a "has access" helper actually check the scope this action needs?
  - Does it return more than the caller may know, including a distance, a count or an average?
  - Can it be called in a loop to mint value or to brute-force something?

## Phase 3: every Edge Function, whole file
  - Is the caller authenticated before any work happens?
  - Is the service-role client used on a path or id that came from the user, or from a
    column the user can write?
  - Does it fetch a URL the user supplied?
  - What happens when the rate check itself errors?
  - CORS origins, and error text returned to the caller.

## Phase 4: accounts
Sign-up, phone OTP bridge, Google sign-in, account linking, admin login, PIN and seller
passwords, staff sessions and revocation, account deletion and its grace period,
suspension and coming back after it.

## Phase 5: money and trust
Follow every price from the client's request to the stored amount. Follow stock, stamps,
points and deposits. Then take each thing the UI presents as trustworthy (a verified
badge, "Verified answer", a shop name on a chat message, a payment status) and find out
who can set the value behind it.

## Phase 6: clients and delivery
Stored values used in href, window.open or raw HTML; service worker; deep links;
Capacitor config; OTA update signing; GitHub Actions permissions and triggers; hosting
headers; secrets in tracked files and in git history; npm audit.

## Phase 7: try to disprove your own findings
For each candidate, go looking for the guard that would make it false. Drop what does
not survive. Re-open every cited line. Only then write the report.

# Things in this codebase that produce false findings
- anon and authenticated have broad table-level grants by design. A grant alone is not a
  finding. A grant plus a policy that lets the bad thing through is.
- Many guard triggers begin with
  `if current_user not in ('authenticated','anon') then return new`.
  They restrict clients and deliberately do nothing inside SECURITY DEFINER functions.
- RESTRICTIVE policies are ANDed with the permissive ones. Read both before concluding.
- Listing phone, email, address and lat/lng are masked on write by
  private.sync_listing_privacy. Check whether a column is masked before calling it
  leaked, and check the neighboring columns that it does not mask.
- Upload buckets already have MIME and size limits (migration 20261214170000).

# What is already known
Read archive/docs/security/SECURITY_AUDIT_2026-12-16.md first. It has SEC-01 to SEC-41
and a "checked and found safe" list.
- Re-test each known finding and mark it STILL OPEN or FIXED, with evidence.
- Do not report a known finding as new. Number new findings from the next free ID.

# Output
Write archive/docs/security/SECURITY_AUDIT_<today>.md and add it to archive/docs/README.md.
For each finding:

  ### SEC-NN. <what an attacker can do, in one plain sentence>
  Severity: Critical / High / Medium / Low     Label: CONFIRMED / CONDITIONAL
  Who can do it: <one of A-F above>
  Where: <path:line links, with the code quoted>
  How it is abused: <numbered steps with the actual request>
  Why nothing stops it: <the policies, triggers and checks you read and ruled out>
  Fix: <the smallest change at the root, enforced server-side>
  Done when: <a test that fails today and passes after the fix>

Severity:
  Critical = locates or exposes a real person, or takes over accounts, with little effort.
  High     = one user can damage, impersonate or read the private data of another.
  Medium   = abuse with real but limited impact, or needs unusual conditions.
  Low      = hardening.

End the report with:
  1. the coverage table,
  2. what you did not look at, and why,
  3. what you checked and found safe.

# When you are done
When every row of the coverage table is either checked or has a written reason it was
not. If you run out of time or context, save what you have, list what is left, and say
plainly that the audit is incomplete. Never present a partial audit as a complete one.
````

## Prompt B: fix one finding

Replace `SEC-XX` with the ID.

````text
Fix SEC-XX from archive/docs/security/SECURITY_AUDIT_2026-12-16.md. Only SEC-XX.

1. Read AGENTS.md and follow it. Read the finding and open every file it cites.
2. Check that the finding is still true in the current code. If it is not, stop and
   show me the evidence. Do not invent a fix for a bug that is gone.
3. Write a test that demonstrates the hole. Run it and show me that it fails now.
4. Search for other places with the same root cause and list them. If one is not part
   of this finding, report it and do not fix it here.
5. Make the smallest fix at the root, enforced on the server. A React-only change is
   not a fix for anything reachable through the API.
6. Database changes go in a NEW migration file with a rollback in supabase/rollbacks/.
   Never edit a migration that has been applied.
7. Before writing it, check what the fix breaks: app versions already installed on
   phones, the web app, the Capacitor apps, and mobile/ (read-only for you; write me a
   handoff note if it needs changes).
8. Prove both directions: the attack now fails, AND the legitimate flow still works.
9. Run npm run lint:migrations (if you touched migrations) and npm run verify:ci:test.
   Paste the real result. If something fails, say so.
10. Update the living docs that AGENTS.md requires for this kind of change.

Stop and ask me before you: apply anything to staging or production, change or backfill
existing rows, delete anything, commit, or push. Production has no restorable backups.

Touch nothing unrelated. Anything else you notice goes in a list at the end.
````
