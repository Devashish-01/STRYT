# Data safety: inventory vs the dossier vs the privacy policy

> **13 Dec 2026 update** — Historical build findings below are superseded for release decisions by the [screen atlas](../product/PRODUCT_SCREEN_ATLAS.md) and [company tracker](./COMPANY_DOCS_MASTER_TRACKER.html). Check Google and phone OTP, delivery and location tracking, diagnostic SDKs and the deployed purge schedule against the actual build. Earlier submission notes record a deployment. Prove current operation with a staging purge before making public promises.

**Built:** 2026-09-18 (P15 §15.A.2) · **Against:** [`DATA_INVENTORY.md`](DATA_INVENTORY.md),
[`play-console/PLAY_CONSOLE_MASTER_DOSSIER.md`](play-console/PLAY_CONSOLE_MASTER_DOSSIER.md) §4,
[`../../legal/privacy-policy.md`](../../../legal/privacy-policy.md)

Three documents describe what STRYT collects. They do not agree. This lists every disagreement and says
**which one is wrong**, judged against the code and the schema rather than against each other.

> **Correction, later on 18 September.** Two things in this document are wrong, and the verdicts below are
> marked where they are.
>
> 1. **It compared against the wrong table.** It diffed the dossier's short §4 summary. The document the
>    form is actually filled from is `play-console/DATA_SAFETY.md`, which already declared government ID
>    (under *Other info*), payment references, address, crash logs and diagnostics. The dossier's summary
>    has since been replaced by a pointer to it.
> 2. **It used the everyday meaning of "shared".** Play's form excludes transfers to a **service provider**
>    processing data on your behalf. Mapbox, the map tile hosts, Nominatim and Firebase Cloud Messaging fall
>    under that, so rows 4, 5 and 8 below were **not** errors in the dossier — `DATA_SAFETY.md` §10 already
>    had them right. They *are* things the privacy policy must disclose, which is what §3 of this document is
>    about, and that part stands.
>
> Recheck finding 17 against current purge evidence. Checking
> `DATA_SAFETY.md` itself turned up one genuine under-declaration this document missed — **in-app search
> history** was answered "No", but saved searches store the query and coordinates. Now corrected there.

Headline: **the privacy policy is the most accurate of the three.** It was drafted from a direct reading of
the schema and it shows. The dossier's Data safety table is the weakest — it is missing five data types the
app definitely collects, two of which (government ID, payment references) are ones Google cares about.

---

## 1. Rows the dossier declares, checked

| # | Dossier says | Reality | Verdict |
|---|---|---|---|
| 1 | Phone | Check OTP and other collection paths in the release. | Recheck optionality |
| 2 | Email | Check Google and alternative paths. | Recheck optionality |
| 3 | Name — Required | Arguable. `users.alias` is auto-generated (`src/lib/aliasSuggest.ts`) and the real name is optional. | ⚠️ over-declares |
| 4 | Precise location — Shared **Yes** *(User-to-user only)* | **Wrong.** Coordinates also go to **Mapbox** (`mapboxReverse`, forward search) and Nominatim as fallback, and the viewport goes to tile hosts. | ~~❌ dossier wrong~~ **✅ correct — Mapbox is a service provider (see correction)** |
| 5 | Approximate location — Shared **No** | ~~**Wrong**, same reason.~~ Correct, same reason as row 4. | **✅ correct (see correction)** |
| 6 | Messages — Shared *(Buyer-seller)* | Correct in substance. | ✅ |
| 7 | Photos — Shared *(Public/profile)* | Correct, and understated: the `uploads` bucket is `public=true`, so an object URL is readable by anyone who has it, not only by app users. | ⚠️ understated |
| 8 | Device / Other IDs — Required, not shared | **Wrong on sharing.** The FCM token is sent to **Firebase Cloud Messaging** — that is its whole purpose. Also arguably optional: notifications can be declined. | ~~❌ dossier wrong~~ **✅ correct — FCM is a service provider (see correction)** |

## 2. Data the app collects and the dossier does not declare at all

These are the ones that would make the declaration incomplete rather than merely imprecise.

| # | Missing type | Evidence | Play category it belongs in |
|---|---|---|---|
| 9 | **Government ID** — Aadhaar and PAN documents | `verification-docs` bucket; `businesses.aadhaar_doc_url`, `businesses.pan_doc_url`, `providers.verification_document_url` | Personal info → **Other info** — Play has no Government ID row; `DATA_SAFETY.md` §9 already declares it there |
| 10 | **Payment references and UPI ids** | `appointments.payment_reference`, `agreements.payment_reference`, `queue_tokens.payment_reference`, `businesses.upi_id`, `providers.upi_id`/`upi_qr_url`, `custom_payments` | Financial info → Other financial info |
| 11 | **Physical address** | `businesses.address_line1`, `places.address_line1`, `appointments.delivery_address_line`, `bulk_deal_pledges.delivery_address`, `request_me_toos.delivery_address` | Personal info → Address |
| 12 | **Crash logs** | `client_errors` table, written by `src/lib/monitoring.ts` | App info and performance → Crash logs |
| 13 | **Analytics / diagnostics** | Vercel Analytics + Speed Insights, `src/main.tsx:51-52` | App info and performance → Diagnostics |

**Also worth an explicit "not collected":** Contacts. `emergency_contacts.contact_user_id` is a STRYT user
id; nothing in the app reads the device contact book. Declaring it collected would be wrong in the other
direction.

## 3. Privacy policy vs the code

The policy holds up well. Four things to fix:

| # | Policy says | Reality | Fix |
|---|---|---|---|
| 14 | Authentication | Google and phone paths exist. | Verify both with current providers. |
| 15 | §3.2 Mapbox primary, Nominatim fallback | **Correct** — verified in `src/lib/geocode.ts`. | None. Carry this wording into the dossier. |
| 16 | §5.2 "your raw coordinates are not exposed to them" | True of *other users*. Not true of Mapbox, which receives the raw pair to reverse-geocode. | Scope the sentence to other users, and state the processor separately. |
| 17 | Retention | Deployment subsequently recorded. | Prove purge behaviour on staging. |

## 4. Deletion evidence

The historical deployment gap was subsequently addressed according to the [submission checklist](./PLAY_SUBMISSION_CHECKLIST.md). Verify current execution and promised exceptions.

## 5. Recommended order

1. Verify current deployment and prove a staging purge (finding 17).
2. ~~Rewrite the dossier §4 table~~ — superseded: dossier §4 now points at `play-console/DATA_SAFETY.md`, which was revised (see the correction at the top).
3. Patch the privacy policy for findings 14 and 16 (task A3).
4. ~~Re-check `verification-docs` bucket RLS~~ — done 18 Sept; locked down.
5. Decide whether Vercel Analytics stays; if it does, disclose it in-app.
