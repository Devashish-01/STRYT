# STRYT code-level security audit: 16 December 2026

> **Status:** All 41 findings (`SEC-01`–`SEC-41`) have local fixes implemented (migrations, Edge Functions, web client, Android XML, CI workflow, dependencies); staging & production deployment + verification are tracked item-by-item in [PUBLIC_RELEASE_PROGRESS.md](../plans/PUBLIC_RELEASE_PROGRESS.md).
>
> **Result:** 41 findings. **3 Critical, 11 High, 11 Medium, 16 Low.** One High (SEC-14) is conditional on a Supabase dashboard setting.
>
> **Recommendation:** do not push the public release or any marketing that brings real users in until SEC-01, SEC-02, SEC-03, SEC-04 and SEC-12 are fixed. The first four can reveal where a real person lives or is standing. The last can permanently delete an account on a database that has no backups.

## How this was checked

- **Database:** read from the production schema snapshot [`2026-12-15_post_20261215_privacy.sql`](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql) (policies, grants, triggers, function bodies), cross-checked against [`supabase/migrations/`](../../../supabase/migrations/) and [`supabase/APPLY_LOG.md`](../../../supabase/APPLY_LOG.md). Links marked `schema:NNN` point at a line in that snapshot.
- **Server:** the Edge Functions in [`supabase/functions/`](../../../supabase/functions/).
- **Clients and delivery:** the web app in [`src/`](../../../src/), Capacitor and Android config, the OTA publisher, GitHub Actions, and a secret scan of tracked files and git history. `mobile/` was checked read-only on its security-relevant surfaces only (see [handoff](#handoff-for-the-mobile-agent)).

### What this audit is not

- It is **static**. No attack was run against staging or production, and the live database was not queried. "How it is abused" describes what the code allows; each fix should start by reproducing the finding on staging.
- **Dashboard settings were not seen**: Supabase Auth providers, Vercel, Firebase console, Play Console. SEC-14 depends on one of them.
- No audit proves the absence of other bugs. The list of what was checked and found safe is [at the end](#checked-and-found-safe), so the next reviewer can see where this one looked.

### Background for reading the findings

The Supabase publishable key ships inside the app, so **anyone can call the database REST API directly**, without using the app. `anon` below means a caller who is not logged in; `authenticated` means any person with a free account. Anything the UI hides but the API returns is public, and any rule enforced only in React is not enforced.

## All findings

| ID | Severity | Finding | Who can do it |
|---|---|---|---|
| [SEC-01](#sec-01) | Critical | Exact GPS of people who post asks, community posts or stories is public | Anyone, no login |
| [SEC-02](#sec-02) | Critical | "Anonymous" asks return the author's user ID | Anyone, no login |
| [SEC-03](#sec-03) | Critical | Any user's location can be triangulated through the profile API | Any account |
| [SEC-04](#sec-04) | High | Service providers can be tracked as they move | Anyone, no login |
| [SEC-05](#sec-05) | High | A chat participant can hand the whole chat history to a third person | Any account |
| [SEC-06](#sec-06) | High | Any seller's stock can be set to zero through a fake booking | Any account |
| [SEC-07](#sec-07) | High | Products can be injected into another shop's storefront, at any price | Any account with a provider profile |
| [SEC-08](#sec-08) | High | Fake "Verified answer" on any shop's Q&A | Any account |
| [SEC-09](#sec-09) | High | Chat messages can pose as any business or as STRYT Support | Any account |
| [SEC-10](#sec-10) | High | Staff with one narrow permission get payment and address access | Any active staff member |
| [SEC-11](#sec-11) | High | The account PIN and seller passwords can be overwritten without knowing them | Anyone holding a signed-in session |
| [SEC-12](#sec-12) | High | The 30-day account deletion grace period can be skipped | Anyone holding a signed-in session |
| [SEC-13](#sec-13) | High | Another person's ID documents can be submitted as your own, and deleted | Any account with a listing |
| [SEC-14](#sec-14) | High (conditional) | Account pre-hijacking through an unconfirmed phone number | Unauthenticated, if a dashboard setting allows it |
| [SEC-15](#sec-15) | Medium | Fake group deals can be attached to another shop | Any account |
| [SEC-16](#sec-16) | Medium | Loyalty stamps can be self-awarded without visiting | Any account |
| [SEC-17](#sec-17) | Medium | A shop's pending relocation coordinates are public and unmasked | Anyone, no login |
| [SEC-18](#sec-18) | Medium | UPI IDs are public even when the seller hides their phone | Anyone, no login |
| [SEC-19](#sec-19) | Medium | The verified badge survives a complete rename | Any verified seller |
| [SEC-20](#sec-20) | Medium | A suspended provider can delete the profile and come back active | Suspended provider |
| [SEC-21](#sec-21) | Medium | An admin's login ID resolves to their email address | Anyone, no login |
| [SEC-22](#sec-22) | Medium | The client chooses the price of provider bookings | Any account |
| [SEC-23](#sec-23) | Medium | Close-friends and hidden-from lists are readable on stories | Story viewers, incl. no login |
| [SEC-24](#sec-24) | Medium | How each person voted in every poll is public | Anyone, no login |
| [SEC-25](#sec-25) | Medium | iOS over-the-air updates are unsigned and publish on every push to `main` | Whoever gains repo, bucket or service-key access |
| [SEC-26 to SEC-41](#low-findings) | Low | 16 hardening items | Various |

## Critical

<a id="sec-01"></a>

### SEC-01. Exact GPS of people who post asks, community posts or stories is public

**Where**

- The app saves the poster's raw device coordinates: [AskCompose.tsx:296-303](../../../src/screens/requests/AskCompose.tsx#L296), [CommunityCompose.tsx:312-313](../../../src/screens/CommunityCompose.tsx#L312), [StoryCompose.tsx:284-305](../../../src/screens/StoryCompose.tsx#L284).
- `anon` has table-level `SELECT`, which includes `lat`, `lng` and `geom`: [schema:22534](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22534) (`requests`), [schema:22212](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22212) (`community_posts`), [schema:22570](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22570) (`stories`).
- The read policies filter rows but not columns: [schema:21863](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21863), [schema:21391](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21391), [schema:21896](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21896). The restrictive policies on posts and stories only check seller feature flags and return true for user-authored rows: [schema:17127](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L17127).

**How it is abused.** One request, no account:

```http
GET /rest/v1/requests?select=requester_user_id,title,lat,lng
apikey: <the publishable key from the app bundle>
```

The UI shows "2 km away". The API returns the point the phone was at, to within meters. Most people post from home, so this is a downloadable list of home addresses linked to user IDs.

**Fix.** Round at the database, the way listings already are in [20261215130000](../../../supabase/migrations/20261215130000_privacy_verification_notes_and_retention_cleanup.sql): a `BEFORE INSERT OR UPDATE` trigger on the three tables that rounds `lat`/`lng` to 2 decimals (about 1 km) and rebuilds `geom` for user-authored rows. Doing it in the database also covers app versions already installed. Then backfill existing rows, after taking a restore point. Rounding only in the client does not fix this.

**Done when.** On staging, an `anon` read of a newly posted ask, post and story returns coordinates with at most 2 decimals, and no existing row returns more.

<a id="sec-02"></a>

### SEC-02. "Anonymous" asks return the author's user ID

**Where**

- Anonymity is applied while rendering, in the client: [requestService.ts:143-144](../../../src/services/engagement/requestService.ts#L143).
- The row itself carries `requester_user_id` ([schema:1289](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L1289)) and is readable by `anon` with no condition on `is_anonymous` ([schema:21863](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21863), [schema:22534](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22534)).

**How it is abused.** Query `requests?is_anonymous=eq.true&select=title,requester_user_id`, then open that user ID's public profile. Someone who posted "need a lawyer for a divorce" anonymously is named. Combined with SEC-01, they are named and located.

**Fix.** The author of an anonymous ask must not be in any client-readable column. Keep the owner mapping in a private table with an owner-only RPC (or serve asks through a view that nulls the column and revoke direct column access). Check notification metadata and Realtime payloads for the same ID in the same change. This needs a client change on web and mobile, so plan the rollout.

**Done when.** No `anon` or other-user query, RPC, notification or Realtime event yields the author of an ask with `is_anonymous = true`, and the author can still edit and close it.

<a id="sec-03"></a>

### SEC-03. Any user's location can be triangulated through the profile API

**Where**

- `get_public_profile` returns the distance, to 0.1 km, between the caller's stored coordinates and the target's exact stored coordinates: [schema:10787-10792](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L10787). It does not check the target's `location_public`, and the distance is not withheld for blocked users.
- The caller can set their own coordinates to anything: policy [schema:22027](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22027), `UPDATE` grant [schema:22646](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22646), no guard on `lat`/`lng`.
- The target's coordinates are refreshed from their GPS whenever they open the app: [AppProvider.tsx:361](../../../src/store/AppProvider.tsx#L361), [userService.ts:300-307](../../../src/services/core/userService.ts#L300).

**How it is abused.** Set my location to point A, call the function with the victim's ID, read the distance. Repeat from B and C. Three circles intersect at the victim. It works on people who never posted anything, who have location sharing off, and who have blocked the attacker.

**Fix.** Return `distance_km` only when the target has `location_public = true` and neither side has blocked the other, compute it from rounded coordinates, and return a band ("under 1 km", "1 to 3 km") instead of a number. Audit any other RPC that returns a distance to a person at the same time.

**Done when.** On staging, the function returns no distance for a target with location off, and none for a blocked pair.

## High

<a id="sec-04"></a>

### SEC-04. Service providers can be tracked as they move

**Where**

- Every app open where the person has moved 250 m writes their live GPS into their `providers` row: [userService.ts:309](../../../src/services/core/userService.ts#L309), triggered from [AppProvider.tsx:357-361](../../../src/store/AppProvider.tsx#L357).
- Active provider rows are public: [schema:21774](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21774), [schema:22488](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22488).
- The masking trigger publishes the exact value when `location_public` is true and a 2-decimal value (about 1 km) when it is false: [20261215130000](../../../supabase/migrations/20261215130000_privacy_verification_notes_and_retention_cleanup.sql).

**How it is abused.** Read `providers?id=eq.<id>&select=lat,lng` every few minutes. A plumber who turned "show my location" on for customers to find them is broadcasting their movements; one who left it off is broadcasting their neighborhood.

**Fix.** Remove the provider write from `autoSyncLocation` and `setLocation`. A provider's listed location should change only when they deliberately set a service location. Add a server-side guard too, because installed app versions will keep sending the write.

**Done when.** Changing a provider's device location and reopening the app leaves their public row unchanged.

<a id="sec-05"></a>

### SEC-05. A chat participant can hand the whole chat history to a third person

**Where.** The update policy only requires that the caller is still one of the two participants after the update: [schema:21406-21408](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21406). Nothing freezes `participant_a` or `participant_b`. Messages are readable by whoever is a participant now: [schema:21566](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21566).

**How it is abused.** A and B have a private chat. A sends `PATCH /rest/v1/conversations?id=eq.<id>` with `{"participant_b":"<C>"}`. C can now read every message B ever wrote there, and B is locked out of their own conversation.

**Fix.** A `BEFORE UPDATE` trigger that rejects changes to the participant and entity-identity columns for client roles.

**Done when.** That `PATCH` fails on staging, while read receipts and other legitimate conversation updates still work.

<a id="sec-06"></a>

### SEC-06. Any seller's stock can be set to zero through a fake booking

**Where**

- `appointment_create` verifies that item IDs belong to the target only for business targets with items supplied: [schema:5069-5082](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L5069). Provider bookings, and non-delivery business bookings that pass a `p_package_id` (items are built at [schema:5157](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L5157), after the check), are not verified.
- It then calls `reserve_catalog_items`: [schema:5172](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L5172), which looks the item up by ID alone, with no owner condition: [schema:16441-16442](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L16441).

**How it is abused.** Create a provider profile (they can start `ACTIVE`, [schema:11455](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L11455)), book it with a competitor's product ID and a quantity equal to their stock. The competitor's product shows out of stock. Repeatable across every finite-stock item in the app. Cancelling restocks, so the same path can be probed for inflating stock.

**Fix.** Pass the booking's target into the reservation and require `catalog_items.business_id` or `provider_id` to match it. Validate quantities for provider bookings with the same bounds as business bookings.

**Done when.** A booking against seller A that names seller B's item fails and leaves B's stock unchanged.

<a id="sec-07"></a>

### SEC-07. Products can be injected into another shop's storefront, at any price

**Where.** The `catalog_items` policy accepts a row if the caller owns the business **or** the provider on it: [schema:21337-21341](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21337). Nothing requires only one of the two to be set. Order pricing trusts any item whose `business_id` is the shop: [schema:5082](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L5082).

**How it is abused.** Insert `{"business_id":"<victim shop>","provider_id":"<my provider>","price":1,...}`. The policy passes because of `provider_id`. The item appears in the victim's catalog, and an order for it is priced by the server at ₹1.

**Fix.** Add `CHECK (num_nonnulls(business_id, provider_id) = 1)` and split the policy so each branch authorizes only its own owner column. Count existing rows that violate the constraint before applying it.

**Done when.** That insert fails, and no existing row has both columns set.

<a id="sec-08"></a>

### SEC-08. Fake "Verified answer" on any shop's Q&A

**Where.** The insert policy checks only the asker: [schema:21284](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21284). `answer` and `answered_at` are ordinary columns ([schema:380](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L380)) and no trigger clears them on insert. The shop page renders any non-empty answer under a badge reading "Verified answer": [BusinessDetail.tsx:1374-1387](../../../src/screens/business/BusinessDetail.tsx#L1374).

**How it is abused.** Insert a question with the answer already filled in: "Q: Do you take advance booking? A: Yes, pay ₹500 to `scammer@upi`". It appears on the real shop's page, marked as their verified answer.

**Fix.** A `BEFORE INSERT` trigger that sets `answer` and `answered_at` to null for client roles. Answers go only through the owner or scoped-staff path.

**Done when.** An insert with `answer` set is stored with `answer` null.

<a id="sec-09"></a>

### SEC-09. Chat messages can pose as any business or as STRYT Support

**Where.** The insert policy checks the sender and the conversation and nothing else: [schema:21557](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21557). `entity_name`, `entity_id`, `entity_avatar`, `staff_alias`, `sender_role`, `kind` and `meta` are client-supplied, and `messages` has no `BEFORE INSERT` trigger. The chat screen draws a store badge with whatever name arrived: [ChatThread.tsx:482-486](../../../src/screens/chat/ChatThread.tsx#L482).

**How it is abused.** Message anyone with `entity_name: "STRYT Support"` and "Your account is on hold, pay the verification fee here". In an app where people pay each other by UPI, this is the most direct phishing path. A remote `image_url` in the same message also reports the reader's IP address to the sender.

**Fix.** Stamp the identity columns server-side: allow a business or provider identity only when `auth.uid()` owns or holds the right scope on `entity_id`, and take the name and avatar from that listing. Restrict message images to the app's own storage host.

**Done when.** A forged `entity_name` is rejected or overwritten, and a real shop owner's replies still show their shop name.

<a id="sec-10"></a>

### SEC-10. Staff with one narrow permission get payment and address access

**Where.** `has_business_access` is true for **any** active staff session and never looks at scopes: [schema:11585-11592](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L11585). It is the authorization check for:

- confirming a group-deal deposit: [schema:6601](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L6601)
- rejecting a deposit: [schema:6767](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L6767)
- listing redemption token codes: [schema:6877](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L6877)
- reading pledges, including delivery addresses and payment references: [schema:21230](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21230)
- reading tokens: [schema:21235](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21235)
- posting and deleting the shop's stories, through `can_manage_business`: [schema:7570](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L7570), [schema:21886](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21886)

**How it is abused.** An owner gives a part-time hire access to the queue screen only. That hire can mark payments received, read customers' home addresses, take redemption codes and delete the shop's stories.

**Fix.** Replace each call with `has_business_scope(business_id, uid, '<the scope this action needs>')`. Decide the scope for each call site explicitly; do not swap them all for one.

**Done when.** A queue-only staff session is refused on every item above and the owner is not.

<a id="sec-11"></a>

### SEC-11. The account PIN and seller passwords can be overwritten without knowing them

**Where.** `switch_pin_hash`, `business_password_hash`, `provider_password_hash` and the recovery-answer columns live on `users` ([schema:1542](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L1542), [schema:1545](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L1545)). Users can update their own row ([schema:22027](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22027), [schema:22646](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22646)), and the guard trigger protects only `rating_avg`, `rating_count` and `admin_login_id`: [20261214160000:184](../../../supabase/migrations/20261214160000_client_write_guards.sql#L184).

**How it is abused.** These secrets exist to stop someone who already has the signed-in phone. That person can `PATCH` the hash to null, or to a hash of their own choosing, and walk through the lock. The RPCs that ask for the current PIN first are bypassed entirely.

**Fix.** Freeze these columns for client roles in `private.keep_server_owned_columns`. The existing `SECURITY DEFINER` RPCs that set them run as their owner and keep working.

**Done when.** A direct `PATCH` of each column leaves it unchanged, and set / change / reset through the app still works.

<a id="sec-12"></a>

### SEC-12. The 30-day account deletion grace period can be skipped

**Where.** Users insert their own deletion request ([schema:21712](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21712)) and `created_at` is client-settable: only a default, no trigger ([schema:1096](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L1096)). The restrictive insert policy checks status and lease, not the date ([schema:21702](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21702)). The purge function takes the oldest request and computes eligibility from that column: [purge-deleted-accounts:441-463](../../../supabase/functions/purge-deleted-accounts/index.ts#L441).

**How it is abused.** Insert a deletion request dated 40 days ago, then call the self-serve purge. The account and its data are deleted immediately and permanently. Anyone who gets a session (a borrowed phone, a stolen token) can destroy the account before the owner notices, and production has no restorable backups.

**Fix.** A trigger that forces `created_at := now()` on insert and freezes it on update for client roles. Check production for existing pending rows whose `created_at` does not match their real insert time before the next purge run.

**Done when.** A backdated insert is stored with the current time and the purge refuses it as inside the grace period.

<a id="sec-13"></a>

### SEC-13. Another person's ID documents can be submitted as your own, and deleted

**Where**

- `verification_documents` holds storage paths in the publicly readable listing rows: [schema:469](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L469), [schema:1198](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L1198), grants [schema:22182](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22182), [schema:22488](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22488). Owners can set the column to any strings.
- The reviewer function signs whatever paths the row lists, with the service key: [verification-review:167-173](../../../supabase/functions/verification-review/index.ts#L167).
- Both deletion paths remove whatever paths the row lists, with the service key and no ownership check: [admin-delete-profile:86-88](../../../supabase/functions/admin-delete-profile/index.ts#L86), [purge-deleted-accounts:151-153](../../../supabase/functions/purge-deleted-accounts/index.ts#L151), including the 30-day sweep at [purge-deleted-accounts:220-245](../../../supabase/functions/purge-deleted-accounts/index.ts#L220).

**How it is abused.** Read a real shop's document paths from the public API and put them in my own listing. The admin reviewing me is shown that shop's genuine ID documents, which can get me verified. When my listing is later rejected or deleted, the server deletes the victim's files for me.

**Fix.** Require every path to sit under the listing owner's own `<uid>/` folder, enforced in a database trigger **and** re-checked in both functions before signing or deleting. Move the column out of publicly readable rows.

**Done when.** Writing another user's path is rejected, and both functions skip a foreign path that is already stored.

<a id="sec-14"></a>

### SEC-14. Account pre-hijacking through an unconfirmed phone number (conditional)

**Where.** After Firebase verifies the OTP, the bridge finds the Supabase user with `auth_user_id_by_phone` ([firebase-phone-auth:176-183](../../../supabase/functions/firebase-phone-auth/index.ts#L176)), which matches on `auth.users.phone` and never checks `phone_confirmed_at`: [schema:6068-6073](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L6068). If the account exists, it sets the password and signs the caller into it: [firebase-phone-auth:220-224](../../../supabase/functions/firebase-phone-auth/index.ts#L220).

**Condition.** Exploitable only if Supabase Auth lets someone create a user with, or change a user to, a phone number they have not verified. That is a dashboard setting and could not be seen from the code.

**How it is abused (if the condition holds).** The attacker registers an account with the victim's number first and attaches their own Google login to it. Weeks later the victim signs up with a real OTP and is placed inside the attacker's account. The attacker still has access through Google.

**Check now (two minutes).** Supabase dashboard, production project, Authentication, Sign In / Providers, Phone: phone confirmations must be **on**, and public phone sign-up should not be possible.

**Fix.** Add `phone_confirmed_at is not null` to the lookup and handle the unconfirmed-collision case in the bridge (release the number from the unverified row, then create the real account). Count existing production users with a phone and no `phone_confirmed_at` first, or legitimate people get locked out.

## Medium

<a id="sec-15"></a>

### SEC-15. Fake group deals can be attached to another shop

[schema:21241-21243](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21241): the write policy passes when `owner_user_id` is the caller, with any `business_id`. An attacker can publish an active deal under someone else's shop and receive the notifications for customers who pledge to it. **Fix:** require ownership of, or the `catalog` scope on, `business_id` whenever it is set.

<a id="sec-16"></a>

### SEC-16. Loyalty stamps can be self-awarded without visiting

[schema:11845-11863](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L11845): `increment_stamp` checks only that the caller is stamping themselves, with no proof of a visit and no rate limit. The QR code is a static card ID ([QrScannerSheet.tsx:43-44](../../../src/components/QrScannerSheet.tsx#L43)). Ten API calls earn the reward. **Fix:** have the shop issue the stamp, or require a short-lived signed code from the shop's device, with a per-day cap.

<a id="sec-17"></a>

### SEC-17. A shop's pending relocation coordinates are public and unmasked

A relocation request writes exact coordinates to `pending_lat` / `pending_lng` ([businessService.ts:719-720](../../../src/services/marketplace/businessService.ts#L719), [schema:470](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L470)). `private.sync_listing_privacy` masks `lat` / `lng` but not these, so a home-run business with its location hidden publishes its new address the moment it asks to move. **Fix:** keep pending coordinates in `listing_private_contacts` or a private table.

<a id="sec-18"></a>

### SEC-18. UPI IDs are public even when the seller hides their phone

`upi_id` is on the publicly readable listing rows ([schema:459](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L459), [schema:1189](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L1189)) and is not masked. A UPI ID is very often `<mobile number>@bank`, so "hide my phone" does not hide the phone, and every seller's UPI ID can be harvested in one query. **Fix:** serve it only through the payment RPCs, to a customer with a booking or order that needs paying.

<a id="sec-19"></a>

### SEC-19. The verified badge survives a complete rename

[schema:9959-9978](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L9959) stops a seller from granting themselves the badge, but nothing removes it when the name, category or photos change. A seller can get verified as "Ramesh Electricals", rename to a trusted clinic's name, and keep the tick. **Fix:** a change to identity fields on a verified listing moves it back to review.

<a id="sec-20"></a>

### SEC-20. A suspended provider can delete the profile and come back active

Owners can delete their provider row ([schema:21768](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21768)) and insert a new one ([schema:21771](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21771)) that may start as `ACTIVE` ([schema:11455](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L11455)). Suspension is undone in two API calls. **Fix:** block client deletion of a suspended row, and block new active listings for an owner with an unresolved suspension.

<a id="sec-21"></a>

### SEC-21. An admin's login ID resolves to their email address

`resolve_admin_email` is callable without logging in ([schema:20106](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L20106)) and returns the admin's auth email for a correct login ID ([schema:16539-16542](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L16539)). The lockout is per guessed ID, so guessing many different IDs is unthrottled, and each new guess inserts a row. **Fix:** do the ID-to-email step server-side inside the sign-in call, never return the email, and rate-limit by IP.

<a id="sec-22"></a>

### SEC-22. The client chooses the price of provider bookings

`appointment_create` starts from the client's `p_package_price` ([schema:4980](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L4980)) and replaces it with catalog prices only for business bookings with items ([schema:5069-5087](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L5069)). For provider bookings the client's `unit_price` or package price becomes the booking's amount, which later feeds the payment quote. **Fix:** price provider bookings from the provider's own packages or catalog on the server, or mark the amount "to be confirmed" until the provider sets it.

<a id="sec-23"></a>

### SEC-23. Close-friends and hidden-from lists are readable on stories

`allowed_user_ids` and `hidden_user_ids` are columns on `stories` and come back with `select *` to anyone who can see the story ([schema:21896](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21896), [schema:22570](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22570)); `stories_nearby` returns whole rows too ([schema:17999](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L17999)). Viewers learn who the author hid the story from. **Fix:** move audience lists to an author-only table and evaluate them in the policy.

<a id="sec-24"></a>

### SEC-24. How each person voted in every poll is public

The read policy on `poll_votes` is `USING ((true OR true))` ([schema:21645-21646](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21645)), `anon` has `SELECT` ([schema:22424](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22424)), and each row holds `user_id` with `option_id`. The UI shows only totals. **Fix:** restrict row reads to the voter and serve totals through an aggregate function. The client counts rows itself at [communityService.ts:332](../../../src/services/engagement/communityService.ts#L332), so it changes in the same release.

<a id="sec-25"></a>

### SEC-25. iOS over-the-air updates are unsigned and publish on every push to `main`

The publisher computes a SHA-256 and puts it in a manifest next to the bundle, with no signature ([publish-ota-update.mjs:73-90](../../../scripts/publish-ota-update.mjs#L73)). iOS applies updates automatically ([capacitor.config.ts:72](../../../capacitor.config.ts#L72)), and the workflow runs on push to `main` ([ota-release.yml:4](../../../.github/workflows/ota-release.yml#L4)). Whoever can write to the bucket, the repo, or obtain the service key can run code on installed iPhones. A checksum does not help, because they can replace it too. **Fix:** enable Capgo bundle signing with the public key in the app and the private key in a protected GitHub environment that requires approval.

## Low findings

| ID | Finding | Where | Fix |
|---|---|---|---|
| SEC-26 | Blind SSRF: a user can register any URL as a web-push endpoint, and the server will POST to it | [schema:21780](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L21780), [send-push:433](../../../supabase/functions/send-push/index.ts#L433) | Allowlist the known push services' HTTPS hosts |
| SEC-27 | Private quote prices can be inferred by diffing the category average before and after adding quotes of your own | [ai-assist:68-92](../../../supabase/functions/ai-assist/index.ts#L68) | Require a minimum number of distinct providers and coarsen the output |
| SEC-28 | Support-email rate limit fails open: if the rate check errors, the mail is sent | [send-support-email:110](../../../supabase/functions/send-support-email/index.ts#L110) | Refuse when the check errors |
| SEC-29 | Phone-auth CORS trusts every `*.vercel.app` site, and the IP limit falls back to the client-controlled first `X-Forwarded-For` hop | [firebase-phone-auth:68](../../../supabase/functions/firebase-phone-auth/index.ts#L68), [lib.ts:86](../../../supabase/functions/firebase-phone-auth/lib.ts#L86) | Allowlist this project's own deployment hosts; use the last trusted hop |
| SEC-30 | Raw exception text is returned to unauthenticated callers | [app-update:134](../../../supabase/functions/app-update/index.ts#L134) | Log it, return a fixed message |
| SEC-31 | `claim_first_admin` makes any signed-in caller an admin whenever no admin row exists (fresh environment, or after the last admin is removed) | [schema:8062](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L8062) | Revoke from `authenticated`; bootstrap admins with the service key |
| SEC-32 | Shop staff-login lockout is counted per calling account, so new free accounts give unlimited password guesses | [schema:7174](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L7174) | Count failures per shop login ID as well |
| SEC-33 | Admin search RPCs return whole `users` rows, including PIN and password hashes, to the admin browser | [schema:3762](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L3762), [schema:3706](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L3706) | Return an explicit column list |
| SEC-34 | View, call and directions counters can be inflated without limit, and each view inserts a log row | [schema:6893-6909](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L6893), [schema:6915](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L6915) | Deduplicate per user and day |
| SEC-35 | PG resident invite codes are 6 characters from non-cryptographic `random()`, with no attempt limit on acceptance | [20261206010000:741](../../../supabase/migrations/20261206010000_pg_stay_and_residents.sql#L741), [schema:14662](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L14662) | Generate with `gen_random_bytes` and rate-limit acceptance |
| SEC-36 | Delivery proof "photo" accepts any HTTPS host as long as the URL contains the rider's folder path, and it is rendered as a link to the customer | [schema:9729](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L9729), [DeliveryNotificationCard.tsx:57](../../../src/components/delivery/DeliveryNotificationCard.tsx#L57) | Compare against the full storage origin |
| SEC-37 | Service worker opens a notification's `deepLink` without checking that it is same-origin | [sw.js:142](../../../src/sw.js#L142) | Resolve against `self.location.origin` and reject other origins |
| SEC-38 | Android FileProvider exposes the root of external storage as a shareable path (provider itself is not exported) | [file_paths.xml:3](../../../android/app/src/main/res/xml/file_paths.xml#L3) | Narrow to the specific subdirectory used |
| SEC-39 | A third-party GitHub Action with write access to releases is pinned to a movable tag | [android-release.yml:228](../../../.github/workflows/android-release.yml#L228) | Pin to a full commit SHA |
| SEC-40 | `npm audit --omit=dev` reports one moderate advisory (`protobufjs`, transitive) | [package-lock.json](../../../package-lock.json) | Update the parent package or add an override |
| SEC-41 | `anon` and `authenticated` hold `TRUNCATE`, `TRIGGER` and `REFERENCES` on public tables. PostgREST does not expose these today, but `TRUNCATE` ignores row-level security | for example [schema:22644-22646](../../../supabase/snapshots/2026-12-15_post_20261215_privacy.sql#L22644) | Revoke all three from both roles, including in default privileges |

## Suggested order of work

1. **Today, no code:** check the phone-confirmation setting for SEC-14, and take a manual restore point.
2. **Before public release:** SEC-01, SEC-03, SEC-04 (location), then SEC-12 (irreversible deletion), then SEC-02 (needs a client release).
3. **Next:** the remaining High findings. SEC-05, SEC-07, SEC-08, SEC-11 are each a small migration. SEC-06, SEC-09, SEC-10, SEC-13 need more testing.
4. **Then:** Medium, then Low.

One finding per migration, staging first, with a test that fails before the fix and passes after. The ready-to-paste prompt for this is in [SECURITY_AUDIT_PROMPT.md](./SECURITY_AUDIT_PROMPT.md).

## Handoff for the mobile agent

`mobile/` belongs to the native agent, so nothing there was edited. This was a targeted read (token storage, auth client, deep links, external URL handling, location writes), not a full audit of that app.

- **SEC-04 also exists in mobile.** The same live-GPS write into `providers` is at [userService.ts:329](../../../mobile/src/core/services/core/userService.ts#L329) and [userService.ts:350](../../../mobile/src/core/services/core/userService.ts#L350).
- **SEC-02, SEC-23 and SEC-24 will need mobile changes** when the server stops returning those columns or rows. Coordinate before the migrations reach production.
- **Low:** any `http(s)` link outside `stryt.in` arriving as a deep link is opened in the browser with no confirmation: [deepLinkParser.ts:28-32](../../../mobile/src/core/lib/deepLinkParser.ts#L28), [deepLinkRouter.ts:22-24](../../../mobile/src/navigation/deepLinkRouter.ts#L22).
- **Already good:** auth tokens are stored in Keychain/Keystore through `expo-secure-store`, and the Supabase client uses PKCE.

## Checked and found safe

Recorded so the next reviewer does not spend time re-deriving them, and so a regression is noticeable.

- A user cannot make themselves an admin by editing `roles` (`enforce_role_privilege_guard`). SEC-31 is the only bootstrap exception found.
- A business owner cannot self-activate a pending business, transfer ownership from the client, or set their own verification to approved.
- Rating averages and counts are server-owned; a review cannot be written for your own listing, and an owner reply cannot be forged.
- Granting or changing staff access is owner-gated (`grant_business_access`, `grant_team_member_access`, `update_team_member_scopes`, `decide_business_session`). SEC-10 is about what an existing grant allows.
- Live location sharing RPCs check the share or grant (`get_shared_location`, `get_live_share`, `respond_location_share`). SEC-03 and SEC-04 go around them, not through them.
- Delivery handoff codes are excluded from readable columns, and `confirm_handoff` is agent-only and rate-limited.
- Agreement payment RPCs set the amount server-side and check the parties. SEC-22 is specific to appointment creation.
- `admin_*` RPCs check the admin role. `SECURITY DEFINER` functions set `search_path`.
- Upload buckets have MIME and size limits since [20261214170000](../../../supabase/migrations/20261214170000_abuse_limits.sql), which the apply log records as applied to production.
- No raw-HTML sink fed by user content was found in the web app; Markdown rendering is used for bundled documents.
- The web app uses PKCE and ships a CSP and `X-Frame-Options: DENY`. Android has `allowBackup=false` and WebView debugging off.
- Firestore rules deny all client access.
- No live credentials were found in tracked files or in git history for the patterns searched (Supabase secret and service-role keys, GitHub, Supabase access and Sentry tokens).
