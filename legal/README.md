# STRYT — Legal Documents

This folder contains STRYT's legal and policy documents, drafted from a direct reading of the STRYT codebase (frontend, the 72-table Supabase schema, Edge Functions, and configuration) so that each clause maps to functionality that actually exists in the product.

> **Status: Published 12 November 2026.** Operator identity is sourced from `operator.yaml`. Re-run `node scripts/apply-legal-operator.mjs` after edits.

## Documents

| Document | Purpose |
|---|---|
| [terms-and-conditions.md](terms-and-conditions.md) | Master Terms & Conditions (all 54 requested sections). The anchor document; everything else is referenced from it. |
| [TERMS_SUMMARY.md](TERMS_SUMMARY.md) | Plain-language summary of the Terms for everyday users. |
| [privacy-policy.md](privacy-policy.md) | DPDP Act 2023-aligned privacy notice; data categories mapped to the real schema. |
| [cookie-policy.md](cookie-policy.md) | Cookies & browser local-storage usage (STRYT relies mostly on local storage). |
| [refund-cancellation-policy.md](refund-cancellation-policy.md) | How refunds/cancellations work given STRYT holds no funds. |
| [merchant-terms.md](merchant-terms.md) | Additional terms for Business owners, Providers, and Delegated Users. |
| [acceptable-use-policy.md](acceptable-use-policy.md) | Enforceable rules on prohibited content, goods, and conduct. |
| [data-retention-policy.md](data-retention-policy.md) | Retention periods and the account/profile deletion + anonymisation process. |
| [grievance-redressal-policy.md](grievance-redressal-policy.md) | Grievance Officer and process (IT Rules 2021, DPDP, Consumer Protection). |
| [community-guidelines.md](community-guidelines.md) | User-friendly conduct expectations for the community surfaces. |
| [disclaimer.md](disclaimer.md) | Consolidated disclaimers (platform-not-party, no-warranty, verification, safety). |

## Laws considered

Indian Contract Act 1872; Information Technology Act 2000 and the IT (Intermediary Guidelines and Digital Media Ethics Code) Rules 2021; Digital Personal Data Protection Act 2023; Consumer Protection Act 2019 and its e-commerce rules; Payment and Settlement Systems Act 2007 and UPI/NPCI framework (relevant to why STRYT is **not** a payment system — it holds no funds); Arbitration and Conciliation Act 1996; GST law (as a Seller responsibility).

## Product facts these documents are built on (verified in code)

- **No money custody.** STRYT is not a payment gateway/aggregator/escrow. Payments are direct Customer to Seller via UPI deep-link/QR or cash; the app only records claim/confirm/reject **status** — including a "Pay any amount" custom payment with no booking attached and PG/Hostel rent or security-deposit ledger entries. No Razorpay/gateway is wired. Therefore **STRYT issues no refunds**.
- **Places to Visit.** Any signed-in user can submit a non-commercial point of interest (mountain/trek/sports venue/tourist spot/other) for the Map; it stays `PENDING` and visible only to the submitter and admins until a STRYT admin approves it.
- **Bulk Deals and Group Buys.** Businesses can post quantity-tiered wholesale offers ordered directly. Separately, a Customer's group-buy Request lets others pledge a quantity (non-binding, withdrawable); only the Request's initiator accepts a Quote on the pool's behalf, after which every pledger gets a redeemable QR claim pass paid for and collected in person at the Business — STRYT never pools or holds the money.
- **Paid features are dormant.** Pro plans, provider lead packs, boosts, wallet/loyalty/coupons, recurring subscriptions, and the society/gate-pass module exist in the schema/codebase but are **not available to users** — documented as such, not as live offerings.
- **AI.** The price suggestion is SQL aggregation of recent quotes (`ai-assist`, no external LLM). The separate, optional **STRYT AI** assistant (`stryt-ai` Edge Function) sends the user's question, recent AI chat, chosen photos (re-encoded), language and form category names to the Google Gemini API after a remembered first-send consent; it never sends bookings, orders, payments or contact details, and it never acts on its own. Covered in Privacy Policy ("Optional STRYT AI assistant", §8.2 processor list), Terms §23, Disclaimer §6, Data Retention §5 and Cookie Policy.
- **Auth** supports phone OTP and Google Sign-In via Firebase Authentication, with an explicit unticked clickwrap Terms + 18+ gate for both methods (`TermsAccept.tsx`); sign-in is required to use the app. Home delivery (`DELIVERY_AGENT_ENABLED`) is live with progress/ETA for customers and live rider coordinates visible only to the shop while a delivery is active.
- **Sensitive data:** optional KYC/verification documents (masked Aadhaar or business proofs) are uploaded and stored in `verification-docs`, reviewed manually, and raw files are automatically purged 30 days after the verification decision; exact location is used but only the **last-known** point is stored (no history); privacy-by-default (real name/contact/location private).
- **Deletion** = 30-day recoverable grace period, then anonymise user record (plus any linked PG resident record) + delete Auth identity + purge storage/KYC files; blocked while active deals exist; admin actions audit-logged; full customer deletion needs Super Admin + typed confirmation.
- **Integrations:** Supabase (data/auth/storage), Google/Firebase (auth + FCM push), Mapbox (primary geocoding/place search), OpenStreetMap/Nominatim (fallback geocoding + map tiles), Microsoft Azure (website + backend hosting), SMTP/Gmail (support email to support@stryt.in), Google Apps Script / Sheets (optional PII-scrubbed bug-report triage sheet), Sentry (PII-scrubbed error telemetry), TypeSafe (PII-masked public content-safety checks), Web Push. Domain: **stryt.in**.

## ⚠️ Must be completed before publication (fill-ins)

**Preferred path:** edit [`operator.yaml`](operator.yaml) and run
`node scripts/apply-legal-operator.mjs` — that fills every document at once.

Search the documents for these bracketed tokens if editing by hand:

1. **`[STRYT OPERATOR LEGAL NAME]`** — the legal entity operating STRYT (proprietorship / Pvt Ltd / etc.).
2. **`[REGISTERED ADDRESS]` / `[REGISTERED OFFICE ADDRESS]`** — registered office.
3. **`[CIN...]` and `[GSTIN]`** — company/firm registration and GST numbers, if applicable.
4. **`[GRIEVANCE OFFICER NAME]` + designation + dedicated email + phone** — a named, India-based Grievance Officer is **mandatory** (IT Rules 2021 / DPDP).
5. **`[grievance@stryt.in]`** — provision a dedicated grievance mailbox.
6. **`[CITY, STATE OF REGISTERED OFFICE]`** — governing jurisdiction / arbitration seat in Terms §50–51 (currently suggested as Pune, Maharashtra based on the app's default location — confirm).
7. **Effective Date** — set on each document at publication (the apply script sets this from `operator.yaml`).

## Open compliance items flagged for STRYT (decide with counsel)

- **Age assurance / children (DPDP):** no technical age gate exists; Terms set 18+ by representation only. Decide on age-verification and verifiable parental-consent controls.
- **Data residency:** confirm the actual hosting region(s) of Supabase/Azure/Firebase and state them in Privacy Policy §9 and Terms §44; assess DPDP cross-border rules.
- **Retention enforcement:** 180-day IT Rules registration copies and 12/24/36-month log/ticket pruning are implemented in SQL (`20261020_retention.sql`), and 30-day post-decision KYC document purging runs in `purge-deleted-accounts`. Verify pg_cron and GitHub Actions secrets in production.
- **Significant Data Fiduciary / significant intermediary status:** if thresholds are met, appoint a DPO / Chief Compliance Officer / Resident Grievance Officer and adopt stricter timelines.
- **Cookie-consent banner:** add one if operating in regions that require it before any non-essential cookies.
- **Before enabling any paid feature or payment gateway:** add gateway terms and a paid-feature-specific refund policy at checkout.
- **Native push (FCM):** configuration may be incomplete — confirm before relying on it in user-facing copy.

---

*Published 12 November 2026. Update via operator.yaml + apply-legal-operator.mjs.*

## Pending review — changes of 2026-09-18 (updated 2026-12-06)

`privacy-policy.md` was amended from `docs/launch/DATA_SAFETY_DIFF.md` and synced with live code on 2026-12-06:

1. §3.1 & Terms §30.1 — Both Google Sign-In and Phone OTP (via Firebase Authentication) are active, and both pass through the explicit clickwrap `TermsAccept.tsx` gate.
2. §3.3 & Retention §5 — Added masked-Aadhaar / business-proof guidance and 30-day post-decision KYC purge.
3. §3.5A & Terms §11B — Added PG & Hostel resident/rent/deposit ledger disclosures.
4. §3.10 & §8.2 — Disclosed Google Apps Script / Sheets bug-triage sink (PII-scrubbed).
5. §5.2 — Scoped coordinate privacy to other Users while disclosing Mapbox / Nominatim geocoding.
6. §8.2 — Named the map-tile providers (OpenFreeMap, CARTO, Mapbox) and the Overpass API.

**These are unreviewed.** P15 §15.B.4 requires a qualified Indian lawyer to review for DPDP Act and IT Rules
obligations; nothing here claims compliance. Record the reviewer and date below when that happens.

| Reviewer | Date | Scope |
|---|---|---|
| _(pending)_ | | |
