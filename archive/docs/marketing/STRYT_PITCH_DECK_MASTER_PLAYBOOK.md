# STRYT — Investor Pitch Deck Master Playbook & Unit Economics

**16 December 2026 · Public relaunch hardening & clean baseline.** Login is required to browse the app (signed-out web visitors see the public marketing landing page at `/` and sign in at `/login`), guest browsing API access is revoked (`20261217100600`, live on the Azure backend since 2026-12-17), all 41 security findings (`SECURITY_AUDIT_2026-12-16.md`) and post-launch QA items (`ISSUE-044`–`048`) are addressed locally pending rollout, and all product metrics restart at zero after the one-time pre-relaunch production data reset (keeping only reference data, audit trails, and statutory retention copies).

**14 December 2026 · Approved launch pricing.** Both seller types have Free. Business Pro and Premium list at ₹499 and ₹1,499 monthly. Provider Pro and Premium list at ₹199 and ₹499 monthly. Eligible owners can activate one free year for each seller type without payment details or automatic deductions. At expiry they return to Free. Paid checkout remains disabled. Count active free offers separately from paying customers. Revenue and renewals remain unverified. Earlier projections and package constants below are historical assumptions.

> **Document Purpose:** A consolidated, investor-ready business, market, and financial reference for pitching **STRYT (`in.stryt.app` / `stryt.in`)**. Every product capability, technical scaling limit, and launch milestone is grounded in the live `v1.0.107` codebase (`PRODUCT_SCREEN_ATLAS.md`, `ARCHITECTURE.md`, `src/services/core/proService.ts`), while all macro, competitor, and valuation benchmarks are grounded in 2025–2026 Indian market data.  
> **Stage:** MVP Built & Play Store Closed-Testing (`v1.0.107`) · **Beachhead Market:** Pune, India · **Target Raise:** Pre-Seed / Angel Round (₹1.50 Crore at ₹8.50 Crore Pre-Money)

---

## Quick-Reference Executive Summary

* **One-Line Pitch:** **STRYT ("Your Street. Your People.")** is a hyperlocal operating system and reverse-bidding marketplace that connects neighborhood consumers with local shops, independent service professionals, and community trust—without the 25–40% aggregator commissions of Zomato/Swiggy/Urban Company or the fake-lead lock-ins of Justdial.
* **The Wedge:** Real-time street discovery (MapLibre + PostGIS), **multi-model fulfillment** (cart delivery/pickup, calendar bookings, and live FIFO walk-in queues), and **"Ask Your Street"** (reverse bidding where neighbors broadcast a need within 1–5 km and local businesses/pros send binding quotes & agreements).
* **Current Traction / Readiness:** Production-grade React + TypeScript + Supabase/PostGIS + Capacitor Android app (`v1.0.107`, 90+ screens, 103 public database tables / 3 views, 340+ RPCs, 1,571 automated tests across 149 suites passing) undergoing Google Play 14-day closed testing.

---

## 1. Statement of the Problem & Who Experiences It

### Concise Problem Statement
**Local commerce and neighborhood services in urban India are trapped between two broken extremes:** hyper-expensive aggregator apps that siphon **25%–40%+** of merchant margins and strip away customer ownership, and passive/noisy tools (WhatsApp, Google Maps, Justdial) that lack live availability, structured checkout, queuing, or localized trust. Meanwhile, consumers have **no single real-time place** to know which nearby shop is open *right now*, how long the barber's line is, or which verified local pro can fix an AC *this afternoon* at a transparent price.

### Who Experiences This Problem (3 Distinct Personas)

1. **Local Brick-and-Mortar SMBs (Kiranas, Bakeries, Cafes, Salons, Hardware, Coaching Centers)**
   * **Pain:** Forced to choose between zero digital visibility or paying **17%–28% base commission + 18% GST + ad spend = 30%–40%+ effective cut** on Swiggy/Zomato, or burning **₹20,000–₹60,000/year** on Justdial for irrelevant, out-of-radius, or spam leads. They also lose walk-in customers to invisible queues and have no unified way to delegate orders/deliveries to staff without sharing personal phones.
2. **Independent Service Professionals & Solo Freelancers (Plumbers, Electricians, AC Techs, Tutors, Stylists, Carpenters)**
   * **Pain:** Platforms like Urban Company charge **20%–25% commission** plus kit/material deductions, control pricing, and forbid direct repeat relationships. Outside aggregators, solo pros rely on word-of-mouth or get suspended by Google Business Profile because they lack a commercial street-front shop.
3. **Urban Neighborhood Consumers (Ages 20–45, Working Professionals & Families)**
   * **Pain:** Fragmented across 6–8 apps. They use Google Maps for directions (no live stock or queue wait time), WhatsApp groups to beg for plumber recommendations, Swiggy/Blinkit for overpriced groceries/food, and Urban Company at premium markups—without ever building direct trust with the verified businesses on their own street.

---

## 2. How People Solve It Currently & What Is Wrong With Existing Solutions

| Persona Need | Current Workaround | What Is Broken Today |
| :--- | :--- | :--- |
| **Finding a trusted local plumber, cake baker, or tailor fast** | Posting in society WhatsApp groups / MyGate forums, or searching Google Maps & calling 5 numbers | Unstructured chaos; messages get buried; no price quotes, availability, or formal agreement; Google Business Profile permanently shut down native chat routing. |
| **Checking wait times at a salon, cafe, or service center** | Physically walking/driving there and waiting, or calling and hearing *"5 mins, sir"* | Wasted commute and lost merchant walk-ins because customers abandon crowded queues. |
| **Ordering from neighborhood shops without 35% markups** | WhatsApp text messages + sending screenshots of UPI payments | No live catalog/stock check, manual address pinning, no order state tracking, no delivery rider visibility, and messy Khata reconciliation. |
| **Merchants getting new local customers** | Paying Justdial / IndiaMART / Meta Ads | Fake or out-of-city leads (e.g., receiving inquiries from 50+ km away), aggressive ECS auto-debit lock-ins, and high digital ad inflation in Tier-1/2 cities. |
| **Multi-staff shop operations** | Giving staff the owner's personal WhatsApp / phone | Zero role isolation; staff see owner's private chats and revenue; no audit trail on cash collected or deliveries handed off. |

---

## 3. Competitor Analysis & STRYT's Differentiation

### Landscape Breakdown & Verified Competitor Pain Points

1. **Justdial (Local Directory / Lead-Gen)**
   * *Model:* Paid annual merchant subscriptions / priority listing packages.
   * *Weakness:* Chronic merchant complaints over **fake/unresponsive leads**, **geographical mismatch** (leads far outside serviceable radius), aggressive telesales, and rigid ECS auto-debit lock-ins. No live inventory, queuing, or fulfillment tracking.
2. **Urban Company (Managed Home Services)**
   * *Model:* Controlled marketplace (~₹1,560 Cr FY26 revenue) taking **8.5%–25% (avg ~20%–22%) commission** + material kit fees + GST.
   * *Weakness:* High take-rate squeezes pros; rigid standardized pricing leaves no room for hyperlocal negotiation; zero support for retail shops, cafes, or neighborhood community engagement.
3. **Swiggy / Zomato / Blinkit / Zepto (Food Delivery & Quick Commerce)**
   * *Model:* Aggregator & dark-store delivery with **17%–28% base commission** and **30%–40%+ effective total deduction** (including GST, ads, and discounting).
   * *Weakness:* Destroys independent restaurant/retail unit economics; dark stores actively cannibalize neighborhood *kiranas*; zero support for appointments, queues, or skilled services.
4. **Google Business Profile (GBP) + WhatsApp Business**
   * *Model:* Free map listing + chat/catalog tools.
   * *Weakness:* Google removed native GBP chat and enforces an either-or SMS/WhatsApp link constraint; aggressive video verification suspensions hit home-based solo providers; WhatsApp Business has no discovery engine, no geofenced demand broadcast, no live queuing, and charges per-conversation API fees at scale.
5. **MyGate / NoBrokerHood (Gated Community Apps)**
   * *Model:* Society security + RWA directories/ads.
   * *Weakness:* **Locked inside gated apartment walls**—useless for standalone houses, open streets, and walk-in retail; strict DPDP consent rules block direct merchant outreach unless merchants buy expensive society ad slots.
6. **ONDC / Magicpin (Open Commerce Network)**
   * *Model:* Interoperable e-commerce protocol + buyer/seller apps.
   * *Weakness:* Pure SKU-based retail/food transaction pipe—does **not** offer reverse-bidding street requests, appointment scheduling, live FIFO waitlists, multi-staff terminal delegation, or neighborhood social feeds/stories.

### Competitor Comparison Matrix

| Capability | **STRYT** | Justdial | Urban Co. | Swiggy / Blinkit | GBP + WhatsApp | MyGate |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **0% Commission on Direct UPI** | **Yes** | N/A | No (20–25%) | No (30–40%+) | Yes | Partial |
| **Strict PostGIS Street Radius (1–5 km)** | **Yes** | Poor | City-zone | Dark-store | No | Society-only |
| **Multi-Model Storefront (Cart + Slots + Queue)** | **Yes** | No | Slots only | Cart only | No | No |
| **"Ask Your Street" Reverse Bidding + Agreements** | **Yes** | Spammy leads | Fixed price | No | No | Basic forum |
| **Scoped Staff Terminal + Rider Dispatch** | **Yes** | No | No | Own fleet | No | No |
| **Open Street + Community Stories & Bulk Buys** | **Yes** | No | No | No | No | Gated-only |

### The Core Difference STRYT Makes
* **Multi-Hat Single Account:** One user can switch seamlessly between **Customer**, **Local Business Owner** (up to 5 shops), **Solo Provider**, and **Delivery Rider** without separate apps or logins.
* **Dynamic Capability Engine:** Unlike legacy apps that force a grocery store into "Book Appointment" or a salon into "Cart Checkout", STRYT dynamically resolves storefronts into Retail Cart, Time-Slot Booking, Live FIFO Queue, or Estimate Request based on business vertical (`src/lib/businessPackages.ts`).
* **Anti-Spam Geospatial Truth:** Every discovery feed, request broadcast, and lead is enforced via PostGIS `ST_DWithin` radius math—eliminating out-of-city fake leads.
* **Zero-Leak Team Delegation & Direct UPI:** Owners delegate `catalog`, `queue`, `appointments`, `leads`, or `delivery` scopes to staff with cryptographic entity attribution (customers talk to *"Sharma Store"*, never the staffer's private number) and settle directly via merchant UPI QR/deep links.

---

## 4. Customer Value Proposition & Why Someone Would Pay

### Value Received by Consumers (Free Forever)
* **One App for the Whole Street:** Order daily groceries, check salon queue wait times live, book a tutor, or broadcast an urgent plumbing request in 30 seconds.
* **True Local Prices:** Because STRYT does not levy 30% aggregator commissions, merchants don't inflate online menu prices by 25–35% to survive.
* **Neighborhood Trust & Safety:** Verified business KYC badges, neighbor vouches, 24-hour hyperlocal stories, bulk group-buying discounts, and **"My People"** 8-hour live emergency location sharing.

### Value Received by Businesses & Providers (The Paying Customers)
* **Margin Preservation:** Replaces ₹15,000–₹40,000/month lost to aggregator commissions with a flat, predictable **₹499–₹1,499/month** SaaS operating cost.
* **Zero-Waste High-Intent Leads:** Instead of cold calls from 40 km away, *"Ask Your Street"* delivers real-time buyer requests within 1–5 km with stated budgets and timelines.
* **Turnkey Street Digitization:** Digital catalog, live queue token management (reducing walk-in drop-offs), appointment calendar, Khata/payment claim verification, staff logins, and optional local delivery dispatch in one lightweight mobile app.

### Why Would Merchants & Providers Pay? (The Economic ROI)
> **Simple ROI Math for a Pune Salon or Local Store:**  
> * Average ticket size on STRYT: **₹450** (salon) to **₹600** (grocery/cake/repair).  
> * On Urban Company / Zomato (25%–30% effective cut), **just 4–6 orders** cost the merchant **₹500–₹900 in commissions**.  
> * On STRYT Pro (**₹499/month**), acquiring or retaining **just 2 extra neighborhood bookings/month** or converting **1 walk-in who didn't abandon a queue** makes the subscription **cash-flow positive in Week 1**.

---

## 5. End-to-End User Journeys

### Journey A: Consumer — Instant Commerce, Booking, or Live Queue
1. **Arrive & Locate:** Opens STRYT (`/home` or `/map`) -> Guest preview works instantly (clamped to 1 km radius) or Phone OTP sign-in (`+91`).
2. **Discover Right Now:** Sees open shops, live queue counts (*"3 waiting · ~18 min"*), neighborhood stories, and category chips.
3. **Act Contextually:**
   * *Kirana/Cafe:* Adds items via cart stepper -> chooses **Home Delivery** or **In-Store Pickup** -> pays via Merchant UPI QR/deep link (with UTR verification) or Cash on Delivery -> tracks status on `/orders` and `/track/:token`.
   * *Salon/Barber:* Joins **Live Queue** remotely to get a digital token + push buzz when called, OR books a specific stylist time slot.
   * *Neighborhood Bulk Deal:* Pledges to a local group buy in Community Hub to unlock tiered wholesale pricing.

### Journey B: Consumer & Provider — "Ask Your Street" Reverse Bidding
1. **Ask (`/ask`):** Consumer picks a quick template (e.g., *Birthday Cake*, *Plumber*, *AC Service*) or types/speaks a custom request with photos, budget, urgency, and 1–5 km radius.
2. **Broadcast & Bid:** Nearby verified businesses/providers matching the category and radius receive instant push notifications and respond with price, ETA, and pitch (`/request/:id/propose`).
3. **Negotiate & Lock Agreement:** Bidirectional counter-offers happen inside the request thread -> acceptance triggers a **12-hour mutual confirmation Agreement (`/agreement/:id`)** with live status (`LEAVING` -> `ON_THE_WAY` -> `ARRIVED` -> `WORKING` -> `COMPLETED`) and public shareable tracking link (`/track/:token`).
4. **Verify & Rate:** Completion leads to rating (`/rate/:id`), offline tip option, and reputation score update.

### Journey C: Merchant & Delegated Staff Operations
1. **4-Beat Onboarding (`/onboard/business`):** Shop sets category, auto-resolved vertical package, GPS pin, radius, hours, and photos.
2. **Daily Ops (`/business/:id/manage`):** Owner toggles shop Open/Closed, manages catalog/stock, calls next queue token, approves UPI payment claims (`CustomerKhata`), and responds to local leads.
3. **Staff & Rider Delegation:** Owner creates a Shop Login ID (`/account/business-access`) with granular scopes (`catalog`, `queue`, `appointments`, `leads`, `delivery`). Staff sign in on their own phones, process orders/deliveries with 6-digit handoff OTPs, and reply in shared business chat via `PreSendAttributionBar` without ever exposing personal phone numbers.

---

## 6. Target Geography & Customer Demographics

### Target Geography (3-Phase Rollout)
* **Phase 1 — Beachhead (Months 1–12): Pune Metropolitan Region, Maharashtra**
  * *Why Pune:* **6.5M–7.0M+ urban population**, massive density of middle/upper-middle-income neighborhoods (Kothrud, Baner, Aundh, Wakad, Viman Nagar, Kharadi, Hadapsar, Amanora), high IT/student concentration (ages 20–38), deep UPI adoption, and dense independent *kirana*, salon, tiffin, cafe, and repair ecosystems. Codebase staging & test seeds are already localized for Pune.
* **Phase 2 — Regional Expansion (Months 13–24): Maharashtra & Tier-1/2 Hubs**
  * Navi Mumbai, Thane, Nashik, Nagpur, plus high-density suburban corridors in Bengaluru and Hyderabad.
* **Phase 3 — Pan-India Top-50 Urban Clusters (Years 3–5)**
  * Tier-1 metros and fast-growing Tier-2 cities (where hyperlocal digital adoption is growing at **40%+ YoY** per industry data).

### Target Customer Demographics

| Segment | Demographic & Behavioral Profile | Primary Entry Hook |
| :--- | :--- | :--- |
| **Consumers (Demand)** | Urban & semi-urban Indians aged **20–45**; smartphone & UPI active (**554.9M+ UPI users** nationally; **95–97% urban youth mobile ownership**); households, college students, and dual-income families valuing speed, fair local pricing, and trusted recommendations. | Free local discovery, live queues, "Ask Your Street" reverse quotes, My People safety sharing. |
| **Supply Tier 1: Local Shops** | Single-owner and 2–5 outlet retail/food/salon/coaching SMBs (monthly revenue ₹1.5L–₹15L) tired of 30%+ aggregator cuts or burned by Justdial contracts. | Free digital storefront + direct UPI + queue management -> upgrades to Pro/Business+. |
| **Supply Tier 2: Solo Pros** | Skilled freelancers (beauticians, AC/appliance repair, plumbers, home tutors, photographers, fitness coaches) aged **22–48** seeking direct neighborhood leads without 20–25% Urban Company fees. | Free profile + portfolio reels + "Available Right Now" pulse -> buys Lead Credit Packs / Pro. |

---

## 7. Market Sizing (TAM, SAM, SOM) & Industry Growth Rate

### Researched Industry Macro & Growth Rates (2025–2026)
* **India Retail Market:** **$1.12T – $1.34T**, growing at **11%–12.8% CAGR**; traditional *kiranas* and micro-merchants drive **80%–85% of trade** across **12–14 million outlets** (out of **~63 million total Indian MSMEs**).
* **India Hyperlocal Commerce & Delivery Market:** **~$20 Billion**, projected to grow at **22% – 26.2% CAGR** (2025–2032), with Tier-2/Tier-3 cities growing **40%+**.
* **India Home Services Market:** **~₹5,100–₹5,210 Billion (~$60 Billion)** growing at **10%–11% CAGR** (reaching ~$100B by FY30), while the **digital/online home services segment** is growing at **18%–22% CAGR** (~₹41–43B today, doubling by FY30).

### Bottom-Up & Top-Down TAM / SAM / SOM

| Market Tier | Scope & Definition | Supply Count | Revenue Sizing (Annualized SaaS + Lead-Gen at ₹10,788/yr Blended ARPU) | Underlying GMV Opportunity |
| :--- | :--- | :--- | :--- | :--- |
| **TAM** *(Total Addressable Market)* | All Indian hyperlocal retail storefronts (~14M *kiranas*/shops) + urban/semi-urban local service providers & pros (~6M) | **20,000,000** businesses & pros | **₹21,576 Crore / yr** (~**$2.54 Billion / yr**) | **$80B+** combined retail & local home services |
| **SAM** *(Serviceable Addressable Market)* | Smartphone-active, UPI-enabled SMBs & solo pros across Top 50 Indian Metro, Tier-1 & Tier-2 cities | **3,500,000** reachable businesses & pros | **₹3,776 Crore / yr** (~**$444 Million / yr**) | **~$18B – $22B** urban digital hyperlocal spend |
| **SOM — Year 3** *(5–8 Cities)* | Realistic 3-year operational capture (~2.3% onboarded in active zones; 10% paid conversion) | **80,000** onboarded (**8,000** paid) | **₹8.63 Crore ARR** (~**$1.02 Million**) | **~₹240 Cr+** localized GMV facilitated |
| **SOM — Year 5** *(Top 20–25 Cities)* | ~1.43% of SAM paid merchant base across major urban corridors | **450,000** onboarded (**50,000** paid) | **₹53.94 Crore ARR** (~**$6.35 Million**) | **~₹1,500 Cr+** localized GMV facilitated |

*(Year 1 Beachhead SOM in Pune alone: ~150,000–200,000 total addressable shops/pros -> **5,000 onboarded** & **500 paying** = **₹53.94 Lakhs Exit ARR**).*

---

## 8. MVP Launch Timeline & Execution Roadmap

STRYT is **not** at the ideation/wireframe stage—the core platform (`v1.0.107`) is already built, hardened across multi-hat navigation, feature-first onboarding, precise startup location, and 1,571 automated tests. The launch plan focuses on Play Store graduation and hyperlocal liquidity density:

| Phase | Timeframe | Concrete Milestones & Deliverables |
| :--- | :--- | :--- |
| **Phase 1: Closed Testing & Production Graduation** *(In Progress)* | **Weeks 1–3** | • Complete Google Play 14-day closed test (`v1.0.107`, 12+ continuous opted-in testers) & Background Location verification video.<br>• Verify Supabase Prod parity (`gnswxlfmcwyhmzlfipql`, 309 migrations) & 11 Edge Functions (`npm run check-migrations`, `npm run lint:migrations`).<br>• Core release hardening & pre-release 2 remediation (`PRE_RELEASE_2_REMEDIATION_PLAN.md`: atomic logout, delegate delivery RBAC, 12h multi-hat digest, hat-isolated back navigation, foreground precise location, feature-first console gating) shipped in `v1.0.107`. |
| **Phase 2: Public Android + PWA Launch & Seed Pune Cluster** | **Weeks 4–8 (Month 2)** | • Graduate to **Google Play Production** (`in.stryt.app`) + `stryt.in` PWA.<br>• Hyper-focused neighborhood blitz in **2 Pune micro-clusters** (e.g., *Kothrud/Karve Nagar* + *Baner/Aundh*): onboard **500 free merchants/pros** via feet-on-street + QR standees to solve cold-start liquidity. |
| **Phase 3: Monetization Activation & Retention Loops** | **Months 3–6** | • Wire automated **UPI Autopay / Razorpay or PhonePe PG subscription checkout** into `proService.ts` (replacing placeholder manual/unrouted state) for Pro plans & Lead Packs.<br>• Launch **iOS App Store build** (Sign in with Apple + APNs + `GoogleService-Info.plist`).<br>• Target **1,500 onboarded / 150 paid** in Pune (~₹1.35L MRR). |
| **Phase 4: Full Pune Saturation & Automated Rider Ops** | **Months 7–12** | • Expand across all major Pune micro-markets (Viman Nagar, Kharadi, Wakad, Hadapsar, Camp).<br>• Enable Hindi & Marathi localization (`LANGUAGES_ENABLED = true`, dictionaries in `src/lib/i18n/{hi,mr}.ts` already drafted).<br>• Target **5,000 onboarded / 500 paid** (~₹4.50L Exit MRR / ₹53.9L Exit ARR). |
| **Phase 5: Multi-City Playbook Replication** | **Months 13–24** | • Replicate Pune street-cluster playbook into **Nashik, Nagpur, and Navi Mumbai/Thane**.<br>• Offload 12s live GPS pings to Ephemeral Realtime Broadcast channels (`ARCHITECTURE.md` Phase 2 scaling) -> **2,500 paid merchants (~₹2.70 Cr ARR)**. |

---

## 9. Revenue Model, Pricing Strategy & Revenue Streams

### Pricing Philosophy: "Free to Enter, High-ROI SaaS + Pay-Per-Lead Upsell"
Indian SMBs resist upfront paywalls and despise 25%–30% commissions. STRYT uses a **Freemium SaaS + Usage Credits** hybrid (aligned with successful Indian B2B2C benchmarks like Khatabook/Dukaan, upgraded for hyperlocal discovery).

*(Note: `src/services/core/proService.ts` currently contains early scaffolded constants `BASIC` ₹499/3mo, `PRO` ₹999/6mo, `PREMIUM` ₹1,999/12mo and `LEAD_PACK_10` ₹199 / `LEAD_PACK_50` ₹799. For commercial scale, the tiers below optimize ARPU to ₹899/mo blended while keeping the micro-entry lead packs intact.)*

### Four Core Revenue Streams

1. **Tiered B2B SaaS Subscriptions (~75% of Revenue)**
   * **Free Forever ("Street Listing" — ₹0/mo):** Verified storefront or provider profile, up to 25 catalog items, direct UPI QR settlement (**0% commission**), basic 1:1 chat, 3 free "Ask Your Street" bids/month.
   * **Street Pro (₹499/month or ₹4,999/year):** Unlimited catalog & inventory alerts, bulk-deal campaigns, live queue management, appointment calendar, digital Customer Khata & payment verification, up to **3 delegated staff logins**, 15 monthly Lead Credits, and priority search ranking.
   * **Street Business+ (₹1,499/month or ₹14,999/year):** Multi-branch console (up to 5 stores), full **Delivery Rider Dispatch & Live Tracking Board**, unlimited staff terminals, featured 24h community story/banner slots, and 50 monthly Lead Credits.
2. **High-Intent Lead Credit Packs (~15% of Revenue)**
   * Once free/included monthly bids are exhausted, merchants & solo pros buy prepaid packs to bid on live **"Ask Your Street"** neighborhood requests:
     * **10 Lead Credits:** ₹199 (~₹20/verified hyperlocal lead)
     * **50 Lead Credits:** ₹799 (~₹16/verified hyperlocal lead)
3. **Hyperlocal Promoted Placement / "Street Boosts" (~10% of Revenue)**
   * Self-serve micro-ads (`₹99 – ₹299` for 7 days) allowing salons, cafes, or coaching centers to pin featured offers or community bulk deals to users within a strict 1–3 km radius.
4. **Optional Phase-2+ Fintech & Delivery Convenience Layer (Upside / Not Baked Into Base ARPU)**
   * Flat **₹5–₹10 platform convenience fee** on facilitated rider-delivered orders or optional working-capital/merchant micro-credit referrals once transaction ledger density matures.

### Blended Paid ARPU Derivation
* Assume Paid Merchant Mix: **75% Street Pro** (`₹499/mo`) + **25% Street Business+** (`₹1,499/mo`) = **₹749/mo** base subscription ARPU.
* Plus **₹150/mo** average spend on Lead Credit Packs & 7-day Street Boosts across the active paid base.
* **Total Blended Paid ARPU = ₹899 / month** (**₹10,788 / year** or ~$10.60/mo).

---

## 10. Unit Economics & SaaS/Marketplace KPIs

Every figure below is mathematically reconciled on a **per-paying-merchant** cohort basis:

| Metric | Formula / Definition | STRYT Baseline Value | Benchmarks & Commentary |
| :--- | :--- | :--- | :--- |
| **Conversion Rate (Free → Paid)** | Paid Merchants / Total Verified Free Merchants | **10.0%** *(Range: 8–12%)* | Driven by bid limits (3 free/mo), staff access, & queue/Pro unlocks. |
| **Consumer Browse-to-Action Rate** | Requests + Orders + Bookings / Active Visitors | **18–25%** *(Requests)* / **8%** *(Browse)* | High intent because discovery is constrained to walkable/local 1–5 km radius. |
| **Blended Paid ARPU** | Monthly Recurring + Usage Rev / Paid Merchants | **₹899 / month** *(₹10,788/yr)* | 75% Pro + 25% Business+ + ₹150/mo avg Lead/Boost add-on. |
| **Direct COGS per Paid Merchant** | Cloud/DB + OTP SMS + Maps + PG fees + Support | **₹110 / month** | Supabase/Vercel (~₹40) + OTP/Push/Maps (~₹25) + PG/Support (~₹45). |
| **Gross Margin (%)** | `(ARPU − COGS) / ARPU` | **87.8%** *(₹789 / mo)* | Pure asset-light software economics (no dark stores, no rider payroll). |
| **Contribution Margin (CM1 / CM2)** | **CM1:** `ARPU − COGS` · **CM2:** `CM1 − ₹90` variable retention/WhatsApp nudges | **CM1: ₹789 (87.8%)** <br> **CM2: ₹699 (77.8%)** | Positive from Month 1 of a merchant's paid lifecycle. |
| **CAC (Customer Acquisition Cost)** | `₹350` cost per free onboarded shop ÷ `10%` conversion | **₹3,500** per paying merchant | Field rep + QR standee + OTP cost; drops to ~₹2,200 as organic/referral mix rises. |
| **Monthly Churn & CRR** | Paid Logo Churn = `4.0% / mo` · `CRR = 1 − Churn` | **Monthly CRR: 96.0%** <br> **Annual CRR: 61.3%** | Matches best-in-class Indian paid SMB SaaS (3–5% monthly churn); workflow lock-in via staff logins, Khata & queues. |
| **Paid Lifespan** | `1 / Monthly Churn Rate` | **25.0 months** | `1 / 0.04 = 25 months`. |
| **LTV / CLV** | `(ARPU × Gross Margin %) / Monthly Churn` | **₹19,725** *(Gross)* <br> **₹17,475** *(CM2 basis)* | `₹789 / 0.04 = ₹19,725`. |
| **LTV / CAC Ratio** | `LTV / CAC` | **5.64x** *(Gross)* / **4.99x** *(CM2)* | Well above the **3.0x** VC threshold (stress test at 6% churn & ₹4k CAC = **3.29x**). |
| **CAC Payback Period** | `CAC / Monthly CM1` (or `CM2`) | **4.4 months** *(CM1)* / **5.0 months** *(CM2)* | Rapid capital recycling under the <12-month Indian seed standard. |

### Revenue Ramp: MRR & ARR Trajectory (Years 1–5)

| Milestone | Total Onboarded Supply | Free-to-Paid Conv. | Active Paid Merchants | **Exit MRR** | **Exit ARR** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Month 6 (Pune Pilot)** | 1,500 | 10.0% | **150** | **₹1.35 Lakhs** | **₹16.18 Lakhs** |
| **Year 1 (Full Pune)** | 5,000 | 10.0% | **500** | **₹4.50 Lakhs** | **₹53.94 Lakhs** |
| **Year 2 (3 Cities)** | 25,000 | 10.0% | **2,500** | **₹22.48 Lakhs** | **₹2.70 Crore** |
| **Year 3 (5–8 Cities)** | 80,000 | 10.0% | **8,000** | **₹71.92 Lakhs** | **₹8.63 Crore** |
| **Year 4 (20 Cities)** | 200,000 | 11.0% | **22,000** | **₹1.98 Crore** | **₹23.73 Crore** |
| **Year 5 (Pan-India)** | 450,000 | 11.1% | **50,000** | **₹4.50 Crore** | **₹53.94 Crore** |

---

## 11. Burn Rate, CAPEX, OPEX, Scalability & 5-Year NPV

### Capital vs. Operating Expenditure (Year 1 Baseline)

* **CAPEX (Capital Expenditure — Year 1: ~₹10 Lakhs total):**
  * Hardware & QA device lab (low-RAM Android + iOS test devices, dev machines): ₹4.5 Lakhs
  * Store accounts, trademark/IP registration, and initial QR standee/print tooling dies: ₹3.0 Lakhs
  * Initial staging/security audit tooling & miscellaneous setup: ₹2.5 Lakhs
* **OPEX (Operating Expenditure — Year 1: ~₹7.00 Lakhs/month = ₹84 Lakhs/year):**
  * **Core Engineering & Product (Lean team of 3–4):** ₹3.80 Lakhs/month
  * **Pune Field Supply Acquisition ("Street Champions", 3–4 reps):** ₹1.35 Lakhs/month
  * **Cloud Infrastructure, Auth SMS & Observability:** ₹0.45 Lakhs/month
  * **Hyperlocal Marketing, Merchant Standees & Community Activation:** ₹1.05 Lakhs/month
  * **Legal, Compliance (DPDP/Play), Accounting & Admin:** ₹0.35 Lakhs/month
* **Burn Rate & Runway:**
  * **Year 1 Gross Monthly Burn:** **₹7.00 Lakhs / month** (~$8.2k/mo).
  * **Year 1 Net Monthly Burn:** **~₹5.20 Lakhs / month** (net of ~₹1.8L avg monthly revenue across Y1).
  * On a **₹1.50 Crore Pre-Seed raise**, STRYT secures **~22–24 months of runway** (even allowing for modest Y2 team scaling).

### Infrastructure Scalability & Unit Cost Leverage (`ARCHITECTURE.md` Verified)
STRYT scales without linear server or headcount bloat:
1. **Tier 1–2 (0 to 30,000 DAU / 250,000 MAU):** Runs on **Supabase Pro ($25/mo)** + Vercel Edge CDN + PostGIS GiST indexing (5–20 ms spatial queries) + `clampRadiusForViewer()` guest throttling.
2. **Tier 3 (50,000–150,000 DAU / 1M MAU):** **Pro + Dedicated Compute ($100–$250/mo)** + offloading 12-second rider/My People GPS pings from Postgres WAL writes to **Ephemeral Realtime Broadcast Channels** (persisting to DB only on order milestones/handoffs).
3. **Tier 4 (250,000–1M+ DAU / 3M+ MAU):** Postgres Read Replicas + Cloudflare/Redis edge caching for `/categories` & `/explore` + CDN media offload.
4. **Auth Cost Guardrail:** Firebase Phone Auth provides 10,000 free verifications/mo, then **$0.015–$0.06/OTP**—mitigated via long-lived persistent sessions, Google Sign-In fallback, and `sessionStorage`/server rate limiting already implemented in `firebase-phone-auth`.

### 5-Year Cash Flow Projection & Net Present Value (NPV)
Assumes **18% Risk-Adjusted Discount Rate (WACC)** standard for Indian early-stage venture models:

| Period | Avg Annual Revenue | Total Costs *(COGS + OPEX + Tax)* | CAPEX | **Free Cash Flow (FCF)** | Discount Factor `(1.18)^t` | **Present Value (PV)** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Year 0 (Setup)** | ₹0 | ₹0 | ₹10.0 L | **−₹10.00 L** | 1.0000 | **−₹10.00 L** |
| **Year 1** | ₹22.0 L | ₹84.0 L | ₹5.0 L | **−₹67.00 L** | 1.1800 | **−₹56.78 L** |
| **Year 2** | ₹162.0 L | ₹195.0 L | ₹8.0 L | **−₹41.00 L** | 1.3924 | **−₹29.45 L** |
| **Year 3** | ₹566.0 L | ₹440.0 L | ₹12.0 L | **+₹114.00 L** | 1.6430 | **+₹69.38 L** |
| **Year 4** | ₹1,618.0 L | ₹1,214.0 L *(incl. 25% tax)* | ₹18.0 L | **+₹386.00 L** | 1.9388 | **+₹199.09 L** |
| **Year 5** | ₹3,884.0 L | ₹2,771.0 L *(incl. 25% tax)* | ₹25.0 L | **+₹1,088.00 L** | 2.2878 | **+₹475.57 L** |

* **5-Year Operating-Cash-Flow-Only NPV (@ 18% WACC):** **+₹6.48 Crore** (~$762k) — breakeven flips cash-flow positive in **Year 3**.
* **Enterprise NPV Including Terminal Value** *(conservative 5x Year-5 FCF = ₹54.40 Cr discounted by 2.2878 = ₹23.78 Cr)*: **+₹30.26 Crore** (~$3.56M).
* *Discount-Rate Sensitivity (Operating FCF Only):* **+₹7.37 Cr** at 15% WACC · **+₹5.47 Cr** at 22% WACC.

---

## 12. Valuation & Equity Dilution Strategy

Grounded in **2025–2026 Indian Pre-Seed / Seed market benchmarks** (Pre-Seed: ₹4–12 Cr pre-money with 10%–20% dilution; Seed: ₹8–25 Cr pre-money with 15%–25% dilution; abolition of Angel Tax under Sec 56(2)(viib) eases SAFE/iSAFE conversions):

### Current Round Structure: Late Pre-Seed / Angel (Recommended)
Because STRYT already has a **complete, audited multi-platform product (`v1.0.107`)** live in Play closed testing rather than just slides, it justifies the upper-middle band of Indian Pre-Seed pricing:

* **Capital Raise Target:** **₹1.50 Crore** (~$176k USD) via **iSAFE / Convertible Note or Priced Equity**
* **Pre-Money Valuation:** **₹8.50 Crore** (~$1.00M USD)
* **Post-Money Valuation:** `₹8.50 Cr + ₹1.50 Cr` = **₹10.00 Crore** (~$1.18M USD)
* **Investor Equity Dilution:** `₹1.50 Cr / ₹10.00 Cr` = **15.0%**

### Illustrative Use of Funds (₹1.50 Crore / 18–22 Month Runway)
* **40% (₹60L) — Supply Acquisition & Pune Density:** Street-level onboarding team, merchant QR standees, neighborhood launch activations.
* **35% (₹52.5L) — Product & Engineering Hardening:** Play Production launch, automated UPI subscription checkout, iOS launch, localization (Hindi/Marathi), and telemetry optimization.
* **15% (₹22.5L) — Consumer Growth & Community Marketing:** Campus/society referral loops, hyperlocal digital campaigns.
* **10% (₹15L) — Infra, Compliance & Buffer:** Supabase/Firebase scaling, DPDP/legal hygiene, working capital reserve.

### Two-Stage Cap Table & Dilution Roadmap

| Stakeholder | Pre-Financing | Post Pre-Seed *(₹1.5 Cr @ ₹8.5 Cr Pre, +10% ESOP)* | Post Seed *(Illustrative ₹8 Cr @ ₹32 Cr Pre)* |
| :--- | :---: | :---: | :---: |
| **Founders** | 100.0% | **75.0%** | **60.0%** |
| **ESOP Pool** | — | **10.0%** *(Created pre-Seed)* | **8.0%** |
| **Pre-Seed Investors** | — | **15.0%** | **12.0%** |
| **Seed Investors** | — | — | **20.0%** |
| **Total** | **100.0%** | **100.0%** | **100.0%** |

*(Key Investor Milestone to Unlock the Seed Round at ₹32 Cr+ Pre-Money: **5,000+ onboarded shops, 500+ paying merchants, ₹4.5L+ MRR, and proven 4–5 month CAC payback in Pune**).*

---

## 13. Ready-to-Use 12-Slide Pitch Deck Blueprint

1. **Slide 1 — Title:** *STRYT — Your Street. Your People.* (Hyperlocal Commerce, Services & Community OS for Urban India).
2. **Slide 2 — Problem:** Neighborhood SMBs bleed 30–40% to aggregators or get fake leads on directories; consumers juggle 6 apps with zero real-time street visibility.
3. **Slide 3 — Solution:** One multi-hat app unifying **Live Storefronts & Queues**, **Appointments**, **"Ask Your Street" Reverse Bidding**, **Scoped Staff/Rider Ops**, and **Neighborhood Stories**.
4. **Slide 4 — Product & Live Demo:** Screenshots of `v1.0.107` (MapLibre street view, feature-first dynamic Grocery vs. Salon CTAs, Request->Agreement milestone flow, Rider Live Board).
5. **Slide 5 — Why Now:** 555M+ UPI users, 95%+ urban smartphone penetration, SMB revolt against aggregator take-rates, and 22–26% hyperlocal CAGR led by non-metro/suburban density.
6. **Slide 6 — Market Size:** TAM **₹21,576 Cr ($2.54B)** SaaS/Lead-gen · SAM **₹3,776 Cr ($444M)** Top 50 Cities · 5-Yr SOM **₹53.94 Cr ARR**.
7. **Slide 7 — Competition:** 2x2 Matrix (*Commission Burden* vs. *Real-Time Multi-Vertical Depth*) showing STRYT winning over Justdial, Urban Co., Swiggy, GBP/WhatsApp, and MyGate.
8. **Slide 8 — Business Model:** Free core listing (0% direct UPI commission) -> **₹499/mo Pro**, **₹1,499/mo Business+**, **₹199–₹799 Lead Packs**, and **₹99–₹299 Street Boosts** (**₹899 blended ARPU**).
9. **Slide 9 — Unit Economics:** **87.8% Gross Margin**, **₹3,500 Paid CAC**, **₹19,725 LTV**, **5.64x LTV/CAC**, **4.4-month payback**, **96% monthly CRR**.
10. **Slide 10 — Traction & Tech Moat:** `v1.0.107` built & in Google Play closed testing; 103 PostGIS public tables, 340+ RPCs, 1,571 automated tests (`149` suites), multi-tenant staff RBAC & OTA updates.
11. **Slide 11 — GTM & Roadmap:** 2-cluster Pune blitz -> 500 paid merchants (Y1) -> 3-city expansion (Y2) -> Pan-India 50k paid merchants (Y5).
12. **Slide 12 — The Ask:** Raising **₹1.50 Crore** at **₹8.50 Crore Pre-Money (15% dilution)** for 22–24 months runway to hit Pune product-market fit & ₹54L Exit ARR.

---

## 14. Reference Sources (Internal & External Research)

* **Internal Codebase & Engineering Docs:** `PRODUCT_SCREEN_ATLAS.md` (`v1.0.107`), `ARCHITECTURE.md` (Scalability Tiers & Telemetry Math), `src/services/core/proService.ts`, `src/lib/businessPackages.ts`, `PLAY_CLOSED_TEST_TODAY.md`.
* **External Market & Benchmark Research (2025–2026):**
  * India Hyperlocal Commerce (~$20B, 22%–26.21% CAGR; Tier-2/3 >40% growth): *Makreo Research, Ken Research, Zopping / Future Market Insights*.
  * India Retail & Kirana/MSME Digitization ($1.12T–$1.34T retail, 12–14M kiranas, ~63M MSMEs, ONDC/Magicpin): *IMARC Group, FICCI, IBEF, PIB / DPIIT, Fortune India*.
  * India Home Services TAM & Urban Company (~₹5,100–5,210B TAM, 18–22% digital CAGR; UC ~₹1,560 Cr FY26 rev, 8.5–25% commission): *Business Standard, HDFC Tru, Kotak Neo, Simply Wall St, New Indian Express*.
  * Swiggy/Zomato Effective SMB Commissions (17–28% base, 30–40%+ stacked effective cut) & Justdial Lead/ECS Pain Points: *MenuManager, TBWXpress, Consumer Court / Voxya*.
  * India UPI Adoption (~554.9M users) & Pune Metro Population (~6.5–7M+): *PIB, DD News, Asian Transport Observatory*.
  * India Pre-Seed/Seed Valuation, Dilution & SMB SaaS Benchmarks (₹4–12 Cr Pre-Seed, 10–20% dilution; 3–5% paid SMB monthly churn; >2.5–3x LTV/CAC): *Kae Capital, RaiseIQ, SeedScope, The Impact CFO, Plotline / Khatabook benchmarks*.
