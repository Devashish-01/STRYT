# STRYT Database Architecture & Complete Schema Reference

**Seller plans · 14 December 2026.** The [base migration](../../../supabase/migrations/20261213010000_seller_plan_pilot.sql) and five subsequent seller migrations store versions, control, members, orders, billing events, audit, claims, publishers, shifts, assignments, followups and reminders in `stryt_plans`. RLS and revoked grants prevent direct client access. See the [apply log](../../../supabase/APPLY_LOG.md) for environment status. `seller_plan_access`, `seller_select_plan` and `seller_workflow` check ownership. `seller_plan_tools` returns only an allowlist or null. `seller_plan_admin` requires a designated active administrator with fresh password or TOTP authentication for writes. Unique claims per kind/account and kind/listing prevent renewed trials. Current access is computed at read and write time. The ten-minute scheduler sends milestone and private follow-up notices, independent of access expiry. The [rollback-only staging test](../../../supabase/tests/seller_plans.staging.test.sql) checks the release using staging personas.

> **Authoritative Technical Documentation** for STRYT -- Hyperlocal Commerce, Dynamic Storefronts, On-Demand Delivery & Multi-Persona Service Platform.

## 1. Executive Summary & Architecture Overview

STRYT is backed by **PostgreSQL 15+** deployed on **Supabase**, utilizing **PostgREST 14.5**, **PostGIS** geospatial extensions, **pgcrypto**, and **Row Level Security (RLS)**. The database is designed for hyper-local low-latency queries, offline-first mobile synchronization (Capacitor/React), real-time WebSockets, and strict multi-tenant boundary isolation.

### High-Level Metrics

| Metric | Count | Details |
| :--- | :--- | :--- |
| **Total Registered Objects (`public` + `private`)** | **110+** | 112 public tables & 3 public views (`src/types/database.types.ts`), 1 private compliance table, PostGIS catalogs |
| **Database Schemas** | **4** | `public` (application domain), `private` (IT Rules retention), `analytics` (user & seller traits), `extensions` (PostGIS, pgcrypto) |
| **Custom Enumerations** | **7** | `business_operating_model`, `agreement_status`, `entity_status`, `request_status`, `proposal_status`, `stock_status`, `category_kind` |
| **Database Views** | **4** | `customer_unified_activity`, `analytics.user_traits`, `analytics.seller_traits`, PostGIS catalogs |
| **Security Definer RPCs & Functions** | **250+** | Atomic state transitions, exponential lockouts, door handoff verification, stock deltas |
| **Security Model** | **100% RLS** | Deny-by-default with targeted authenticated policies & SECURITY DEFINER transactional gates |

### Core Architectural Principles

1. **Multi-Persona Storefront & Attribution Architecture**:
   - The platform treats the user as an actor holding different personas: **Customer**, **Business Owner**, **Staff Agent**, **Service Provider**, or **Delivery Rider**.
   - Chat messaging and orders maintain explicit persona attribution via columns like `sender_role`, `entity_id`, `staff_alias`, and `team_entity_id`.
2. **Dual-Swimlane Transaction Engine**:
   - The `appointments` table acts as the unified transactional backbone for both **Service Appointments** and **Retail/Food Delivery Orders**.
   - The `customer_unified_activity` security invoker view separates activities cleanly between `ORDER` and `APPOINTMENT` swimlanes.
3. **Zero-Trust Doorstep Verification & Delivery Tracking**:
   - Deliveries managed via `appointment_deliveries` require a 6-digit `handoff_code` verified exclusively through the atomic `confirm_handoff()` RPC.
   - Rate-limiting table `handoff_attempts` enforces a maximum of 5 attempts within 15 minutes before an exponential cooldown lock is triggered.
4. **Hyperlocal PostGIS Spatial Engine**:
   - Hyperlocal discovery relies on PostGIS spherical computations (`ST_DWithin`, `ST_MakePoint`) to match customers with storefronts and service pros within configurable delivery and service radii.
5. **Statutory Compliance & Data Retention**:
   - Conforms to **India Information Technology Rules 2021 r.3(1)(h)** via `private.deleted_account_registrations`, which retains minimal registration data for exactly 180 days after user deletion before automated purge routines scrub it.

## 2. High-Level Entity Relationship Diagram

```mermaid
erDiagram
  users ||--o{ businesses : "owns / operates"
  users ||--o{ providers : "operates as"
  users ||--o{ appointments : "places order / booking"
  users ||--o{ conversations : "participates in"
  businesses ||--o{ catalog_items : "manages inventory"
  businesses ||--o{ business_access_sessions : "delegates staff access"
  businesses ||--o{ queue_tokens : "serves walk-ins"
  appointments ||--o{ appointment_items : "contains lines"
  appointments ||--o| appointment_deliveries : "dispatches"
  appointments ||--o{ order_events : "audits lifecycle"
  bulk_deals ||--o{ bulk_deal_pledges : "accumulates pledges"
  conversations ||--o{ messages : "contains"
  community_posts ||--o{ post_comments : "receives"
  businesses ||--o{ stories : "publishes"
  appointments ||--o{ ratings : "reviewed by customer"
```

## 3. Comprehensive Domain Catalog

### 1. Identity, Authentication & Profile Management

Manages user accounts, customer onboarding states, authentication rate-limiting, society/community memberships, emergency contacts, push tokens, and GDPR/compliance retention.

#### `users`

**Purpose**: Core profile record for all platform users across customer, merchant, and provider personas. Contains contact info, verification status, geo-location, and preference flags.

**Foreign Key Relationships**:
- `society_id` -> `societies(id)` *(users_society_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `admin_login_id` | `string` | Yes | Entity relation ID references `admin_logins` |
| `alias` | `string` | Yes | Field storing `alias` |
| `area` | `string` | Yes | Field storing `area` |
| `avatar` | `string` | Yes | Field storing `avatar` |
| `business_password_hash` | `string` | Yes | Field storing `business password hash` |
| `business_recovery_answer_hash` | `string` | Yes | Field storing `business recovery answer hash` |
| `business_recovery_question_id` | `string` | Yes | Entity relation ID references `business_recovery_questions` |
| `business_recovery_question_text` | `string` | Yes | Field storing `business recovery question text` |
| `city` | `string` | Yes | Field storing `city` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `customer_deleted_at` | `string` | Yes | Timestamp when user requested account deletion (triggers retention lifecycle) |
| `customer_enabled` | `boolean` | No | Field storing `customer enabled` |
| `email` | `string` | Yes | Field storing `email` |
| `id` | `string` | No | Primary key, mirrors Supabase Auth auth.users.id |
| `interest_category_ids` | `string[]` | Yes | Field storing `interest category ids` |
| `language` | `string` | Yes | Field storing `language` |
| `lat` | `number` | Yes | Field storing `lat` |
| `lng` | `number` | Yes | Field storing `lng` |
| `location_public` | `boolean` | Yes | Field storing `location public` |
| `name` | `string` | No | Field storing `name` |
| `notif_nearby_alerts` | `boolean` | No | Field storing `notif nearby alerts` |
| `notif_nearby_requests` | `boolean` | No | Field storing `notif nearby requests` |
| `notif_new_business` | `boolean` | No | Field storing `notif new business` |
| `notif_offers` | `boolean` | No | Field storing `notif offers` |
| `notif_quiet_hours` | `boolean` | No | Field storing `notif quiet hours` |
| `notif_silent` | `boolean` | No | Field storing `notif silent` |
| `notification_radius_km` | `numeric(7,1)` | Yes | The user's app-wide discovery radius in km (20000 = World), synced between devices. It does not decide which alerts are sent. Whole numbers only until `20261214110000`, not yet applied |
| `onboarding_completed_at` | `string` | Yes | Field storing `onboarding completed at` |
| `phone` | `string` | Yes | E.164 normalized phone number used for primary authentication |
| `provider_password_hash` | `string` | Yes | Field storing `provider password hash` |
| `provider_recovery_answer_hash` | `string` | Yes | Field storing `provider recovery answer hash` |
| `provider_recovery_question_id` | `string` | Yes | Entity relation ID references `provider_recovery_questions` |
| `provider_recovery_question_text` | `string` | Yes | Field storing `provider recovery question text` |
| `rating_avg` | `number` | Yes | Field storing `rating avg` |
| `rating_count` | `number` | Yes | Field storing `rating count` |
| `roles` | `string[]` | No | Field storing `roles` |
| `show_asks_publicly` | `boolean` | Yes | Field storing `show asks publicly` |
| `show_badges_publicly` | `boolean` | Yes | Field storing `show badges publicly` |
| `show_city_publicly` | `boolean` | Yes | Field storing `show city publicly` |
| `show_email_publicly` | `boolean` | Yes | Field storing `show email publicly` |
| `show_name_publicly` | `boolean` | Yes | Field storing `show name publicly` |
| `show_phone_publicly` | `boolean` | Yes | Field storing `show phone publicly` |
| `show_posts_publicly` | `boolean` | Yes | Field storing `show posts publicly` |
| `show_rating_publicly` | `boolean` | Yes | Field storing `show rating publicly` |
| `society_id` | `string` | Yes | Entity relation ID references `societys` |
| `switch_pin_hash` | `string` | Yes | Field storing `switch pin hash` |
| `terms_accepted_at` | `string` | Yes | Field storing `terms accepted at` |
| `terms_accepted_version` | `string` | Yes | Field storing `terms accepted version` |
| `timezone` | `string` | Yes | Field storing `timezone` |
| `unit_number` | `string` | Yes | Field storing `unit number` |

---

#### `customer_onboarding_state`

**Purpose**: Tracks progression through multi-step customer onboarding wizard (profile setup, location, preferences).

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(customer_onboarding_state_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `age_confirmed_at` | `string` | Yes | Field storing `age confirmed at` |
| `step` | `number` | No | Current wizard step identifier |
| `updated_at` | `string` | No | Last update timestamptz (auto-updated by trigger) |
| `user_id` | `string` | No | References users(id) |

---

#### `phone_login_lease`

**Purpose**: Distributed concurrency lock preventing simultaneous OTP/phone login race conditions for the same user.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `leased_until` | `string` | No | Expiry timestamptz of current login lease (defaults to 15s timeout) |
| `user_id` | `string (PK)` | No | User ID undergoing login lease acquisition |

---

#### `auth_bridge_attempts`

**Purpose**: Security rate-limiting ledger recording IP and phone authentication bridge attempts using SHA-256 hashed keys. From `20261214170000` (not yet applied) it also counts support emails (`support` bucket, key = user id, 5 an hour).

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `at` | `string` | No | Timestamp of the authentication attempt |
| `bucket` | `'ip' | 'phone' | 'support'` | No | Rate limit bucket (`support` from `20261214170000`) |
| `id` | `number (identity)` | No | Identity primary key |
| `key_hash` | `string` | No | SHA-256 hash prefix of the IP address or phone number (never raw PII) |

---

#### `deleted_account_registrations`

**Purpose**: Private schema table (private.deleted_account_registrations) adhering to IT Rules 2021 r.3(1)(h). Preserves minimal registration history for 180 days post-deletion before automated purge.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `alias` | `string` | Yes | Field storing `alias` |
| `delete_after` | `string (180 days)` | No | Timestamp after which row is permanently scrubbed (created_at + 180 days) |
| `deleted_at` | `string` | No | Field storing `deleted at` |
| `email` | `string` | Yes | Field storing `email` |
| `name` | `string` | Yes | Field storing `name` |
| `phone` | `string` | Yes | Field storing `phone` |
| `registered_at` | `string` | Yes | Field storing `registered at` |
| `user_id` | `string (PK, private schema)` | No | Primary key of deleted user |

---

#### `societies`

**Purpose**: Residential societies, apartment complexes, and gated neighborhoods for hyperlocal group buying and gate passes.

**Foreign Key Relationships**:
- `admin_user_id` -> `users(id)` *(societies_admin_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `address` | `string` | No | Field storing `address` |
| `admin_user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `city` | `string` | No | Field storing `city` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique society identifier |
| `join_code` | `string` | No | Field storing `join code` |
| `lat` | `number` | Yes | Geographic latitude coordinate |
| `lng` | `number` | Yes | Geographic longitude coordinate |
| `name` | `string` | No | Registered name of apartment complex or residential society |
| `pincode` | `string` | No | Field storing `pincode` |
| `unit_count` | `number` | Yes | Field storing `unit count` |
| `verified` | `boolean` | Yes | Field storing `verified` |

---

#### `society_members`

**Purpose**: Maps users to residential societies with flat/unit designations and verification badges.

**Foreign Key Relationships**:
- `society_id` -> `societies(id)` *(society_members_society_id_fkey)*
- `user_id` -> `users(id)` *(society_members_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `approved` | `boolean` | Yes | Field storing `approved` |
| `id` | `string` | No | Unique primary key identifier |
| `joined_at` | `string` | Yes | Field storing `joined at` |
| `role` | `string` | No | Field storing `role` |
| `society_id` | `string` | No | References societies(id) |
| `unit_number` | `string` | No | Flat, villa, or door number within the society |
| `user_id` | `string` | No | References users(id) |

---

#### `emergency_contacts`

**Purpose**: Designated trusted contacts for safety broadcasts, ride tracking alerts, and emergency notifications.

**Foreign Key Relationships**:
- `contact_user_id` -> `users(id)` *(emergency_contacts_contact_user_id_fkey)*
- `owner_user_id` -> `users(id)` *(emergency_contacts_owner_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `contact_user_id` | `string` | No | User account foreign key references public.users(id) |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `owner_user_id` | `string` | No | User account foreign key references public.users(id) |

---

#### `fcm_tokens`

**Purpose**: Firebase Cloud Messaging push tokens for native Android/iOS mobile devices.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(fcm_tokens_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `platform` | `string` | No | Field storing `platform` |
| `token` | `string` | No | Unique FCM device registration token |
| `user_id` | `string` | No | User who registered the device token |

---

#### `push_subscriptions`

**Purpose**: W3C Web Push notification subscription payloads for progressive web app (PWA) push alerts.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(push_subscriptions_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `auth` | `string` | No | Field storing `auth` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `endpoint` | `string` | No | Push service endpoint URL |
| `id` | `string` | No | Unique primary key identifier |
| `p256dh` | `string` | No | Field storing `p256dh` |
| `user_id` | `string` | No | User account associated with the web browser subscription |

---

#### `terms_acceptances`

**Purpose**: Legal audit trail recording user consent to Terms of Service, Privacy Policies, and EULA revisions.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(terms_acceptances_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `acceptance_method` | `string` | Yes | Method of consent (e.g. checkbox, otp_verify) |
| `accepted_at` | `string` | No | Field storing `accepted at` |
| `id` | `string` | No | Unique primary key identifier |
| `login_attempt_id` | `string` | Yes | Entity relation ID references `login_attempts` |
| `user_agent` | `string` | Yes | Field storing `user agent` |
| `user_id` | `string` | No | User who accepted terms |
| `version` | `string` | No | Field storing `version` |

---

#### `user_blocks`

**Purpose**: Mutual block relationships between users for safety, harassment prevention, and feed filtering.

**Foreign Key Relationships**:
- `blocked_user_id` -> `users(id)` *(user_blocks_blocked_user_id_fkey)*
- `blocker_user_id` -> `users(id)` *(user_blocks_blocker_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `blocked_user_id` | `string` | No | User account foreign key references public.users(id) |
| `blocker_user_id` | `string` | No | User account foreign key references public.users(id) |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |

---

#### `profile_deletion_requests`

**Purpose**: Pending user-initiated account deletion requests undergoing cool-off verification.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(profile_deletion_requests_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `prev_visibility` | `Json` | Yes | Field storing `prev visibility` |
| `reason` | `string` | Yes | Field storing `reason` |
| `status` | `string` | No | Deletion lifecycle status (PENDING, PROCESSED, CANCELLED) |
| `target_id` | `string` | Yes | Entity relation ID references `targets` |
| `target_type` | `string` | No | Field storing `target type` |
| `updated_at` | `string` | No | Last update timestamptz (auto-updated by trigger) |
| `user_id` | `string` | No | User requesting account erasure |

---

### 2. Businesses, Storefronts & Multi-Persona Architecture

Powers merchant storefronts, operating models (retail, food, salon, service shop), staff access levels, feature flags (`enabled_features`), secure console credentials, Q&A, category changes, and place taxonomy.

#### `businesses`

**Purpose**: Core storefront entity. Stores operating models, dynamic fulfillment capabilities, business hours, delivery radius, fees, and location coordinates.

**Foreign Key Relationships**:
- `category_id` -> `categories(id)` *(businesses_category_id_fkey)*
- `owner_user_id` -> `users(id)` *(businesses_owner_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `aadhaar_doc_url` | `string` | Yes | Field storing `aadhaar doc url` |
| `address_line1` | `string` | Yes | Field storing `address line1` |
| `available_until` | `string` | Yes | Field storing `available until` |
| `bookings_enabled` | `boolean` | Yes | Field storing `bookings enabled` |
| `boost_reminder_sent` | `boolean` | No | Field storing `boost reminder sent` |
| `boosted_until` | `string` | Yes | Field storing `boosted until` |
| `broadcast_radius` | `numeric(7,1)` | No | The listing's reach in km (20000 = World): bookings, lead matching, post reach, and typed search from that far away. Whole numbers only until `20261214110000`, not yet applied |
| `broadcast_radius_km` | `number` | Yes | Field storing `broadcast radius km` |
| `call_count` | `number` | Yes | Field storing `call count` |
| `category_id` | `string` | Yes | Entity relation ID references `categorys` |
| `category_name` | `string` | Yes | Field storing `category name` |
| `city` | `string` | Yes | Field storing `city` |
| `client_submission_id` | `uuid` | Yes | Registration attempt that created the row; unique per owner while not deleted (`idx_businesses_owner_submission`, `20261214100000`, not yet applied) |
| `cover_image` | `string` | Yes | Field storing `cover image` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `default_slot_capacity` | `number` | No | Field storing `default slot capacity` |
| `deleted_at` | `string` | Yes | Field storing `deleted at` |
| `delivery_enabled` | `boolean` | No | Field storing `delivery enabled` |
| `delivery_fee` | `number` | No | Base flat delivery charge (in minor currency units) |
| `delivery_prep_min` | `number` | No | Estimated prep time in minutes before handoff to rider |
| `delivery_proof_allowed` | `boolean` | No | Whether doorstep photo delivery proof is accepted |
| `delivery_radius_km` | `number` | Yes | Maximum delivery radius in kilometers for local order fulfillment |
| `delivery_time` | `string` | Yes | Field storing `delivery time` |
| `deposit_percent` | `number` | No | Field storing `deposit percent` |
| `description` | `string` | Yes | Field storing `description` |
| `directions_count` | `number` | Yes | Field storing `directions count` |
| `disabled_at` | `string` | Yes | Field storing `disabled at` |
| `email` | `string` | Yes | Field storing `email` |
| `free_delivery_above` | `number` | Yes | Cart total threshold for waived delivery fee |
| `fulfillment_capabilities` | `Json` | Yes | JSONB flags: { delivery: boolean, pickup: boolean, appointments: boolean, queue: boolean } |
| `gallery` | `string[]` | Yes | Field storing `gallery` |
| `geom` | `unknown` | No | Field storing `geom` |
| `hours` | `string` | Yes | Field storing `hours` |
| `id` | `string` | No | Unique primary key identifier |
| `is_available_now` | `boolean` | Yes | Field storing `is available now` |
| `is_boosted` | `boolean` | Yes | Field storing `is boosted` |
| `is_featured` | `boolean` | Yes | Field storing `is featured` |
| `is_new` | `boolean` | Yes | Field storing `is new` |
| `is_open_now` | `boolean` | Yes | Field storing `is open now` |
| `is_verified` | `boolean` | Yes | Field storing `is verified` |
| `lat` | `number` | Yes | Field storing `lat` |
| `lead_credits` | `number` | No | Field storing `lead credits` |
| `lng` | `number` | Yes | Field storing `lng` |
| `location_public` | `boolean` | Yes | Field storing `location public` |
| `location_review_status` | `string` | No | Field storing `location review status` |
| `max_concurrent_bookings` | `number` | Yes | Field storing `max concurrent bookings` |
| `min_order_amount` | `number` | No | Minimum cart value required to place an order |
| `name` | `string` | No | Field storing `name` |
| `offer_text` | `string` | Yes | Field storing `offer text` |
| `opening_date` | `string` | Yes | Field storing `opening date` |
| `operating_model` | `'RETAIL_COMMERCE' | 'FOOD_DINING_TAKEAWAY' | 'SERVICE_APPOINTMENT' | 'HEALTHCARE_CONSULT' | 'FIELD_SERVICE_DISPATCH' | 'BATCH_OR_SESSION' | 'PROFESSIONAL_QUOTE' | 'RETAIL_SHOWROOM'` | Yes | Operating model enum: 'RETAIL_COMMERCE' | 'FOOD_DINING_TAKEAWAY' | 'SERVICE_APPOINTMENT' | 'HEALTHCARE_CONSULT' | 'FIELD_SERVICE_DISPATCH' | 'BATCH_OR_SESSION' | 'PROFESSIONAL_QUOTE' | 'RETAIL_SHOWROOM' |
| `owner_enabled` | `boolean` | No | Field storing `owner enabled` |
| `owner_user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `package_key` | `string` | Yes | Field storing `package key` |
| `pan_doc_url` | `string` | Yes | Field storing `pan doc url` |
| `payment_timing` | `string` | No | Field storing `payment timing` |
| `pending_lat` | `number` | Yes | Field storing `pending lat` |
| `pending_lng` | `number` | Yes | Field storing `pending lng` |
| `pending_location_requested_at` | `string` | Yes | Field storing `pending location requested at` |
| `phone` | `string` | Yes | Listing contact number. Signed-in writes are checked and stored as `+91XXXXXXXXXX` by `trg_validate_listing_contact` (`20261214100000`, not yet applied) |
| `pincode` | `string` | Yes | Field storing `pincode` |
| `price_for_two` | `number` | Yes | Field storing `price for two` |
| `pro_until` | `string` | Yes | Field storing `pro until` |
| `rating_avg` | `number` | Yes | Field storing `rating avg` |
| `rating_count` | `number` | Yes | Field storing `rating count` |
| `rejection_reason` | `string` | Yes | Field storing `rejection reason` |
| `show_email_publicly` | `boolean` | Yes | Field storing `show email publicly` |
| `show_phone_publicly` | `boolean` | Yes | Field storing `show phone publicly` |
| `slug` | `string` | Yes | Field storing `slug` |
| `special_hours` | `Json` | Yes | Field storing `special hours` |
| `status` | `Database["public"]["Enums"]["entity_status"]` | Yes | Field storing `status` |
| `stay_profile` | `Json` | Yes | JSONB object (`pg_type`, `audience`, `meal_plan`, `amenities`, `default_due_day`, `default_deposit_amount`, `notice_period_days`, `house_rules`) added in `20261207010000_pg_setup_profile_and_trigger_fixes.sql` |
| `sub_category` | `string` | Yes | Field storing `sub category` |
| `tags` | `string[]` | Yes | Field storing `tags` |
| `upi_id` | `string` | Yes | Entity relation ID references `upis` |
| `verification_document_url` | `string` | Yes | Field storing `verification document url` |
| `verification_documents` | `string[]` | No | Field storing `verification documents` |
| `verification_reason` | `string` | Yes | Field storing `verification reason` |
| `verification_reviewed_at` | `string` | Yes | Field storing `verification reviewed at` |
| `verification_reviewed_by` | `string` | Yes | Field storing `verification reviewed by` |
| `verification_status` | `string` | Yes | Field storing `verification status` |
| `view_count` | `number` | Yes | Field storing `view count` |
| `whatsapp` | `string` | Yes | Optional WhatsApp number, same rule as `phone` |

**Listing contact guard** ([`20261214100000`](../../../supabase/migrations/20261214100000_listing_idempotency_and_contact_guard.sql), live on staging + prod): `public.guard_listing_contact()` runs before insert or update of `phone` / `whatsapp` on `businesses` and of `phone` on `providers`. For signed-in writers it requires a reachable Indian mobile or landline (`private.normalize_contact_number`), stores `+91XXXXXXXXXX` and raises `CONTACT_NUMBER_REQUIRED` / `CONTACT_NUMBER_INVALID`. Only changed values are checked; service-role and SQL writes are left alone.

**Discovery radius & search ordering** ([`20261214110000`](../../../supabase/migrations/20261214110000_discovery_reach_and_radius.sql), live on staging + prod; refined in [`20261215110000`](../../../supabase/migrations/20261215110000_search_radius_distance_order.sql) and [`20261215120000`](../../../supabase/migrations/20261215120000_search_radius_boundary_precision.sql), live on staging + prod 2026-12-15): `businesses_nearby`, `providers_nearby`, `search_businesses_nearby`, `search_providers_nearby`, `category_counts_nearby`, `community_posts_nearby` and `stories_nearby` are `SECURITY INVOKER`. Guests are clamped to 1 km; signed-in callers to 20000 km (World). `20261215110000` + `20261215120000` extend `search_businesses_nearby` and `search_providers_nearby` to order exact/in-radius matches ahead of farther reach matches using exact spherical `ST_Distance(..., false)` nearest-first sorting with a 1 cm (`0.01 m`) boundary tolerance matching Haversine while keeping unknown-coordinate listings excluded from local proximity results. The radius columns of `users`, `businesses`, `providers` and `requests` are `numeric(7,1)` so 500 m (`0.5`) can be stored.

---

#### `business_team_members` *(Retired / Unused in Client)*

**Purpose**: Legacy staff association table (superseded by `business_access_sessions` and `has_business_scope()` RPCs; retained in schema for backwards compatibility).

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(business_team_members_business_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `avatar` | `string` | No | Field storing `avatar` |
| `business_id` | `string` | No | References businesses(id) |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `name` | `string` | No | Field storing `name` |
| `phone` | `string` | No | Field storing `phone` |
| `role` | `string` | No | Team role: 'ADMIN', 'MANAGER', 'STAFF', 'CASHIER' |

---

#### `business_access_sessions`

**Purpose**: Active authenticated sessions for store console terminals, POS tablets, and staff devices.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(business_access_sessions_business_id_fkey)*
- `grantee_user_id` -> `users(id)` *(business_access_sessions_grantee_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `access_level` | `string` | No | Field storing `access level` |
| `business_id` | `string` | No | Storefront being accessed |
| `created_ip` | `string` | Yes | Field storing `created ip` |
| `decided_at` | `string` | Yes | Field storing `decided at` |
| `expires_at` | `string` | Yes | Field storing `expires at` |
| `grantee_user_id` | `string` | No | User account foreign key references public.users(id) |
| `id` | `string` | No | Unique primary key identifier |
| `requested_at` | `string` | No | Field storing `requested at` |
| `scopes` | `string[]` | No | Field storing `scopes` |
| `source` | `string` | No | Session grant source: 'GRANT', 'SHARED_LOGIN', 'OWNER_CONSOLE' |
| `status` | `string` | No | Field storing `status` |

---

#### `business_login_credentials`

**Purpose**: Encrypted storefront credentials, hashed PINs, salts, and permission scopes for merchant staff console access.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(business_login_credentials_business_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `access_level` | `'FULL' | 'SCOPED'` | No | 'FULL' or 'SCOPED' access mode |
| `business_id` | `string` | No | Target business profile |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `is_enabled` | `boolean` | No | Field storing `is enabled` |
| `login_id` | `string` | No | Entity relation ID references `logins` |
| `password_hash` | `string` | No | Field storing `password hash` |
| `require_approval` | `boolean` | No | Field storing `require approval` |
| `scopes` | `string[]` | No | Permitted modules: ['appointments','queue','catalog','leads'] |
| `session_hours` | `number` | No | Field storing `session hours` |
| `updated_at` | `string` | No | Last update timestamptz (auto-updated by trigger) |

---

#### `business_login_attempts`

**Purpose**: Security rate-limiting audit log for console PIN and password verification attempts to block brute-force attacks.

**Foreign Key Relationships**:
- `attempted_by` -> `users(id)` *(business_login_attempts_attempted_by_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `attempted_by` | `string` | No | Field storing `attempted by` |
| `fail_count` | `number` | No | Consecutive failed login attempts |
| `last_attempt_at` | `string` | No | Field storing `last attempt at` |
| `locked_until` | `string` | Yes | Exponential backoff lock expiration timestamp |
| `login_id` | `string` | No | Entity relation ID references `logins` |

---

#### `business_packages`

**Purpose**: Service packages, menu combos, or bundled offerings offered by a business at fixed rates.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(business_packages_business_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `business_id` | `string` | No | References businesses(id) |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `desc` | `string` | No | Field storing `desc` |
| `duration` | `string` | No | Field storing `duration` |
| `id` | `string` | No | Unique primary key identifier |
| `instant_book` | `boolean` | No | Field storing `instant book` |
| `name` | `string` | No | Field storing `name` |
| `price` | `number` | No | Fixed price amount |

---

#### `business_portfolio_items`

**Purpose**: Visual media showcases, storefront galleries, facility photos, and past work samples.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(business_portfolio_items_business_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `business_id` | `string` | No | Storefront owning the media portfolio |
| `caption` | `string` | Yes | Field storing `caption` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `url` | `string` | No | Field storing `url` |

---

#### `business_qna`

**Purpose**: Public community questions and merchant answers published on storefront profile pages.

**Foreign Key Relationships**:
- `asker_user_id` -> `users(id)` *(business_qna_asker_user_id_fkey)*
- `business_id` -> `businesses(id)` *(business_qna_business_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `answer` | `string` | Yes | Official merchant reply text |
| `answered_at` | `string` | Yes | Field storing `answered at` |
| `asker_user_id` | `string` | No | User account foreign key references public.users(id) |
| `business_id` | `string` | No | Target business profile |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `question` | `string` | No | Question text submitted by customer |
| `upvotes` | `number` | No | Field storing `upvotes` |

---

#### `qna_upvotes`

**Purpose**: Community helpfulness upvotes on answered storefront questions.

**Foreign Key Relationships**:
- `qna_id` -> `business_qna(id)` *(qna_upvotes_qna_id_fkey)*
- `user_id` -> `users(id)` *(qna_upvotes_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `qna_id` | `string` | No | References business_qna(id) |
| `user_id` | `string` | No | User casting the upvote |

---

#### `business_view_logs`

**Purpose**: Storefront impression telemetry recording daily views, unique visitors, and referral sources.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(business_view_logs_business_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `business_id` | `string` | No | Storefront viewed |
| `id` | `string` | No | Unique primary key identifier |
| `viewed_at` | `string` | No | Field storing `viewed at` |

---

#### `categories`

**Purpose**: Hierarchical marketplace category taxonomy classifying retail goods, food dining, personal services, and trades.

**Foreign Key Relationships**:
- `parent_id` -> `categories(id)` *(categories_parent_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `color` | `string` | Yes | Field storing `color` |
| `icon` | `string` | Yes | Field storing `icon` |
| `id` | `string` | No | Category slug/identifier |
| `kind` | `Database["public"]["Enums"]["category_kind"]` | No | Category domain: 'BUSINESS', 'SERVICE', or 'BOTH' |
| `name` | `string` | No | Field storing `name` |
| `package_key` | `string` | Yes | Field storing `package key` |
| `parent_id` | `string` | Yes | Entity relation ID references `parents` |
| `rejection_reason` | `string` | Yes | Field storing `rejection reason` |
| `slug` | `string` | No | Field storing `slug` |
| `status` | `Database["public"]["Enums"]["entity_status"]` | Yes | Field storing `status` |

---

#### `places`

**Purpose**: Geographic boundaries, cities, neighborhood polygons, and localities for location-based search filtering.

**Foreign Key Relationships**:
- `submitted_by_user_id` -> `users(id)` *(places_submitted_by_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `address_line1` | `string` | Yes | Field storing `address line1` |
| `best_time_to_visit` | `string` | Yes | Field storing `best time to visit` |
| `category` | `string` | No | Field storing `category` |
| `city` | `string` | Yes | Field storing `city` |
| `cover_image` | `string` | Yes | Field storing `cover image` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `description` | `string` | Yes | Field storing `description` |
| `difficulty` | `string` | Yes | Field storing `difficulty` |
| `distance_from_city_km` | `number` | Yes | Field storing `distance from city km` |
| `entry_fee` | `string` | Yes | Field storing `entry fee` |
| `gallery` | `string[]` | No | Field storing `gallery` |
| `geom` | `unknown` | No | Field storing `geom` |
| `how_to_reach` | `string` | Yes | Field storing `how to reach` |
| `id` | `string` | No | Place code or slug |
| `lat` | `number` | Yes | Field storing `lat` |
| `lng` | `number` | Yes | Field storing `lng` |
| `name` | `string` | No | Locality or sector name |
| `opening_hours` | `string` | Yes | Field storing `opening hours` |
| `parking_info` | `string` | Yes | Field storing `parking info` |
| `rejection_reason` | `string` | Yes | Field storing `rejection reason` |
| `safety_tips` | `string` | Yes | Field storing `safety tips` |
| `status` | `Database["public"]["Enums"]["entity_status"]` | No | Field storing `status` |
| `submitted_by_user_id` | `string` | No | User account foreign key references public.users(id) |
| `visit_duration` | `string` | Yes | Field storing `visit duration` |
| `weather_note` | `string` | Yes | Field storing `weather note` |

---

### 3. Service Providers & Freelancers

Manages individual service professionals, verified tradespeople, certifications, portfolio work, and trust verification.

#### `providers`

**Purpose**: Specialist profile record for independent contractors, doctors, tutors, technicians, and artisans.

**Foreign Key Relationships**:
- `category_id` -> `categories(id)` *(providers_category_id_fkey)*
- `user_id` -> `users(id)` *(providers_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `availability_note` | `string` | Yes | Field storing `availability note` |
| `available_until` | `string` | Yes | Field storing `available until` |
| `avatar` | `string` | Yes | Field storing `avatar` |
| `bio` | `string` | Yes | Field storing `bio` |
| `bookings_enabled` | `boolean` | Yes | Field storing `bookings enabled` |
| `boost_reminder_sent` | `boolean` | No | Field storing `boost reminder sent` |
| `category_id` | `string` | Yes | Entity relation ID references `categorys` |
| `category_name` | `string` | Yes | Field storing `category name` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `deleted_at` | `string` | Yes | Field storing `deleted at` |
| `deposit_percent` | `number` | No | Field storing `deposit percent` |
| `disabled_at` | `string` | Yes | Field storing `disabled at` |
| `display_name` | `string` | No | Field storing `display name` |
| `email` | `string` | Yes | Field storing `email` |
| `geom` | `unknown` | No | Field storing `geom` |
| `id` | `string` | No | Unique primary key identifier |
| `is_available_now` | `boolean` | Yes | Field storing `is available now` |
| `is_new` | `boolean` | Yes | Field storing `is new` |
| `is_open_now` | `boolean` | Yes | Field storing `is open now` |
| `is_verified` | `boolean` | Yes | Field storing `is verified` |
| `jobs_done` | `number` | Yes | Field storing `jobs done` |
| `lat` | `number` | Yes | Field storing `lat` |
| `lead_credits` | `number` | No | Field storing `lead credits` |
| `lng` | `number` | Yes | Field storing `lng` |
| `location_public` | `boolean` | Yes | Field storing `location public` |
| `owner_enabled` | `boolean` | No | Field storing `owner enabled` |
| `package_key` | `string` | Yes | Field storing `package key` |
| `payment_timing` | `string` | No | Field storing `payment timing` |
| `phone` | `string` | Yes | Listing contact number, same guard as `businesses.phone` (`20261214100000`, not yet applied) |
| `rating_avg` | `number` | Yes | Field storing `rating avg` |
| `rating_count` | `number` | Yes | Field storing `rating count` |
| `rejection_reason` | `string` | Yes | Field storing `rejection reason` |
| `response_time` | `string` | Yes | Field storing `response time` |
| `service_radius_km` | `numeric(7,1)` | Yes | Operational service coverage radius, also the reach a typed search honours. Whole numbers only until `20261214110000`, not yet applied |
| `show_email_publicly` | `boolean` | Yes | Field storing `show email publicly` |
| `show_phone_publicly` | `boolean` | Yes | Field storing `show phone publicly` |
| `skills` | `string[]` | Yes | Field storing `skills` |
| `starting_price` | `number` | Yes | Field storing `starting price` |
| `status` | `Database["public"]["Enums"]["entity_status"]` | Yes | Field storing `status` |
| `sub_category` | `string` | Yes | Field storing `sub category` |
| `upi_id` | `string` | Yes | Entity relation ID references `upis` |
| `upi_qr_url` | `string` | Yes | Field storing `upi qr url` |
| `user_id` | `string` | Yes | Owning user account references users(id) |
| `verification_document_url` | `string` | Yes | Field storing `verification document url` |
| `verification_documents` | `string[]` | No | Field storing `verification documents` |
| `verification_reason` | `string` | Yes | Field storing `verification reason` |
| `verification_reviewed_at` | `string` | Yes | Field storing `verification reviewed at` |
| `verification_reviewed_by` | `string` | Yes | Field storing `verification reviewed by` |
| `verification_status` | `string` | Yes | Field storing `verification status` |
| `view_count` | `number` | Yes | Field storing `view count` |

---

#### `provider_packages`

**Purpose**: Predefined fixed-fee service packages published by individual freelancers and service pros.

**Foreign Key Relationships**:
- `provider_id` -> `providers(id)` *(provider_packages_provider_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `description` | `string` | No | Field storing `description` |
| `duration` | `string` | No | Field storing `duration` |
| `id` | `string` | No | Unique primary key identifier |
| `instant_book` | `boolean` | Yes | Field storing `instant book` |
| `name` | `string` | No | Field storing `name` |
| `price` | `number` | No | Package price amount |
| `provider_id` | `string` | No | References providers(id) |

---

#### `portfolio_items`

**Purpose**: Work credentials, before-after photos, and project showcases for individual service professionals.

**Foreign Key Relationships**:
- `provider_id` -> `providers(id)` *(portfolio_items_provider_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `caption` | `string` | Yes | Field storing `caption` |
| `id` | `string` | No | Unique primary key identifier |
| `provider_id` | `string` | Yes | References providers(id) |
| `sort_order` | `number` | Yes | Field storing `sort order` |
| `url` | `string` | No | Field storing `url` |

---

#### `provider_view_logs`

**Purpose**: Impression and discovery log tracking engagement on service provider profiles.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `id` | `string` | No | Unique primary key identifier |
| `provider_id` | `string` | No | Provider profile viewed |
| `viewed_at` | `string` | No | Field storing `viewed at` |

---

#### `provider_verifications`

**Purpose**: Official government identity and background verification records (PAN, Aadhaar, criminal record check).

**Foreign Key Relationships**:
- `provider_id` -> `providers(id)` *(provider_verifications_provider_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `api_response` | `Json` | Yes | Field storing `api response` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `doc_url` | `string` | Yes | Secure document URL for compliance audit |
| `id` | `string (UUID PK)` | No | Unique primary key identifier |
| `provider_id` | `string (FK -> providers.id)` | No | References providers(id) |
| `reviewed_at` | `string` | Yes | Field storing `reviewed at` |
| `reviewed_by` | `string` | Yes | Field storing `reviewed by` |
| `status` | `'PENDING' | 'VERIFIED' | 'REJECTED'` | No | 'PENDING', 'VERIFIED', or 'REJECTED' |
| `type` | `'PAN' | 'AADHAAR' | 'BACKGROUND'` | No | 'PAN', 'AADHAAR', or 'BACKGROUND' |
| `verified_dob` | `string` | Yes | Field storing `verified dob` |
| `verified_name` | `string` | Yes | Field storing `verified name` |

---

### 4. Catalogs, Inventory & Hyperlocal Deals

Handles product inventory, SKUs, atomic stock reservation, community bulk deals, discount pledges, flash sales, and customer wishlists.

#### `catalog_items`

**Purpose**: Products and items sold by businesses. Features atomic delta stock adjustments, SKU identifiers, barcodes, and pricing.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(catalog_items_business_id_fkey)*
- `provider_id` -> `providers(id)` *(catalog_items_provider_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `best_seller` | `boolean` | Yes | Field storing `best seller` |
| `business_id` | `string` | Yes | Storefront owning the product |
| `description` | `string` | Yes | Field storing `description` |
| `id` | `string` | No | Unique primary key identifier |
| `image` | `string` | Yes | Field storing `image` |
| `inventory_type` | `string` | No | Field storing `inventory type` |
| `is_food` | `boolean` | No | Field storing `is food` |
| `is_veg` | `boolean` | Yes | Field storing `is veg` |
| `max_party_size` | `number` | No | Field storing `max party size` |
| `name` | `string` | No | Product title / name |
| `price` | `number` | No | Base retail price |
| `provider_id` | `string` | Yes | Entity relation ID references `providers` |
| `quantity` | `number` | Yes | Field storing `quantity` |
| `sale_price` | `number` | Yes | Field storing `sale price` |
| `slot_capacity` | `number` | Yes | Field storing `slot capacity` |
| `sort_order` | `number` | Yes | Field storing `sort order` |
| `stock_status` | `Database["public"]["Enums"]["stock_status"]` | Yes | 'IN_STOCK', 'OUT_OF_STOCK', 'LIMITED' |

---

#### `bulk_deals`

**Purpose**: Hyperlocal group-buying deals aggregating community demand for wholesale manufacturer discounts.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(bulk_deals_business_id_fkey)*
- `owner_user_id` -> `users(id)` *(bulk_deals_owner_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `available_quota` | `number` | Yes | Field storing `available quota` |
| `business_id` | `string` | No | Entity relation ID references `businesss` |
| `catalog_item_id` | `string` | Yes | Entity relation ID references `catalog_items` |
| `close_outcome` | `string` | Yes | Field storing `close outcome` |
| `closed_at` | `string` | Yes | Field storing `closed at` |
| `closes_at` | `string` | Yes | Field storing `closes at` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `deposit_amount` | `number` | Yes | Field storing `deposit amount` |
| `description` | `string` | Yes | Field storing `description` |
| `fulfillment_type` | `string` | Yes | Field storing `fulfillment type` |
| `hidden_at` | `string` | Yes | Field storing `hidden at` |
| `hidden_reason` | `string` | Yes | Field storing `hidden reason` |
| `id` | `string` | No | Unique primary key identifier |
| `image` | `string` | Yes | Field storing `image` |
| `moq` | `number` | No | Field storing `moq` |
| `owner_user_id` | `string` | No | Deal creator / organizer references users(id) |
| `pledged_quantity` | `number` | No | Current aggregated pledged units |
| `regular_price` | `number` | No | Field storing `regular price` |
| `status` | `Database["public"]["Enums"]["entity_status"]` | No | Field storing `status` |
| `tiers` | `Json` | No | Field storing `tiers` |
| `title` | `string` | No | Deal headline and product description |

---

#### `bulk_deal_pledges`

**Purpose**: Individual customer pledges to a bulk deal. Records quantity pledged, deposit status, and delivery address.

**Foreign Key Relationships**:
- `deal_id` -> `bulk_deals(id)` *(bulk_deal_pledges_deal_id_fkey)*
- `user_id` -> `users(id)` *(bulk_deal_pledges_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `deal_id` | `string` | No | References bulk_deals(id) |
| `delivery_address` | `string` | Yes | Field storing `delivery address` |
| `deposit_amount` | `number` | Yes | Field storing `deposit amount` |
| `deposit_method` | `string` | Yes | Field storing `deposit method` |
| `deposit_reference` | `string` | Yes | Field storing `deposit reference` |
| `deposit_status` | `string` | No | Deposit state: 'PENDING', 'PAID', 'REFUNDED' |
| `id` | `string` | No | Unique primary key identifier |
| `notes` | `string` | Yes | Field storing `notes` |
| `quantity` | `number` | No | Number of units pledged |
| `user_id` | `string` | No | Pledging customer references users(id) |

---

#### `bulk_deal_tokens`

**Purpose**: Cryptographically verified redemption QR tokens used by customers to collect goods upon bulk deal fulfillment.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(bulk_deal_tokens_business_id_fkey)*
- `deal_id` -> `bulk_deals(id)` *(bulk_deal_tokens_deal_id_fkey)*
- `holder_user_id` -> `users(id)` *(bulk_deal_tokens_holder_user_id_fkey)*
- `issuer_user_id` -> `users(id)` *(bulk_deal_tokens_issuer_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `balance_due` | `number` | Yes | Field storing `balance due` |
| `business_id` | `string` | Yes | Entity relation ID references `businesss` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `deal_id` | `string` | No | References bulk_deals(id) |
| `deposit_paid` | `number` | Yes | Field storing `deposit paid` |
| `holder_user_id` | `string` | No | User account foreign key references public.users(id) |
| `id` | `string` | No | Unique primary key identifier |
| `issuer_user_id` | `string` | No | User account foreign key references public.users(id) |
| `item_label` | `string` | Yes | Field storing `item label` |
| `pickup_pin` | `string` | Yes | Field storing `pickup pin` |
| `quantity` | `number` | No | Field storing `quantity` |
| `redeemed_at` | `string` | Yes | Field storing `redeemed at` |
| `redeemed_by` | `string` | Yes | Field storing `redeemed by` |
| `status` | `string` | No | Field storing `status` |
| `token_code` | `string` | No | Alphanumeric verification code |
| `unit_price` | `number` | Yes | Field storing `unit price` |
| `valid_until` | `string` | Yes | Field storing `valid until` |

---

#### `group_buy_tokens`

**Purpose**: Redemption tokens for neighborhood group buy promotions.

**Foreign Key Relationships**:
- `holder_user_id` -> `users(id)` *(group_buy_tokens_holder_user_id_fkey)*
- `issuer_user_id` -> `users(id)` *(group_buy_tokens_issuer_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `agreement_id` | `string` | No | Entity relation ID references `agreements` |
| `business_id` | `string` | Yes | Entity relation ID references `businesss` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `holder_user_id` | `string` | No | User account foreign key references public.users(id) |
| `id` | `string` | No | Unique primary key identifier |
| `issuer_user_id` | `string` | No | User account foreign key references public.users(id) |
| `item_label` | `string` | Yes | Field storing `item label` |
| `pickup_pin` | `string` | Yes | Field storing `pickup pin` |
| `quantity` | `number` | No | Field storing `quantity` |
| `redeemed_at` | `string` | Yes | Field storing `redeemed at` |
| `redeemed_by` | `string` | Yes | Field storing `redeemed by` |
| `request_id` | `string` | No | Entity relation ID references `requests` |
| `status` | `string` | No | Field storing `status` |
| `token_code` | `string` | No | Field storing `token code` |
| `unit_price` | `number` | Yes | Field storing `unit price` |
| `valid_until` | `string` | Yes | Field storing `valid until` |

---

#### `offers`

**Purpose**: Flash promotions, percentage discounts, BOGO vouchers, and coupons created by merchants.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(offers_business_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `business_id` | `string` | Yes | Store offering the promotion |
| `code` | `string` | Yes | Voucher promotional code |
| `description` | `string` | Yes | Field storing `description` |
| `id` | `string` | No | Unique primary key identifier |
| `is_active` | `boolean` | Yes | Field storing `is active` |
| `title` | `string` | No | Field storing `title` |
| `valid_until` | `string` | Yes | Field storing `valid until` |

---

#### `user_saved_coupons`

**Purpose**: Customer digital wallet storing collected coupons and merchant vouchers for checkout redemption.

**Foreign Key Relationships**:
- `offer_id` -> `offers(id)` *(user_saved_coupons_offer_id_fkey)*
- `user_id` -> `users(id)` *(user_saved_coupons_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `offer_id` | `string` | No | References offers(id) |
| `user_id` | `string` | No | Customer account |

---

#### `bookmarks`

**Purpose**: Customer saved listings, preferred storefronts, and favorite providers.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(bookmarks_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `target_id` | `string` | No | Identifier of bookmarked entity |
| `target_type` | `string` | No | 'BUSINESS', 'PROVIDER', 'ITEM' |
| `user_id` | `string` | No | Owner of the bookmark |

---

#### `user_lists`

**Purpose**: User-created custom curation collections (e.g. "Best Cafes Nearby", "Saved Plumbers").

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(user_lists_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `emoji` | `string` | No | Field storing `emoji` |
| `id` | `string` | No | Unique primary key identifier |
| `name` | `string` | No | Field storing `name` |
| `shared` | `boolean` | Yes | Field storing `shared` |
| `user_id` | `string` | No | Author of the collection |

---

#### `user_list_items`

**Purpose**: Items and places cataloged within a user curation list.

**Foreign Key Relationships**:
- `list_id` -> `user_lists(id)` *(user_list_items_list_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `list_id` | `string` | No | References user_lists(id) |
| `target_id` | `string` | No | Entity relation ID references `targets` |
| `target_type` | `string` | No | Field storing `target type` |

---

### 5. Appointments, Orders & Hyperlocal Delivery Fulfillment

Core commerce transaction engine supporting scheduled appointments, retail delivery orders, live rider GPS tracking, handoff PIN codes, and order audit events.

#### `appointments`

**Purpose**: Master transaction entity for both service bookings and retail/food delivery orders. Supports dual swimlanes via customer_unified_activity view.

**Foreign Key Relationships**:
- `customer_user_id` -> `users(id)` *(appointments_customer_user_id_fkey)*
- `rescheduled_from` -> `appointments(id)` *(appointments_rescheduled_from_fkey)*
- `target_owner_user_id` -> `users(id)` *(appointments_target_owner_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `business_date` | `string` | No | India-time (Asia/Kolkata) calendar day of `scheduled_for`; the day `day_no` belongs to. Set by trigger `zz_assign_day_number` |
| `cancelled_by` | `string` | Yes | Field storing `cancelled by` |
| `cash_collected_amount` | `number` | Yes | Cash collected by rider upon delivery handoff |
| `cash_collected_at` | `string` | Yes | Field storing `cash collected at` |
| `cash_outstanding_amount` | `number` | Yes | Outstanding cash balance pending settlement |
| `cash_settled_at` | `string` | Yes | Field storing `cash settled at` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `customer_avatar` | `string` | Yes | Field storing `customer avatar` |
| `customer_name` | `string` | Yes | Field storing `customer name` |
| `customer_user_id` | `string` | No | Customer placing the booking or order |
| `date_label` | `string` | Yes | Field storing `date label` |
| `day_no` | `number` | No | Customer's number at this shop for `business_date` (#1 at midnight IST). Same for all of a customer's orders and queue tokens there that day; walk-ins recorded by the shop get their own. Read-only to clients |
| `day_seq` | `number` | No | Which of the customer's orders at this shop that day this is (1, 2, …). Read-only to clients |
| `delivery_address_line` | `string` | Yes | Field storing `delivery address line` |
| `delivery_eta_text` | `string` | Yes | Field storing `delivery eta text` |
| `delivery_fee` | `number` | No | Calculated delivery fee charged to customer |
| `delivery_lat` | `number` | Yes | Field storing `delivery lat` |
| `delivery_lng` | `number` | Yes | Field storing `delivery lng` |
| `fulfillment_type` | `string` | No | 'DELIVERY', 'IN_STORE', 'HOME_SERVICE', 'CONSULTATION' |
| `id` | `string` | No | Unique primary key identifier |
| `is_asap` | `boolean` | No | Flag indicating express on-demand fulfillment requirement |
| `is_out_of_range` | `boolean` | Yes | Field storing `is out of range` |
| `is_walk_in` | `boolean` | No | Field storing `is walk in` |
| `items` | `Json` | Yes | JSONB snapshot of ordered items with quantities and prices |
| `notes` | `string` | Yes | Field storing `notes` |
| `nudged_at` | `string` | Yes | Field storing `nudged at` |
| `order_code` | `string` | No | Permanent unique order ID `ST-XXXXXX` (6 Crockford base32 chars) for refunds, disputes and support; unique index `appointments_order_code_uq`. Read-only to clients |
| `overdue_nudged_at` | `string` | Yes | Field storing `overdue nudged at` |
| `package_id` | `string` | Yes | Entity relation ID references `packages` |
| `package_name` | `string` | Yes | Field storing `package name` |
| `package_price` | `number` | Yes | Field storing `package price` |
| `party_size` | `number` | No | Field storing `party size` |
| `payment_amount` | `number` | Yes | Field storing `payment amount` |
| `payment_method` | `string` | Yes | Field storing `payment method` |
| `payment_reference` | `string` | Yes | Field storing `payment reference` |
| `payment_status` | `string` | No | 'PENDING', 'PAID', 'CASH_ON_DELIVERY', 'REFUNDED' |
| `photo_url` | `string` | Yes | Field storing `photo url` |
| `ready_at` | `string` | Yes | Field storing `ready at` |
| `requested_delivery_window` | `string` | Yes | Field storing `requested delivery window` |
| `rescheduled_from` | `string` | Yes | Field storing `rescheduled from` |
| `response_note` | `string` | Yes | Field storing `response note` |
| `scheduled_for` | `string` | No | Field storing `scheduled for` |
| `status` | `string` | No | 'PENDING', 'CONFIRMED', 'IN_PROGRESS', 'READY', 'DELIVERED', 'COMPLETED', 'CANCELLED' |
| `target_avatar` | `string` | Yes | Field storing `target avatar` |
| `target_id` | `string` | No | ID of merchant store or provider |
| `target_name` | `string` | Yes | Field storing `target name` |
| `target_owner_user_id` | `string` | No | Store/provider owner user account |
| `target_package_key` | `string` | Yes | Field storing `target package key` |
| `target_type` | `string` | No | 'BUSINESS' or 'PROVIDER' |
| `time_label` | `string` | Yes | Field storing `time label` |
| `total_amount` | `number` | Yes | Total monetary value including items and delivery fee |

---

#### `appointment_items`

**Purpose**: Normalized line items for orders and appointments referencing catalog SKUs, item options, and quantities.

**Foreign Key Relationships**:
- `appointment_id` -> `appointments(id)` *(appointment_items_appointment_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `appointment_id` | `string` | No | References appointments(id) |
| `catalog_item_id` | `string` | Yes | References catalog_items(id) |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `item_name` | `string` | No | Field storing `item name` |
| `quantity` | `number` | No | Ordered unit count |
| `unit_price` | `number` | No | Price per unit at order confirmation |

---

#### `appointment_deliveries`

**Purpose**: Delivery fulfillment dispatch record. Connects orders to riders, manages live coordinates, pickup/drop times, and handoff verification.

**Foreign Key Relationships**:
- `agent_user_id` -> `users(id)` *(appointment_deliveries_agent_user_id_fkey)*
- `appointment_id` -> `appointments(id)` *(appointment_deliveries_appointment_id_fkey)*
- `batch_id` -> `delivery_batches(id)` *(appointment_deliveries_batch_id_fkey)*
- `business_id` -> `businesses(id)` *(appointment_deliveries_business_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `agent_user_id` | `string` | Yes | Assigned delivery rider account |
| `appointment_id` | `string` | No | References appointments(id) |
| `arrived_at` | `string` | Yes | Field storing `arrived at` |
| `batch_id` | `string` | Yes | Entity relation ID references `batchs` |
| `business_id` | `string` | No | Entity relation ID references `businesss` |
| `cancel_note` | `string` | Yes | Field storing `cancel note` |
| `cancel_reason` | `string` | Yes | Field storing `cancel reason` |
| `cancelled_at` | `string` | Yes | Field storing `cancelled at` |
| `cancelled_by` | `string` | Yes | Field storing `cancelled by` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `delivered_at` | `string` | Yes | Field storing `delivered at` |
| `handoff_code` | `string` | Yes | 6-digit secure PIN verified at doorstep handoff |
| `handoff_verified` | `boolean` | No | Boolean set true only by confirm_handoff RPC |
| `heading` | `number` | Yes | Field storing `heading` |
| `id` | `string` | No | Unique primary key identifier |
| `lat` | `number` | Yes | Field storing `lat` |
| `live_status` | `string` | Yes | Field storing `live status` |
| `lng` | `number` | Yes | Field storing `lng` |
| `picked_up_at` | `string` | Yes | Field storing `picked up at` |
| `position_at` | `string` | Yes | Field storing `position at` |
| `proof_at` | `string` | Yes | Field storing `proof at` |
| `proof_note` | `string` | Yes | Field storing `proof note` |
| `proof_photo_url` | `string` | Yes | Doorstep contactless delivery proof image |
| `started_at` | `string` | Yes | Field storing `started at` |
| `status` | `string` | No | 'PENDING_ACCEPTANCE', 'ASSIGNED', 'PICKING_UP', 'EN_ROUTE', 'ARRIVED', 'DELIVERED', 'FAILED' |
| `stop_order` | `number` | Yes | Field storing `stop order` |

---

#### `order_events`

**Purpose**: Immutable lifecycle audit ledger recording every state change, rider nudge, cancellation, and payment event.

**Foreign Key Relationships**:
- `appointment_id` -> `appointments(id)` *(order_events_appointment_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `actor` | `string` | Yes | User ID or system process executing the transition |
| `appointment_id` | `string (FK -> appointments.id)` | No | References appointments(id) |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `delivery_id` | `string` | Yes | References appointment_deliveries(id) |
| `detail` | `Json` | No | JSONB payload capturing state snapshots and metadata |
| `event` | `string` | No | Event code (e.g., CREATED, CONFIRMED, DISPATCHED, HANDOFF_VERIFIED) |
| `id` | `number (identity)` | No | Identity primary key |

---

#### `delivery_agent_duty`

**Purpose**: Delivery rider shift and duty roster tracking active online/offline status, vehicle type, and current battery/connectivity.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(delivery_agent_duty_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `on_duty` | `boolean` | No | Field storing `on duty` |
| `updated_at` | `string` | No | Last update timestamptz (auto-updated by trigger) |
| `user_id` | `string` | No | Rider user ID references users(id) |

---

#### `delivery_batches`

**Purpose**: Grouped dispatch runs clustering nearby orders for multi-drop delivery optimization.

**Foreign Key Relationships**:
- `agent_user_id` -> `users(id)` *(delivery_batches_agent_user_id_fkey)*
- `business_id` -> `businesses(id)` *(delivery_batches_business_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `accepted_at` | `string` | Yes | Field storing `accepted at` |
| `accuracy` | `number` | Yes | Field storing `accuracy` |
| `agent_user_id` | `string` | No | Assigned rider for the delivery run |
| `business_id` | `string` | No | Entity relation ID references `businesss` |
| `completed_at` | `string` | Yes | Field storing `completed at` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `heading` | `number` | Yes | Field storing `heading` |
| `id` | `string` | No | Unique primary key identifier |
| `lat` | `number` | Yes | Field storing `lat` |
| `lng` | `number` | Yes | Field storing `lng` |
| `position_at` | `string` | Yes | Field storing `position at` |
| `status` | `string` | No | Batch status (FORMING, ASSIGNED, COMPLETED) |

---

#### `handoff_attempts`

**Purpose**: Doorstep handoff PIN verification rate-limiting table preventing brute-force code guessing.

**Foreign Key Relationships**:
- `delivery_id` -> `appointment_deliveries(id)` *(handoff_attempts_delivery_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `delivery_id` | `string` | No | Delivery order being verified |
| `fail_count` | `number` | No | Number of incorrect attempts |
| `last_attempt_at` | `string` | No | Field storing `last attempt at` |
| `locked_until` | `string` | Yes | Lockout expiry after 5 consecutive failures |

---

#### `tracking_tokens`

**Purpose**: Short-lived cryptographic tokens granting live recipient delivery tracking without requiring user login.

**Foreign Key Relationships**:
- `agreement_id` -> `agreements(id)` *(tracking_tokens_agreement_id_fkey)*
- `appointment_id` -> `appointments(id)` *(tracking_tokens_appointment_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `agreement_id` | `string` | Yes | Entity relation ID references `agreements` |
| `appointment_id` | `string` | Yes | Order tracked |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `expires_at` | `string` | No | Token expiration timestamp |
| `id` | `string` | No | Unique primary key identifier |

---

#### `gate_passes`

**Purpose**: Digital visitor/delivery gate pass tokens generated for residential society security entry.

**Foreign Key Relationships**:
- `issued_by_user_id` -> `users(id)` *(gate_passes_issued_by_user_id_fkey)*
- `provider_user_id` -> `users(id)` *(gate_passes_provider_user_id_fkey)*
- `society_id` -> `societies(id)` *(gate_passes_society_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `issued_by_user_id` | `string` | No | User account foreign key references public.users(id) |
| `provider_user_id` | `string` | No | User account foreign key references public.users(id) |
| `purpose` | `string` | No | Field storing `purpose` |
| `society_id` | `string` | No | Residential complex |
| `status` | `string` | No | Field storing `status` |
| `valid_from` | `string` | No | Field storing `valid from` |
| `valid_until` | `string` | No | Gate pass expiration timestamptz |

---

#### `blocked_slots`

**Purpose**: Calendar unavailability slots blocked by businesses or service providers for leaves, maintenance, or breaks.

**Foreign Key Relationships**:
- `target_owner_user_id` -> `users(id)` *(blocked_slots_target_owner_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `date` | `string` | Yes | Field storing `date` |
| `id` | `string` | No | Unique primary key identifier |
| `reason` | `string` | Yes | Field storing `reason` |
| `recurring` | `boolean` | No | Field storing `recurring` |
| `target_id` | `string` | No | Entity identifier |
| `target_owner_user_id` | `string` | No | User account foreign key references public.users(id) |
| `target_type` | `string` | No | 'BUSINESS' or 'PROVIDER' |
| `time_label` | `string` | Yes | Field storing `time label` |
| `weekday` | `number` | Yes | Field storing `weekday` |

---

### Regular visits (`ISSUE-050`, [`20261218100000`](../../../supabase/migrations/20261218100000_regular_visit_plans.sql), staging and Azure production 2026-12-18)

A customer asks a provider or business for visits on fixed days at a fixed hour (a cook every day at 8 am). The seller accepts the plan once; each visit then becomes its own `ACCEPTED` row in `appointments`, so every booking rule (slot capacity, blocked slots, the customer's 5-per-day limit, the bookings switch, the seller-plan allowance) applies per visit and payment stays per visit (UPI or cash).

- **`public.visit_plan_settings`** — `(target_type, target_id)` primary key, `enabled` (default `false`), `note` (≤ 300). Whether a seller offers regular visits; readable by any signed-in user, written only through `visit_plan_settings_save`. A separate table because seller feature keys are whitelisted in SQL.
- **`public.visit_plans`** — `id` (`vp_…`), target and customer identity snapshots, `service_id` / `service_name`, `weekdays smallint[]` (0 = Sunday, 1–7 entries), `visit_time time` (India time), `start_date`, `end_date`, `price_per_visit` (0–10,00,000), `notes`, `status` (`PENDING` → `ACTIVE` ↔ `PAUSED`; `DECLINED`, `CANCELLED`, `ENDED`), `paused_by` / `cancelled_by` (`CUSTOMER` / `OWNER` / `SYSTEM`), `generated_through` (last date visits were created for), `responded_at`. One open plan per customer per seller (`visit_plans_one_open_per_target`). RLS `visit_plans_read`: the customer, the owner, or business staff with the `appointments` scope; no direct writes.
- **`appointments.visit_plan_id`** (→ `visit_plans`, `on delete set null`) and **`appointments.visit_reminded_at`** (the one-hour reminder was sent). The server also manages `visit_disposition`. A paused unpaid booking keeps its original ID and records `PAUSED_PENDING` or `PAUSED_ACCEPTED`. An edited plan marks superseded rows `REPLACED`. A cancellation without that marker remains skipped. Direct client updates cannot change the plan link, disposition or reminder.
- **RPCs** (authenticated only): `visit_plan_settings_save(type, id, enabled, note)`; `visit_plan_request(type, id, weekdays, visit_time, start_date, end_date?, service_id?, notes?)` (start within 60 days, end within a year, catalog price from the server, at most 10 open plans, refused when blocked between the two people); `visit_plan_respond(plan, accept, price_per_visit?, note?)` (manager only; acceptance attempts the eligible slots in the next seven days); `visit_plan_set_status(plan, PAUSE | RESUME | CANCEL, note?)` (either side; only the side that paused may resume, the seller resumes a `SYSTEM` pause); `visit_plan_update(plan, weekdays, visit_time, end_date?, notes?)` (customer; replaces unpaid future visits and returns the plan to `PENDING`).
- **Private helpers**: `private.visit_plan_generate(plan?, days)` creates visits up to 6 days ahead, skips a day already holding a visit, sends one "Visit not booked" message to both sides for a blocked or full slot or the daily limit, pauses the plan (`SYSTEM`) for any other failure, when the seller stops taking bookings, and cancels it when the customer deletes their account; `visit_plan_send_reminders()`; `visit_plan_morning_summary()`; `visit_plan_daily()`.
- **Cron**: `visit-plans-daily` (`30 0 * * *`, 06:00 IST: book the next 7 days, then one morning summary per seller) and `visit-plans-reminders` (`*/15 * * * *`, one customer reminder per visit about an hour before).
- **Notifications**: the three appointment notification triggers now skip generated visits (`trg_notify_appointment_created` `WHEN visit_plan_id IS NULL OR rescheduled_from IS NOT NULL`; receipts and status triggers also skip while `stryt.visit_plan_bulk` is on), so a plan sends one message per plan event; skipping a single visit still notifies the other side. Plan messages deep-link to `/visits` (customer) and `/provider|business/:id/manage/visits` (seller).
- **Bug fix in the same migration**: `enforce_slot_capacity()` compared `blocked_slots.date` with the display label (`"Fri, Dec 25"`), so a blocked *date* was never enforced on the server; it now compares with the booking's India-time date.

[Visit integrity](../../../supabase/migrations/20261218132000_release_visit_integrity.sql) is on staging. Every package competes for the same provider slot, including a booking without a package. Businesses retain package and overall limits. A move keeps its plan link and payment. Pause, change and end preserve bookings already paid or awaiting confirmation. Resuming restores eligible rows and checks capacity again.

[Payments and chat](../../../supabase/migrations/20261218130000_release_payment_chat.sql) is on staging. `get_payment_upi_destination` checks the payer, active agreement and correct responder listing or personal ownership. Unsettled completed appointments qualify. `notify_on_chat_message` writes a generic alert for `LOCATION` even when an older client sends coordinates in the message body.

### Provider live spot (`ISSUE-051`, [`20261218110000`](../../../supabase/migrations/20261218110000_provider_live_spot.sql) + [`20261218120000`](../../../supabase/migrations/20261218120000_provider_live_spot_feed.sql), staging and Azure production 2026-12-18)

- **`public.platform_switches`** — `key` primary key, `enabled`, `updated_at`. Server-side kill switches; `provider_live_spot` is the first. Readable by the client, written only by the service role or SQL.
- **`public.provider_live_spots`** — `provider_id` (primary key → `providers`, cascades on delete), `enabled` (consent, default `false`), `consented_at`, `lat` / `lng` / `geom` (grid centre, about 1 km), `in_home_zone`, `spot_at`, `updated_at`. RLS `provider_live_spots_read`: authenticated clients can select only `provider_id` and `geom` for enabled, visible providers outside home while the switch is on. Blocks and disabled listings exclude the row. Owners use the status RPC. No client writes.
- **RPCs** (authenticated): `provider_live_spot_set_enabled(provider, enabled)` (disabling clears the spot), `provider_live_spot_update(provider, lat, lng, accuracy?, is_mock?)` (ignores readings worse than 2 km, refuses mock locations and jumps faster than 250 km/h), `provider_live_spot_status(provider)`, `provider_content_context(provider_ids, lng, lat)`.
- **Changed reads** (same signatures): a provider's posts, stories and list entry sit at the live or last online spot, else the base. A provider's post leaves the feed after 7 days and stays on the profile. At World radius (20,000 km) every provider is included. A story with no location is shown only to its author, followers and close friends. [Location privacy](../../../supabase/migrations/20261218131000_release_location_privacy.sql) checks the private base against the incoming fix before rounding, even within a single cell. Only the grid centre is persisted. The discovery RPCs return the effective coordinates they used for matching. Anonymous execution stays revoked. `can_view_story` enforces the locationless audience on profile and direct reads, including when the viewer has no GPS.

### 6. Real-Time Virtual Queues & Walk-In Visits

Manages walk-in customer queues, digital line tokens, average service wait times, counter calling, and attendance outcomes.

#### `queue_settings`

**Purpose**: Configuration for store or service-shop virtual queues: max capacity, estimated mins per customer, and active queue hours.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(queue_settings_business_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `avg_service_min` | `number` | No | Field storing `avg service min` |
| `business_id` | `string` | No | Store or service shop operating the queue |
| `is_open` | `boolean` | No | Field storing `is open` |
| `last_activity_at` | `string` | Yes | Field storing `last activity at` |
| `line_changed_at` | `string` | Yes | Field storing `line changed at` |
| `updated_at` | `string` | No | Last update timestamptz (auto-updated by trigger) |

---

#### `queue_tokens`

**Purpose**: Live issued customer queue tokens. Tracks token sequence numbers, wait statuses, calls, cancellations, and visit outcomes.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(queue_tokens_business_id_fkey)*
- `customer_user_id` -> `users(id)` *(queue_tokens_customer_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `arrived_at` | `string` | Yes | Field storing `arrived at` |
| `business_date` | `string` | No | India-time calendar day of `created_at` |
| `business_id` | `string` | No | References businesses(id) |
| `closed_reason` | `string` | Yes | Field storing `closed reason` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `customer_name` | `string` | No | Field storing `customer name` |
| `customer_user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `day_no` | `number` | No | Customer's number at this shop today — shared with their orders today (see `daily_customer_numbers`). Read-only to clients |
| `id` | `string` | No | Unique primary key identifier |
| `party_size` | `string` | No | Field storing `party size` |
| `payment_amount` | `number` | Yes | Field storing `payment amount` |
| `payment_method` | `string` | Yes | Field storing `payment method` |
| `payment_reference` | `string` | Yes | Field storing `payment reference` |
| `payment_status` | `string` | No | Field storing `payment status` |
| `status` | `string` | No | 'WAITING', 'CALLED', 'SERVING', 'COMPLETED', 'CANCELLED', 'NO_SHOW' |

---

#### `daily_customer_numbers` (`20261209010000_daily_customer_numbers.sql`)

**Status**: live on staging and production since 2026-12-09 (`supabase/APPLY_LOG.md` row 88).

**Purpose**: Allocator for the per-shop daily customer number (`appointments.day_no`, `queue_tokens.day_no`). A customer keeps one number per shop per India-time day, so every order and queue token they place there that day carries the same #N. Numbering restarts at #1 at midnight IST for every shop with no job and no per-shop setting: a new `business_date` simply has no rows yet.

**Load**: one indexed `max()` and one insert per order, serialised per shop-day by `pg_advisory_xact_lock` (different shops never wait on each other). Self-cleaning: each shop's first number of a day deletes that shop's rows from before yesterday, so the table holds only a couple of days of rows. Orders keep their numbers; only the customer-to-number link (needed while the day is live) is removed.

**Access**: RLS on; all privileges revoked from `public`, `anon`, `authenticated`. Only the SECURITY DEFINER functions listed in section 6 touch it.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `business_date` | `string` | No | India-time calendar day |
| `created_at` | `string` | No | When the number was handed out |
| `customer_user_id` | `string` | Yes | The customer; null for shop-recorded walk-ins and walk-in queue tokens (each gets a fresh number). Partial unique index on `(target_id, business_date, customer_user_id)` where not null |
| `day_no` | `number` | No | The number (> 0). PK `(target_id, business_date, day_no)` |
| `target_id` | `string` | No | Business or provider id (no FK: covers both) |

---

### 7. Custom Demands, Bids & Service Agreements

Community request board ("I need..."), neighborhood me-too aggregations, vendor quotation proposals, and direct milestone agreements (`agreements`; legacy `payments` table removed in `20260995`).

#### `requests`

**Purpose**: Public broadcast requests posted by customers seeking goods, services, or specialized repairs.

**Posting limit** (`20261214170000`, not yet applied): 5 an hour and 15 a day per person, enforced by `trg_limit_request_posting` (error `REQUEST_LIMIT_REACHED`); admins and server jobs are exempt.

**Foreign Key Relationships**:
- `category_id` -> `categories(id)` *(requests_category_id_fkey)*
- `requester_user_id` -> `users(id)` *(requests_requester_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `area` | `string` | Yes | Field storing `area` |
| `budget_max` | `number` | Yes | Field storing `budget max` |
| `budget_min` | `number` | Yes | Field storing `budget min` |
| `bulk_price_per_unit` | `number` | Yes | Field storing `bulk price per unit` |
| `category_id` | `string` | Yes | Entity relation ID references `categorys` |
| `category_name` | `string` | Yes | Field storing `category name` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `deadline` | `string` | Yes | Field storing `deadline` |
| `description` | `string` | Yes | Field storing `description` |
| `expires_at` | `string` | Yes | Field storing `expires at` |
| `expires_in_hrs` | `number` | Yes | Field storing `expires in hrs` |
| `fulfillment_type` | `string` | Yes | Field storing `fulfillment type` |
| `geom` | `unknown` | No | Field storing `geom` |
| `group_agreement_id` | `string` | Yes | Entity relation ID references `group_agreements` |
| `group_buy_target` | `number` | Yes | Field storing `group buy target` |
| `hidden_at` | `string` | Yes | Field storing `hidden at` |
| `hidden_reason` | `string` | Yes | Field storing `hidden reason` |
| `id` | `string` | No | Unique primary key identifier |
| `is_anonymous` | `boolean` | Yes | Field storing `is anonymous` |
| `is_boosted` | `boolean` | Yes | Field storing `is boosted` |
| `is_group_buy` | `boolean` | Yes | Field storing `is group buy` |
| `is_recurring` | `boolean` | Yes | Field storing `is recurring` |
| `is_urgent` | `boolean` | Yes | Field storing `is urgent` |
| `lat` | `number` | Yes | Field storing `lat` |
| `lng` | `number` | Yes | Field storing `lng` |
| `me_too_count` | `number` | Yes | Field storing `me too count` |
| `photos` | `string[]` | Yes | Field storing `photos` |
| `proposal_count` | `number` | No | Field storing `proposal count` |
| `radius_km` | `number` | Yes | Field storing `radius km` |
| `requester_user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `status` | `Database["public"]["Enums"]["request_status"]` | Yes | 'OPEN', 'IN_PROGRESS', 'AGREED', 'COMPLETED', 'CANCELLED', 'EXPIRED' |
| `sub_category` | `string` | Yes | Field storing `sub category` |
| `title` | `string` | No | Summary of required service or product |
| `view_count` | `number` | Yes | Field storing `view count` |

---

#### `request_me_toos`

**Purpose**: Community social backing ("I also need this") consolidating multi-buyer neighborhood demand.

**Foreign Key Relationships**:
- `request_id` -> `requests(id)` *(request_me_toos_request_id_fkey)*
- `user_id` -> `users(id)` *(request_me_toos_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `delivery_address` | `string` | Yes | Field storing `delivery address` |
| `notes` | `string` | Yes | Field storing `notes` |
| `quantity` | `number` | No | Field storing `quantity` |
| `request_id` | `string` | No | References requests(id) |
| `user_id` | `string` | No | Co-signing neighbor |

---

#### `proposals`

**Purpose**: Merchant and provider quotes submitted to fulfill customer broadcast requests.

**Foreign Key Relationships**:
- `request_id` -> `requests(id)` *(proposals_request_id_fkey)*
- `responder_user_id` -> `users(id)` *(proposals_responder_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `broadcast_to_metoo` | `boolean` | No | Field storing `broadcast to metoo` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `eta` | `string` | Yes | Field storing `eta` |
| `id` | `string` | No | Unique primary key identifier |
| `is_boosted` | `boolean` | Yes | Field storing `is boosted` |
| `message` | `string` | Yes | Field storing `message` |
| `price` | `number` | No | Proposed quotation amount |
| `request_id` | `string` | Yes | Target customer request |
| `responder_avatar` | `string` | Yes | Field storing `responder avatar` |
| `responder_entity_id` | `string` | Yes | Entity relation ID references `responder_entitys` |
| `responder_name` | `string` | Yes | Field storing `responder name` |
| `responder_tagline` | `string` | Yes | Field storing `responder tagline` |
| `responder_type` | `string` | Yes | Field storing `responder type` |
| `responder_user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `status` | `Database["public"]["Enums"]["proposal_status"]` | Yes | 'SUBMITTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN' |

---

#### `proposal_counters`

**Purpose**: Price and scope counter-offers negotiated between customer and vendor before contract signing.

**Foreign Key Relationships**:
- `proposal_id` -> `proposals(id)` *(proposal_counters_proposal_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `amount` | `number` | No | Field storing `amount` |
| `by_user_id` | `string` | No | User account foreign key references public.users(id) |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `message` | `string` | No | Field storing `message` |
| `proposal_id` | `string` | No | Parent proposal |

---

#### `agreements`

**Purpose**: Binding service contracts and agreed terms between customer and service provider verified directly via UPI or cash milestones (`DISPUTED` resolved by admin RPC).

**Foreign Key Relationships**:
- `request_id` -> `requests(id)` *(agreements_request_id_fkey)*
- `requester_user_id` -> `users(id)` *(agreements_requester_user_id_fkey)*
- `responder_user_id` -> `users(id)` *(agreements_responder_user_id_fkey)*
- `tracking_token` -> `tracking_tokens(id)` *(agreements_tracking_token_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `agreed_price` | `number` | No | Field storing `agreed price` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `dispute_reason` | `string` | Yes | Field storing `dispute reason` |
| `id` | `string` | No | Unique primary key identifier |
| `live_status` | `string` | Yes | Field storing `live status` |
| `payment_amount` | `number` | Yes | Field storing `payment amount` |
| `payment_method` | `string` | Yes | Field storing `payment method` |
| `payment_mode` | `string` | Yes | Field storing `payment mode` |
| `payment_reference` | `string` | Yes | Field storing `payment reference` |
| `payment_status` | `string` | No | Field storing `payment status` |
| `proposal_id` | `string` | Yes | Entity relation ID references `proposals` |
| `provider_lat` | `number` | Yes | Field storing `provider lat` |
| `provider_lng` | `number` | Yes | Field storing `provider lng` |
| `request_id` | `string` | Yes | Originating request |
| `request_title` | `string` | Yes | Field storing `request title` |
| `requester_confirmed` | `boolean` | Yes | Field storing `requester confirmed` |
| `requester_user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `responder_confirmed` | `boolean` | Yes | Field storing `responder confirmed` |
| `responder_entity_id` | `string` | Yes | Entity relation ID references `responder_entitys` |
| `responder_type` | `string` | Yes | Field storing `responder type` |
| `responder_user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `scheduled_for` | `string` | Yes | Field storing `scheduled for` |
| `status` | `Database["public"]["Enums"]["agreement_status"]` | Yes | 'PENDING', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'DISPUTED', 'DEPOSIT_PAID', 'IN_PROGRESS', 'REVIEW' |
| `terms` | `string` | Yes | Field storing `terms` |
| `tracking_token` | `string` | Yes | Field storing `tracking token` |

---

### 8. Real-Time Messaging & Omnichannel Notifications

In-app real-time messaging, multi-persona sender attribution (customer, store owner, staff agent, rider), shared team store inboxes, and notification alerts.

#### `conversations`

**Purpose**: Chat channels connecting two or more participants. Supports customer-to-merchant chats, shared team inboxes, and order support channels.

**Foreign Key Relationships**:
- `participant_a` -> `users(id)` *(conversations_participant_a_fkey)*
- `participant_b` -> `users(id)` *(conversations_participant_b_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `has_unread_a` | `boolean` | Yes | Field storing `has unread a` |
| `has_unread_b` | `boolean` | Yes | Field storing `has unread b` |
| `id` | `string` | No | Unique primary key identifier |
| `last_message_at` | `string` | Yes | Field storing `last message at` |
| `last_message_preview` | `string` | Yes | Field storing `last message preview` |
| `last_read_at_a` | `string` | Yes | Field storing `last read at a` |
| `last_read_at_b` | `string` | Yes | Field storing `last read at b` |
| `last_replied_at` | `string` | Yes | Timestamp of latest interaction for inbox sorting |
| `last_replier_id` | `string` | Yes | User ID of latest message author |
| `participant_a` | `string` | No | Field storing `participant a` |
| `participant_b` | `string` | No | Field storing `participant b` |
| `subject_avatar` | `string` | Yes | Field storing `subject avatar` |
| `subject_id` | `string` | Yes | Entity relation ID references `subjects` |
| `subject_name` | `string` | Yes | Field storing `subject name` |
| `subject_owner_id` | `string` | Yes | Entity relation ID references `subject_owners` |
| `subject_type` | `string` | Yes | Field storing `subject type` |
| `team_entity_id` | `string` | Yes | Business ID if conversation routes to a shared store team inbox |

---

#### `messages`

**Purpose**: Individual chat messages with persona attribution, attachments, system events, and read receipts.

**Foreign Key Relationships**:
- `conversation_id` -> `conversations(id)` *(messages_conversation_id_fkey)*
- `sender_id` -> `users(id)` *(messages_sender_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `body` | `string` | No | Field storing `body` |
| `conversation_id` | `string` | No | References conversations(id) |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `entity_avatar` | `string` | Yes | Field storing `entity avatar` |
| `entity_id` | `string` | Yes | ID of the business or provider persona being represented |
| `entity_name` | `string` | Yes | Display name snapshot of the entity |
| `id` | `string` | No | Unique primary key identifier |
| `image_url` | `string` | Yes | Field storing `image url` |
| `kind` | `string` | Yes | Field storing `kind` |
| `meta` | `Json` | Yes | Field storing `meta` |
| `sender_id` | `string` | No | Authentication user ID of the sender |
| `sender_role` | `'customer' | 'business_owner' | 'business_agent' | 'provider' | 'rider'` | Yes | 'customer' | 'business_owner' | 'business_agent' | 'provider' | 'rider' |
| `staff_alias` | `string` | Yes | Optional staff operator alias (e.g., "Agent Priya") |

---

#### `notifications`

**Purpose**: User notification inbox for push and in-app alerts, order updates, and deep links.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(notifications_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `body` | `string` | No | Alert text body |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `deep_link` | `string` | No | Target route inside app (e.g. /orders/ord_123) |
| `entity_id` | `string` | Yes | Entity relation ID references `entitys` |
| `entity_type` | `string` | Yes | Field storing `entity type` |
| `id` | `string` | No | Unique primary key identifier |
| `is_read` | `boolean` | Yes | Boolean read receipt flag |
| `metadata` | `Json` | Yes | Field storing `metadata` |
| `title` | `string` | No | Alert title |
| `type` | `string` | No | Notification category code (e.g., ORDER_UPDATE, CHAT_MESSAGE) |
| `user_id` | `string` | No | Recipient user ID |

---

### 9. Hyperlocal Community Feed, Stories & Social Engagement

Neighborhood social feed, 24-hour ephemeral stories, comments, reactions, following graph, and lead capture.

#### `community_posts`

**Purpose**: Hyperlocal neighborhood posts, local news, merchant recommendations, and discussions.

**Foreign Key Relationships**:
- `author_user_id` -> `users(id)` *(community_posts_author_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `allow_comments` | `boolean` | No | Field storing `allow comments` |
| `area` | `string` | Yes | Field storing `area` |
| `author_avatar` | `string` | Yes | Field storing `author avatar` |
| `author_name` | `string` | No | Field storing `author name` |
| `author_ref_id` | `string` | Yes | Entity relation ID references `author_refs` |
| `author_type` | `string` | No | Field storing `author type` |
| `author_user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `body` | `string` | Yes | Field storing `body` |
| `comment_policy` | `string` | No | Field storing `comment policy` |
| `comments_count` | `number` | Yes | Field storing `comments count` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `expires_at` | `string` | Yes | Field storing `expires at` |
| `geom` | `unknown` | No | Field storing `geom` |
| `hidden_at` | `string` | Yes | Field storing `hidden at` |
| `hidden_reason` | `string` | Yes | Field storing `hidden reason` |
| `hide_like_count` | `boolean` | No | Field storing `hide like count` |
| `id` | `string` | No | Unique primary key identifier |
| `image` | `string` | Yes | Field storing `image` |
| `image_alt` | `string` | Yes | Field storing `image alt` |
| `last_seen` | `string` | Yes | Field storing `last seen` |
| `lat` | `number` | Yes | Field storing `lat` |
| `likes_count` | `number` | Yes | Field storing `likes count` |
| `lng` | `number` | Yes | Field storing `lng` |
| `media` | `string[]` | No | Field storing `media` |
| `pickup_note` | `string` | Yes | Field storing `pickup note` |
| `poll_ended_notified_at` | `string` | Yes | Field storing `poll ended notified at` |
| `poll_ends_at` | `string` | Yes | Field storing `poll ends at` |
| `poll_options` | `Json` | Yes | Field storing `poll options` |
| `recommendations` | `Json` | Yes | Field storing `recommendations` |
| `resolved` | `boolean` | Yes | Field storing `resolved` |
| `reward` | `string` | Yes | Field storing `reward` |
| `severity` | `string` | Yes | Field storing `severity` |
| `show_on_profile` | `boolean` | No | Field storing `show on profile` |
| `tagged_listing` | `Json` | Yes | Field storing `tagged listing` |
| `title` | `string` | No | Field storing `title` |
| `type` | `string` | No | Field storing `type` |

---

#### `post_comments`

**Purpose**: Threaded commentary on community posts.

**Foreign Key Relationships**:
- `author_user_id` -> `users(id)` *(post_comments_author_user_id_fkey)*
- `parent_id` -> `post_comments(id)` *(post_comments_parent_id_fkey)*
- `post_id` -> `community_posts(id)` *(post_comments_post_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `author_avatar` | `string` | Yes | Field storing `author avatar` |
| `author_name` | `string` | No | Field storing `author name` |
| `author_user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `body` | `string` | No | Field storing `body` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `edited_at` | `string` | Yes | Field storing `edited at` |
| `hidden_at` | `string` | Yes | Field storing `hidden at` |
| `hidden_reason` | `string` | Yes | Field storing `hidden reason` |
| `id` | `string` | No | Unique primary key identifier |
| `listing_id` | `string` | Yes | Entity relation ID references `listings` |
| `listing_type` | `string` | Yes | Field storing `listing type` |
| `mentions` | `Json` | No | Field storing `mentions` |
| `parent_id` | `string` | Yes | Entity relation ID references `parents` |
| `phone_visibility` | `string` | Yes | Field storing `phone visibility` |
| `pinned_at` | `string` | Yes | Field storing `pinned at` |
| `post_id` | `string` | No | References community_posts(id) |
| `shared_phone` | `string` | Yes | Field storing `shared phone` |

**Writes** (from `20261214150000`, written 2026-12-14, not yet applied): inserts follow the post's comment setting and the rate limit (the `FOR ALL` owner policy that skipped them is dropped), a blocked pair cannot comment on or reply to each other (`20261214140000`), and the trigger `private.stamp_authorship()` sets the author name, avatar and dates for `community_posts`, `post_comments` and `stories`. Authors edit comments only through the edit RPCs; community posts are edited through RPCs and deleted by their author.

---

#### `comment_reactions`

**Purpose**: Emoji reaction stamps (like, heart, laugh) placed on specific post comments.

**Foreign Key Relationships**:
- `comment_id` -> `post_comments(id)` *(comment_reactions_comment_id_fkey)*
- `user_id` -> `users(id)` *(comment_reactions_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `comment_id` | `string` | No | References post_comments(id) |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `emoji` | `string` | No | Field storing `emoji` |
| `user_id` | `string` | No | Reactor user ID |

---

#### `post_likes`

**Purpose**: Upvotes / likes on community posts.

**Foreign Key Relationships**:
- `post_id` -> `community_posts(id)` *(post_likes_post_id_fkey)*
- `user_id` -> `users(id)` *(post_likes_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `post_id` | `string` | No | References community_posts(id) |
| `user_id` | `string` | No | User who liked the post |

---

#### `post_saves`

**Purpose**: Bookmarked social posts saved to customer profile for later review.

**Foreign Key Relationships**:
- `post_id` -> `community_posts(id)` *(post_saves_post_id_fkey)*
- `user_id` -> `users(id)` *(post_saves_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `post_id` | `string` | No | References community_posts(id) |
| `user_id` | `string` | No | User bookmarking the post |

---

#### `follows`

**Purpose**: Social graph links between customers and businesses or verified providers.

**Foreign Key Relationships**:
- `follower_user_id` -> `users(id)` *(follows_follower_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `follower_user_id` | `string` | No | User account foreign key references public.users(id) |
| `id` | `string` | No | Unique primary key identifier |
| `target_id` | `string` | No | Target entity followed |
| `target_type` | `string` | No | 'BUSINESS', 'PROVIDER' or 'USER' |

**Person follows** go through approval (`20261204031000`, `20261204032200`): `set_personal_follow` adds a row to `follow_requests` (requester, target) and one `SYSTEM` notification for the target, and `respond_to_follow_request` turns it into a `follows` row. From `20261214120000` (written 2026-12-14, not yet applied) the notification names the requester through `private.person_label` (real name only with `show_name_publicly`, else alias, else first name).

---

#### `stories`

**Purpose**: Ephemeral 24-hour video and photo stories published by businesses and community members.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `allowed_user_ids` | `string[]` | Yes | Field storing `allowed user ids` |
| `author_avatar` | `string` | No | Field storing `author avatar` |
| `author_name` | `string` | No | Field storing `author name` |
| `caption` | `string` | No | Field storing `caption` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `cta` | `string` | No | Field storing `cta` |
| `expires_at` | `string` | No | Auto-expiration timestamptz (24h from creation) |
| `geom` | `unknown` | No | Field storing `geom` |
| `hidden_at` | `string` | Yes | Field storing `hidden at` |
| `hidden_reason` | `string` | Yes | Field storing `hidden reason` |
| `hidden_user_ids` | `string[]` | Yes | Field storing `hidden user ids` |
| `id` | `string` | No | Unique primary key identifier |
| `image_url` | `string` | No | Field storing `image url` |
| `is_highlighted` | `boolean` | No | Field storing `is highlighted` |
| `lat` | `number` | Yes | Field storing `lat` |
| `lng` | `number` | Yes | Field storing `lng` |
| `owner_id` | `string` | No | ID of story creator |
| `owner_type` | `string` | No | 'business' | 'provider' | 'user' |
| `user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `visibility` | `string` | No | Field storing `visibility` |

---

#### `story_views`

**Purpose**: Impression tracking table logging unique views on active stories.

**Foreign Key Relationships**:
- `story_id` -> `stories(id)` *(story_views_story_id_fkey)*
- `viewer_user_id` -> `users(id)` *(story_views_viewer_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `reaction` | `string` | Yes | Field storing `reaction` |
| `story_id` | `string` | No | References stories(id) |
| `viewer_user_id` | `string` | No | User account foreign key references public.users(id) |

---

#### `story_mutes`

**Purpose**: User preference overrides to hide stories from specific creators or businesses.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(story_mutes_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `owner_id` | `string (PK)` | No | Target entity muted |
| `owner_type` | `'user' | 'business' | 'provider' (PK)` | No | 'user' | 'business' | 'provider' |
| `user_id` | `string (PK, FK -> users.id)` | No | User muting the creator |

---

#### `poll_votes`

**Purpose**: Customer voting records for polls embedded in community posts or neighborhood surveys.

**Foreign Key Relationships**:
- `post_id` -> `community_posts(id)` *(poll_votes_post_id_fkey)*
- `user_id` -> `users(id)` *(poll_votes_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `option_id` | `string` | No | Entity relation ID references `options` |
| `post_id` | `string` | No | Parent community post containing poll |
| `user_id` | `string` | No | Voter user ID |

---

#### `leads`

**Purpose**: Inbound customer inquiries and interest leads captured from social stories and storefront taps.

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(leads_business_id_fkey)*
- `from_user_id` -> `users(id)` *(leads_from_user_id_fkey)*
- `provider_id` -> `providers(id)` *(leads_provider_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `business_id` | `string` | Yes | Target store |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `from_user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `handled` | `boolean` | Yes | Field storing `handled` |
| `id` | `string` | No | Unique primary key identifier |
| `kind` | `string` | No | Field storing `kind` |
| `note` | `string` | Yes | Field storing `note` |
| `provider_id` | `string` | Yes | Entity relation ID references `providers` |

---

### 10. Financials, Subscriptions, Payouts & Loyalty

Handles peer-to-peer / merchant custom payments, payout settlements, merchant pro tier subscriptions, search visibility boosts, and loyalty reward stamps.

#### `custom_payments`

**Purpose**: Direct customer-to-merchant payment transactions for bespoke quotes, tips, or ad-hoc services.

**Foreign Key Relationships**:
- `payer_user_id` -> `users(id)` *(custom_payments_payer_user_id_fkey)*
- `target_owner_user_id` -> `users(id)` *(custom_payments_target_owner_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `amount` | `number` | No | Monetary amount |
| `confirmed_at` | `string` | Yes | Field storing `confirmed at` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `method` | `string` | No | Field storing `method` |
| `note` | `string` | Yes | Field storing `note` |
| `payer_avatar` | `string` | Yes | Field storing `payer avatar` |
| `payer_name` | `string` | Yes | Field storing `payer name` |
| `payer_user_id` | `string` | No | Customer initiating payment |
| `reference` | `string` | Yes | Field storing `reference` |
| `status` | `string` | No | 'PENDING', 'SUCCESS', 'FAILED' |
| `target_id` | `string` | No | Entity relation ID references `targets` |
| `target_name` | `string` | Yes | Field storing `target name` |
| `target_owner_user_id` | `string` | No | User account foreign key references public.users(id) |
| `target_type` | `string` | No | Field storing `target type` |

---

#### `pro_payments`

**Purpose**: Dormant table (client writes revoked per migration 20261017). Legacy ledger for platform Pro subscription fees.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(pro_payments_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `amount` | `number` | No | Payment amount |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `entity_id` | `string` | No | Entity relation ID references `entitys` |
| `entity_type` | `string` | No | Field storing `entity type` |
| `id` | `string` | No | Unique primary key identifier |
| `plan` | `string` | No | Field storing `plan` |
| `razorpay_order_id` | `string` | Yes | Entity relation ID references `razorpay_orders` |
| `razorpay_payment_id` | `string` | Yes | Entity relation ID references `razorpay_payments` |
| `status` | `string` | No | Field storing `status` |
| `user_id` | `string` | No | Payer account |
| `valid_until` | `string` | Yes | Field storing `valid until` |

---

#### `settlements`

**Purpose**: Bank payout reconciliation records for merchant earnings and rider delivery payouts.

**Foreign Key Relationships**:
- `agreement_id` -> `agreements(id)` *(settlements_agreement_id_fkey)*
- `user_id` -> `users(id)` *(settlements_user_id_fkey)*
- `with_user_id` -> `users(id)` *(settlements_with_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `agreement_id` | `string` | No | Entity relation ID references `agreements` |
| `amount` | `number` | No | Settlement sum |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `mode` | `string` | No | Field storing `mode` |
| `note` | `string` | No | Field storing `note` |
| `tip` | `number` | Yes | Field storing `tip` |
| `user_id` | `string` | No | User account foreign key references public.users(id) |
| `with_user_id` | `string` | No | User account foreign key references public.users(id) |

---

#### `subscriptions`

**Purpose**: Dormant table (client writes revoked per migration 20261017). Merchant platform SaaS tier subscriptions.

**Foreign Key Relationships**:
- `provider_user_id` -> `users(id)` *(subscriptions_provider_user_id_fkey)*
- `requester_user_id` -> `users(id)` *(subscriptions_requester_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `description` | `string` | No | Field storing `description` |
| `frequency` | `string` | No | Field storing `frequency` |
| `id` | `string` | No | Unique primary key identifier |
| `next_due` | `string` | Yes | Field storing `next due` |
| `price_per_period` | `number` | No | Field storing `price per period` |
| `provider_avatar` | `string` | No | Field storing `provider avatar` |
| `provider_name` | `string` | No | Field storing `provider name` |
| `provider_user_id` | `string` | No | User account foreign key references public.users(id) |
| `requester_user_id` | `string` | No | User account foreign key references public.users(id) |
| `start_date` | `string` | No | Field storing `start date` |
| `status` | `string` | No | Field storing `status` |
| `title` | `string` | No | Field storing `title` |

---

#### `subscription_logs`

**Purpose**: Dormant table (client writes revoked per migration 20261017). Audit log of subscription renewals and plan changes.

**Foreign Key Relationships**:
- `subscription_id` -> `subscriptions(id)` *(subscription_logs_subscription_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `log_date` | `string` | No | Field storing `log date` |
| `note` | `string` | Yes | Field storing `note` |
| `status` | `string` | No | Field storing `status` |
| `subscription_id` | `string` | No | References subscriptions(id) |

---

#### `boosts`

**Purpose**: Paid visibility boosts amplifying storefront or listing rank in local search results.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `boost_type` | `string` | No | Field storing `boost type` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `ends_at` | `string` | Yes | Boost expiration time |
| `id` | `string` | No | Unique primary key identifier |
| `starts_at` | `string` | Yes | Boost activation time |
| `target_id` | `string` | No | Boosted entity |
| `target_type` | `string` | No | 'BUSINESS' or 'LISTING' |

---

#### `loyalty_cards`

**Purpose**: Digital stamp punch card programs defined by merchants (e.g., "10th Coffee Free").

**Foreign Key Relationships**:
- `business_id` -> `businesses(id)` *(loyalty_cards_business_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `business_id` | `string` | No | Store offering the loyalty card |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `is_active` | `boolean` | Yes | Field storing `is active` |
| `reward` | `string` | No | Field storing `reward` |
| `target` | `number` | No | Field storing `target` |

---

#### `user_stamps`

**Purpose**: Customer accumulated punch stamps earned per verified purchase.

**Foreign Key Relationships**:
- `card_id` -> `loyalty_cards(id)` *(user_stamps_card_id_fkey)*
- `user_id` -> `users(id)` *(user_stamps_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `card_id` | `string` | No | References loyalty_cards(id) |
| `id` | `string` | No | Unique primary key identifier |
| `stamps` | `number` | No | Field storing `stamps` |
| `updated_at` | `string` | Yes | Last update timestamptz (auto-updated by trigger) |
| `user_id` | `string` | No | Customer account |

---

### 11. Trust, Safety, Moderation & Emergency Response

Enforces platform safety through multi-criteria ratings, peer endorsements, community vouches, reports, moderation appeals, SOS alerts, and live location sharing.

#### `ratings`

**Purpose**: Verified reviews and ratings left by customers post-appointment or delivery. Supports hiding via moderation flags.

**Foreign Key Relationships**:
- `rater_user_id` -> `users(id)` *(ratings_rater_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `agreement_id` | `string` | Yes | Entity relation ID references `agreements` |
| `comment` | `string` | Yes | Field storing `comment` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `hidden_at` | `string` | Yes | Timestamp if hidden by automated or admin moderation |
| `hidden_reason` | `string` | Yes | Field storing `hidden reason` |
| `id` | `string` | No | Unique primary key identifier |
| `is_verified_booking` | `boolean` | No | Field storing `is verified booking` |
| `owner_reply` | `string` | Yes | Field storing `owner reply` |
| `owner_reply_at` | `string` | Yes | Field storing `owner reply at` |
| `ratee_id` | `string` | No | Entity relation ID references `ratees` |
| `ratee_type` | `string` | No | Field storing `ratee type` |
| `rater_user_id` | `string` | Yes | User account foreign key references public.users(id) |
| `rating` | `number` | No | Numeric score (1 to 5) |
| `tip` | `number` | Yes | Field storing `tip` |

---

#### `endorsements`

**Purpose**: Professional skill endorsements and testimonials given between verified providers.

**Foreign Key Relationships**:
- `from_user_id` -> `users(id)` *(endorsements_from_user_id_fkey)*
- `provider_id` -> `providers(id)` *(endorsements_provider_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `from_user_id` | `string` | No | User account foreign key references public.users(id) |
| `id` | `string` | No | Unique primary key identifier |
| `provider_id` | `string` | No | Provider receiving endorsement |
| `skill` | `string` | No | Field storing `skill` |

---

#### `vouches`

**Purpose**: Hyperlocal community trust vouching network where neighbors vouch for local merchants.

**Foreign Key Relationships**:
- `from_user_id` -> `users(id)` *(vouches_from_user_id_fkey)*
- `provider_id` -> `providers(id)` *(vouches_provider_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `from_user_id` | `string` | No | User account foreign key references public.users(id) |
| `id` | `string` | No | Unique primary key identifier |
| `provider_id` | `string` | No | Entity relation ID references `providers` |

---

#### `reports`

**Purpose**: Incident and abuse reports filed by users against listings, reviews, posts, or profiles.

**Foreign Key Relationships**:
- `reporter_user_id` -> `users(id)` *(reports_reporter_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `details` | `string` | Yes | Field storing `details` |
| `id` | `string` | No | Unique primary key identifier |
| `reason` | `string` | No | Field storing `reason` |
| `reporter_user_id` | `string` | Yes | Filing user account |
| `status` | `string` | No | 'OPEN', 'INVESTIGATING', 'RESOLVED', 'DISMISSED' |
| `target_id` | `string` | No | Entity reported |
| `target_name` | `string` | No | Field storing `target name` |
| `target_type` | `string` | No | 'POST', 'COMMENT', 'BUSINESS', 'USER', 'MESSAGE' |

---

#### `account_appeals`

**Purpose**: Formal appeals submitted by suspended merchants or blocked users for review by platform admins.

**Foreign Key Relationships**:
- `owner_user_id` -> `users(id)` *(account_appeals_owner_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `admin_note` | `string` | Yes | Field storing `admin note` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `entity_id` | `string` | No | Entity relation ID references `entitys` |
| `entity_type` | `string` | No | Field storing `entity type` |
| `id` | `string` | No | Unique primary key identifier |
| `owner_user_id` | `string` | No | User filing appeal |
| `reason` | `string` | No | Justification submitted for suspension reversal |
| `resolved_at` | `string` | Yes | Field storing `resolved at` |
| `status` | `string` | No | 'PENDING', 'ACCEPTED', 'REJECTED' |

---

#### `moderation_settings`

**Purpose**: Platform automated text moderation rules, forbidden keyword regexes, and toxicity filters.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `content_check_enabled` | `boolean` | No | Field storing `content check enabled` |
| `id` | `boolean` | No | Unique primary key identifier |
| `report_hide_threshold` | `number` | No | Field storing `report hide threshold` |
| `updated_at` | `string` | No | Last update timestamptz (auto-updated by trigger) |

---

#### `live_shares`

**Purpose**: Real-time GPS location sharing sessions (e.g. while walking home or tracking a delivery).

**Foreign Key Relationships**:
- `sharer_user_id` -> `users(id)` *(live_shares_sharer_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `accuracy` | `number` | Yes | Field storing `accuracy` |
| `ended_at` | `string` | Yes | Field storing `ended at` |
| `expires_at` | `string` | No | Field storing `expires at` |
| `heading` | `number` | Yes | Field storing `heading` |
| `id` | `string` | No | Unique primary key identifier |
| `lat` | `number` | Yes | Field storing `lat` |
| `lng` | `number` | Yes | Field storing `lng` |
| `sharer_user_id` | `string` | No | User account foreign key references public.users(id) |
| `started_at` | `string` | Yes | Field storing `started at` |
| `status` | `string` | No | 'ACTIVE', 'ENDED', 'EXPIRED' |
| `updated_at` | `string` | Yes | Last update timestamptz (auto-updated by trigger) |

---

#### `live_share_recipients`

**Purpose**: Authorized recipients permitted to view an active live location sharing session.

**Foreign Key Relationships**:
- `recipient_user_id` -> `users(id)` *(live_share_recipients_recipient_user_id_fkey)*
- `share_id` -> `live_shares(id)` *(live_share_recipients_share_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `conversation_id` | `string` | Yes | Entity relation ID references `conversations` |
| `message_id` | `string` | Yes | Entity relation ID references `messages` |
| `recipient_user_id` | `string` | No | Authorized viewer |
| `share_id` | `string` | No | References live_shares(id) |

---

#### `location_share_grants`

**Purpose**: Persistent location sharing permissions granted to family members or trusted circles.

**Foreign Key Relationships**:
- `owner_user_id` -> `users(id)` *(location_share_grants_owner_user_id_fkey)*
- `requester_user_id` -> `users(id)` *(location_share_grants_requester_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `expires_at` | `string` | Yes | Field storing `expires at` |
| `id` | `string` | No | Unique primary key identifier |
| `owner_user_id` | `string` | No | User account foreign key references public.users(id) |
| `requester_user_id` | `string` | No | User account foreign key references public.users(id) |
| `status` | `string` | No | Field storing `status` |
| `updated_at` | `string` | Yes | Last update timestamptz (auto-updated by trigger) |

From `20261214140000` (written 2026-12-14, not yet applied) requests are made only through `request_location_share` (no direct insert), and a block ends access both ways: grants, pending request notices and live-share recipients are removed, and `get_shared_location` / `get_live_share` refuse a blocked viewer. Repeat requests within an hour reach the inbox without a push (`private.notice_cooldowns`; the notice carries `metadata.suppressPush`, which `push_on_notification_insert` honours).

---

#### `sos_alerts`

**Purpose**: Critical safety SOS alert broadcasts with instant GPS coordinates, SMS dispatches, and emergency contact alerts.

**Foreign Key Relationships**:
- `triggered_by_user_id` -> `users(id)` *(sos_alerts_triggered_by_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `admin_notified` | `boolean` | No | Field storing `admin notified` |
| `agreement_id` | `string (FK -> agreements.id)` | Yes | Entity relation ID references `agreements` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `emergency_contact` | `string` | Yes | Phone number dispatched via SMS |
| `emergency_contact_name` | `string` | Yes | Field storing `emergency contact name` |
| `id` | `string (UUID PK)` | No | UUID primary key |
| `lat` | `number` | Yes | Latitude at moment of distress |
| `lng` | `number` | Yes | Longitude at moment of distress |
| `provider_user_id` | `string (FK -> users.id)` | Yes | User account foreign key references public.users(id) |
| `resolved` | `boolean` | No | Whether emergency alert has been addressed |
| `sms_sent` | `boolean` | No | Field storing `sms sent` |
| `triggered_by_user_id` | `string (FK -> users.id)` | No | User who triggered the panic button |

---

#### `entity_password_attempts`

**Purpose**: Brute-force security mitigation tracking failed password attempts on business and provider console accounts with exponential lockout.

**Foreign Key Relationships**:
- `owner_user_id` -> `users(id)` *(entity_password_attempts_owner_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `attempted_by` | `string` | No | Field storing `attempted by` |
| `fail_count` | `number` | No | Count of failed attempts |
| `kind` | `string` | No | Field storing `kind` |
| `last_attempt_at` | `string` | No | Field storing `last attempt at` |
| `locked_until` | `string` | Yes | Exponential backoff lock timestamp |
| `lockout_count` | `number` | No | Field storing `lockout count` |
| `owner_user_id` | `string` | No | User account foreign key references public.users(id) |

---

#### `entity_recovery_attempts`

**Purpose**: Security question verification tracker protecting account recovery workflows.

**Foreign Key Relationships**:
- `owner_user_id` -> `users(id)` *(entity_recovery_attempts_owner_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `fail_count` | `number` | No | Failed recovery answer attempts |
| `kind` | `string` | No | Field storing `kind` |
| `last_attempt_at` | `string` | No | Field storing `last attempt at` |
| `locked_until` | `string` | Yes | Field storing `locked until` |
| `owner_user_id` | `string` | No | User account foreign key references public.users(id) |

---

#### `switch_pin_attempts`

**Purpose**: Rate limiting for PIN checks when quickly toggling between customer, merchant, and rider modes.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(switch_pin_attempts_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `fail_count` | `number` | No | Failed PIN verification attempts |
| `last_attempt_at` | `string` | No | Field storing `last attempt at` |
| `locked_until` | `string` | Yes | Field storing `locked until` |
| `user_id` | `string` | No | User account |

---

#### `account_suspensions`

**Purpose**: (`20261210020000_account_suspension.sql`, live on staging + production 2026-12-10, APPLY_LOG row 91) Accounts an admin has suspended, one row per account. Written only by `admin_suspend_user` / `admin_unsuspend_user`; the suspended person can read their own row (the app shows the reason on `/auth/suspended`), admins read all rows. Suspension also sets `auth.users.banned_until` (now + 100 years), so Supabase Auth refuses Google, phone-bridge and password sign-in and every token refresh, and deletes the account's `auth.sessions`.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(account_suspensions_user_id_fkey, on delete cascade)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `user_id` | `text` | No | Primary key; the suspended account |
| `reason` | `text` | No | 5–500 characters, shown to the person |
| `suspended_by` | `text` | No | Admin user id |
| `suspended_at` | `timestamptz` | No | Default now() |

### 12. Analytics, Diagnostics, Support & Platform Governance

Product telemetry, event tracking, frontend error monitoring, customer support tickets, gamified leaderboard points, and admin audit logs.

#### `events`

**Purpose**: Append-only product analytics event stream tracking UI clicks, funnel conversions, searches, and impressions.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `actor_role` | `string` | Yes | Active persona role during event |
| `app_version` | `string` | Yes | Field storing `app version` |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `name` | `string` | No | Field storing `name` |
| `platform` | `string` | Yes | 'android', 'ios', 'web' |
| `props` | `Json` | No | Field storing `props` |
| `seller_id` | `string` | Yes | Entity relation ID references `sellers` |
| `seller_type` | `string` | Yes | 'business' or 'provider' |
| `session_id` | `string` | Yes | Entity relation ID references `sessions` |
| `source` | `string` | No | Event origin: 'client', 'server', 'edge' |
| `user_id` | `string` | Yes | Actor user ID |

---

#### `client_errors`

**Purpose**: Client-side crash reporting logging unhandled exceptions, stack traces, and device OS versions.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `app_version` | `string` | Yes | Field storing `app version` |
| `context` | `Json` | Yes | Field storing `context` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `kind` | `string` | No | Field storing `kind` |
| `message` | `string` | Yes | Field storing `message` |
| `stack` | `string` | Yes | Field storing `stack` |
| `url` | `string` | Yes | Field storing `url` |
| `user_agent` | `string` | Yes | Field storing `user agent` |
| `user_id` | `string` | Yes | User encountering error |

---

#### `bug_reports`

**Purpose**: User-submitted bug tickets with screenshots and reproduction steps.

**Access**: admins read and update; a signed-in user can insert only as themselves or anonymously (`20261214170000`, not yet applied).

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(bug_reports_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `description` | `string` | No | Detailed issue description |
| `id` | `string` | No | Unique primary key identifier |
| `reporter_role` | `string` | Yes | Field storing `reporter role` |
| `status` | `string` | No | Field storing `status` |
| `user_id` | `string` | Yes | Reporting user |

---

#### `support_tickets`

**Purpose**: Customer and merchant helpdesk support cases.

**Access**: admins read and update (the admin panel's **Support** tab; status changes are written to `admin_actions` from `20261214170000`); a signed-in user can insert only as themselves or anonymously (`20261214170000`, not yet applied). The `send-support-email` copy to the team inbox is best-effort.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(support_tickets_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `category` | `string` | No | Field storing `category` |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `email` | `string` | No | Field storing `email` |
| `id` | `string` | No | Unique primary key identifier |
| `message` | `string` | No | Field storing `message` |
| `status` | `string` | No | 'OPEN', 'PENDING', 'RESOLVED', 'CLOSED' |
| `subject` | `string` | No | Case topic |
| `user_id` | `string` | Yes | Ticket creator |

---

#### `admin_actions`

**Purpose**: Immutable security audit trail recording all administrative overrides, bans, refunds, and verifications.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `action` | `string` | No | Action name (e.g. SUSPEND_BUSINESS, APPROVE_KYC) |
| `admin_user_id` | `string` | No | Administrator executing the action |
| `created_at` | `string` | No | Record creation timestamptz (default now()) |
| `details` | `Json` | No | JSONB payload capturing before/after states |
| `id` | `string` | No | Unique primary key identifier |
| `target_id` | `string` | No | Target record ID |
| `target_type` | `string` | No | Entity affected |

---

#### `admin_login_resolve_attempts`

**Purpose**: Audit log tracking staff authentication attempts against the administrative portal.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `fail_count` | `number` | No | Field storing `fail count` |
| `last_attempt_at` | `string` | No | Field storing `last attempt at` |
| `locked_until` | `string` | Yes | Field storing `locked until` |
| `login_id` | `string` | No | Entity relation ID references `logins` |

---

#### `leaderboard_points`

**Purpose**: Gamification engine points awarded to community members for reviews, local answers, and verified bookings.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `points` | `number` | No | Accumulated score points |
| `updated_at` | `string` | No | Last update timestamptz (auto-updated by trigger) |
| `user_id` | `string` | No | Member account |

---

#### `saved_searches`

**Purpose**: Saved custom search queries triggering alert notifications when new local items or requests match criteria.

**Foreign Key Relationships**:
- `user_id` -> `users(id)` *(saved_searches_user_id_fkey)*

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `created_at` | `string` | Yes | Record creation timestamptz (default now()) |
| `id` | `string` | No | Unique primary key identifier |
| `lat` | `number` | Yes | Field storing `lat` |
| `lng` | `number` | Yes | Field storing `lng` |
| `query` | `string` | No | Search keywords and filters |
| `radius_km` | `number` | No | Field storing `radius km` |
| `user_id` | `string` | No | Search creator |

---

### 13. PostGIS Geospatial System Tables

PostgreSQL spatial metadata tables installed by the PostGIS extension supporting spherical distance and polygon indexing.

#### `spatial_ref_sys`

**Purpose**: Standard EPSG spatial reference coordinate systems (e.g. EPSG:4326 WGS 84).

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `auth_name` | `string` | Yes | Authority name (e.g. EPSG) |
| `auth_srid` | `number` | Yes | Field storing `auth srid` |
| `proj4text` | `string` | Yes | Field storing `proj4text` |
| `srid` | `number` | No | Spatial Reference System Identifier |
| `srtext` | `string` | Yes | Field storing `srtext` |

---

#### `geometry_columns`

**Purpose**: PostGIS system view cataloging geometry column definitions across all tables.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `coord_dimension` | `number` | Yes | Field storing `coord dimension` |
| `f_geometry_column` | `unknown` | No | Field storing `f geometry column` |
| `f_table_catalog` | `string` | Yes | Field storing `f table catalog` |
| `f_table_name` | `unknown` | No | Table containing geometry |
| `f_table_schema` | `unknown` | No | Field storing `f table schema` |
| `srid` | `number` | Yes | Field storing `srid` |
| `type` | `string` | Yes | Field storing `type` |

---

#### `geography_columns`

**Purpose**: PostGIS system view cataloging geography column definitions across all tables.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `coord_dimension` | `number` | Yes | Field storing `coord dimension` |
| `f_geography_column` | `unknown` | No | Field storing `f geography column` |
| `f_table_catalog` | `unknown` | No | Field storing `f table catalog` |
| `f_table_name` | `unknown` | No | Table containing geography |
| `f_table_schema` | `unknown` | No | Field storing `f table schema` |
| `srid` | `number` | Yes | Field storing `srid` |
| `type` | `string` | Yes | Field storing `type` |

---

### PG & Hostel Residency Tables (`20261206010000_pg_stay_and_residents.sql`)

#### `pg_residents`

**Purpose**: Offline-first and STRYT-linked PG/hostel bed assignments for businesses with `'residents'` enabled. Direct DML is locked; writes flow through `SECURITY DEFINER` RPCs.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary key |
| `business_id` | `text` | No | FK -> `public.businesses(id)` (cascade delete) |
| `catalog_item_id` | `text` | Yes | Optional FK -> `public.catalog_items(id)` room tier (`on delete set null`) |
| `user_id` | `text` | Yes | Linked resident FK -> `public.users(id)` (`on delete set null`) |
| `resident_name` | `text` | No | Resident display name |
| `resident_phone` | `text` | No | Contact phone (private to owner/`residents` staff & matched invitee) |
| `room_label` | `text` | No | Room identifier (e.g. `204`) |
| `bed_label` | `text` | Yes | Optional bed identifier |
| `monthly_rent` | `integer` | No | Monthly rent (`>= 0`) |
| `deposit_amount` | `integer` | No | Security deposit (`>= 0`, default `0`) |
| `due_day` | `smallint` | No | Monthly billing day (`1..28`, default `5`) |
| `move_in_date` | `date` | No | Move-in date (default `current_date`) |
| `move_out_date` | `date` | Yes | Recorded move-out date |
| `invite_code` | `text` | Yes | Unique 6-char uppercase stay invite code |
| `link_status` | `text` | No | `UNLINKED \| INVITED \| LINKED \| DECLINED` |
| `status` | `text` | No | `ACTIVE \| NOTICE \| MOVED_OUT` |
| `notes` | `text` | Yes | Internal PG notes |
| `created_at` / `updated_at` | `timestamptz` | No | Audit timestamps |

---

#### `pg_rent_dues`

**Purpose**: Monthly PG rent and additional charge ledger per resident, enforcing unique `(resident_id, billing_month, title)` for idempotent billing runs.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary key |
| `resident_id` | `uuid` | No | FK -> `public.pg_residents(id)` (cascade delete) |
| `business_id` | `text` | No | FK -> `public.businesses(id)` (cascade delete) |
| `billing_month` | `text` | No | Format `YYYY-MM` |
| `title` | `text` | No | Charge title (default `Monthly Rent`) |
| `amount` | `integer` | No | Due amount (`> 0`) |
| `due_date` | `date` | No | Monthly due date |
| `status` | `text` | No | `UNPAID \| PENDING_CONFIRM \| PAID \| WAIVED` |
| `payment_method` | `text` | Yes | `UPI \| CASH` |
| `reference` | `text` | Yes | UPI UTR or payment reference |
| `claimed_by_user_id` / `claimed_at` | `text` / `timestamptz` | Yes | Resident payment claim attribution |
| `confirmed_by_user_id` / `confirmed_at` | `text` / `timestamptz` | Yes | Owner/warden decision attribution |
| `rejection_reason` | `text` | Yes | Optional reason when rejecting a payment claim |
| `created_at` | `timestamptz` | No | Row creation timestamp |

---

#### `pg_tickets`

**Purpose**: Structured resident maintenance & facility issue tracking without polluting public Q&A or general business leads.

| Column | Data Type | Nullable | Details / Business Description |
| :--- | :--- | :---: | :--- |
| `id` | `uuid` | No | Primary key |
| `business_id` | `text` | No | FK -> `public.businesses(id)` (cascade delete) |
| `resident_id` | `uuid` | No | FK -> `public.pg_residents(id)` (cascade delete) |
| `created_by_user_id` | `text` | No | Reporter FK -> `public.users(id)` |
| `category` | `text` | No | `MAINTENANCE \| CLEANING \| WIFI \| FOOD \| OTHER` |
| `title` | `text` | No | Short summary of the issue |
| `description` | `text` | Yes | Optional details |
| `status` | `text` | No | `OPEN \| IN_PROGRESS \| RESOLVED` |
| `resolution_note` | `text` | Yes | Staff resolution note visible to resident |
| `created_at` / `updated_at` | `timestamptz` | No | Audit timestamps |

---

## 4. Database Views Reference

STRYT exposes targeted database views to optimize query performance and present normalized cross-table perspectives:

### 1. `public.customer_unified_activity`
- **Type**: Security Invoker View (`security_invoker = true`)
- **Purpose**: Unifies customer transactions into dual swimlanes (`ORDER` vs `APPOINTMENT`) depending on fulfillment type and line item presence.
- **Source Table**: `public.appointments`
- **Columns**:
  - `id` (text): Appointment/Order ID
  - `customer_user_id` (text): Customer identifier
  - `target_type` (text): Target category (`BUSINESS` or `PROVIDER`)
  - `target_id` (text): Store or provider identifier
  - `status` (text): Order or appointment status
  - `payment_status` (text): Settlement status
  - `scheduled_for` (timestamptz): Scheduled fulfillment timestamp
  - `items` (jsonb): Array of ordered items
  - `total_amount` (numeric): Total order amount
  - `created_at` (timestamptz): Creation timestamp
  - `activity_kind` (text): Derived tag -- `'ORDER'` if `fulfillment_type = 'DELIVERY'` or items present, else `'APPOINTMENT'`.

### 2. `analytics.user_traits`
- **Schema**: `analytics`
- **Purpose**: Aggregates customer behavioral metrics including lifetime orders, total spend, booking frequencies, and last active timestamp.

### 3. `analytics.seller_traits`
- **Schema**: `analytics`
- **Purpose**: Aggregates merchant performance metrics including completion rate, cancellation rate, average order value, response latency, and customer rating averages.

## 5. Custom Types & Enumerations

| Enum Name | Allowed Values | Usage Scope |
| :--- | :--- | :--- |
| `business_operating_model` | `RETAIL_COMMERCE`, `FOOD_DINING_TAKEAWAY`, `SERVICE_APPOINTMENT`, `HEALTHCARE_CONSULT`, `FIELD_SERVICE_DISPATCH`, `BATCH_OR_SESSION`, `PROFESSIONAL_QUOTE`, `RETAIL_SHOWROOM` | `businesses.operating_model` |
| `agreement_status` | `PENDING`, `ACTIVE`, `COMPLETED`, `CANCELLED`, `DISPUTED`, `DEPOSIT_PAID`, `IN_PROGRESS`, `REVIEW` | `agreements.status` |
| `entity_status` | `DRAFT`, `PENDING`, `ACTIVE`, `REJECTED`, `SUSPENDED`, `DELETED` | `businesses.status`, `providers.status` |
| `request_status` | `OPEN`, `IN_PROGRESS`, `AGREED`, `COMPLETED`, `CANCELLED`, `EXPIRED` | `requests.status` |
| `proposal_status` | `SUBMITTED`, `ACCEPTED`, `REJECTED`, `WITHDRAWN` | `proposals.status` |
| `stock_status` | `IN_STOCK`, `OUT_OF_STOCK`, `LIMITED` | `catalog_items.stock_status` |
| `category_kind` | `BUSINESS`, `SERVICE`, `BOTH` | `categories.kind` |

## 6. Key Stored Procedures & Security Definer RPCs

STRYT implements strict transactional integrity via PostgreSQL `SECURITY DEFINER` procedures. Direct client writes to critical status columns are prohibited; all mutations occur via verified RPC gateways:

| RPC Procedure | Security Mode | Description & Invariants Enforced |
| :--- | :---: | :--- |
| `confirm_handoff(p_delivery_id, p_code)` | SECURITY DEFINER | Doorstep delivery handoff verification. Validates 6-digit PIN against `appointment_deliveries.handoff_code`. Enforces 5-attempt rate limiting via `handoff_attempts`. Transitions status to `ARRIVED` / `DELIVERED`. |
| `my_delivery_progress(p_appointment_id)` | SECURITY DEFINER | Returns sanitized live delivery progress for customers including live rider GPS coordinates, address, and ETA without exposing confidential rider tables. |
| `get_tracking(p_token)` | SECURITY DEFINER | Tokenized public endpoint allowing recipient order tracking via tracking URL token without requiring customer login. |
| `bulk_deal_pledge_join(p_deal_id, p_quantity, ...)` | SECURITY DEFINER | Atomic join to group buying deal. Verifies deal is `ACTIVE`, checks quota headroom, prevents pledge modifications once deposit is paid, and increments `pledged_quantity`. |
| `catalog_item_adjust_quantity(p_item_id, p_delta)` | SECURITY DEFINER | Under row lock (`FOR UPDATE`), safely applies inventory delta adjustments, recalculates `stock_status`, and guards against race conditions between multiple cashiers. |
| `_verify_entity_password(p_kind, p_entity_id, p_password)` | SECURITY DEFINER (internal) | Verifies SHA-256 salted password hashes for business and provider console accounts. Implements exponential backoff lockouts (capped at 24h) in `entity_password_attempts`. From `20261214130000` (not yet applied) only server code can call it, as with the unused `broadcast_new_listing`, `broadcast_offer_to_nearby` and `notify_agreement_confirm`. |
| `try_lease_phone_login(p_user_id, p_seconds)` | SECURITY DEFINER | Acquires an exclusive 15-second distributed lease in `phone_login_lease` during OTP verification to prevent concurrent sign-in race conditions. |
| `bridge_rate_check(p_bucket, p_key_hash, p_limit, p_window)` | SECURITY DEFINER | Evaluates rate limit counters in `auth_bridge_attempts` for IP, phone and support-email buckets without rolling back on rejection. |
| `my_day_no_at(p_target_id)` | SECURITY DEFINER | Signed-in customer's number at a business/provider for today, assigning it if needed (`UNAUTHENTICATED`, `TARGET_NOT_FOUND`). Used for the UPI note on pay-first screens before the order row exists; the order then gets the same number. Granted to `authenticated` only. |
| `assign_daily_customer_number(p_target_id, p_business_date, p_customer_user_id)` / `new_order_code()` | SECURITY DEFINER (internal) | Number allocator and `ST-XXXXXX` generator behind triggers `zz_assign_day_number` (BEFORE INSERT on `appointments` and `queue_tokens`; named `zz_` so they run after the existing insert validators). Revoked from every app role. `trg_guard_day_number_columns` (BEFORE UPDATE) raises `ORDER_NUMBER_IMMUTABLE` if a client changes `business_date`, `day_no`, `day_seq` or `order_code`. |
| `my_engagement_summary()` | SECURITY DEFINER, STABLE | (`20261209020000`, live on staging + production 2026-12-09, APPLY_LOG row 89) Caller-only flags `has_stay` (any LINKED `pg_residents` row), `has_stay_invite` (reuses `pg_my_pending_invites()`), `has_queues`, `has_agreements` (as requester or responder; all four probes use existing indexes). Drives opt-in menu rows and lets Home/Profile skip the PG RPCs for non-residents. Granted to `authenticated` only; the client shows every row if it fails. |
| `admin_suspend_user(p_user_id, p_reason)` / `admin_unsuspend_user(p_user_id)` | SECURITY DEFINER | (`20261210020000`, APPLY_LOG row 91) Admin-only (`is_admin()`); refuses self (`CANNOT_SUSPEND_SELF`), admins (`CANNOT_SUSPEND_ADMIN`), unknown accounts and reasons under 5 characters. Suspend writes `account_suspensions`, sets `auth.users.banned_until`, deletes `auth.sessions` (refresh tokens cascade), closes the person's open `USER` reports as `ACTION_TAKEN` and logs `SUSPEND` in `admin_actions`; lift reverses the record and the ban (`UNSUSPEND`, `NOT_SUSPENDED` if there was none). Anon has no execute. |
| `stryt_business_date(p_at)` | IMMUTABLE SQL | `(p_at at time zone 'Asia/Kolkata')::date`, the single definition of "which day" for numbering. |
| `take_queue_token(p_business_id)` | SECURITY DEFINER | Atomically issues the next daily sequential queue token for walk-in visits under concurrency locks. |
| `advance_queue(p_business_id, p_action)` | SECURITY DEFINER | Merchant counter queue control advancing tokens from `WAITING` -> `CALLED` -> `SERVING` -> `COMPLETED`. |
| `pg_upsert_resident(...)` | SECURITY DEFINER | Owner/warden (`'residents'` scope) creates/updates a `pg_residents` bed assignment (with `residents` feature write check and optional `@alias` invite) and generates a 6-char `invite_code`. |
| `pg_my_stays()` / `pg_my_pending_invites()` / `pg_accept_stay_invite(...)` | SECURITY DEFINER | Returns caller's linked residencies or phone-matched unlinked PG stay offers without leaking `users.phone`, and accepts/declines invite linking with explicit resident consent. |
| `pg_generate_monthly_rent(p_business_id, p_billing_month, p_title)` | SECURITY DEFINER | Idempotently generates `UNPAID` monthly rent dues in `pg_rent_dues` (`ON CONFLICT DO NOTHING` on `(resident_id, billing_month, title)`) and issues `CUSTOMER`-scoped `PG_RENT_DUE` notifications. |
| `pg_claim_rent_payment(...)` / `pg_decide_rent_payment(...)` | SECURITY DEFINER | Resident submits UPI UTR or Cash claim (`PENDING_CONFIRM`, notifying `'residents'` business staff); owner/warden confirms (`PAID`), rejects (`UNPAID` + reason), marks offline Cash paid, or waives dues. |
| `pg_create_ticket(...)` / `pg_update_ticket_status(...)` | SECURITY DEFINER | Resident submits maintenance tickets in `pg_tickets` (`OPEN` -> `IN_PROGRESS` -> `RESOLVED`), notifying scoped PG staff on creation and the linked resident on resolution updates. |

## 7. Row Level Security (RLS) & Access Control Patterns

Every public table in STRYT enforces Row Level Security (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`):

- **Customer Self-Access**: Users can read and write only their own records (`auth.uid() = user_id`).
- **Merchant & Team Scopes**: Store team members access business data using `has_business_scope(business_id, auth.uid(), scope)` which validates active staff credentials and role permissions.
- **Dormant Feature Lockdown**: Legacy and dormant feature tables (`subscriptions`, `subscription_logs`, `pro_payments`) have all client write permissions revoked (`REVOKE ALL ... FROM authenticated, anon`) to prevent unauthorized state manipulation.
- **Client write guards** (`20261214160000`, live on staging + prod): orders are created only through `appointment_create` / walk-in RPCs (`appt_insert` is dropped) and clients cannot change an order's money, parties or target; queue joins are forced to `WAITING` / `UNPAID` with the server's time; `private.guard_rating_write()` blocks self-reviews, moving a review and replies by anyone but the listing's side, requires a completed agreement to review a person, computes `is_verified_booking`, and a unique index allows one plain review per listing; `private.keep_server_owned_columns()` keeps rating averages, counters, promotion and pro fields on `businesses`, `providers`, `users` and `requests`; direct writes to `boosts`, `user_stamps` (use `increment_stamp`), `societies`, `society_members` and `gate_passes` are closed; no one can vouch for or endorse their own provider profile.
- **Abuse and upload limits** (`20261214170000`, live on staging + prod): the `uploads` bucket accepts images only and `verification-docs` images or PDF, both up to 10 MB; support emails are limited to 5 an hour per user; a person can post 5 requests an hour and 15 a day (each notifies up to 600 people nearby; counted in `private.request_post_log`); saved-search alerts fire once when a listing goes live, never for blocked people, and treat `%`/`_` literally; tickets and bug reports can only be filed as yourself.
- **Verified identifiers** (`20261214180000`, live on staging + prod): adding staff or an emergency contact by phone or email matches only verified sign-in identifiers (`auth.users`), never the profile's typed `phone`/`email`; usernames are unique.
- **Queue idle close** (`20261214190000`, live on staging + prod): `close_stale_queue_tokens()` switches an idle queue off only when a waiting customer's place is older than 90 minutes, so joining a quiet queue no longer closes it.
- **Release `ISSUE-001`–`011` gap closure** (`20261214200000`, live on staging + prod): `private.notify_listing_submitted()` records one persistent `SYSTEM` registration confirmation per signed-in listing insert; `search_businesses_nearby` and `search_providers_nearby` collapse whitespace, escape LIKE wildcards, match punctuation-stripped names and rank exact/prefix hits ahead of distant catalog matches; `appointment_create` and `appointment_create_walk_in_payment` enforce commerce and delivery capabilities server-side (`private.business_supports_commerce`).
- **Service walk-in payment claims & idempotency (`ISSUE-042`, [`20261215100000`](../../../supabase/migrations/20261215100000_service_walkin_payment_and_claim_idempotency.sql), live on staging + prod 2026-12-15):** Adds `appointments.client_claim_id` (unique partial index `(customer_user_id, client_claim_id)`) for retry/reconnect idempotency, separates `p_operation` (`'RETAIL_PICKUP' | 'SERVICE_PAYMENT'`) in `appointment_create_walk_in_payment` (preserving `PICKUP_NOT_OFFERED` on non-commerce / `stay` listings while allowing active service venues with `payments` + owned catalog items to accept verified pending walk-in claims), server-prices `p_items`, routes walk-in claims to `'manage/payments'` (`ST_Payment` alert) instead of `ACCEPT`/`DECLINE` booking notices, and covers `walkin_service` in plan guards (SQL test: `supabase/tests/issue_042_service_payment_claims.test.sql`).
- **Search radius grouping & exact distance sort (`ISSUE-040` / `041`, [`20261215110000`](../../../supabase/migrations/20261215110000_search_radius_distance_order.sql) + [`20261215120000`](../../../supabase/migrations/20261215120000_search_radius_boundary_precision.sql), live on staging + prod 2026-12-15):** Orders `search_businesses_nearby` and `search_providers_nearby` by unrounded `ST_Distance(..., false)` nearest-first within the viewer radius (with 1 cm / `0.01 m` boundary tolerance alignment) before farther reach matches and handles unknown coordinates cleanly without claiming `0 km` (SQL test: `supabase/tests/issue_040_search_distance_order.test.sql`).
- **Listing privacy masking & admin note isolation (`ISSUE-023` / `037` / `030`, [`20261215130000`](../../../supabase/migrations/20261215130000_privacy_verification_notes_and_retention_cleanup.sql) + [`20261215140000`](../../../supabase/migrations/20261215140000_fix_location_freeze_caller_check.sql), live on staging + prod 2026-12-15):** Isolates `verification_reason` / `verification_reviewed_by` (and `rejection_reason`) into RLS-protected `public.listing_verification_notes` (owner + admin only) and private contacts (`email`, `phone`, `whatsapp`, exact `address_line1`, `lat`, `lng`) into RLS-protected `public.listing_private_contacts` via trigger `private.sync_listing_privacy()` (`zz_sync_listing_privacy`), masking hidden contact fields and coarsening hidden locations to ~1.1 km (`round(..., 2)`) on public rows without breaking `select *` on older released Play APKs. Also extends `public.purge_old_rows()` to delete `support_tickets` and `bug_reports` 180 days after account deletion (`customer_deleted_at`), fixes `enforce_business_location_freeze()` caller checks inside `SECURITY DEFINER`, and removes seeded `rv_b_m%` ratings (SQL test: `supabase/tests/issue_023_024_030_037_privacy_cleanup.test.sql`).
- **Audit Retention Isolation**: Compliance table `private.deleted_account_registrations` resides outside the `public` schema and is completely inaccessible to PostgREST clients.
- **PostGIS reference table**: `public.spatial_ref_sys` cannot have row security (owned by `supabase_admin`); from `20261214130000` (live) a trigger refuses writes by `anon` and `authenticated` (`GAPS_LOG` #31).

## 8. Indexing & Query Optimization Strategies

- **Spatial Indexing**: PostGIS geography columns are indexed with **GIST** indexes for sub-millisecond `ST_DWithin` radius searches.
- **Temporal & Status Compound Indexes**: Frequently filtered queries utilize composite indexes, e.g., `appointments(customer_user_id, status, scheduled_for DESC)` and `order_events(appointment_id, created_at)`.
- **Partial Indexes**: Highly selective indexes filter active items only, such as `messages(entity_id) WHERE entity_id IS NOT NULL` and `conversations(team_entity_id) WHERE team_entity_id IS NOT NULL`.

* **Relaunch security, privacy, login-wall & session hardening (`20261216100000`–`20261216110000`, drafted & linted, pending staging approval):**
  - `20261216100000_push_trigger_detailed_payload.sql` (`ISSUE-044`): forwards full event title/body/targetName metadata in `push_on_notification_insert()`.
  - **Split for the installed Android app (1.0.118), 2026-12-16:** 32 of the `20261216*` migrations ship with the release. `SEC-02`, `SEC-18` and `SEC-24` ship as compatibility halves (`*_sec_02a_*`, `*_sec_18a_*`, `*_sec_24a_*`): `requests.requester_user_id`, `businesses/providers.upi_id` and the `poll_votes` read policy stay as they are until the Android update is out. The tightening halves, plus `SEC-23`, `SEC-35` and the anonymous-read revoke, were parked in `supabase/pending-android-update/`. **2026-12-17:** they moved into `supabase/migrations/` as `20261217100100`–`20261217100600` (same content, new timestamps; rollbacks and tests renamed to match) and are applied to staging and to the Azure production backend (`api.stryt.in`), whose clients all run the new app. They are not applied to the hosted project `gnswxlfmcwyhmzlfipql`, which only the old Android app still reaches.
  - `20261216100100`–`20261216104100` (`SEC-01`–`SEC-41` in [`SECURITY_AUDIT_2026-12-16.md`](../security/SECURITY_AUDIT_2026-12-16.md)): rounds public UGC coordinates (`SEC-01`), isolates anonymous request ownership into `private.request_owners` + `my_request_ids()` / `is_request_owner()` (`SEC-02`), replaces raw profile distance with `distance_band` (`SEC-03`), freezes provider GPS movement on direct updates (`SEC-04` + `provider_update_service_location`), freezes chat participants & sender attribution (`SEC-05`, `SEC-09`), locks catalog/QnA/bulk deals/staff scopes/secret columns (`SEC-06`–`SEC-11`), locks deletion grace period (`SEC-12`), isolates KYC documents into `listing_verification_docs` & pending relocations into `listing_pending_relocations` (`SEC-13`, `SEC-17`), enforces `phone_confirmed_at` (`SEC-14`), requires CSPRNG stamp proof codes via `issue_loyalty_stamp_code` + `increment_stamp` (`SEC-16`), masks public UPI IDs (`has_upi` + `get_payment_upi_destination` + `set_listing_upi`, `SEC-18`), resets verification on identity changes & blocks suspended-provider re-creation (`SEC-19`, `SEC-20`), replaces direct `resolve_admin_email` with Edge Function `admin-login` (`SEC-21`), server-prices provider bookings (`SEC-22`), moves story audiences into `story_audiences` + `get_story_audience` (`SEC-23`), restricts `poll_votes` & adds `poll_vote_totals` (`SEC-24`), allowlists web-push endpoints (`SEC-26`), revokes `claim_first_admin` (`SEC-31`), adds global login-id lockout, non-secret admin projection, metric view deduplication, 10-char CSPRNG PG invite codes + rate limits, storage URL host enforcement, and DDL revokes (`SEC-32`–`SEC-41`).
    - Trigger notes: `guard_listing_status()` is unchanged and stays `SECURITY INVOKER`; suspension rules live in `private.guard_suspended_owner_listing()` and `private.guard_suspended_listing_delete()`. `pg_accept_stay_invite` returns an empty row for a wrong join code (raising would roll back the failed-guess counter).
  - `20261217100600_revoke_anon_user_content_reads.sql` (written as `20261216105000`; `L12` / `DEC-4`): revokes `anon` `SELECT` grants/policies across user-content tables and executes across discovery/social/profile functions while preserving `public.get_tracking(text)` for `/track/:token`, `INSERT`-only `public.events`, and PostGIS metadata.
  - `20261216110000_t_session_auth_user_exists_guard.sql` (`T-SESSION`): adds `public.auth_account_exists()` to `ins_users` so deleted auth sessions cannot re-insert ghost `public.users` rows.

*Recent schema updates through Dec 2026 (`109` live RLS tables via `2026-12-15_post_20261215_privacy.sql`): `enabled_features` on `businesses` & `providers`, `follow_requests`, `listing_category_change_requests`, `listing_private_contacts`, `listing_verification_notes`, `delivery_location_history`, `story_mutes`, `package_switch_audit`, lead identity protection (`20261205000100`), rating reply notification access (`20261205000200`), verticalized PG/Hostel management (`20261206010000_pg_stay_and_residents.sql`), clickwrap / `LEGAL_VERSION = '2026-12-06.1'` (`20261206020000`), `20261207010000`, `20261210010000`, `20261210020000`, `20261213010000`–`20261215140000`.*  
*Document generated from live database types (`src/types/database.types.ts`) and migrations (`supabase/migrations/`).*  
*Platform: STRYT Hyperlocal Architecture | Supabase Engine: PostgreSQL 15+*

## Trusted upload hosts

The approved upload-host alignment reached staging on 18 December 2026 after the Azure apply on 17 December. Both the standard delivery proof test and checks for accepted and rejected upload hosts passed on staging.

`private.is_trusted_stryt_upload_url()` and `public.delivery_record_proof()` accept public `uploads` URLs from the production and staging `*.supabase.co` hosts and from `api.stryt.in` (migration `20261216120000_allow_api_stryt_in_upload_host.sql`; see [`APPLY_LOG.md`](../../../supabase/APPLY_LOG.md) for whether it has been applied).


## Optional STRYT AI assistant

Two migrations, applied to staging (`laswruzdyqehziyupmdm`) and, on 18 December 2026, to the Azure production backend with the AI switch off (see [`APPLY_LOG.md`](../../../supabase/APPLY_LOG.md)). Not applied to the hosted project `gnswxlfmcwyhmzlfipql`. Rollbacks are in `supabase/rollbacks/`, fixture tests in `supabase/tests/ai_limits.test.sql` and `supabase/tests/ai_workspace.test.sql`.

**`20261218150000_ai_limits`**

- `private.ai_settings` (single row, RLS, no client grants): `enabled` (default `false`), `monthly_paise` (default and cap 250000 = ₹2,500), `daily_requests` (default 5, cap 50). Added by the next migration: `features text[]` (`customer`, `business`, `provider`, `newBusiness`, `newProvider`, `photos`, `catalog`).
- `private.ai_usage` (RLS, no client grants): one row per Gemini request with `account`, `used_at`, `reserved_paise`, token counts; later `mode` and `outcome` (`pending`/`ok`/`failed`). No prompt, reply or image is stored. Rows older than 90 days are purged.
- `public.ai_reserve(uuid)` (service_role only): locks the settings row, refuses when disabled, over the per-user daily count (IST day), inside a 4-second cooldown, or when the month's reservations plus 200 paise would pass the budget; otherwise inserts a 200-paise reservation and returns its ticket.
- `public.ai_meter(uuid,int,int)` (service_role only): replaces the reservation with the metered cost (planning rate ₹25 / ₹150 per million input / output tokens). Failed or unmetered calls keep the full reservation.

**`20261218160000_ai_workspace`**

- `private.ai_history` (`owner_id`, `scope`, `turns jsonb`, `changed_at`; RLS, no client grants): an opted-in saved chat, at most 10 turns and 150 KB per scope. Scopes are `customer`, `newBusiness`, `newProvider`, `business:<id>`, `provider:<id>`. Read back only within 30 days; purged after 30 days or when the account is deleted; cascades with `users`.
- `public.ai_history_sync(scope, turns)` (authenticated, security definer): `turns` null reads, `[]` deletes, an array saves. Saving requires an active account, ownership of the business/provider in the scope, and AI enabled for that feature.
- `public.ai_start(account, mode, photos, target)` / `public.ai_finish(ticket, ok)` (service_role only): check the account is active, the feature (and `photos`) is enabled, and for seller modes that the caller owns the listing, then call `ai_reserve` and record the outcome.
- `public.ai_admin(config)` (authenticated, `is_admin()` required): returns month-to-date (IST) requests, accounts, failures, onboarding replies, estimated cost, tokens and AI reports from `bug_reports`; with `config` it updates `enabled`, `daily_requests`, `monthly_paise` and `features`.
- `public.ai_catalog_actions` (RLS; owner may select and delete own rows only): a 5-minute preview ticket holding the exact catalogue changes.
- `public.ai_catalog_preview(kind, target, items)` (authenticated, security definer): for an ACTIVE business or provider owned by the caller, validates 1–20 unique items with whole-rupee prices (1–10,00,000), refuses items with a sale price, records each change with its current price, replaces any earlier preview for that listing and returns the ticket.
- `public.ai_catalog_confirm(ticket)` (authenticated, **security invoker**): deletes the unexpired ticket, re-checks ownership with `ai_catalog_allowed`, takes an advisory lock per listing and applies the changes through ordinary RLS-protected `catalog_items` writes. New items are inserted `OUT_OF_STOCK`. A price that changed since the preview, a renamed item or a new duplicate raises `STALE` and rolls back the whole batch.
- `public.ai_catalog_allowed(kind, target)` (authenticated): shared ownership and feature check.
- Cron `ai-retention` (02:17 daily): removes expired previews, stale or orphaned saved chats and usage rows older than 90 days.
