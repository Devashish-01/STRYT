# STRYT — Candid Investor Due-Diligence Review & Verdict

> **Review Date:** 2026-12-08  
> **Codebase & Planning Baseline Audited:** `stryt@1.0.109` ([`package.json`](../../../package.json)), [`STRYT_PITCH_DECK_MASTER_PLAYBOOK.md`](../marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md), [`02_CLOSED_TEST_MARKETING_PLAYBOOK.md`](../../../marketing/02_CLOSED_TEST_MARKETING_PLAYBOOK.md), [`PRE_RELEASE_UX_POLISH_REPORT.md`](../design/PRE_RELEASE_UX_POLISH_REPORT.md), [`REACT_NATIVE_PRODUCTION_RELEASE_PLAN.md`](../plans/REACT_NATIVE_PRODUCTION_RELEASE_PLAN.md), [`REACT_NATIVE_1_TO_1_REPLICATION_PLAN.md`](../plans/REACT_NATIVE_1_TO_1_REPLICATION_PLAN.md), [`PG_MANAGEMENT_INTEGRATION_PLAN.md`](../plans/PG_MANAGEMENT_INTEGRATION_PLAN.md), [`operator.yaml`](../../../legal/operator.yaml), and [`proService.ts`](../../../src/services/core/proService.ts).  
> **Perspective:** Unfiltered early-stage angel / pre-seed investment committee view — evaluating the product, current execution plan, unit economics, and investability as-is.

---

## 1. The Verdict: Will I Invest Today?

**No — hard pass today.** Not because the product is weak, and not because you lack engineering ability, but because **your priorities, capital allocation, and proof points are currently backwards**.

On the current pitch ([`STRYT_PITCH_DECK_MASTER_PLAYBOOK.md`](../marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md)), you are asking for **₹1.50 Crore at ₹8.50 Crore pre-money (₹10.00 Crore post-money, 15% dilution)** for an asset that today has:

* **Zero public Google Play Production users** (still gating into the 14-day closed test per [`PLAY_CLOSED_TEST_TODAY.md`](../launch/PLAY_CLOSED_TEST_TODAY.md)),
* **₹0 in validated recurring revenue** (paid upgrades are unrouted and unwired in [`proService.ts`](../../../src/services/core/proService.ts)),
* **No incorporated company** ([`operator.yaml`](../../../legal/operator.yaml) is still a sole proprietorship with no CIN/GSTIN), and
* **Split engineering focus**, actively maintaining and rewriting a second native app (`mobile/`) while adding new verticals before proving **10 real shops on 1 real street** will pay and renew.

You do **not** have a building problem. You have a **ruthless focus and street-distribution discipline problem**.

---

## 2. How I View the Product

### What Earns Real Respect
* **Real engineering, not a no-code shell or slideware:** Multi-hat identity (`customer`, `business`, `provider`, `delivery`), PostGIS radius gating, live FIFO walk-in queues, *Ask Your Street* reverse-bidding agreements, scoped staff terminals (`business_access_sessions`) that protect owner privacy, and **52/52 flow coverage** in E2E ([`COVERAGE.md`](../../../tests/e2e/COVERAGE.md)).
* **A smart initial wedge:** Rejecting 20–40% aggregator commissions and Justdial spam in favor of **0% commission direct UPI + live queue visibility + local reverse quotes** addresses a genuine pain point for neighborhood salons, bakeries, repair pros, and local retail shops.

### The Core Product Problem: "Swiss Army Knife Syndrome"
Look at everything STRYT is trying to be before reaching 100 daily active users:
1. Local storefront catalog, cart checkout, delivery dispatch, and live rider tracking
2. Salon/service appointment scheduling and live walk-in FIFO queues
3. *Ask Your Street* reverse-bidding marketplace and tracked milestone agreements
4. Neighborhood social feed, 24-hour geo-stories, and bulk group buying
5. *My People* emergency background GPS location sharing
6. A weekend tourism & hill/trek directory (`139` Pune & near-Pune places drafted in [`PUNE_PLACES_MASTER_CATALOG.md`](../product/PUNE_PLACES_MASTER_CATALOG.md))
7. **PG & Hostel resident rent-ledger SaaS** ([`PG_MANAGEMENT_INTEGRATION_PLAN.md`](../plans/PG_MANAGEMENT_INTEGRATION_PLAN.md))

**Investor read:** When a v1.0 pre-launch app bundles seven distinct products into one experience, it means **you still haven’t committed to the single recurring habit that brings a user back on a Tuesday afternoon.** You are adding surface area sideways instead of driving density and repeat usage on one core transaction loop.

---

## 3. Brutal Critique of Your Current Planning

### A. Rewriting the App in React Native (`mobile/`) Pre-Launch Is Self-Sabotage
* You already have a working, Play-signed Capacitor 8 Android app (`versionCode 160` / `1.0.109`, [`REACT_NATIVE_1_TO_1_REPLICATION_PLAN.md`](../plans/REACT_NATIVE_1_TO_1_REPLICATION_PLAN.md)).
* Simultaneously, you have launched a parallel Expo/React Native rewrite (`mobile/`) that your own CTO audit rates **not ready for public Play distribution**, citing **5 P0 blockers** (wrong keystore SHA-1 breaking Auth, missing FCM channels dropping background pushes, restricted battery permissions, unguarded console routes, ~88 MB debug APK) and **~35–40% screen/feature parity gaps** ([`REACT_NATIVE_PRODUCTION_RELEASE_PLAN.md`](../plans/REACT_NATIVE_PRODUCTION_RELEASE_PLAN.md)).
* **Investor reality check:** No shopkeeper or customer on a street in Pune cares whether your tab bar is Capacitor or React Native. Running two mobile stacks as a solo/lean founder before product-market fit cuts feature velocity in half. If I invest ₹1.50 Crore today, I worry you will burn runway maintaining parity between two codebases instead of closing streets.

### B. Your Closed-Test GTM Plan Has a Hidden Cold-Start Trap
In [`02_CLOSED_TEST_MARKETING_PLAYBOOK.md`](../../../marketing/02_CLOSED_TEST_MARKETING_PLAYBOOK.md), your playbook mixes two incompatible objectives:
1. **Google Play compliance (12 continuous testers for 14 days):** Pulling indie devs from `r/AndroidClosedTesting` and random Instagram commenters (`Comment "STRYT"`) solves Play Console’s opt-in counter, **not product validation**.
2. **Real hyperlocal seeding ("Street Zero"):** Your own [`PRE_RELEASE_UX_POLISH_REPORT.md`](../design/PRE_RELEASE_UX_POLISH_REPORT.md) notes that outside active pilot pockets, *Nearby on your street* collapses into blank space. If a real user from `r/pune` opens the app in Hadapsar while your 5–7 seeded shops sit in Kothrud, they churn in 20 seconds.
3. **Founder geography mismatch:** [`operator.yaml`](../../../legal/operator.yaml) anchors your legal footprint in **Indore, Madhya Pradesh**, while your pitch deck, place catalog, and GTM bet on **Pune**. Hyperlocal marketplaces require founder boots on the ground in the launch neighborhood—launching Pune remotely from Indore at pre-seed is an unnecessary execution risk.

### C. Your Monetization & Unit Economics Do Not Survive Basic Diligence
Three discrepancies jump out immediately when comparing your slides against the repo:

1. **Code vs. Deck Pricing Mismatch (5.4x Gap) & Unwired Billing:**
   * Pitch deck models **₹499/mo (`Street Pro`)** and **₹1,499/mo (`Street Business+`)** for an **₹899/mo blended paid ARPU** ([`STRYT_PITCH_DECK_MASTER_PLAYBOOK.md`](../marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md)).
   * [`proService.ts`](../../../src/services/core/proService.ts) hardcodes `BASIC` at **₹499 / 3 months (~₹166/mo)**, `PRO` at **₹999 / 6 months (~₹166/mo)**, and `PREMIUM` at **₹1,999 / 12 months (~₹166/mo)**—and explicitly states that paid upgrades are **not wired to any payment provider** and the upgrade screen is **unrouted**. Neither `PRO_PLANS` nor `LEAD_PACKS` is called anywhere in `src/` or `mobile/src/`.
   * Meanwhile, [`02_BUSINESS_POTENTIAL_AND_MONETIZATION.md`](../analysis/app-analysis/02_BUSINESS_POTENTIAL_AND_MONETIZATION.md) still models a **5–8% marketplace transaction cut** as 45% of revenue, contradicting your **0% commission direct UPI** positioning. Conflicting monetization narratives inside the data room destroy credibility in diligence.

2. **Over-Optimistic Churn (`4%/month` = 25-Month Lifespan):**
   * Selling a recurring ₹499–₹1,499/month SaaS subscription to Indian micro-kiranas, barbers, and solo pros—when Google Business Profile, WhatsApp Business, and UPI QR standees are free—typically sees **8–15%+ monthly churn** unless you own either payment flow/credit or irreplaceable buyer demand. A `4%/month` assumption is unverified spreadsheet optimism until Cohort Month-3 renewals prove it.

3. **The "0% Commission" Consumer-CAC Paradox:**
   * Giving away 0% direct UPI transactions wins merchant goodwill, **but leaves you zero transaction take-rate to subsidize consumer acquisition and retention.** Free merchants will only upgrade to paid Pro/Lead Packs if STRYT already sends them consistent local consumer demand—meaning consumer CAC must be funded upfront out of thin SaaS ARPU.

### D. Structural & Operational Loose Ends
* **Not legally investable today:** [`operator.yaml`](../../../legal/operator.yaml) still lists a sole proprietorship (`cin_or_registration: "Not applicable"`). Angels and funds cannot execute an iSAFE or priced equity check until a Private Limited entity is incorporated with clean IP assignment (`stryt.in`, `in.stryt.app`, repo).
* **Database still in Tokyo (`ap-northeast-1`):** [`SERVER_LOCATION_MUMBAI.md`](../plans/SERVER_LOCATION_MUMBAI.md) confirms the live production Supabase instance is still in Tokyo (adding ~120–180 ms per request for Indian users) and the Mumbai migration has not started. Moving live databases after real merchants onboard is far riskier than moving pre-launch.
* **The AI-acceleration illusion:** The volume of polished markdown strategy docs, catalogs, and parallel rewrites created at high speed creates a major diligence warning sign: **high engineering/planning output can mask avoidance of the hardest part of a hyperlocal startup—walking into 50 neighborhood shops and getting real owners to use and pay for your product.**

---

## 4. Exact Milestones to Flip My "No" Into a Check

There is a real, defensible company inside STRYT if you strip away 70% of the distraction and prove **physical-world density** first. Even then, without proven revenue, ₹8.50 Crore pre-money will face heavy valuation pushback (realistic pre-traction angel pricing sits closer to ₹3–4 Crore cap for a ₹25–50L check unless live metrics defend higher).

Here is the 60-day mandate required before asking for institutional or serious angel money:

1. **Freeze New Verticals & Pause the React Native Rewrite:**
   Ship the working Capacitor build (`in.stryt.app`) through Google Play Production. Put `mobile/` on hold until PMF, and stop building new feature verticals (no more PG expansion, no more place catalogs).
2. **Finish Core Launch Hygiene:**
   Execute the Tokyo → Mumbai Supabase migration and fix the empty-radius cold-start UX so new visitors never land on dead whitespace.
3. **Win ONE 2 km² Physical Neighborhood First:**
   Pick one dense street cluster **where you can walk into shops in person daily** (Indore if based in Indore; Pune only if physically present on the ground). Reach:
   * **30 active, non-friend neighborhood merchants/providers** with live catalogs, slots, or queues,
   * **300+ real local neighborhood users** inside that same 2 km² radius, and
   * **100+ real completed transactions/bookings/queues/*Ask Your Street* agreements** in a 30-day window (excluding test/friend swaps).
4. **Validate Willingness to Pay Manually Before Building Billing UI:**
   Once 20 active shops have received real neighborhood customers from STRYT, walk in and ask them for **₹499/month via UPI** for Pro / Lead Credits. Come back with **10 actual paid conversions** and **Month-2 renewal data**.
5. **Incorporate & Reconcile the Data Room:**
   Register the Private Limited entity, assign all IP, and align [`proService.ts`](../../../src/services/core/proService.ts), [`STRYT_PITCH_DECK_MASTER_PLAYBOOK.md`](../marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md), and legacy analysis docs under `archive/docs/` so every number matches.

---

## 5. Bottom-Line Summary

| Dimension | Investor Verdict |
|---|---|
| **Engineering & Product Craft** | **Strong (Top 5% for pre-seed)** — real PostGIS, multi-hat RBAC, E2E test rigor |
| **Product Focus** | **Weak** — 7 overlapping products; missing one ruthless core habit |
| **GTM & Distribution Plan** | **Unproven / Split** — remote Pune ambition vs. Indore base; closed-test swap noise |
| **Monetization Readiness** | **Unwired** — ₹0 collected, 5.4x mismatch between code and pitch deck |
| **Corporate Investability** | **Blocked** — sole proprietorship; no Pvt Ltd CIN or IP assignment yet |
| **Investable Today?** | **No** — re-engage after Play Production launch + 10 paying merchants on 1 street |

