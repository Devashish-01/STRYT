# STRYT — Android Native (`mobile/`) CTO Audit & Public Release Plan

> **Audit Date:** 2026-12-07  
> **Scope Audited:** React Native / Expo Prebuild Android app ([`mobile/`](../../../mobile/package.json)) vs Live Vite + Capacitor 8 Production App ([`src/App.tsx`](../../../src/App.tsx), [`android/`](../../../android/app/build.gradle), [`supabase/functions/`](../../../supabase/functions/))  
> **Status:** **NOT READY FOR PUBLIC PLAY DISTRIBUTION** — Core architecture & visual shell are strong, but **P0 login/push/manifest/signing blockers** and **~35–40% screen/feature depth gaps** separate `mobile/` from true 1:1 web parity and Play Store production release quality.

---

## 1. Executive CTO Assessment

### Honest Verdict

| Question | Answer | Evidence Summary |
| :--- | :--- | :--- |
| **Is every screen built 1:1 as the web app?** | **No.** | Out of ~105 routes/screens/panels in [`src/App.tsx`](../../../src/App.tsx), `mobile/` implements **69 screen exports** grouped inside ~25 files. Visual design tokens, Living Sky header, custom bottom tab bar, Onboarding, Chat, Orders tracker, PG Stay, Delivery tracking runner, and main consoles are strong; however, **14+ dedicated Business/Provider/Guide/Legal/Tracking screens are missing or unrouted**, and high-traffic hubs (`BusinessDetail`, `ProviderDetail`, `Community`, `MapView`, `HoursEditor`, `PgResidentsManager`) ship stripped-down subsets compared to web. |
| **Can this `mobile/` build be released to Google Play publicly right now?** | **No (Blocked).** | 5 critical P0 blockers prevent public release: (1) signing keystore SHA-1 mismatch breaks Google Sign-In & Phone OTP verification; (2) Android APK uses `versionCode 1` vs Play Store live `versionCode 160` and signs `release` with `debug.keystore`; (3) FCM push channels (`stryt_default` / `stryt_silent`) expected by [`send-push`](../../../supabase/functions/send-push/index.ts) are missing, silently dropping background pushes; (4) Play-restricted `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` intent & `expo-dev-client` debug permissions (`SYSTEM_ALERT_WINDOW`, `allowBackup="true"`) risk Play Store rejection; (5) R8/minify is disabled (~88 MB debug-signed APK instead of shrunk signed `.aab`) with no native crash SDK. |

### What Already Works Well (Do Not Discard)
1. **Shared Production Core (`mobile/src/core/`):** Cleanly ports 32 Supabase services, case mapping, pagination, PII scrubbing (`scrubPii.ts`), feature catalogs (`businessPackages.ts`, `sellerFeatures.ts`), deep-link parser, and offline action queue without browser globals.
2. **Real Native Map & Camera Foundation:** Uses genuine `@maplibre/maplibre-react-native` (`MapLibreView.tsx`) instead of static mocks, `expo-camera` QR scanning, `expo-location` + `expo-task-manager` foreground-service background tracking with prominent disclosure modal (`BackgroundLocationDisclosureModal`), and `react-native-qrcode-svg` UPI QR rendering.
3. **Visual Parity Progress:** Living Sky (`AmbientSky`, `useAmbientTheme`), `StreetScene`, `BrandLockup`, `StrytTabBar` with raised `(+)` Create sheet, Instagram-style profile/storefront headers, 5-step `DeliveryTrackCard`, and console `ConsoleBottomBar` now align visually with [`src/index.css`](../../../src/index.css).
4. **Realtime & Chat Parity:** `ChatThreadScreen` supports Supabase Realtime message streaming, typing indicators, older-message pagination, photo upload, `LiveLocationBubble`, `STORY_REPLY` quotes, and block/report actions.

---

## 2. Critical Production & Distribution Blockers (P0 — Must Fix First)

### P0-1. Signing Keystore, Firebase SHA-1 & Play `versionCode` Alignment
- **Current Defect:**
  - [`mobile/android/app/build.gradle`](../../../mobile/android/app/build.gradle) configures `buildTypes.release` to sign with `signingConfigs.debug` (`mobile/android/app/debug.keystore`, SHA-1 `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`).
  - [`mobile/android/app/google-services.json`](../../../mobile/android/app/google-services.json) only authorizes 5 registered certificates (including [`android/app/stryt-release.keystore`](../../../android/app/stryt-release.keystore) SHA-1 `d5b9aabf79c3db47c23e1e97226889e389e73171`). Because `5E:8F:16...` is unregistered, **Google Sign-In fails (`DEVELOPER_ERROR`)** and **Firebase Phone Auth fails Play Integrity / App Check** (*"Couldn't complete the security check"*).
  - *Note:* During audit diagnostics, two code defects in [`mobile/src/core/native/nativeAuth.ts`](../../../mobile/src/core/native/nativeAuth.ts) (`googleIdToken` vs `firebaseToken` passed to `supabase.auth.signInWithIdToken`, and empty SMS code passed on instant verification) were already patched and verified in TS/unit tests; rebuild awaits keystore alignment.
  - [`mobile/android/app/build.gradle`](../../../mobile/android/app/build.gradle) hardcodes `versionCode 1` and `versionName "1.0.107"`, while Google Play already ships `versionCode 160` (`versionName 1.0.109`). Play Console rejects `versionCode <= 160`, and Play Store overwrites local `versionCode=1` installs.
- **Required Fix:**
  - Port release `signingConfigs.release` in [`mobile/android/app/build.gradle`](../../../mobile/android/app/build.gradle) from [`android/app/build.gradle`](../../../android/app/build.gradle) (`RELEASE_STORE_PASSWORD` / `RELEASE_KEY_PASSWORD` / CI `-Pandroid.injected.signing.*`) using [`android/app/stryt-release.keystore`](../../../android/app/stryt-release.keystore) (never commit passwords).
  - Add debug SHA-1/SHA-256 to Firebase Console (`zetax-52843`) and refresh `mobile/android/app/google-services.json` so dev APKs also work for OTP & Google Sign-In.
  - Inject monotonic `-PstrytVersionCode` (> `160`) and sync `versionName` (`1.0.109`+) from [`package.json`](../../../package.json).

### P0-2. Push Notification Channel Mismatch (Background FCM Silently Dropped)
- **Current Defect:**
  - [`supabase/functions/send-push/index.ts`](../../../supabase/functions/send-push/index.ts) dispatches Android FCM payloads targeting `channel_id: "stryt_default"` and `channel_id: "stryt_silent"`.
  - [`mobile/src/core/native/pushNotifications.ts`](../../../mobile/src/core/native/pushNotifications.ts) only creates Android channel `"default"`, and [`mobile/android/app/src/main/AndroidManifest.xml`](../../../mobile/android/app/src/main/AndroidManifest.xml) omits `<meta-data android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="stryt_default"/>` (unlike Capacitor's [`AndroidManifest.xml`](../../../android/app/src/main/AndroidManifest.xml)).
  - On Android 8+ (API 26+), notifications targeting an unregistered channel ID are silently dropped by the OS when the app is backgrounded or killed.
- **Required Fix:**
  - Register `"stryt_default"` (`AndroidImportance.HIGH`) and `"stryt_silent"` (`AndroidImportance.LOW`, sound disabled) in [`pushNotifications.ts`](../../../mobile/src/core/native/pushNotifications.ts).
  - Declare `com.google.firebase.messaging.default_notification_channel_id` = `stryt_default` in [`mobile/android/app/src/main/AndroidManifest.xml`](../../../mobile/android/app/src/main/AndroidManifest.xml).
  - Test push delivery end-to-end across foreground, backgrounded, and cold-killed app states (`onPushNavigate` routing on tap via `Notifications.getLastNotificationResponseAsync()` on cold launch!).

### P0-3. Play Store Policy & Android Manifest Security Hardening
- **Current Defects Observed in `mobile/`:**
  1. **Restricted Battery Intent:** [`mobile/src/core/native/nativeAppSettings.ts`](../../../mobile/src/core/native/nativeAppSettings.ts) invokes `"android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"`. Google Play strictly restricts this intent/permission to allowlisted categories (as documented in Capacitor's [`BatteryOptimizationPlugin.java`](../../../android/app/src/main/java/in/stryt/app/BatteryOptimizationPlugin.java) and [`android/app/src/main/AndroidManifest.xml`](../../../android/app/src/main/AndroidManifest.xml)).
  2. **Dev Tooling Shipped in Release:** [`mobile/package.json`](../../../mobile/package.json) includes `"expo-dev-client"`, [`mobile/android/gradle.properties`](../../../mobile/android/gradle.properties) enables `EX_DEV_CLIENT_NETWORK_INSPECTOR=true`, and [`mobile/android/app/src/main/AndroidManifest.xml`](../../../mobile/android/app/src/main/AndroidManifest.xml) includes `android.permission.SYSTEM_ALERT_WINDOW` and deep-link scheme `exp+stryt`.
  3. **Backup & PII Leakage Risk:** `android:allowBackup="true"` in `mobile`'s `AndroidManifest.xml` backs up AsyncStorage Supabase tokens & PII unless disabled (`android:allowBackup="false"` and `android:fullBackupContent="false"`, matching Capacitor).
  4. **Missing `<queries>` Package Visibility (Android 11+):** `mobile`'s `AndroidManifest.xml` omits `<intent>` `<queries>` for `upi` (`upi://pay`) and `tel`, breaking external UPI app launch checks and dialer resolution on API 30+.
  5. **Incomplete Verified HTTPS App Links:** `mobile/app.config.ts` only lists 7 `pathPrefix` routes on `stryt.in`, omitting `www.stryt.in` and routes (`/track/`, `/u/`, `/my-stay`, `/chats`, `/appointments`, `/notifications`), and requires `/.well-known/assetlinks.json` parity for Play App Signing SHA-256.

### P0-4. Console Authorization & Hat Isolation Guards Missing at Route Layer
- **Current Defect:** In [`src/App.tsx`](../../../src/App.tsx), Business & Provider consoles sit inside strict route guards (`BusinessAccessGuard`, `RequireScope`, `RequireOwner`, `RequireBusinessDeliveryMember`, `SellerFeatureGuard`, `ProviderAccessGuard`, `RequireDeliveryAgent`). In [`mobile/src/navigation/RootNavigator.tsx`](../../../mobile/src/navigation/RootNavigator.tsx), all console screens are registered flat in `Stack.Navigator` without route guards—a revoked delegate or non-delivery teammate arriving via deep link or stack navigation bypasses scope enforcement at the screen boundary (leaving enforcement solely to RLS failures or partial screen checks).
- **Required Fix:** Implement shared RN guard wrappers (`BusinessGuard`, `ScopeGuard`, `OwnerGuard`, `SellerFeatureGuard`, `ProviderGuard`, `DeliveryAgentGuard`) enforcing access parity across both [`RootNavigator.tsx`](../../../mobile/src/navigation/RootNavigator.tsx) and [`deepLinkRouter.ts`](../../../mobile/src/navigation/deepLinkRouter.ts).

### P0-5. Release Packaging (R8, AAB, Native Crash Reporting & OTA)
- **Current Defects:**
  - `android.enableMinifyInReleaseBuilds=false` produces an ~88 MB unoptimized APK; Google Play requires signed **`.aab`** (`bundleRelease`) with R8 minification & resource shrinking verified against Hermes, MapLibre, Firebase, and Google Sign-In keep rules.
  - [`mobile/src/core/lib/sentry.ts`](../../../mobile/src/core/lib/sentry.ts) only inserts scrubbed JS errors into `client_errors`; `@sentry/react-native` (or Crashlytics) is missing, leaving native Kotlin/Java/C++ crashes, OOMs, and ANRs invisible.
  - `expo-updates` is disabled (`ENABLED="false"` in `AndroidManifest.xml`), leaving mobile without an OTA patch channel analogous to Capacitor's `@capgo/capacitor-updater` + [`app-update`](../../../supabase/functions/app-update/index.ts).

---

## 3. Complete Screen-by-Screen & Feature Parity Audit (Web vs `mobile/`)

### A. Missing or Unrouted Screens (Exist in `src/App.tsx`, Absent in `mobile/`)

| Web Screen (`src/screens/`) | Route(s) | Current State in `mobile/` | Impact / Required Action |
| :--- | :--- | :--- | :--- |
| `BusinessProfileHub` (+ Preview) | `/business/:id/manage/profile`, `/profile/preview` | Missing | Build profile hub + live customer-preview toggle in Business Console. |
| `ProfileEditor` | `/business/:id/manage/edit-profile` | Merged partially into `BusinessSettings` | Build full storefront editor (cover upload, gallery, category, GPS `LocationPicker`, WhatsApp, UPI, bio, open hours). |
| `BroadcastRadius` | `/business/:id/manage/broadcast` | Missing | Build alert/offer radius & reach configuration screen. |
| `BusinessPortfolio` | `/business/:id/manage/portfolio` | Missing | Build shop work gallery uploader & captions manager. |
| `BusinessStoreHub` & `BusinessHub` | `/manage/store`, `/manage/business` | Missing | Align submenu grouping with Business Console Dial (`BusinessManageLayout`). |
| `BusinessRequests` | `/business/:id/manage/requests` | Missing (only Explore shows requests) | Build incoming street asks matched to the business's category/radius + quick-propose CTA. |
| `TeamMyDeliveries` | `/business/:id/manage/my-deliveries` | Missing | Dedicated team-member delivery queue (distinct from Owner dispatch view). |
| `ProfileCommunity` (`Business` / `Provider`) | `/business/:id/manage/community`, `/provider/:id/manage/community` | Missing | Build official storefront/pro posts & announcements feed + composer. |
| `ProviderProfileHub` & `ProviderProfileEditor` | `/provider/:id/manage/profile`, `/edit-profile` | Merged minimally into `ProviderSettings` | Build full provider bio, travel radius map, skills selector, avatar/cover editor & preview mode. |
| `ProviderPortfolio` & `ProviderInventory` | `/provider/:id/manage/portfolio`, `/inventory` | Missing | Build work photos showcase + materials/parts inventory alerts for pros. |
| `TrackingPage` | `/track/:token` | `deepLinkRouter.ts` exits to external browser | Build native live delivery/agreement tracking screen with MapLibre live rider pin + status timeline. |
| `CommunityActivity` | `/community/activity` | Merged lightly into `MyActivity` | Build dedicated street community engagement summary & filter view. |
| `LegalIndex` & full `LegalDoc` | `/legal`, `/legal/:slug` | Stubbed (`56` lines: 3 brief summaries + external browser link) | Bundle full [`legal/`](../../../legal/README.md) Markdown docs offline inside RN app. |
| `GuideIndex` & `GuideDoc` | `/guide`, `/guide/:slug` | Completely missing | Bundle & render full [`guide/`](../../../guide/) User Guide & FAQ offline. |
| `AdminPanel` / `AdminLogin` | `/admin`, `/admin/login` | Intentionally Web-only (confirmed) | Keep web-only per [`REACT_NATIVE_MIGRATION_PLAN.md`](./REACT_NATIVE_MIGRATION_PLAN.md). |

---

### B. Feature-Depth Parity Gaps Inside Existing `mobile/` Screens

1. **Storefront Detail (`BusinessDetailScreen.tsx` — 765 lines vs Web 1,751 lines):**
   - **Missing Storefront Tabs:** Web has `Catalog`, `Posts` (`ProfilePostsGrid`), `Work` (`BusinessPortfolio`), `About`, `Reviews`, `Mine` (`CompactOrderCard` order/payment history at this business). Mobile only has `catalog | about | qna | reviews`.
   - **Missing Storefront Modals/Sheets:** Interactive full-screen `PhotoViewer` gallery, `ShareCard` & `ShareToChatSheet`, `ReportSheet`, `AddToListSheet`, `QueuePaymentSheet`, `WalkInPaySheet`, and loyalty stamps card UI.
   - **Direct UPI App Launcher:** `PaymentMethodPanel` renders UPI QR + "Copy UPI ID" but lacks an **"Open UPI App (GPay / PhonePe / Paytm)"** `upi://pay` button (`Linking.openURL` + `<queries>` in manifest).
   - **Checkout Parity:** Missing `CartCheckoutSheet` real-time stock checks/clamping, delivery fee & minimum-order/free-delivery thresholds preview, delivery time windows (`ASAP` vs slot picker), and `LocationPicker` delivery pin drop.
   - **Embedded `MiniMap`:** Absent on `About` tab (currently jumps directly to external Google Maps).

2. **Service Provider Detail (`ProviderDetailScreen.tsx` — 376 lines vs Web 1,117 lines):**
   - Missing **Work Portfolio** gallery, **Posts** tab, **Share / Report** sheets, **Availability calendar & `slotBlockService` + `bookedSlots` real slot solver** (mobile currently hardcodes static time chips), and embedded `MiniMap`.

3. **Home Screen (`HomeScreen.tsx` — 900 lines vs Web 1,171 lines):**
   - **`StoryViewerModal` is view-only:** Shows one image + caption + close button. Missing story auto-advance progress bars, next/prev tap zones, emoji reactions, inline reply-to-chat, viewer list (own stories), **Delete story**, and **Mute author** button (the unblock/unmute screen `MutedStories` exists in settings, so mute action in `StoryViewerModal` is needed to pair with it).
   - **Missing Home Modules:** `RecentlyViewedRail` (`recentlyViewed.ts` exists in core but is not wired), first-run automatic `StartupLocation` prompt flow on launch, `BatteryOptimizationSheet` explainer, `UserProfileSheet` quick drawer, and **RecentHatsNotifications** badge across owned businesses/provider profiles.
   - **Bulk Card Navigation:** `Bulk & group buys` card routes to `CommunityHub` root instead of `CommunityHub` filtered to Deals view (parity with `/community-hub?view=deals`).

4. **Interactive Map (`MapViewScreen.tsx` — 327 lines vs Web `MapView/` ~2,980 lines across 11 subfiles):**
   - Missing **"Search this area" button** triggered on map drag/pan (`regionDidChange`), **custom avatar/category cluster pins (`AvatarPin`)**, **open-now / delivery / verified filter drawer**, **`LocationPinDrop` drag picker**, and **rich preview cards** inside the carousel (thumbnail, open status, rating, distance, quick CTA).

5. **Community & Social (`CommunityScreens.tsx` — 505 lines for 5 screens vs Web ~4,000+ lines):**
   - **`CommunityHubScreen`:** Missing post Like / Bookmark / Share / Report buttons directly on cards, comment preview count actions, and view switcher (`Feed` vs `Bulk Deals` tab).
   - **`CommunityPostDetailScreen`:** Missing **nested threaded replies (`CommentRow`)**, reply-to-comment, **Helpful / Best Answer** marking, Like toggle on post/comments, Share/Report, and author **Edit / Delete Post (`EditPostSheet`)**.
   - **`CommunityComposeScreen`:** Missing **Recommendation entity picker (`ListingPickerSheet`)**, **anonymous posting option**, **multi-image attachments**, **expiry / location pin**, and **poll choice limits matching web**.
   - **`StoryComposeScreen`:** Single gallery photo only — missing direct camera capture, sticker/text overlay styling or background gradient cards for text stories, and CTA selector.
   - **`PublicProfileScreen`:** Header stats look right, but lacks the body below the header (**Posts**, **Asks**, **Badges** tabs + **Report / Block User** controls).

6. **PG Stay & Landlord Management (`MyStayScreen` & `PgResidentsManagerScreen`):**
   - `MyStayScreen` lacks **PG Warden Notices / Announcements** board (`pgService` / web `MyStay.tsx`).
   - `PgResidentsManagerScreen` lacks **Bed label (`bedLabel`)** field & **Due Day** selector in Add/Edit resident form, **Broadcast Notice** composer, and **Edit resident** flow.

7. **Merchant & Provider Consoles (`BusinessOperationsScreens.tsx`, `BusinessGrowthScreens.tsx`, `ProviderConsoleScreens.tsx`):**
   - `HoursEditorScreen`: Plain single text input instead of **7-day `WeeklyHoursEditor`** (open/closed toggle + start/end hours per weekday + break splits).
   - `BusinessAppointmentsScreen`: Missing date/search filters, order line-item qty details, customer phone quick-call button, ETA prompt modal, and payment receipt reference view.
   - `BusinessDeliveriesScreen` & `DeliveryConsoleScreen`: Missing embedded **`DeliveryLiveMap`** (live rider + shop + dropoff pin map using `MapLibreView` — web uses `DeliveryLiveMap`), cash settlement confirmation history, and delivery batch assignment map view.
   - `BulkDealsManagerScreen`: Missing multi-tier volume discounts UI (`add tier`), campaign expiry picker, cover photo upload, and detailed ledger in `BulkDealDetail`.
   - `ManageDashboardScreen`: Missing `SetupChecklist` progress tracker matching web dashboard.

8. **Requests, Proposals & Agreements (`RequestsAndAgreementsScreens.tsx` — 582 lines vs Web 3,415 lines):**
   - `AskCompose`: Missing **photo uploads** on request creation & **location pin picker**.
   - `AgreementScreen`: Missing **Cancel / Dispute agreement**, milestone edits, and **UPI app direct launcher (`upi://pay`)**.
   - `UserOnboardScreen`: Merged 4-step view works smoothly, but lacks interactive map **`LocationPinDrop`** (relies on GPS button or manual area search sheet).

9. **UX Polish & Mobile Ergonomics:**
   - **No Native Zoomable Photo Lightbox (`PhotoViewer`):** Business covers, portfolio items, chat images, and community post images cannot be pinched/zoomed full-screen.
   - **Button `title` vs `label` Normalization:** `Button` supports both props (`label ?? title`), yet mixed usage across screens creates inconsistency when migrating to icon/loading states.
   - **Android Hardware Back Button:** Consoles (`BusinessHome`, `ProviderHome`, `DeliveryConsole`) need deterministic Android `BackHandler` behavior so back inside a console returns cleanly within the active hat or switches back cleanly without jumping unexpectedly across customer stacks.

---

## 4. Architecture & Release Roadmap to Public Play Launch

### Phase A — Critical Unblockers (Auth, Push, Security, Play Policy) — *Est. 2–3 Days*
1. **Fix Signing & Play Version Codes (`mobile/android/app/build.gradle`):**
   - Wire `signingConfigs.release` to read `android/app/stryt-release.keystore` via environment/Gradle properties (mirroring [`android/app/build.gradle`](../../../android/app/build.gradle)).
   - Add debug keystore SHA-1/SHA-256 to Firebase Console (`zetax-52843`) and refresh `mobile/android/app/google-services.json`.
   - Parameterize `-PstrytVersionCode` (`> 160`) and sync `versionName` cleanly.
   - Re-verify **Phone OTP** (`firebase-phone-auth` Edge Function), **Google Sign-In**, and **Staff Email Sign-In** on physical hardware via ADB.
2. **Fix Silent Push Delivery (`pushNotifications.ts` + `AndroidManifest.xml`):**
   - Register `"stryt_default"` (`HIGH`) & `"stryt_silent"` (`LOW`) channels; add manifest `<meta-data>` default channel `stryt_default`.
   - Handle cold-start notification tap via `Notifications.getLastNotificationResponseAsync()` -> `navigateFromDeepLink()`.
3. **Play Compliance & Release Sanitization:**
   - Strip `"expo-dev-client"` plugin on non-dev builds (conditional `APP_VARIANT=production` in `app.config.ts`), set `EX_DEV_CLIENT_NETWORK_INSPECTOR=false`, remove `SYSTEM_ALERT_WINDOW` and `exp+stryt` scheme in production manifests.
   - Set `android:allowBackup="false"` and `android:fullBackupContent="false"`.
   - Replace `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` in `nativeAppSettings.ts` with `ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS` (no restricted Play permission).
   - Add `<queries>` for `upi` and `tel` intents; expand HTTPS App Links (`stryt.in` + `www.stryt.in` paths) & update `assetlinks.json`.
4. **Native Observability & Release Build (`AAB` + R8):**
   - Integrate `@sentry/react-native` wired with `scrubErrorReport` (`scrubPii.ts`) + native crash reporting.
   - Enable `android.enableMinifyInReleaseBuilds=true` & `shrinkResources=true`, add ProGuard keep rules (Hermes, MapLibre, Firebase, GoogleSignin), verify `./gradlew bundleRelease` produces a lean signed `.aab`.

---

### Phase B — Console Security Guards & Customer Web-Parity Flows — *Est. 5–7 Days*
1. **Enforce Console & Hat Guards:** Add `BusinessAccessGuard`, `RequireScope`, `RequireOwner`, `RequireBusinessDeliveryMember`, `SellerFeatureGuard`, `ProviderAccessGuard`, and `RequireDeliveryAgent` wrappers around routes & deep links.
2. **Payment & Storefront Parity:**
   - Add `upi://pay` app-launch action + UTR verification to `PaymentMethodPanel`.
   - Upgrade `BusinessDetailScreen` to 6 web-matched tabs (`Catalog`, `Posts`, `Work`, `About`, `Reviews`, `Mine`), `MiniMap`, delivery fee/min-order/window checkout, `ShareCard`, `ReportSheet`, `AddToListSheet`, `QueuePaymentSheet`, `WalkInPaySheet`, loyalty card UI, and full-screen `PhotoViewer`.
   - Upgrade `ProviderDetailScreen` with Work portfolio, Posts, and live availability solver (`slotBlockService` + `bookedSlots`).
3. **Home, Stories & MapView Upgrade:**
   - Upgrade `StoryViewerModal` to full interactive multi-story experience (progress bars, prev/next tap, emoji reactions, story-reply-to-chat, viewer counts, mute author, delete own story).
   - Upgrade `MapViewScreen` with **"Search this area"** pan trigger, avatar/cluster markers, rich preview cards, full filter sheet, and interactive `LocationPinDrop`.
   - Wire `RecentlyViewedRail` & automatic first-run `StartupLocation` prompt in `HomeScreen`.
4. **Community Completeness:** Split `CommunityScreens.tsx` into modular screens parity-matched to web (`CommunityHub`, `CommunityPostDetail` with nested comments & best answer, `CommunityCompose` with recommendation tags/anonymous/multi-photo, `EditPostSheet`, `CommunityActivity`, tabbed `PublicProfile`).

---

### Phase C — Full Seller / Provider / PG / Rider Console Parity — *Est. 5–7 Days*
1. **Build Missing Console Sub-Screens:**
   - Business: `BusinessProfileHub` (+ Preview), `ProfileEditor`, `BroadcastRadius`, `BusinessPortfolio`, `BusinessStoreHub`, `BusinessHub`, `BusinessRequests`, `TeamMyDeliveries`, `BusinessCommunity`, plus `SetupChecklist` in `ManageDashboard` and **7-day `WeeklyHoursEditor`** in `HoursEditor`.
   - Provider: `ProviderProfileHub` (+ Preview), `ProviderProfileEditor`, `ProviderPortfolio`, `ProviderInventory`, `ProviderCommunity`.
   - `BulkDealsManager`: Add tiered bulk pricing rows, expiry controls, and cover photo upload.
   - `PgResidentsManager` & `MyStay`: Add `bedLabel`, `dueDay`, edit resident, and Warden Notice Board composer/feed.
2. **Embedded Live Tracking Maps:**
   - Build shared `DeliveryLiveMap` component (`MapLibreView`) inside `DeliveryConsoleScreen`, `BusinessDeliveriesScreen`, `MyAppointmentsScreen` delivery tracker, `SafetyHubScreen`, and new in-app **`TrackingPage`** screen (`/track/:token`).
3. **Offline Legal & User Guide + OTA Updates:**
   - Bundle [`legal/`](../../../legal/README.md) and [`guide/`](../../../guide/) Markdown files offline into `LegalIndex`, `LegalDocScreen`, `GuideIndex`, and `GuideDocScreen` (`--no-browser-dependency` baseline).
   - Evaluate & configure `expo-updates` (or EAS Update channel `production`) for instant JS hotfixes parity with Capacitor's OTA updates.

---

### Phase D — Automated QA, Device Matrix & Public Play Rollout — *Est. 3–4 Days*
1. **Expand Automated Tests Beyond `8` Core Unit Tests:**
   - Add Jest + `@testing-library/react-native` tests covering auth state transitions, `BusinessDetail` checkout math, `AccountGate`, `ScopeGuard` denial, and deep-link routing.
   - Create Maestro E2E flows run against emulator/physical device: Phone OTP + Google auth, Guest exploration, Request -> Proposal -> Agreement -> UPI Payment, Chat + photo upload, Storefront queue/order, Delivery Duty + Background GPS toggle.
2. **CI/CD Workflow Parity:** Add `.github/workflows/mobile-android.yml` running `npm run typecheck`, `npm test`, and release `.aab` verification (kept decoupled from web `npm run verify` until team promotes RN as primary).
3. **Google Play Console Production Checklist:**
   - Prepare Store Listing / Data Safety / Privacy Policy / Account Deletion URL synchronization.
   - Verify Background Location permission video & reviewer demo notes (Delivery Rider + Safety My People Live Share).
   - Internal Testing track -> Closed Test track (verify upgrade path over existing Capacitor `versionCode 160` -> RN `versionCode >= 161` preserves or cleanly migrates auth/session UX) -> Staged Production Rollout (10% -> 50% -> 100%).

---

## 5. Pre-Distribution CTO Go / No-Go Sign-Off Gate

No public `.aab` upload may proceed until **every checkbox** below passes on a **release-signed, R8-shrunk APK/AAB** installed on physical hardware:

- [ ] **Auth:** Phone OTP (SMS + auto-verify), Google Sign-In, Staff Terminal Login (`BusinessLogin`), and Logout/Re-login succeed on release build signed with production keystore.
- [ ] **FCM Push:** Foreground banner, background tray notification (`stryt_default`), silent sync (`stryt_silent`), and cold-start tap navigation open the exact target screen.
- [ ] **Maps & GPS:** `MapLibreView` renders tiles cleanly offline-resilient, `LocationPinDrop` saves accurate coordinates, and Rider/Safety background location runs stably across screen-lock with persistent notification and no Play-banned permissions.
- [ ] **UPI & Commerce:** `upi://pay` launches installed GPay/PhonePe/Paytm cleanly via `<queries>`, UTR claims update Realtime on Merchant Payments/Appointments/PG Dues/Agreements, and Delivery QR/OTP proof saves & completes stops.
- [ ] **Console Guards:** Revoked or scoped team members (`business_access_sessions`) cannot open owner-only (`RequireOwner`) or ungranted screens even via deep link.
- [ ] **Release Hygiene:** Zero `expo-dev-client` / `SYSTEM_ALERT_WINDOW` / `allowBackup=true` / `EX_DEV_CLIENT_NETWORK_INSPECTOR` in release manifest/build, native crashes visible in Sentry, ProGuard/R8 verified, `versionCode > 160`.
