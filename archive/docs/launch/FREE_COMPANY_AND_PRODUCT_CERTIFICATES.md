# STRYT — Free Company, Compliance & Product Certificates Guide (India)

> **Purpose:** Complete step-by-step checklist of every **₹0 (free)** official registration, startup/compliance portal, and product/app-store security certificate applicable to **STRYT** and its operating entity — including exact official URLs, pre-fill document kits, eligibility gates, and clear distinction from nominal-fee or post-incorporation items.  
> **Entity Anchor:** [`legal/operator.yaml`](../../../legal/operator.yaml)

---

## 0. Current Legal Entity Snapshot (Read Before Filing Anything)

From [`legal/operator.yaml`](../../../legal/operator.yaml):

| Field | Current Value | Impact on Eligibility |
|---|---|---|
| **Brand / Product** | `STRYT` (`https://stryt.in`, Android package `in.stryt.app`) | Software marketplace, hyperlocal discovery & PG/service directory platform |
| **Legal Operator** | `Devashish Patel` (`sole proprietor trading as STRYT`) | Eligible immediately for **Udyam MSME**, **Instant e-PAN** (if needed), **NSWS KYA**, **GeM**, **GST** (if required), and **Play Signing / Integrity / TLS** |
| **Corporate Entity (`CIN`)** | `Not applicable` (no Pvt Ltd / LLP / Registered Partnership yet) | **Blocks** DPIIT Startup India Certificate & MP Startup Portal until incorporated |
| **GSTIN** | `Not applicable` | Optional below ₹20L services threshold unless e-commerce tax collection triggers apply (see §1.5) |
| **Registered Address** | `434 A, Vyanktesh Vihar, Chota Bangarda Road, Indore, Madhya Pradesh 452005` | State-level labour/shop jurisdiction is **Madhya Pradesh (Indore)** |
| **Custody / Payments Model** | Zero fund custody (buyers pay sellers directly via UPI or cash; no platform settlement pooling) | Keeps STRYT outside RBI Payment Aggregator licensing unless checkout custody is added later |

> **Golden Anti-Scam Rule:** Every Indian government portal ends in **`.gov.in`** (or official `.nic.in` / state sub-portals). Never enter Aadhaar, PAN, or pay "processing fees" on lookalike `.com`, `.org`, or `.in` agent websites for Udyam, GST, DPIIT, Shram Suvidha, or D-U-N-S.

---

## 1. Master Pre-Fill Kit (Prepare This Folder First)

Before opening any portal, gather clean scans and exact typed values in a **local-only encrypted/private folder** (never commit personal IDs to Git):

| # | Document / Data Point | Exact Spec / Notes for `Devashish Patel / STRYT` |
|---|---|---|
| 1 | **Founder Aadhaar Card + Active Linked Mobile** | 12-digit Aadhaar number; linked phone must receive UIDAI OTPs |
| 2 | **Founder PAN Card** | Legal name & DOB must match Aadhaar identically |
| 3 | **Bank Account + IFSC** | Active savings (for initial proprietor Udyam) or current account + cancelled cheque / passbook front page |
| 4 | **Registered Address Proof (Indore)** | Latest **Electricity Bill** or municipal property tax receipt for `434 A, Vyanktesh Vihar, Chota Bangarda Road, Indore, MP 452005` |
| 5 | **Property Owner NOC / Rent Agreement** | If property is owned by parents/family or rented: signed **Owner Consent/NOC Letter** (+ notarized Rent Agreement on ₹500 stamp paper if rented) |
| 6 | **Passport Photo + Signature Scan** | Recent passport-size photo (`JPEG`) + crisp signature on plain white paper (`JPEG/PNG`) |
| 7 | **NIC Code Choice (Services vs Portal)** | Primary: **Division `62` (`6201` — Computer programming / platform development)** or **Group `631` (`6312` — Web portals)** under **Services** (add `47912` under Retail e-commerce only if acting as an e-tail facilitator) |
| 8 | **2-Paragraph Business Description** | Clear non-custodial marketplace wording matching [`legal/terms-and-conditions.md`](../../../legal/terms-and-conditions.md) |
| 9 | **Business Contact Line & Domain Email** | `+91 95897 81311`, `grievance@stryt.in` (do not expose private personal email/phone on public registries where avoidable) |

---

## 2. 100% Free (`₹0`) Company & Government Registrations Available Today

### 2.1 Udyam Registration Certificate (MSME — Ministry of MSME) — **DO FIRST**
* **Cost:** **₹0** (paperless self-declaration, instant certificate PDF + Udyam Registration Number).
* **Official Portal:** https://udyamregistration.gov.in/
* **Eligibility:** Yes — **Sole Proprietorships** trading as a brand name (`STRYT`) qualify immediately.
* **Need Before Filling:**
  1. Aadhaar number + OTP on Aadhaar-linked mobile.
  2. PAN number (validates automatically against Income Tax database).
  3. Organisation Type: **Proprietary**.
  4. Enterprise Name: `STRYT` (or `Devashish Patel` / trade name — keep consistent with bank/Gumasta records).
  5. Bank account number + IFSC code.
  6. Major Activity: **Services** -> select NIC codes (`6201` Computer programming/consultancy and/or `6312` Web portals).
  7. Investment in plant/machinery & turnover (`0` if pre-revenue).
* **Steps:**
  1. Open https://udyamregistration.gov.in/ -> select *"For New Entrepreneurs who are not Registered yet as MSME or those with EM-II"*.
  2. Enter Aadhaar + Name -> verify OTP.
  3. Enter PAN + validate -> fill personal, Indore office, bank, NIC code, and headcount fields -> submit via final OTP.
  4. Download the **Udyam Registration Certificate** PDF immediately.
* **Why This Matters:** Unlocks **50% Trademark fee discount** (`₹4,500` vs `₹9,000` per class), priority-sector lending, MSME buyer preference, and an official govt certificate linking `Devashish Patel` to `STRYT`.
* **Repo Sync After Completion:** Optionally add the Udyam Registration Number to `cin_or_registration` in [`legal/operator.yaml`](../../../legal/operator.yaml) and run `node scripts/apply-legal-operator.mjs`.

---

### 2.2 National Single Window System (NSWS) — "Know Your Approvals" Report (`₹0`)
* **Cost:** **₹0**
* **Official Portal:** https://www.nsws.gov.in/
* **Eligibility:** Anyone evaluating Central + Madhya Pradesh approvals.
* **Need Before Filling:** Business sector (`IT Services / Marketplace Platform`), state (`Madhya Pradesh`), entity type (`Proprietorship`), and expected employee count (`0–9`).
* **Steps:**
  1. Open https://www.nsws.gov.in/ -> open **"Know Your Approvals (KYA)"**.
  2. Answer the guided questionnaire for Madhya Pradesh IT/platform operations.
  3. Export/save the official checklist of Central & MP licenses and create a free NSWS Investor ID (you will reuse this same account later for DPIIT Startup recognition after incorporating).

---

### 2.3 Unified Shram Suvidha Portal — Labour Identification Number (LIN) (`₹0`)
* **Cost:** **₹0** portal processing.
* **Official Portal:** https://shramsuvidha.gov.in/
* **Eligibility:** Any establishment needing Central labour law unified ID (EPFO / ESIC / CLC).
* **Important Caution Before Applying:**
  * Statutory **EPFO** applies when headcount reaches **20+ employees**; **ESIC** applies at **10+ employees** (varies by state threshold). Do **not** prematurely opt into monthly EPFO/ESIC employer filings if STRYT has `0` employees unless opting in voluntarily — once activated, monthly filings become mandatory.
  * You can still create an account / check existing LIN after MP Gumasta registration (MP Labour also generates a state LIN).
* **Need Before Filling:** Proprietor PAN, active email/mobile, office address (`Indore, MP`), entity type, NIC code.

---

### 2.4 GST Registration (`gst.gov.in`) — `₹0` Govt Fee *(Check With CA First!)*
* **Cost:** **₹0** directly via official portal (never pay portal agents).
* **Official Portal:** https://www.gst.gov.in/
* **Before You File — Critical Applicability Check for STRYT:**
  * Under GST law, general **service providers** only require registration above **₹20 lakh** aggregate annual turnover (`₹10 lakh` in special category states; Madhya Pradesh is ₹20L), **UNLESS** Section 24(ix) / Section 9(5) triggers apply as an e-commerce operator supplying services/goods through the platform.
  * Because STRYT currently processes **no checkout/escrow payments** and operates as a discovery, booking, and direct buyer-to-seller coordination platform, **confirm with a CA before applying voluntarily**: once GSTIN is issued, **monthly or quarterly GST returns (`GSTR-1`, `GSTR-3B`) become compulsory even for ₹0 (NIL) revenue**, with daily late fees if missed.
* **Need Before Filling (if applying):**
  1. Proprietor PAN, Aadhaar (e-KYC OTP), passport photo (`JPEG <= 100 KB`).
  2. Indore office Electricity Bill + Owner NOC / Consent Letter (or notarized Rent Agreement).
  3. Bank cancelled cheque / passbook front page + Udyam certificate (optional trade proof).

---

### 2.5 Government e-Marketplace (GeM) Seller Account (`₹0`)
* **Cost:** **₹0**
* **Official Portal:** https://gem.gov.in/
* **When to Do It:** Optional — useful if STRYT ever offers SaaS/directory tools to public institutions or wants a verified GeM Seller ID backed by Udyam MSME.
* **Need Before Filling:** Aadhaar-linked mobile + Personal PAN, Udyam Number, Bank Account + IFSC, GSTIN (mandatory for most commercial GeM categories), and ITR details (exempt if business age < 24 months for basic startup/new-seller eligibility rules).

---

### 2.6 Instant e-PAN (`incometax.gov.in`) — `₹0` *(Only If No PAN Exists)*
* **Cost:** **₹0** (instant PDF).
* **Official Portal:** https://www.incometax.gov.in/ (`Quick Links -> Instant e-PAN`)
* **Caution:** Under Section 272B of the Income Tax Act, holding more than one PAN is illegal — **skip this if `Devashish Patel` already has a PAN**. Sole proprietorships use the proprietor's individual PAN (not a separate entity PAN).
* **Need Before Filling:** Aadhaar + linked mobile OTP + DigiLocker consent for Date-of-Birth document.

---

## 3. 100% Free (`₹0`) Product, App Store & Technical Security Certificates

| Certificate / Verification | Cost | Portal / How to Obtain | Prerequisites / Notes for STRYT |
|---|---|---|---|
| **Google Play App Signing Certificate** | **₹0** *(included in existing Play Console account)* | Play Console -> *Setup -> App signing* (`https://play.google.com/console/`) | Already required for Play AAB releases (`in.stryt.app`). Export **App signing key certificate SHA-256** and keep matched inside Firebase Auth / `.well-known/assetlinks.json`. |
| **Google Play Integrity API** | **₹0** *(free tier up to 10,000 requests/day)* | Play Console + Google Cloud (`https://support.google.com/googleplay/android-developer/`) | Links Android APK signature + certified Play Store install checks to Firebase/backend if enforcing device attestation. |
| **Google Play Data Safety & Verified Privacy Pages** | **₹0** | Play Console + `https://stryt.in/legal/*` | All 12 legal HTML pages are already pre-rendered into `dist/legal/` via `scripts/generate-static-legal-pages.mjs` and matched to `LEGAL_VERSION = '2026-12-06.1'`. |
| **TLS / HTTPS SSL Certificates** | **₹0** | Let's Encrypt (`https://letsencrypt.org/`) / managed via **Vercel** & **Supabase** | Auto-issued and auto-renewed for `stryt.in`, `www.stryt.in`, and Supabase endpoints; enforces HSTS/TLS transport security for DPDP compliance. |
| **D-U-N-S Number (Dun & Bradstreet)** | **₹0** *(standard 14–30 day path)* | Official Lookup/Request: https://developer.apple.com/enroll/duns-lookup/#!/search or https://www.dnb.co.in/ | **Only needed if switching Play Store or enrolling Apple Developer as an Organization.** **Important Sole-Prop Trap:** Google & Apple reject mismatched names/addresses — you MUST first hold an official registration (e.g., **MP Gumasta** or Pvt Ltd/LLP COI) whose exact entity name + `Indore, MP 452005` address matches Google Payments Profile & D&B identically. Ignore paid "expedite" resellers unless urgent. |
| **OpenSSF Best Practices Badge** | **₹0** | https://www.bestpractices.dev/ | Applies **only** to Free/Libre Open Source (FLOSS) repositories — do **not** submit STRYT's private commercial repo here unless an open-source SDK is published separately. |

---

## 4. Free Certificates That Unlock *After* Incorporating (Pvt Ltd / LLP / Partnership)

You **cannot** obtain these two free certificates while operating as a Sole Proprietorship:

### 4.1 DPIIT Startup India Recognition Certificate (`₹0`)
* **Official Portals:** https://www.startupindia.gov.in/ and https://www.nsws.gov.in/
* **Cost:** **₹0**
* **Why Blocked Today:** Strictly requires incorporation as a **Private Limited Company**, **LLP**, or **Registered Partnership Firm**.
* **What You CAN Do Free Today:** Create a free founder profile on https://www.startupindia.gov.in/ (for Startup India Hub learning/programs, distinct from the formal **DPIIT Recognition Certificate**), and draft your 1-page innovation & job-creation write-up + pitch deck (`archive/docs/marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md`).
* **Prerequisites After Incorporating:**
  1. Certificate of Incorporation (`MCA SPICe+`) or Registered Partnership Deed.
  2. Entity age `< 10 years`; annual turnover `< ₹200 Crore`.
  3. PAN + Authorized Signatory letter + Innovation write-up / product link (`https://stryt.in`) / screenshots.
  4. Optional Udyam certificate transfer/re-registration under the new corporate PAN.

### 4.2 Madhya Pradesh Startup Registration (`startup.mp.gov.in`) (`₹0`)
* **Official Portal:** https://startup.mp.gov.in/
* **Cost:** **₹0**
* **Eligibility Gate:** Requires **Pvt Ltd / LLP / Registered Partnership** + **DPIIT Recognition** + **MP GSTIN** + MP registered address. Apply immediately after §4.1 is approved if incorporating in Indore, MP.

---

## 5. Nominal-Fee / Paid Certificates & Licenses STRYT Should Know About

### 5.1 Madhya Pradesh Shops & Establishments (Gumasta) License — **Nominal Fee (`₹100`–`₹200`), High Practical Value**
* **Cost:** **₹100** government fee for `0` employees (`₹150` for `1–3`, `₹200` for `3–10`; lifetime registration under MP regulations — *not ₹0, but low-cost*).
* **Official Portal:** http://www.labour.mp.gov.in/ (via MPOnline Labour gateway `https://labour.mponline.gov.in/`)
* **Why Worth Doing:** Gives a formal Indore municipal/state commercial certificate linking **STRYT** to `434 A, Vyanktesh Vihar, Chota Bangarda Road, Indore` — often requested by Indian banks to open a **Sole Proprietor Current Account** alongside Udyam, and required if seeking a D-U-N-S record as a sole proprietor.
* **Need Before Filling:** Proprietor PAN & Aadhaar, Samagra ID / Voter ID, Indore address Electricity Bill + Owner NOC (or ₹500 stamp Rent Agreement), passport photo + signature, and a **geo-tagged photo of the premises with a clear STRYT name board in Hindi/English**.

### 5.2 Trademark Registration (`ipindiaonline.gov.in`) — **50% MSME Concession**
* **Official Portal:** https://ipindiaonline.gov.in/
* **Cost:** **₹4,500 per class** (e-filing) for Individuals, Udyam Micro/Small Enterprises, or DPIIT Startups (down 50% from the ₹9,000 corporate fee — **not free**, budget when protecting the **STRYT** wordmark/logo in Class 35 Marketplace & Class 42 SaaS).

### 5.3 Licenses STRYT Is Currently *Exempt* From (Keep Monitor Checklist Clean)

| Certificate / License | Why Not Needed Today | Trigger That Makes It Mandatory Later |
|---|---|---|
| **RBI Payment Aggregator (PA) Authorization** | STRYT holds zero customer/merchant funds and uses direct UPI/cash verification. | Holding, pooling, or settling customer funds (`₹15 Cr` -> `₹25 Cr` net-worth threshold). |
| **FSSAI Central E-Commerce FBO License** | STRYT does not sell/aggregate food checkout orders today (`c-dining` is listing/table-booking discovery). | Enabling paid food ordering/delivery marketplace transactions or onboarding active food sellers without verifying their FSSAI license numbers (`foscos.fssai.gov.in`). |
| **ISO 9001 / ISO 27001 / SOC 2 / Play MASA** | Always paid third-party audits (no genuine free ISO/SOC 2 certificate exists). | Enterprise B2B contracts or paid security-review badges later. |

---

## 6. Recommended Execution Order for STRYT

1. **Today (`₹0`, 15 mins):** Assemble the §1 Pre-Fill Kit -> register **Udyam MSME** on https://udyamregistration.gov.in/ -> download PDF certificate.
2. **Today (`₹0`, 10 mins):** Run **NSWS Know Your Approvals (KYA)** on https://www.nsws.gov.in/ for Madhya Pradesh IT/marketplace services and save the PDF/list.
3. **Today (`₹0`, verify existing setup):** Confirm Play App Signing SHA-256 + `https://stryt.in/legal/*` HTTPS & Play Data Safety match current release (`LEGAL_VERSION = '2026-12-06.1'`).
4. **Optional Near-Term (`₹100`, 1–2 weeks):** Apply for **MP Gumasta License** (`http://www.labour.mp.gov.in/`) if opening a `STRYT` Current Bank Account or applying for a free **D-U-N-S Number**.
5. **Post-Incorporation (`₹0` filing fee once Pvt Ltd / LLP exists):** Register on **Startup India (DPIIT)** (`https://www.startupindia.gov.in/` via NSWS) -> then **MP Startup Portal** (`https://startup.mp.gov.in/`).
