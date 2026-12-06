# STRYT Second Release Readiness Plan — 6-Pillar Remediation & Feature-First Redesign

> **Status:** ✅ Implemented & Shipped in `v1.0.107` (`2f3645a` – `19b1d0f`)  
> **Scope:** Resolved the 6 critical product, security, navigation, location, notification, and UX architecture gaps prior to the `v1.0.107` Release Candidate (`main`).  
> **Grounded In:** Originally planned against `37076c7` (`main`); landed across `2f3645a`, `df8109e`, `5db3619`, `0ac670e`, `1defc4f`, and `19b1d0f`.

---

## Executive Summary & Architecture Overview

Before shipping the next public/Play Store build, six interconnected issues currently break multi-role reliability, privacy, and UX focus:

1. **Logout fails or leaks state across sessions** (network-coupled Supabase `signOut`, un-awaited UI callers, IndexedDB Firebase hydration races, remount timing leaving old `activeContext` / `stryt_pin_unlocked_*` / `SHARED_LOGIN` sessions intact, and orphaned FCM/Live-Share state).
2. **Delegate access, delivery profiles, and business consoles are misaligned** (non-delivery cashiers/expired `SHARED_LOGIN` sessions can be assigned deliveries while duty RLS assumes `'delivery'` scope; `FULL` delegates lack delivery visibility until assigned; `SHARED_LOGIN` hits the owner's 2-hour console PIN gate; shop owners delivering their own orders lose `My deliveries` in `BusinessHub`).
3. **Fresh login does not surface the last 12 hours of notifications across all hats** (`AppProvider` & `useNotificationBadges` only load a single global unread count on login; several triggers omit `entity_type`/`entity_id` or notify only `owner_user_id` instead of permitted delegates).
4. **Back button crosses hat boundaries** (all hats share a single flat `window.history` stack; `isPersonalOnlyRoute` & `useAdoptConsoleContext` mutate `activeContext` reactively on route renders, and `AccountSwitcher` misses hardware back dismissal).
5. **App start & Home header do not drive Foreground Precise Location** (`ACCESS_FINE_LOCATION` is never cleanly requested on cold launch, Guest startup defaults to coarse `PHASE1`, `Home` header `LocationPickerSheet` has no `"Use precise location"` / map-pin flow without search gaps, and onboarding accepts Android `"Approximate"` silently — while carefully keeping `ACCESS_BACKGROUND_LOCATION` strictly behind `BackgroundLocationDisclosure` for Play Store compliance).
6. **Business & Provider consoles/storefronts expose unselected features by intention failure** (only `bookingsEnabled` and `deliveryEnabled` exist as explicit flags; onboarding has no multi-feature opt-in selector; DesktopSidebar, `businessTools`, `ProviderManageNav`, `BusinessDetail`, `ProviderDetail`, and discovery cards populate unenabled tabs/actions/CTAs).

```mermaid
flowchart LR
    Boot["1. Cold Launch / Sign-In"] --> PreciseLoc["#5 Foreground Precise GPS<br/>(Home & Onboarding)"]
    Boot --> Digest12h["#3 Last 12h Multi-Hat<br/>Notifications Digest"]
    Boot --> LogoutFix["#1 Atomic Teardown<br/>Logout + Push/PIN Purge"]

    ActiveHat["Active Hat Session"] --> HatLock["#4 Per-Hat History Barrier<br/>(Explicit Click-Only Switch)"]
    ActiveHat --> AccessModel["#2 Delegate + Delivery +<br/>Expired Session Enforcement"]
    ActiveHat --> FeatureFirst["#6 Feature-First Registry<br/>(Opt-In Drives Console + Storefront)"]
```

---

## Issue #1 — Bulletproof Logout (`signOut`) Across Web & Native

### Root Causes Observed Today
- **Offline / network error blocks local sign-out:** `authService.logout()` ([authService.ts](../../../src/services/core/authService.ts#L294-L309)) runs `await sb.auth.signOut()` (`{ scope: "global" }` default). In `@supabase/auth-js` (`GoTrueClient.js`), any non-401/403/404 network/timeout error returns `{ error }` **before** clearing local tokens; `authService.ts:300` throws, and `AppProvider.signOut()` ([AppProvider.tsx](../../../src/store/AppProvider.tsx#L585-L629)) aborts before clearing `tokenStore`, caches, or state.
- **Un-awaited & incomplete UI callers:**
  - [ProfileMenuSheet.tsx](../../../src/components/profile/ProfileMenuSheet.tsx#L288-L298) calls `signOut(); nav("/");` without `await`, so `PublicOnlyLayout` bounces the still-authed user right back to their console/home before logout resolves.
  - [ProfileLoadError.tsx](../../../src/components/ProfileLoadError.tsx#L25) passes `MouseEvent` to `onClick={signOut}` and never navigates away.
  - Logout callers use push navigation (`nav("/")`) instead of `replace: true`, allowing Android hardware Back to pop back into `/account` or console routes.
- **Remount race re-hydrates previous user's hat:** Inside `sb.auth.signOut()`, `onAuthStateChange("SIGNED_OUT")` synchronously flips `accountId` to `undefined` in `useAuthSession.ts`, causing React `<AppSessionProvider key={auth.accountId ?? "signed-out"}>` to unmount and remount **before** `AppProvider.tsx:617-627` removes `localStorage["activeContext"]` and `localStorage["activeRole"]`. Additionally, `activeRole` React state is never reset.
- **Firebase Web & Native residual state:**
  - `firebaseSignOut()` ([firebaseWeb.ts](../../../src/lib/firebaseWeb.ts#L245-L254)) checks `if (auth.currentUser)` **before** `await auth.authStateReady()`, so after a page reload `currentUser` is still `null` while IndexedDB (`firebaseLocalStorageDb`) keeps the signed-in Firebase user.
  - `capacitor.config.ts:55` has `skipNativeAuth: false` (contradicting `nativeAuth.ts:44`), and `@capacitor-firebase/authentication`'s `GoogleAuthProviderHandler` clears Android Credential Manager asynchronously after resolving.
- **Push, Live Share, Realtime & Console PIN leakage:**
  - `unregisterPush()` ([pushNotifications.ts](../../../src/lib/pushNotifications.ts#L175-L210)) has no timeouts, misses `fcm_tokens` deletion if `currentNativeToken` is `null` after restart or if `viewUser.id === ""` (`ProfileLoadError`), and leaves `loadNativePush()` outside `try/catch`.
  - `stryt_pin_unlocked_*` (`sessionStorage`), `stryt_delivery_console_admitted:*`, `stryt_return_to`, `stryt_google_acceptance_attempt`, `stryt_viewed_stories`, `stryt_notif_explained_v1`, `stryt_12h_digest_shown:*`, `naya_lang`?, `settings_radius`, `stryt_recently_viewed`, `stryt_hidden_posts`, `stryt_muted_authors`, `stryt:celebrated:*`, `stryt_community_draft:*`, and module singletons (`riderQueue`, `trackingStore`, `inFlightBusinessGet`, `inFlightProviderGet`, `catalogService.categoryScope`, `sb.removeAllChannels()`) are not wiped.
  - Server-side: active `live_shares` are not stopped (`emergencyService.stopShare()`), and device-bound `SHARED_LOGIN` rows in `business_access_sessions` stay `ACTIVE`.

### Production-Grade Fix Design
1. **Atomic Local-First Logout Pipeline (`authService.logout()` + `AppProvider.signOut()`):**
   - **Phase A — Capture & Pre-SignOut Best-Effort Cleanup (2.5s timeout budget, never throws):**
     - Snapshot `uid` + `session?.user?.id` (fixes `ProfileLoadError` empty `viewUser.id`) and persisted `localStorage["stryt_native_push_token"]`.
     - If an active live share exists, invoke `emergencyService.stopShare()` best-effort.
     - Invoke lightweight RPC `revoke_my_shared_login_sessions()` best-effort so staff logging out of a shared shop terminal cannot leak `SHARED_LOGIN` access to the next session (permanent owner `GRANT`s stay untouched).
     - Run bounded `unregisterPush(uid, savedToken)` (every `fcm_tokens` / `push_subscriptions` / `PushNotifications.unregister()` step inside `try/catch` + 2s race).
   - **Phase B — Synchronous Pre-Remount Client Wipe (runs BEFORE `sb.auth.signOut()` fires `SIGNED_OUT`):**
     - Stop local `backgroundLocation` watchers (`live-share`, `delivery`), call `sb.removeAllChannels()`, call `clearQueryCache()`, bust service in-flight maps, clear `riderQueue` & `trackingStore`.
     - Clear all session/account storage keys (`activeContext`, `activeRole`, `stryt_pin_unlocked_*`, `stryt_delivery_console_admitted:*`, `stryt_return_to`, `stryt_google_acceptance_attempt`, `stryt_12h_digest_shown:*`, `loc_synced_*`, `stryt_viewed_stories`, `stryt_notif_explained_v1`, `stryt_recently_viewed`, `stryt_hidden_posts`, `stryt_muted_authors`, `stryt:celebrated:*`, `stryt_profile_hold_hint_v1`, `naya_weather_cache`, `otp_throttle_v1`).
     - Reset React state synchronously (`activeContext = customer`, `activeRole = "customer"`, `pendingContextSwitch = null`, `resetSocialState()`, `resetHatNavigation()`).
   - **Phase C — Guaranteed Auth Provider Teardown:**
     - Inside `firebaseWeb.ts` (`firebaseSignOut` & `firebaseFinishPhoneSignIn`), always call `await auth.authStateReady()` before signing out + verify sign-out cleanly.
     - Call `nativeSignOut()` (align `skipNativeAuth` / Credential Manager handling; bounded timeout).
     - Call `await sb.auth.signOut({ scope: "global" })` under a 2.5s timeout; on **any** error/timeout/offline state, unconditionally fall back to `await sb.auth.signOut({ scope: "local" })` + explicit `tokenStore.clear()`.
     - **Result:** `signOut()` always clears local auth and returns `true` (never trapping a user logged-in offline), while logging a warning toast only if remote revocation was skipped offline.
2. **Fix Every UI Sign-Out Entry Point:**
   - Await `signOut()` with loading/disabled guard in `ProfileMenuSheet.tsx` and `ProfileLoadError.tsx`.
   - Standardize all sign-out calls (`AccountSettings`, `ProfileMenuSheet`, `DesktopSidebar`, `BusinessHome`, `BusinessHub`, `BusinessProfileHub`, `ProviderProfileHub`, `TermsAccept`, `UserOnboard`, `DeletionPending`, `AdminAccount`) onto a single `performSignOut(nav, target = "/")` action that resets the hat history stack and navigates `{ replace: true }` (preventing Back from re-entering authenticated pages).
   - Add an explicit **Sign out** action alongside **Exit console** in Business/Provider settings where appropriate.

---

## Issue #2 — Delegate Access, Delivery Profiles & Business Alignment

### Root Causes Observed Today
1. **Delivery assignment & duty RLS disagree:** `assign_delivery` / `assign_delivery_batch` (`20261126`) and `deliveryService.deliveryTeam()` accept ANY active `business_access_sessions` row (cashiers, catalog staff, expired `SHARED_LOGIN`s), while `delivery_agent_duty_select` RLS (`20260862`) restricts reads to `'delivery' = any(scopes)`. Non-`delivery` rows disappear from duty RLS and `deliveryTeam()` (`deliveryService.ts:730`) falls back to `?? true`, showing off-duty staff as **On Duty**.
2. **`FULL` delegates vs Delivery capability:** `PRESETS.full` creates `scopes = '{}'`, so a `FULL` delegate has no `/delivery` hat until assigned a run, and editing a `FULL` member in `BusinessAccess.tsx` forces demotion to `SCOPED` without exposing `delivery`.
3. **Owner delivering own orders:** `BusinessAccessGuard.tsx:122` returns `FULL_ACCESS` (`hasActiveDeliveries: false`), hiding `"My deliveries"` in `BusinessHub.tsx:89-91` even when the owner clicked *"Deliver Myself"* and has live deliveries. Delegated managers with `appointments` scope also see `"Deliver Myself"` (`assign(selfMember?.userId ?? "self", true)`) even if they don't have `'delivery'` scope, plus appear duplicated in the team picker.
4. **Expired `SHARED_LOGIN` & PIN lockout:** `expire_stale_rows()` never closes expired `business_access_sessions`; client queries (`BusinessAccess.tsx`, `useAccountOptions.ts`, `ManageHub.tsx`, `RequireDeliveryAgent.tsx`) check `status === "ACTIVE"` without `expires_at > now()`; and `my_delegated_business_password_status()` prompts `SHARED_LOGIN` staff for the **owner's personal console PIN** after 2h or reload.
5. **`DesktopSidebar.tsx` & Deep Links & Story RLS:** `/delivery` has no `DesktopSidebar` branch (`effType === "delivery"` renders Customer nav); `REASSIGN_DELIVERY` falls back to `/manage/deliveries` instead of `/manage/appointments?tab=deliveries`; `20261008` `can_manage_business()` lets `'delivery'`-only riders read business story view analytics.

### Production-Grade Fix Design
1. **Unify Delivery Eligibility & Assignment (Backend Migration + Client Sync):**
   - **Rule:** Only the **Business Owner** (self-delivery) OR an active, unexpired team member who explicitly holds **`delivery`** capability can toggle/appear as a Shop Rider.
   - Allow `'delivery'` to be toggled cleanly alongside `MANAGEMENT_SCOPES` (including an optional `"Also delivers orders"` toggle even on `FULL` delegates, stored in `scopes` without stripping `access_level = 'FULL'`!).
   - Update `assign_delivery` & `assign_delivery_batch`: check `expires_at is null or expires_at > now()`, require `b.owner_user_id = p_agent_user_id OR 'delivery' = any(s.scopes)`.
   - Update `delivery_agent_duty_select` RLS so managers (`appointments` / `FULL` / owner) can inspect duty for `'delivery'`-scoped teammates cleanly; change `deliveryTeam()` fallback (`duty.get(userId) ?? false`) so users who never went On Duty never appear On Duty!
   - Fix `DeliveryAssignControl` & `BusinessAppointments`: show `"Deliver Myself"` **only** for the Owner or a manager who actually has `'delivery'` capability, and deduplicate `isSelf` cleanly.
2. **Enforce `business_access_sessions` Expiry & Separate `SHARED_LOGIN` Auth:**
   - Schedule `close_expired_business_sessions()` inside `expire_stale_rows()` (5m cron) AND add `(expires_at is null or expires_at > now())` to `has_business_access`, `my_delegated_businesses`, `my_business_access_status`, `my_business_access_scope`, `my_business_delivery_count` + client queries (`BusinessAccess`, `useAccountOptions`, `ManageHub`, `RequireDeliveryAgent`).
   - Update `my_delegated_business_password_status()` to skip `source = 'SHARED_LOGIN'` (or add dedicated `shared_login` exclusion) so shop-terminal staff aren't blocked by the owner's personal console password on reload/2h!
3. **Owner Delivery Console Visibility, DesktopSidebar & Story Scoping:**
   - Check `countMyActiveDeliveries(id)` for owners in `BusinessAccessGuard` (when `DELIVERY_AGENT_ENABLED`) so `hasActiveDeliveries` is real and `BusinessHub` surfaces `"My deliveries"` whenever an owner has active deliveries.
   - Add `delivery` role support to `DesktopSidebar.tsx` (`hasDeliveryGrant` + `effType === "delivery"` nav links for Console Home, Active/Assigned, History, Notifications).
   - Align `REASSIGN_DELIVERY` deep link fallback to `/business/:id/manage/appointments?tab=deliveries`.
   - Tighten `20261008` `stories_select` & `read_story_views` so `delivery`-only sessions don't see business-only expired stories or story viewer analytics (`can_manage_business_scope(..., 'leads')` / owner / `FULL` / `catalog`).
   - Fix `BusinessAccess.tsx` `leaveAccess` active-context eviction so leaving a delegated business checks target match cleanly even when navigating from `/account/business-access`.

---

## Issue #3 — Recent 12-Hour Notifications Across ALL Hats on Login

### Root Causes Observed Today
- **No 12h login fetch or cross-hat UI digest:** `useNotificationBadges` only reads unread count on login; `LiveNotificationBanner` only fires on future realtime `INSERT`s; `Home.tsx` only shows Customer items (`TodayRail`) + an opaque global Bell count.
- **Null / inconsistent `entity_type` & `entity_id` on triggers:** `notify_on_request`, `on_queue_token_update`, `notify_on_chat_message`, and `BUSINESS_ACCESS` functions (`business_login_attempt`, `grant_business_access`, `grant_team_member_access`, `set_business_login`, `decide_business_session`) omit `entity_type`/`entity_id`, mis-routing Business/Provider/Delivery notifications into Customer (`Personal`) scope.
- **Single-owner triggers starve delegates:** Appointment/booking, payment claim, queue, request, Q&A, and bulk-deal pledge triggers insert notifications only for `owner_user_id` (`new.target_owner_user_id`) instead of permitted delegates (`appointments`, `queue`, `leads`, `catalog`).

### Production-Grade Fix Design
1. **Database Migration — Accurate Hat Tagging & Scope-Aware Fan-Out:**
   - Add helper `public.business_scope_recipients(p_business_id text, p_scope text)` returning the owner + unexpired `ACTIVE` `business_access_sessions.user_id` holding `'FULL'` or `p_scope`.
   - Update triggers (`notify_on_appointment_created`, `notify_on_appointment_status`, `on_queue_token_update`, `notify_on_request`, `notify_on_qna_asked`, `bulk_deal_pledge_join`, `notify_on_chat_message`, `business_login_attempt`, `grant_*`, `decide_business_session`) to:
     - Stamp explicit `entity_type` (`'CUSTOMER' | 'BUSINESS' | 'PROVIDER' | 'DELIVERY'`) and `entity_id`.
     - Fan out business notifications across `business_scope_recipients(biz_id, scope)` (deduplicated per user, excluding self-acting author where appropriate).
   - Derive Business/Provider chat `entity_type` / `entity_id` inside `notify_on_chat_message()` using conversation metadata (`team_entity_id` / listing context).
2. **Client Scoping & Scoped Badges (`notificationService.ts`, `DesktopSidebar.tsx`):**
   - Harden `classifyNotificationScope()` fallback via `deep_link` + `metadata` so legacy `NULL`-tagged notifications from the last 12h also classify cleanly under `Business`, `Provider`, `Delivery`, or `Customer`.
   - Add `notificationService.listRecentAcrossHats(hours = 12)` fetching `created_at >= now() - interval '12 hours'` (limit 50, ordered newest-first) and grouping by active hat (`customer`, each `business`, `provider`, `delivery`).
   - Fix `DesktopSidebar.tsx` scoped inbox badge counts to use `unreadBreakdown` rather than global `notifUnread`.
3. **Login Catch-Up Multi-Hat Surface (`RecentHatsNotificationsSheet` / Banner + Inbox Filter):**
   - Trigger once per fresh login / cold authenticated launch (`sessionStorage["stryt_12h_digest_shown:" + uid]`, cleared on logout):
     - Queries `listRecentAcrossHats(12)`.
     - If any hat has notifications from the past 12 hours, opens a clean, dismissible **"Last 12 hours across your hats"** drawer/banner showing sections for every hat that has activity (`Personal`, each `Business` with role badge, `Provider`, `Delivery`), highlighting unread counts per hat.
     - Tapping an item marks read and uses explicit `switchHatAndNavigate` (respecting Issue #4 + PIN lock for PIN-protected consoles) directly to the target screen.
   - Add a `"Last 12 hours"` quick pill inside `/notifications` alongside `All` / hat chips so users can reopen the 12h cross-hat summary anytime.

---

## Issue #4 — Explicit Click-Only Hat Switching & Strict Back-Navigation Isolation

> Owner Requirement: *If a user switches from one hat to another, they cannot press Back to return across hats — switching hats ONLY happens by explicitly clicking a hat switcher (or accepting a notification switch prompt).*

### Root Causes Observed Today
- Single flat `window.history` stack across all hats (`AccountSwitcher`, `RoleSwitcher`, `HatSwitcherCard`, `ManageHub`, `PinGateSheet`, `BusinessSettings` exit, `ProviderSettings` exit all push onto `window.history`).
- `App.tsx:572-586` (`isPersonalOnlyRoute`) & `useAdoptConsoleContext` mutate `activeContext` reactively on URL changes: pressing Back/Forward pops into an old hat's route and silently re-adopts it (or visiting `/account/business-access`, `/settings/security`, `/notifications?scope=CUSTOMER` silently wipes Seller `activeContext` mid-task).
- `ConversationList` chip switches push without `{ replace: true }`.
- `AccountSwitcher` (`.account-drawer-backdrop`) and `RoleSwitcher` dropdown lack `.overlay` / `data-back-close`, so Android hardware Back pops the underlying page/hat while leaving the drawer open.

### Production-Grade Fix Design
1. **Decoupled Hat Session & History Epoch Guard (`src/lib/hatNavigation.ts`):**
   - Introduce `hatEpoch` + active `hatPart` tracked inside React state and stamped onto `window.history.state` (`{ __strytHatEpoch, __strytHatKey }`).
   - Create one canonical **`switchHat(targetPart, dest, opts?)`** helper used by ALL explicit hat switchers (`AccountSwitcher`, `RoleSwitcher`, `HatSwitcherCard`, `ManageHub`, `BusinessAccess`, `PinGateSheet`, `BusinessSettings` Exit, `ProviderSettings` Exit, `BusinessLogin`, onboarding completions, and `PartSwitchSheet` confirmation):
     - Persists new `activeContext` / `activeRole`, clears any stale cross-hat modals, increments `hatEpoch`, and **replaces the active root boundary** (`nav(dest, { replace: true, state: { __strytHatEpoch: nextEpoch, __strytHatKey: key } })`) + updates a root sentinel in history (`window.history.replaceState` + guard).
2. **Hardware Back, Browser `popstate` & UI Back Containment:**
   - **Global `popstate` barrier (`App.tsx`):** Every history entry below the new `hatEpoch` belongs to a previous hat. If the user presses OS Back or browser Back and `popstate` lands on an older `__strytHatEpoch` (or an untagged pre-switch console URL belonging to another hat), the barrier **immediately blocks the cross-hat transition** (`nav(contextHomePath(activeContext), { replace: true })` / `window.history.go(1)`), keeping the user cleanly inside their current hat!
   - **UI Back (`useSmartBack`, `AppBar`, `ConversationList`, `ChatThread`, `StorefrontTopBar`):** Track `hatStackDepth` within the current `hatEpoch`. If `hatStackDepth <= 0` (at current hat root), UI Back stays on root (`contextHomePath(activeContext)`) — never pops into a prior hat.
   - **Capacitor `backButton` (`App.tsx`):**
     1. First close any top `.overlay, [data-back-close]` (now including **`AccountSwitcher`** and open **`RoleSwitcher`** dropdown!).
     2. If inside current hat with `hatStackDepth > 0`, pop once safely within the hat.
     3. Once at the active hat root (`/home`, `/business/:id/manage`, `/provider/:id/manage`, `/delivery`), show double-back `"Press back again to exit"` / `CapApp.exitApp()` — **never** jump hats via Back!
3. **Eliminate Reactive Context Destruction on Shared Routes:**
   - **Stop demoting Seller/Delivery hats on utility/inbox screens:** Remove `/account/business-access`, `/settings/*`, `/notifications`, `/chats` from wiping `activeContext` when visited intentionally from a Business/Provider/Delivery hat (keep `?scope=` URL filtering local to `Notifications` & `ConversationList` with `{ replace: true }`, and render the right contextual Back return path back to the active hat root!).
   - **Fix `partOfPath` (`partNavigation.ts`):** Distinguish `trulyCustomerOnly` routes (`/home`, `/appointments`, `/orders`, `/queues`, `/bookmarks`, `/lists`) from **shared routes** (`/chats`, `/notifications`, `/request/:id/propose`, `/community-hub`, `/business/:id`, `/provider/:id`) so tapping a chat or request notification inside Business/Provider doesn't wrongly trigger *"Switch to Personal?"* unless the target is explicitly customer-scoped!
   - Guard `useAdoptConsoleContext` so it **only** adopts on initial entry or direct external deep link matching the active hat — never overrides an explicit switch on a blocked stale history render.

---

## Issue #5 — Foreground Precise Location at Startup & Home Header Location Popup

> **Play Store Compliance Guarantee:** All changes in Issue #5 use strictly **foreground** `"While Using the App"` location (`ACCESS_FINE_LOCATION` + `ACCESS_COARSE_LOCATION`). `ACCESS_BACKGROUND_LOCATION` and `BackgroundLocationDisclosure` remain strictly gated behind Live Share (`My People`) and Delivery Tracking pickup/transit!

### Root Causes Observed Today
- Zero location checks run at app boot (`App.tsx`).
- `AppProvider.autoRefreshLocation()` explicitly refuses to prompt (`never prompt uninvited`), skips `!user.onboardingCompletedAt || !user.area`, and downgrades coarse users to `getQuickPosition()` (`PHASE1` coarse, options ignored).
- `useGuestLocation.ts` calls `getCurrentPosition` without `enableHighAccuracy: true`, defaulting to coarse `PHASE1`.
- Onboarding (`BeatLocation.tsx`) silently accepts Android 12+ `"Approximate"` permissions without running `getLocationPrecisionState()` / `PreciseLocationSheet`.
- `Home.tsx` top location selector opens `LocationPickerSheet` without `onPickOnMap`, without area search input (despite `"try GPS or search above"` copy), without precision badge (`Precise` vs `Approximate`), and `PreciseLocationSheet` imports `openSettings` from `backgroundLocation.ts`.

### Production-Grade Fix Design
1. **Clean Native Utility Split (`src/lib/nativeAppSettings.ts`):**
   - Extract `openAppSettings()` out of `src/lib/backgroundLocation.ts` into a neutral `nativeAppSettings.ts` helper so Play reviewers & static audits see zero entanglement between foreground GPS permission helpers and background location tracking.
2. **Startup Foreground Precise Location Acquisition (`useStartupPreciseLocation` + `useGuestLocation` + `autoRefreshLocation`):**
   - Pass `enableHighAccuracy: true` consistently in `useGuestLocation.ts` and `AppProvider.autoRefreshLocation()` (replacing `getQuickPosition()`).
   - Once on cold app boot after auth/legal gates settle into the main shell (Guest or Signed-in, guarded by `sessionStorage["stryt_startup_loc_prompted"]` so it never loops):
     - Call `getLocationPrecisionState()`.
     - If `state === "prompt"` (ungranted) OR user has no valid coordinates: immediately trigger `locateWithCalibration()` so the OS asks for **Precise Location (`ACCESS_FINE_LOCATION`)** right at startup!
     - If user selected `"Approximate"` on Android 12+ (`state === "coarse"`) or denied (`"denied"`), show a clean, non-blocking **`PreciseLocationSheet` / upfront prompt** explaining why exact distance & street-level discovery need Precise Location with a 1-tap **"Allow precise location"** button (re-triggering OS prompt or opening Android App Settings when locked to Approximate/Denied).
3. **Onboarding Upgrade (`BeatLocation.tsx`):**
   - Replace raw `nativeGeolocation.getCurrentPosition` with `locateWithCalibration()`. If Android returns `approximate_locked` or `denied`, render `PreciseLocationSheet` inline with retry / open Settings / fallback manual area entry rather than silently accepting coarse GPS.
4. **Home Top Location Selector Enhancements (`Home.tsx` + `LocationPickerSheet.tsx`):**
   - **Home Header Pill (`Home.tsx`):** Display crisp location precision indicator when location is `Approximate` or missing (e.g., dot/subtle badge `"Set exact location"`).
   - **Location Selector Sheet (`LocationPickerSheet.tsx`):**
     - Place a primary, highlighted **"Enable precise location"** / **"Use precise GPS location"** button at the top of the sheet popup that **directly triggers the OS precise-location permission popup** (`locateWithCalibration()`) — and if `approximate_locked` or `denied`, directly transitions cleanly into `PreciseLocationSheet` with `"Open Location Settings"`.
     - Add live **Area / Neighborhood search input** (`catalogService` / geocode / area lookup) directly at the top of `LocationPickerSheet` (fixing empty `0,0` lists and matching existing helper text).
     - Wire `onPickOnMap` from `Home.tsx` so `"Pick exact spot on map"` works directly from the Home top location popup as well!

---

## Issue #6 — Feature-First Opt-In Design for Business & Provider

> Owner Design Principle: *"First the user selects the features they run; ONLY those selected features populate anywhere — in their Console, Storefront, Customer Actions, or Cards — so nothing unintended leaks to anyone, while empowering Business & Provider owners to toggle more capabilities whenever they want."*  
> **Note:** Customer browse/consumer flows remain unchanged; only Business & Provider onboarding, consoles, and Seller-driven surfaces on Storefronts/Cards follow the feature-first contract.

### Current Leakage Summary
- Only `bookingsEnabled` and `deliveryEnabled` exist as explicit flags (`Queue` is inferred from `queue_settings`; `Catalog`, `Inventory`, `Bulk Deals`, `Portfolio`, `Q&A`, `Requests/Proposals`, `Leads`, `Payments/QR`, `Posts/Stories`, `Team` have zero opt-in gate).
- Onboarding (`BusinessOnboard`, `ProviderOnboard`) only picks category/package + bookings toggle (`operating_model` and `fulfillment_capabilities` aren't written on creation; `BUSINESS_COLUMNS` even omits them).
- `DesktopSidebar`, `businessTools.ts`, `BusinessHub`, `BusinessStoreHub`, `BusinessCreateSheet`, `BusinessAppointments`, `BusinessPayments`, `BusinessSettings`, `ProviderManageNav`, `ProviderHome`, `ProviderDashboard`, `ProviderProfileHub`, `BusinessDetail`, `ProviderDetail`, and discovery cards populate disabled/unselected tools unconditionally.

### 1. Canonical Feature Catalog & Schema (`src/lib/sellerFeatures.ts` + Migration)

#### Schema Addition (`supabase/migrations/20261204010000_seller_enabled_features.sql`)
- Add on both `public.businesses` and `public.providers`:
  - `enabled_features text[]` (nullable on schema during rollout; `NOT NULL DEFAULT '{}'` or checked explicitly)
  - `features_configured boolean NOT NULL DEFAULT false`
- Expose `enabledFeatures` & `featuresConfigured` (+ `operatingModel`, `fulfillmentCapabilities` already in DB) in `BUSINESS_COLUMNS`, `PROVIDER_COLUMNS`, and TypeScript `Business` / `Provider` interfaces.
- **Backward-Compatible Backfill Rule (Zero Breakage for Existing Production Shops/Providers):**
  - Populate `enabled_features` for existing rows deterministically from actual live usage/settings:
    - Always preserve active usage: include `'bookings'` if `bookings_enabled = true`; `'delivery'` if `delivery_enabled = true`; `'queue'` if `queue_settings` row exists; `'catalog'` if active `catalog_items` exist or commerce package (`shop`, `dining`, `takeaway`); `'portfolio'` if `gallery` non-empty or portfolio items exist; `'payments'` if `upi_id` or `custom_qr_url` set or prior claims exist; `'bulk_deals'` if `bulk_deals` row exists; `'posts'` if seller posts exist; `'team'` if active `business_access_sessions` exist; `'leads'` / `'qna'` if existing leads/qna rows exist. Mark `features_configured = true` on migrated live entities so none break!
- **Atomic Sync Rule:** Keep `businesses.bookings_enabled`, `businesses.delivery_enabled`, `businesses.fulfillment_capabilities`, and `providers.bookings_enabled` synchronized whenever `enabled_features` updates (in service + DB check/trigger) so all SQL RPCs (`appointment_create`, `explore`, `search_*`, `assign_delivery`) enforce exact server alignment.

#### Selectable Modules Matrix

| Module ID | Owner Plain-Language Name | Drives Console Surfaces | Drives Storefront / Customer Surfaces |
|---|---|---|---|
| `catalog` | **Products / Services Menu & Orders** | Store Hub, Catalog Manager, Cart/Order items, Bulk pricing picker | `Catalog` tab, Order/Checkout CTA, Menu/Price card badges |
| `inventory` | **Stock & Quantity Tracking** *(sub-feature of `catalog`)* | Inventory Alerts screen, finite stock fields | Stock badges / Sold-out caps |
| `bookings` | **Slot Bookings & Appointments** | Appointments / Jobs nav & Today tiles, Slot settings | `Book` CTA, Time-slot booking sheet, Storefront availability slots |
| `queue` | **Walk-In Live Queue** *(Business)* | Queue nav tab, Queue Manager, Walk-in ticket counter | Live Queue status bar, `Join Queue` CTA & wait-time chip |
| `delivery` | **Home Delivery** *(Business, requires `catalog` + `DELIVERY_AGENT_ENABLED`)* | Delivery Settings, `Deliveries` tab in Appointments, Live Board, Assign Rider | `Home Delivery` fulfillment option in checkout & `Delivers` badge |
| `bulk_deals` | **Group / Bulk Deals** *(Business)* | Bulk Deals Manager & `+ Create bulk deal` | Storefront Bulk Deals section & campaign pledge sheet |
| `leads` | **Customer Quotes & Requests** | Requests/Find Work bidding tab, Reachouts/Leads Inbox, Q&A | `Ask Question` Q&A section *(if `qna` separate)*, Proposal quotes |
| `qna` | **Public Q&A on Storefront** *(Business)* | Q&A Manager screen & inbox shortcut | `Questions & answers` block on `BusinessDetail` |
| `payments` | **UPI & Digital Payment Collection** | UPI/QR Setup, Deposit rules, Payment claims/Money console | `Pay` button (`CustomPaySheet` / `WalkInPaySheet`), Pay claim flow |
| `portfolio` | **Photos & Work Portfolio** | Portfolio Gallery Manager | `Photos` / `Portfolio` tab & gallery grid |
| `posts` | **Community Posts, Stories & Broadcasts** | Story/Post Creator, Community tab, Broadcast radius | `Posts` tab on storefront, Feed promotion card |
| `team` | **Staff & Delivery Team Delegation** *(Business)* | Team & Access / Shop Terminal Setup & Manage Hub | Scoped team badges *(never visible publicly to customers)* |

*(Always-on Core Trust & Identity: Business/Provider Name, Category, Address/Service Area, Contact/Message/Chat, Opening Hours/Availability Note, Verified Badge, and authentic Customer Reviews/Ratings so shops cannot selectively erase customer reviews.)*

*(Note for Owner Approval: Confirm whether **Q&A (`qna`)** should be its own toggle vs bundled under `leads`, and confirm keeping **Reviews** always-on as a platform trust guardrail vs making it opt-in.)*

### 2. Onboarding Redesign: "Step 2 — Pick Your Features First"
Both [BusinessOnboard.tsx](../../../src/screens/business/BusinessOnboard.tsx) and [ProviderOnboard.tsx](../../../src/screens/provider/ProviderOnboard.tsx) follow an intuitive 4-step **Feature-First** funnel:
1. **Step 1 — Identity & Category / Trade:** Name, category, trade preset (`PackageConfirmCard`).
2. **Step 2 — Choose What You Want on STRYT (Feature Picker):**
   - Shows clean toggle tiles pre-recommended (optional, clearly editable!) for their trade preset (e.g., *Salon* suggests `Bookings`, `Catalog`, `Portfolio`; *Kirana/Grocery* suggests `Catalog`, `Inventory`, `Home Delivery`, `UPI Payments`; *Independent Plumber* suggests `Bookings`, `Quotes/Find Work`, `Rate Card`, `UPI Payments`).
   - Owner taps only the features they actually run — **unselected features are NOT created, NOT seeded, and NOT exposed**.
3. **Step 3 & 4 — Adaptive Setup Only for Selected Features:**
   - Hours & Location always collected (needed for discovery & `"Open now"`).
   - **Bookings settings** appear ONLY if `bookings` was selected.
   - **Delivery terms** step appears ONLY if `delivery` was selected.
   - **Starter Catalog / Portfolio photos / UPI QR** prompts appear ONLY if `catalog` / `portfolio` / `payments` were selected (quick minimal setup -> high activation without overload!).

### 3. Runtime Enforcement ("Zero Leakage Anywhere")
1. **Single Resolver (`resolveBusinessFeatures(biz, access)` / `resolveProviderFeatures(provider)`):**
   - Computes exact boolean map (`canCatalog`, `canBookings`, `canQueue`, `canDelivery`, `canBulkDeals`, `canLeads`, `canQna`, `canPayments`, `canPortfolio`, `canPosts`, `canInventory`, `canTeam`).
   - Every UI layer consumes this **one resolver** — no per-screen guesswork or fallback defaults!
2. **Console & Navigation Gating:**
   - **Mobile Nav (`ManageNav`, `ProviderManageNav`) & `DesktopSidebar.tsx`:** Only render tabs/links matching enabled features (`Jobs`, `Find Work`, `Money`, `Catalog`, `Queue`, `Deliveries` hide completely when off).
   - **Route Guard `<RequireFeature feature="..." />` in [App.tsx](../../../src/App.tsx):** Direct deep links to disabled feature routes show a clean *"This feature is turned off"* empty state with an owner-only CTA *"Turn on in Feature Hub"* (never leaking empty operational tables to delegates or owners).
   - **Unified `BusinessHome`, `BusinessHub`, `BusinessStoreHub`, `BusinessCreateSheet`, `BusinessPayments`, `BusinessAppointments`, `BusinessSettings`, `BusinessAccess` & Provider Equivalents (`ProviderHome`, `ProviderDashboard`, `ProviderProfileHub`, `ProviderCreateSheet`, `ProviderSettings`, NEW `ProviderFeatures`):**
     - `BusinessHome` / `ProviderHome` hero & KPIs adapt dynamically cleanly to ONLY active features (e.g., pure Quote Provider sees *Matching Nearby Requests & Leads* front-and-center instead of *0 Upcoming Jobs*).
     - `"All tools"` drawer, `ConsoleToolsSheet`, `+` create sheet (`BusinessCreateSheet`, `ProviderCreateSheet`), `BusinessSettings` sections (booking slots / delivery terms / UPI deposits), `BusinessPayments` (only show sections for `bookings` / `queue` / `bulk_deals` / `payments` actually enabled), and `BusinessAccess` scope picker (never offer `queue` or `delivery` scopes if those features are off!).
     - Both `BusinessFeatures` (`/business/:id/manage/features`) and NEW `ProviderFeatures` (`/provider/:id/manage/features`) act as the clean switchboard for owners to enable new capabilities anytime — safely warning before turning off a feature that still has active bookings/queue/deliveries.
3. **Storefront & Discovery Zero-Leakage (`BusinessDetail`, `ProviderDetail`, `storefrontActions`, `businessCards`, `providerCards`):**
   - **`storefrontActions.ts`:** Never fall back `pickup = true` or `queue = true` from category guesses when `enabledFeatures` is configured! Derive CTAs strictly from `enabledFeatures`:
     - `Catalog` tab + Checkout/Order ONLY when `features.catalog`.
     - `Book` CTA ONLY when `features.bookings`.
     - `Queue` bar & `Join Queue` ONLY when `features.queue`.
     - `Home Delivery` option ONLY when `features.delivery`.
     - `Bulk Deals` section ONLY when `features.bulk_deals`.
     - `Q&A` section ONLY when `features.qna`.
     - `Photos` / `Portfolio` tab ONLY when `features.portfolio`.
     - `Posts` tab ONLY when `features.posts`.
     - `Pay` button (`CustomPaySheet` / `WalkInPaySheet`) ONLY when `features.payments`.
   - **Cards (`businessCards.tsx`, `providerCards.tsx`):** Only display feature pills/summaries (`Delivery`, `Bookings`, `Queue`, `From ₹...`) matching the seller's enabled features.

---

## Phased Execution Roadmap & Sequencing

Because Issues #1–#6 share state in `AppProvider`, navigation in `App.tsx`, and migrations on Supabase, we should execute in **4 clean vertical waves** with verification after each wave:

| Wave | Scope | Deliverables | Verification Gate |
|---|---|---|---|
| **Wave A — Foundation, Auth & Isolation** *(Issues #1 & #4)* | Logout pipeline + Firebase/Push teardown + Hat history boundary guard (`hatNavigation.ts`) + `AccountSwitcher` back dismissal + Shared-route context preservation | Updated `authService`, `AppProvider`, `firebaseWeb`, `pushNotifications`, `App.tsx`, `partNavigation`, `ConversationList`, switchers, migration `revoke_my_shared_login_sessions()` | Unit tests (logout offline/online, PIN/cache purge, `hatNavigation` back barrier); Staging E2E (`account-deletion`, `team-access`, `chat`, new logout/hat-back specs) |
| **Wave B — Delegate Access, Delivery & 12h Multi-Hat Notifications** *(Issues #2 & #3)* | Session expiry sweep + `SHARED_LOGIN` PIN bypass fix + Delivery scope/duty RLS alignment + `DesktopSidebar` Delivery + DB notification scoping/fan-out + Login 12h Multi-Hat Digest | SQL migrations (Staging first -> Prod on approval), updated `BusinessAccess`, `DeliveryAssignControl`, `DeliveryConsole`, `notificationService`, `Home`, `Notifications`, `RecentHatsNotificationsSheet` | `lint:migrations`, `check-migrations`, forced-rollback SQL checks, `npm run check-idor`, E2E (`delivery-lifecycle`, `booking-*`, `notifications-authorized`, new 12h digest & expiry specs) |
| **Wave C — Precise Location Flow** *(Issue #5)* | Split `nativeAppSettings`, startup foreground precise location prompt, `useGuestLocation` & `autoRefreshLocation` high accuracy, `BeatLocation` calibration, Home top `LocationPickerSheet` explicit precise-access button + search + map pin | Updated `nativeAppSettings.ts`, `mapLocate.ts`, `AppProvider`, `useGuestLocation`, `BeatLocation`, `LocationPickerSheet`, `PreciseLocationSheet`, `Home.tsx` | Unit tests on precision states; Playwright permission/geolocation tests on Guest, Onboarding, & Home selector; Android device check (`ACCESS_FINE_LOCATION` prompt only, zero unintended background prompt) |
| **Wave D — Feature-First Business & Provider Redesign** *(Issue #6)* | DB migration (`enabled_features`, `features_configured` + backfill + sync triggers), `sellerFeatures.ts` registry, Onboarding Step 2 Feature Selector, `ProviderFeatures` + enhanced `BusinessFeatures`, `<RequireFeature />`, zero-leak consoles/storefronts/cards | DB migration + types regen, `BusinessOnboard`, `ProviderOnboard`, `BusinessFeatures`, `ProviderFeatures`, `ManageNav`, `ProviderManageNav`, `DesktopSidebar`, `BusinessDetail`, `ProviderDetail`, `storefrontActions`, cards | Vitest suite (`sellerFeatures.test.ts`, `storefrontActions.test.ts`), `npm run verify`, updated `seller-provider-console` & `business-onboarding` E2E specs, manual Android & Staging end-to-end verification |

---

## Owner Confirmation Needed Before Implementation

Please confirm these **3 quick product decisions** before we begin Wave A:

1. **Reviews & Trust (`Issue #6`):** Keep **Customer Reviews & Ratings** always visible on active Business/Provider listings (so shops cannot hide real customer reviews by toggling off a module), while all **12 operational modules** (`catalog`, `inventory`, `bookings`, `queue`, `delivery`, `bulk_deals`, `leads`, `qna`, `payments`, `portfolio`, `posts`, `team`) are strictly opt-in?
2. **`SHARED_LOGIN` & `FULL` Delegates (`Issue #2`):**
   - Confirm that logging out of STRYT should end device `SHARED_LOGIN` shop terminal sessions cleanly while keeping permanent owner `GRANT`s intact.
   - Confirm that **`FULL` management access** delegates do **not** get assigned deliveries automatically unless the owner also enables **Delivery Rider** (`delivery` scope) for them cleanly in Team Access (preventing managers/cashiers from showing up in rider dispatch unless opted in).
3. **12-Hour Login Notification Digest (`Issue #3`):** Confirm showing a clean **"Last 12 hours across your hats"** bottom sheet automatically right after fresh login whenever recent items exist (with 1-tap jump into each hat & `"Mark all seen"`), rather than a passive collapsed banner.
