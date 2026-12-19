# Play Console — Data safety form (copy/paste)

**App:** STRYT · `in.stryt.app`
**Prepared:** 4 August 2026 · derived from the shipping code, not from memory
**Revised:** 18 September 2026 — see *What changed on 18 September* at the end. Two answers changed
(search history, and the deletion answer's precondition); the rest are corrected justifications.
**Revised:** 19 December 2026 — STRYT AI added (see *What changed on 19 December* at the end). No answer changes.
**Privacy policy URL:** `https://stryt.in/legal/privacy-policy`
**Account deletion URL:** `https://stryt.in/legal/account-deletion`

Every row cites the code or schema that justifies it, so this stays honest and
re-auditable when the app changes. **If you remove a feature, update this file
and the Console form together** — a Data safety answer that no longer matches the
binary is a policy violation, not a paperwork slip.

---

## 0. The three global questions

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** — all traffic is HTTPS/TLS (Supabase, Firebase, Mapbox); CSP in `vercel.json` blocks any non-HTTPS destination |
| Do you provide a way for users to request that their data is deleted? | **Yes** — `https://stryt.in/legal/account-deletion`, plus in-app **Account → Delete account** |

> **Precondition for the "Yes" above — met (checked 2026-10-24).** The 30-day purge is done by the
> `purge-deleted-accounts` edge function. It is **deployed and ACTIVE in production (version 8)**, and the
> daily `Purge deleted accounts` GitHub workflow runs green. Re-check both if either is ever changed.

**Data deletion type:** *Account deletion and data deletion.*
STRYT deletes uploads and anonymises the user record; the retained-data
exceptions are documented in `legal/data-retention-policy.md` §3.4.

---

## On sharing — every answer is "No"

Play counts data as **shared** only when it is transferred to a **third party**. Two exclusions cover
everything STRYT does, so no data type is declared as shared:

- **Service providers acting for us** (Supabase, Firebase, Mapbox, Sentry, TypeSafe, Google Gemini API for STRYT AI — §10) are not third
  parties for this question.
- **Transfers the user starts** are excluded: a post or review they publish, a message they send, a live
  location they share with a contact they picked. The visibility toggles (`show_phone_publicly`,
  `show_name_publicly`) are privacy controls over that user-initiated publication, not a separate transfer.

Earlier drafts of this file answered "Yes" for name, phone, photos, messages, user-generated content and
precise location, reasoning that other users can see them. That was the cautious reading, not the rule Play
states; the filed answers use the rule.

---

## 1. Location

| Field | Approximate location | Precise location |
|---|---|---|
| Collected | **Yes** | **Yes** |
| Shared | No | No — see "On sharing" below |
| Processed ephemerally | No | No |
| Required or optional | **Optional** | **Optional** |
| Purposes | App functionality; Personalisation | App functionality |

**Why:** `users.lat` / `users.lng` store a last-known position for nearby
discovery (`neighborhood_today`, map/Explore). Live share streams position
while active — `ACCESS_BACKGROUND_LOCATION` +
`FOREGROUND_SERVICE_LOCATION` in `android/app/src/main/AndroidManifest.xml:89-91`,
driven by `src/lib/backgroundLocation.ts`. Delivery uses the same
mechanism: while a delivery is under way the delivery partner's position is reported
to the shop (`DeliveryTrackingRunner`, `update_delivery_position`), and the server turns
it into a "minutes away" figure for the customer. Only the latest position is kept
(no trail) and a database trigger erases it when the delivery or run ends. Customers
never receive coordinates (`my_delivery_progress`, `get_tracking`).

**Recipients to describe in the privacy policy and in-app disclosure:** precise location is shared **with other
users the person chooses** — the contacts they start a My People live share
with, and — for a delivery partner — the shop they are delivering for. The customer is
shown an arrival time, not a location. It is **not** shared with advertisers, data brokers, or analytics providers.

> STRYT stores only the *last known* position, not a movement history. Say so in
> the "data usage and handling" free text — it is true (`DataSettings.tsx`
> repeats the same claim to users) and it materially reduces reviewer concern.

> **Decided 18 Sept 2026 (D19):** background location stays for live share and is declared, so the
> declaration below applies. The rows above would have been the same either way — precise location is
> collected in the foreground too.

**Background location declaration:** required separately under App content →
Sensitive permissions. See `BACKGROUND_LOCATION_DECLARATION.md` in this folder —
it needs a demo video. It covers **two** features: My People live
share and delivery (updated 2026-10-24 — delivery ships in this release).

---

## 2. Personal info

| Data type | Collected | Shared | Optional? | Purposes | Source |
|---|---|---|---|---|---|
| Name | **Yes** | No | Required | App functionality; Account management | `users.name`, `users.alias` |
| Email address | **Yes** | No | **Optional** | App functionality; Account management | `users.email` — present for Google sign-in; absent for phone sign-in (users may sign in with either; see `src/lib/authErrors.ts` / `authService.ts`) |
| User IDs | **Yes** | No | Required | App functionality; Account management | `users.id`, `users.admin_login_id` |
| Phone number | **Yes** | No | **Required** | App functionality; Account management (sign-in) | `users.phone` / `auth.users.phone` — onboarding requires it and phone sign-in uses it; the SMS code is sent and checked by Google Firebase Authentication (processor). Also used as shop/provider contact number |
| Address | **Yes** | No | **Optional** | App functionality; Personalisation | `users.area`, `users.city`, `users.unit_number` (society flat); delivery addresses `appointments.delivery_address_line`, `bulk_deal_pledges.delivery_address`, `request_me_toos.delivery_address`; a business's `address_line1` |
| Other info | **Yes** | No | **Optional** | App functionality; Fraud prevention, security and compliance; Account management | **the KYC documents (§9)**, plus recovery Q&A hashes and role passwords — stored **hashed** (`users.*_hash`) |

**Note on names:** STRYT has an alias/real-name split — a user can present an
alias publicly while their real name stays private. Declare the collection
honestly (name *is* collected); the visibility toggles are a privacy control, not
a reason to answer "No".

---

## 3. Financial info

| Data type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| Purchase history | **Yes** | No | **Optional** | App functionality |
| Other financial info | **Yes** | No | **Optional** (merchants only) | App functionality |

**Why:** orders, appointments, and deal/agreement records are stored. Merchants
may save a **UPI VPA** for their payment QR.

**Do not declare "Payment info" as shared.** As of this release the payment QR is
generated **on-device** (`src/components/ShareCard.tsx`, `qrcode.react`). It was
previously built by calling `api.qrserver.com` with the VPA in the URL, which
*would* have been third-party sharing. That call is gone and
`https://api.qrserver.com` has been removed from the CSP — if anyone
reintroduces it, this answer must change.

**STRYT processes no payments and holds no money** (Terms §13). There is no
payment processor to declare.

---

## 4. Photos and videos

| Data type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| Photos | **Yes** | No | **Optional** | App functionality |

**Why:** `CAMERA` permission (`AndroidManifest.xml:69`); avatars, posts, stories,
request photos, business/catalogue/portfolio images in the public `uploads`
bucket, and the optional
proof-of-delivery photo a delivery partner takes when a shop allows an order to be left at the door
(`delivery_record_proof`; visible to the partner, the customer and the shop).

---

## 5. Messages

| Data type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| Other in-app messages | **Yes** | No | **Optional** | App functionality |

Direct messages between users. Not shared with third parties.

---

## 6. App activity

| Data type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| App interactions | **Yes** | No | Required | App functionality; Analytics |
| Other user-generated content | **Yes** | No | **Optional** | App functionality |
| In-app search history | **Yes** | No | **Optional** | App functionality |

**Why:** inside the app, *App interactions* are the business/provider view counters
(`bump_business_metric`, `bump_provider_views`). *User-generated content* is reviews, ratings, vouches,
requests and stories, plus the questions a user types into the optional STRYT AI assistant (and the AI chat, if they choose to save it for 30 days).

**In-app search history — this was "No" and was wrong.** `src/screens/Search.tsx` lets a signed-in user save
a search, and `discoveryService.saveSearch` stores the query text with the coordinates it was made at
(`saved_searches`). Optional (only when the user saves one), deletable, never shared.

**Vercel Analytics / Speed Insights do not run inside the Android app.** They load their script from
`/_vercel/insights/script.js`, relative to the page. In the app the page is served from `https://localhost`
(Capacitor, `androidScheme: 'https'`) out of the local bundle, which has no such file, so the request 404s and
nothing is collected. They run on the **website** (stryt.in, hosted on Vercel) only. Checked 2026-09-18: the
built `dist/` has no `_vercel` directory.

---

## 7. App info and performance

| Data type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| Crash logs | **Yes** | No | Required | Analytics |
| Diagnostics | **Yes** | No | Required | Analytics |

**Crash logs:** the app's own `client_errors` table (`src/lib/monitoring.ts`), and **Sentry** when a
`VITE_SENTRY_DSN` is set at build time (`src/lib/sentry.ts` — without one it never loads). Sentry is a
service provider acting for STRYT, so this is not "sharing".

**Diagnostics:** the app version and user agent attached to each crash report. (Vercel Speed Insights runs on
the website only — see §6.)

**Worth saying in the handling notes:** before any report leaves the device, `src/lib/scrubPii.ts` removes
phone numbers, emails, Aadhaar/PAN, UPI handles, coordinates, tokens and OTPs — for both sinks. 26 tests
assert the values are absent from the output.

---

## 8. Device or other IDs

| Data type | Collected | Shared | Optional? | Purposes |
|---|---|---|---|---|
| Device or other IDs | **Yes** | No | **Optional** | App functionality; Developer communications |

**Why:** FCM registration tokens and web-push endpoints in `push_subscriptions`
(`src/lib/pushNotifications.ts:114`). Used only to deliver notifications the user
opted into. **Not** used for advertising or cross-app tracking.

**Optional, not required:** the app asks for notification permission first and registers only if it is granted
(`src/lib/pushNotifications.ts:23-27`), so a user who declines produces no token.

---

## 9. Identity documents (KYC)

Play has no dedicated "government ID" row — declare under **Personal info →
Other info**, and describe it in the free-text handling notes:

> Businesses and service providers who choose to get verified may upload
> identity or business-registration documents. These are stored in a **private**
> storage bucket (`verification-docs`, not publicly readable), are visible only
> to STRYT reviewers, are never shown to other users, and are deleted when the
> profile is deleted.

**Was that last sentence true?** Not until 18 September 2026. Both deletion functions cleaned only the public
`uploads` bucket, and every document in `verification-docs` outlived its account (ledger P15-001). Fixed in
`purge-deleted-accounts` and `admin-delete-profile`, but production gets the fix only when those functions are
deployed — so the sentence becomes true at that deploy, not before.

**"Visible only to STRYT reviewers" was checked on 2026-09-18:** the bucket is private on production and
staging, no storage policy lets any client role read it, and reviewers see a document only through a
short-lived signed URL minted by the `verification-review` function.

Collected **Yes** · Shared **No** · **Optional** · Purpose: **Fraud prevention,
security, and compliance** · Also tick **Account management**.

---

## 10. Third parties the app actually contacts

Sourced from the CSP `connect-src` in `vercel.json` — that list is the app's real
egress allowlist, so it is the correct place to audit this from.

| Host | What it receives | Declare as sharing? |
|---|---|---|
| `*.supabase.co` | Everything — this is STRYT's own backend (processor) | No — service provider |
| Firebase / Google Identity | Google sign-in; FCM push delivery | No — service provider |
| `api.mapbox.com`, `*.tiles.mapbox.com` | Map tiles; geocoding queries (coordinates / typed place text) | No — but disclose in handling notes |
| `tiles.openfreemap.org`, `*.tile.openstreetmap.org` | Map tile requests | No |
| `nominatim.openstreetmap.org`, `overpass-api.de` | Fallback reverse-geocoding coordinates | No |
| `api.open-meteo.com` | Coarse coordinates for the weather in the ambient header | No |
| `fonts.googleapis.com`, `fonts.gstatic.com` | Nothing user-specific — static CSS/font-file requests only, cached by the service worker | No |
| Vercel Analytics / Speed Insights | Aggregate page + performance events — **website only**, does not run in the app (§6) | No — analytics processor |
| Google Gemini API (called by the `stryt-ai` edge function on `api.stryt.in`, never directly by the app) | Only when a user uses STRYT AI and selects **Agree & send**: the question, recent AI chat text, photos the user picks (re-encoded, metadata removed), app language, form category names. No bookings, orders, payments or contact details | No — service provider, **provided the API key belongs to a Google Cloud project with billing enabled** (paid Gemini API terms: Google does not use prompts to improve its products). On the unpaid tier Google may use prompts to improve its products, which would make this sharing |
| Sentry (`*.ingest.sentry.io`) | Crash reports, scrubbed of personal data first — only when `VITE_SENTRY_DSN` is set | No — service provider |

None of these receive an advertising identifier, and STRYT ships **no ad SDK** —
answer **"No"** to the ads question in App content.

---

## 11. Answers that must stay "No"

Say no, and mean it — these are the ones that get apps pulled:

- **Health and fitness**, **Contacts**, **Calendar**, **SMS/Call logs**,
  **Audio files**, **Music files**, **Installed apps**, **Web browsing history**
- Any **"Data is shared for advertising or marketing"** purpose
- Any **"Data is sold to third parties"**

> Microphone and speech-recognition strings exist in `ios/App/App/Info.plist:64-67`
> for voice input, but there is **no `RECORD_AUDIO` permission in the Android
> manifest** — Android voice input runs through the browser Speech API. Do not
> declare audio collection for the Play listing.

---

## What changed on 18 September

| Section | Change | Why |
|---|---|---|
| §0 | Added a blocking precondition to the deletion answer | `purge-deleted-accounts` has never been deployed to production |
| §1 | Manifest line numbers; note on the background-location decision | Lines moved; the decision is still open |
| §2 | More sources for *Address* | Delivery and business addresses were missing from the justification |
| **§6** | **In-app search history: No → Yes (optional)** | Saved searches store query text and coordinates — an under-declaration |
| §6, §7 | Vercel scoped to the website | Its script cannot load inside the app |
| §7 | Sentry, and the PII scrubber | Both added in P14 |
| §9 | The deletion sentence was false until the P15-001 fix | Documents outlived accounts |
| §10 | Sentry row; Vercel marked website-only | As above |

## Historical filing on 20 September

Use the current table in section 2 for this release. Phone is required for onboarding and email is optional. Compare the live Console answers with the current build before submitting.

| Section | Change | Why |
|---|---|---|
| All | Every **Shared** answer → **No** | Service providers and user-initiated publication are both excluded from Play's definition (see "On sharing") |
| §2 | Email **required**, phone **optional** | Google is the only sign-in for v1.0, so every account has an email and no account needs a phone number |
| §2 | *Other info* now names the KYC documents, and adds *Fraud prevention, security and compliance* | Play has no "government ID" row (§9); verification is what the documents are for |
| §2, §1 | *Address* and *Approximate location* gain **Personalisation** | Both decide what is shown nearby |
| §3, §4, §5, §6 | Purchase history, photos, messages and user-generated content → **Optional** | The app works without booking, posting, chatting or uploading |
| §8 | Device IDs → **Optional**, plus *Developer communications* | No permission, no token; announcements are sent alongside activity alerts |
| §7 | Crash logs and Diagnostics stay **required** | There is no user switch for error reporting |

Filed by the owner on 2026-09-20. The store listing's summary read back: *"No data shared with third
parties"*, data encrypted in transit, deletion links to `https://stryt.in/legal/account-deletion`.

**Unchanged, and correct:** treating Supabase, Firebase, Mapbox, the map tile hosts, Nominatim, Overpass,
Open-Meteo and Vercel as service providers rather than "sharing". Play's definition of sharing excludes
transfers to a service provider processing data on your behalf. An earlier comparison
(`../DATA_SAFETY_DIFF.md`, 18 Sept) wrongly called three of those answers mistakes, and has been corrected.
Whether a free public service such as Nominatim counts as *your* service provider is a question for the lawyer
review; if in doubt, over-declaring is the safer error.

---

## What changed on 19 December

STRYT AI (optional assistant, `supabase/functions/stryt-ai`) sends the data listed in §10 to the Google Gemini
API. It adds no new data type: the text is *Other user-generated content* (§6) and the pictures are *Photos* (§4),
both already declared as collected, optional, for app functionality, not shared. AI usage counts are kept for 90
days for limits and cost (*App interactions*, §6). The privacy policy names Google (Gemini API) as a processor.
In the Console, re-check that Photos and Other user-generated content are still ticked as collected and
optional, with App functionality as a purpose, then save and submit. The answers stay the same as long as the
Gemini key stays on a billing-enabled project.
