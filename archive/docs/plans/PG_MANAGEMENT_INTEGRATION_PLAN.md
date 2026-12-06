# STRYT — End-to-End Technical Plan: PG & Resident Management Integration

> **Status:** **Phase 1 Implemented & Production Migration Live (Pending Frontend Deploy & Staging E2E)**  
> Delivered on branch `main`: SQL migration [`20261206010000_pg_stay_and_residents.sql`](../../../supabase/migrations/20261206010000_pg_stay_and_residents.sql) is **live on Production (`gnswxlfmcwyhmzlfipql`)** (`0` drift across `311` migrations via `npm run check-migrations`), alongside PG schema/RPC types, `stay` business package, `residents` seller feature & delegation scope, `pgService`, `PgResidentsManager` (`/business/:id/manage/residents`), `MyStay` (`/my-stay`), conditional `Home` / `Profile` entry points, `BusinessPayments` rent claim queue, i18n parity (`en`/`hi`/`mr`), and unit tests ([`pgService.test.ts`](../../../src/services/marketplace/pgService.test.ts)). **Staging (`laswruzdyqehziyupmdm`) PG apply, frontend/OTA deploy, and Playwright E2E remain.**

> **Goal:** Integrate Paying Guest (PG) & Hostel property/resident management into STRYT cleanly and quickly by treating a PG as a verticalized Business (`packageKey = "stay"`) gated behind an opt-in Seller Feature (`residents`), with zero UI/UX pollution for non-PG businesses or non-resident neighbors.

---

## 1. Architectural Principles & UX Guardrails

1. **Zero Leakage Across Verticals:** Every PG owner tool, route, dial shortcut, and sidebar entry is gated behind `hasSellerFeature(business, "residents", false)` and `SellerFeatureGuard`. Non-PG businesses (`shop`, `dining`, `salon`, etc.) never see rooms, beds, or rent ledgers.
2. **Zero Clutter for Non-Resident Consumers:** No new bottom-nav tab, no extra Explore filter bloat, and no PG widgets for regular customers. Resident surfaces (`/my-stay`) appear **only** when the authenticated user has an `ACTIVE`, `NOTICE`, or pending residency invite (via [Home.tsx](../../../src/screens/Home.tsx) `TodayRail` and [Profile.tsx](../../../src/screens/Profile.tsx) `ProfileRightNow`).
3. **Reuse Existing STRYT Primitives:**
   - **Public Discovery & Inquiries:** `businesses` + `categories` + `business_qna` + `portfolio` + `ratings` + Business `chats`.
   - **Room Tiers & Bed Availability:** Existing `catalog_items` with `inventory_type = 'FINITE'` and atomic `catalogService.adjustQuantity` ([catalogService.ts](../../../src/services/marketplace/catalogService.ts)).
   - **Visit Scheduling:** Existing `appointments` + `AppointmentSheet`, reskinned with `"stay"` vocabulary (*"Schedule a Visit"*).
   - **Warden / Caretaker Delegation:** Existing `business_access_sessions` ([businessAccessService.ts](../../../src/services/marketplace/businessAccessService.ts)) widened with `"residents"`.
   - **UPI QR + Cash Verification:** Existing [PaymentMethodPanel.tsx](../../../src/components/PaymentMethodPanel.tsx), [PaymentStatusCard.tsx](../../../src/components/PaymentStatusCard.tsx), and [BusinessPayments.tsx](../../../src/screens/business/manage/BusinessPayments.tsx).
4. **Anti-Enumeration & Consent-First Resident Linking:** Because `public.users.phone` is protected (`REVOKE SELECT` in [20261204032000_private_login_phone_and_whatsapp.sql](../../../supabase/migrations/20261204032000_private_login_phone_and_whatsapp.sql)), adding a resident by phone **never** reveals whether an account exists or auto-pushes unsolicited dues onto another user's screen. Residents either link via explicit `@alias` invite or claim a matching-phone / 6-char PG invite code with explicit acceptance.

---

## 2. End-to-End System Flow

```mermaid
flowchart TD
    O["PG Owner onboards Business"] --> Cat["Selects PG & Hostels category"]
    Cat --> Pkg["stay package + residents feature enabled"]
    Pkg --> Pub["Public Storefront: Room tiers, Visit booking, QnA, Chat"]
    Pkg --> Con["PG Console: /business/:id/manage/residents"]
    Con --> Add["Owner or Warden adds Room/Bed + Resident (Name + Phone or @alias)"]
    Add --> Link["Resident accepts stay invite in TodayRail or via Join Code"]
    Con --> Gen["1-Tap Generate Monthly Rent RPC"]
    Gen --> Notif["CUSTOMER Notification + Home TodayRail Rent Due Card"]
    Notif --> Pay["Resident opens /my-stay and submits UPI UTR or Cash Claim"]
    Pay --> Confirm["Owner confirms receipt in Residents or Payments Console"]
```

---

## 3. Database & Security Design (Supabase / PostgreSQL)

### 3.1 Migration Inventory
- File: [`supabase/migrations/20261206010000_pg_stay_and_residents.sql`](../../../supabase/migrations/20261206010000_pg_stay_and_residents.sql)
- Checked by [`scripts/lint-migrations.mjs`](../../../scripts/lint-migrations.mjs) (pinned `search_path`, explicit `REVOKE ALL FROM public, anon`, `PII_TABLES` coverage, strict `SELECT`-only RLS on PG tables).

### 3.2 Package, Category & Feature Whitelist Updates
1. **Extended `package_key` CHECK constraints** (preserving medical exclusion from [`20261202_remove_medical_vertical.sql`](../../../supabase/migrations/20261202_remove_medical_vertical.sql)):
   - Updated `categories_package_key_check`, `businesses_package_key_check`, and `providers_package_key_check` from [`20260884_business_packages.sql`](../../../supabase/migrations/20260884_business_packages.sql) to include `'stay'`.
   - Updated `public.business_switch_package` to accept `'stay'`.
2. **Seeded PG Categories (`public.categories`):**
   - Parent: `c-stay` (`slug: 'pg-hostels'`, `name: 'PG & Hostels'`, `kind: 'BUSINESS'`, `package_key: 'stay'`).
   - Children: `c-stay-boys` (`Boys PG`), `c-stay-girls` (`Girls PG`), `c-stay-coliving` (`Co-living & Shared`), `c-stay-hostel` (`Student Hostel`).
3. **Extended `public.sync_seller_features()`** (from [`20261204010000_seller_enabled_features.sql`](../../../supabase/migrations/20261204010000_seller_enabled_features.sql)):
   - Added `'residents'` to the `businesses` allowed feature list (`providers` excluded).
   - Added disable guard: rejects turning off `'residents'` while `pg_residents` has rows in `('ACTIVE', 'NOTICE')` or `pg_rent_dues` has rows with `status = 'PENDING_CONFIRM'`, and rejects turning off `'payments'` while `pg_rent_dues` has pending claims.
4. **Extended Team Delegation Scopes (`'residents'`)** across **all four** scope writers:
   - `public.grant_team_access` & `public.grant_team_member_access` & `public.update_team_member_scopes` (originally [`20261204011000_release_team_access.sql`](../../../supabase/migrations/20261204011000_release_team_access.sql))
   - `public.set_business_login` (originally [`20261019_shop_login_sessions.sql`](../../../supabase/migrations/20261019_shop_login_sessions.sql))
   - Updated `private.notification_business_scope()` so `'PG_RENT_CLAIM'`, `'PG_TICKET'`, `'PG_RESIDENT_INVITE'`, and `/manage/residents` route to `'residents'`.

### 3.3 New Tables & Data Model

```mermaid
erDiagram
    businesses ||--o{ pg_residents : "has residents"
    users ||--o{ pg_residents : "linked resident (nullable)"
    catalog_items ||--o{ pg_residents : "optional room tier"
    pg_residents ||--o{ pg_rent_dues : "monthly dues"
    pg_residents ||--o{ pg_tickets : "maintenance issues"
```

1. **`public.pg_residents`**:
   - Stores offline and STRYT-linked bed assignments (`business_id`, nullable `catalog_item_id`, nullable `user_id`, `resident_name`, `resident_phone`, `room_label`, `bed_label`, `monthly_rent`, `deposit_amount`, `due_day`, `move_in_date`, `move_out_date`, `invite_code`, `link_status`, `status`, `notes`).
   - Partial unique indexes enforce at most one active/notice residency per `(business_id, user_id)` and unique uppercase `invite_code`.
2. **`public.pg_rent_dues`**:
   - Monthly rent & charge ledger per resident (`resident_id`, `business_id`, `billing_month`, `title`, `amount`, `due_date`, `status` in `UNPAID | PENDING_CONFIRM | PAID | WAIVED`, `payment_method` in `UPI | CASH`, `reference`, claim/confirm user & timestamps, `rejection_reason`).
   - Unique constraint `(resident_id, billing_month, title)` guarantees idempotent monthly generation.
3. **`public.pg_tickets`**:
   - Resident maintenance requests (`business_id`, `resident_id`, `created_by_user_id`, `category` in `MAINTENANCE | CLEANING | WIFI | FOOD | OTHER`, `title`, `description`, `status` in `OPEN | IN_PROGRESS | RESOLVED`, `resolution_note`).

### 3.4 RLS Policies & Authoritative RPCs
All 3 tables enable RLS, revoke `anon`/`public`/direct client DML (`SELECT`-only for `authenticated`), and publish changes to `supabase_realtime`. All writes go through `SECURITY DEFINER` RPCs (`set search_path = public, pg_temp`):
- Private helpers: `private.pg_normalize_phone_last10(p_raw)`, `private.pg_make_invite_code()`.
- Owner/warden RPCs: `pg_upsert_resident`, `pg_update_resident_status`, `pg_generate_monthly_rent`, `pg_create_rent_due`, `pg_decide_rent_payment`, `pg_update_ticket_status`.
- Customer/resident RPCs: `pg_my_stays`, `pg_my_pending_invites`, `pg_accept_stay_invite`, `pg_decline_stay_invite`, `pg_claim_rent_payment`, `pg_create_ticket`.

---

## 4. Client Type, Config & Console Wiring

| Layer | Files | Delivered Change |
|---|---|---|
| **Seller Feature Registry** | [`src/lib/sellerFeatures.ts`](../../../src/lib/sellerFeatures.ts) | Added `residents: "PG residents & monthly rent"` to `SELLER_FEATURES` & `BUSINESS_ONLY`; mapped `sellerToolFeature("residents", "business") -> "residents"`. |
| **Business Packages** | [`src/lib/businessPackages.ts`](../../../src/lib/businessPackages.ts) | Added `"stay"` package key, `KEYWORDS`, `BUSINESS_PACKAGES.stay`, and `"residents"` `ConsoleCapability`. |
| **Capabilities & Tools** | [`src/components/console/capabilities.tsx`](../../../src/components/console/capabilities.tsx), [`src/features/business-home/capabilities.ts`](../../../src/features/business-home/capabilities.ts), [`src/lib/businessTools.ts`](../../../src/lib/businessTools.ts), [`src/lib/businessDial.ts`](../../../src/lib/businessDial.ts), [`src/lib/businessFeatures.ts`](../../../src/lib/businessFeatures.ts) | Wired icon/tone/value, scope + feature gating (`hasSellerFeature(business, "residents", false)`), dial shortcuts, and feature discovery card. |
| **Trade Copy & Storefront** | [`src/lib/tradeCopy.ts`](../../../src/lib/tradeCopy.ts), [`src/lib/storefrontActions.ts`](../../../src/lib/storefrontActions.ts), [`src/lib/marketplaceScope.ts`](../../../src/lib/marketplaceScope.ts) | Added `TRADE_COPY.stay`, `c-stay*` mappings, `SERVICE_APPOINTMENT` operating model for `"stay"`, and retained `"stay"` in `MARKETPLACE_PACKAGE_KEYS`. |
| **Team Delegation & Routing** | [`src/services/marketplace/businessAccessService.ts`](../../../src/services/marketplace/businessAccessService.ts), [`src/screens/BusinessAccess.tsx`](../../../src/screens/BusinessAccess.tsx), [`src/lib/partNavigation.ts`](../../../src/lib/partNavigation.ts), [`src/App.tsx`](../../../src/App.tsx) | Widened `Scope` to include `"residents"`, gated scope toggle when `residents` feature is enabled, added `/my-stay` to `PERSONAL_EXACT_ROUTES`, and mounted `/business/:id/manage/residents` + `/my-stay`. |
| **Service & Screens** | [`src/services/marketplace/pgService.ts`](../../../src/services/marketplace/pgService.ts), [`src/screens/business/manage/PgResidentsManager.tsx`](../../../src/screens/business/manage/PgResidentsManager.tsx), [`src/screens/MyStay.tsx`](../../../src/screens/MyStay.tsx), [`src/screens/business/BusinessOnboard.tsx`](../../../src/screens/business/BusinessOnboard.tsx), [`src/screens/business/manage/BusinessHome.tsx`](../../../src/screens/business/manage/BusinessHome.tsx), [`src/screens/business/manage/BusinessHub.tsx`](../../../src/screens/business/manage/BusinessHub.tsx), [`src/screens/business/manage/ManageNav.tsx`](../../../src/screens/business/manage/ManageNav.tsx), [`src/screens/business/manage/BusinessPayments.tsx`](../../../src/screens/business/manage/BusinessPayments.tsx), [`src/components/DesktopSidebar.tsx`](../../../src/components/DesktopSidebar.tsx), [`src/screens/Home.tsx`](../../../src/screens/Home.tsx), [`src/screens/Profile.tsx`](../../../src/screens/Profile.tsx), [`src/screens/Notifications.tsx`](../../../src/screens/Notifications.tsx) | Implemented end-to-end PG console, resident `/my-stay` portal (UPI QR / Cash claim + notices + tickets), Home `TodayRail` & `ProfileRightNow` conditional shortcuts, onboarding `"stay"` defaults, `BusinessPayments` pending rent queue, and 5 `PG_*` notification badges. |
| **i18n Parity** | [`src/lib/i18n/en.ts`](../../../src/lib/i18n/en.ts), [`hi.ts`](../../../src/lib/i18n/hi.ts), [`mr.ts`](../../../src/lib/i18n/mr.ts) | Added 130+ PG/Stay strings identically across English, Hindi, and Marathi. |

---

## 5. Remaining Rollout Actions

1. Apply [`20261206010000_pg_stay_and_residents.sql`](../../../supabase/migrations/20261206010000_pg_stay_and_residents.sql) to staging/production Supabase via controlled CI/CD migration pipeline (`npm run check-migrations`, `npm run check-policy-grants`, `npm run check-idor`).
2. Add staging Playwright end-to-end coverage (`tests/e2e/critical/pg-residency.spec.ts`) covering PG onboard -> add resident -> accept invite -> generate rent -> resident UPI/cash claim -> owner confirm -> issue ticket -> Android hardware Back verification on sheets.
3. Optional Phase 2 (after PG owner retention validation): metered electricity split billing, private KYC document uploads, scheduled auto-rent generation on `due_day`, and visual floor/bed maps.
