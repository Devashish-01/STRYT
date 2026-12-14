# STRYT — Free Company, Compliance & Product Certificates Guide (India)

Use this companion to locate free resources and identify which paid or conditional steps need a separate quote.
> Use the [master tracker](./COMPANY_DOCS_MASTER_TRACKER.html) for the two-founder Private Limited path, both cities, document evidence and deadlines.
> **Entity Anchor:** [`legal/operator.yaml`](../../../legal/operator.yaml)

---

## 0. Operator and costs

The proprietor remains responsible until a documented transfer. Use the new company’s certificate, bank and tax identity for new company filings. Store private evidence outside the repository. Check official links through the responsible department. A free portal does not imply free compliance.

## 1. Prepare

Follow C2 in the [formation companion](./PVT_LTD_SETUP_GUIDE.md) for each founder. Reconcile office rights and bank mandates before uploading. Verify the actual office state and all operating locations.

## 2. Registration resources

- [Udyam](https://udyamregistration.gov.in/) offers free enterprise registration. Select Private Limited Company, the authorised signer, matching PAN and actual activities. Keep CIN separate. Verify eligibility for concessions.
- [NSWS](https://www.nsws.gov.in/) offers Know Your Approvals. Select the intended state, company type and real staffing. Save the resulting checklist.
- Check existing labour identification and EPFO and ESIC allotments from AGILE-PRO-S before starting separate Shram Suvidha applications.
- [GST](https://www.gst.gov.in/) requires immediate analysis of §9(5), collection and direct seller payments. See D10 and D11 in the [operator companion](./INDIA_LEGAL_SETUP_GUIDE.md). Avoid registering solely for a certificate.
- [GeM](https://gem.gov.in/) is optional for government procurement. Verify company evidence, current seller terms and fees when needed.
- [Instant e-PAN](https://www.incometax.gov.in/) is for eligible individuals without a PAN. Use Part B for company PAN and TAN.

## 3. Technical checks and included services

| Certificate / Verification | Cost | Portal / How to Obtain | Prerequisites / Notes for STRYT |
|---|---|---|---|
| **Google Play App Signing Certificate** | **₹0** *(included in existing Play Console account)* | Play Console -> *Setup -> App signing* (`https://play.google.com/console/`) | Already required for Play AAB releases (`in.stryt.app`). Export **App signing key certificate SHA-256** and keep matched inside Firebase Auth / `.well-known/assetlinks.json`. |
| **Google Play Integrity API** | **₹0** *(verify current quota)* | Play Console + Google Cloud (`https://support.google.com/googleplay/android-developer/`) | Links Android APK signature + certified Play Store install checks to Firebase/backend if enforcing device attestation. |
| **Google Play Data safety** | No separate filing fee | Play Console → App content | Verify current permissions, declarations, deletion route and signed-out access to public policies on the actual release. |
| **TLS / HTTPS SSL Certificates** | **₹0** | Let's Encrypt (`https://letsencrypt.org/`) / managed via **Vercel** & **Supabase** | Auto-issued and auto-renewed for `stryt.in`, `www.stryt.in`, and Supabase endpoints; enforces HSTS/TLS transport security for DPDP compliance. |
| **D-U-N-S** | Standard lookup and request free | [Company lookup](https://developer.apple.com/help/account/membership/D-U-N-S/) | Match company details across D&B and stores. Google advises allowing up to 30 days. |
| **OpenSSF Best Practices Badge** | **₹0** | https://www.bestpractices.dev/ | Applies **only** to Free/Libre Open Source (FLOSS) repositories — do **not** submit STRYT's private commercial repo here unless an open-source SDK is published separately. |

---

## 4. After incorporation

Apply for [DPIIT recognition](https://www.startupindia.gov.in/content/sih/en/startupgov/startup_recognition_page.html) through NSWS if eligible. Review the earlier proprietor business for reconstruction issues. Check [Startup MP](https://startup.mp.gov.in/register) or [K-Tech Karnataka](https://www.registration.eitbt.karnataka.gov.in/) for location and call-specific requirements. Recognition and tax relief require separate checks.

## 5. Paid or conditional items

### 5.1 Workplace

Check coverage on opening. The [MP amendment](https://www.mpvidhansabha.nic.in/Bill%202025/ACT%20No%2025%20of%202025.pdf) sets a ₹2,500 ceiling. Obtain the live slab. [Karnataka e-Karmika](https://www.ekarmika.karnataka.gov.in/ekarmika/static/home.aspx) lists ₹405 without employees and ₹810 for 1–9. Check amendments and renewal terms.

### 5.2 Trademark

Check qualifying small-enterprise or startup status and file in the company’s name after rights transfer. [Electronic TM-A fees](https://www.ipindia.gov.in/pages/trade-marks/learn/forms-and-official-fees) are ₹4,500 per qualifying mark and class or ₹9,000 at the standard rate.

### 5.3 Feature and contract checks

| Certificate / License | Why Not Needed Today | Trigger That Makes It Mandatory Later |
|---|---|---|
| **RBI Payment Aggregator (PA) Authorization** | STRYT holds zero customer/merchant funds and uses direct UPI/cash verification. | Reassess with counsel before collecting, pooling or settling customer funds. |
| **FSSAI Central E-Commerce FBO License** | **Not exempt (corrected 2026-12-12).** The `dining` and `takeaway` packages take food orders, so this licence is needed. See [D8 in the India legal setup guide](./INDIA_LEGAL_SETUP_GUIDE.md). | Already triggered while food ordering is on. |
| **ISO 9001 / ISO 27001 / SOC 2 / Play MASA** | Always paid third-party audits (no genuine free ISO/SOC 2 certificate exists). | Enterprise B2B contracts or paid security-review badges later. |

---

## 6. Sequence

Check active operator duties today. Prepare company evidence, complete incorporation and commencement, then use the master release checklist for each covered feature. Verify Play signing and policy links against the actual binary.
