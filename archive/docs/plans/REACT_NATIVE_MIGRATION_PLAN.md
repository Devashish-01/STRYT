# STRYT — Side-by-Side React Native Implementation Plan

> **Status:** **Code-Complete for Public Manual Android Testing (Phases 0–4 + CTO Audit Verified)**  
> Dedicated Expo SDK 58 Prebuild (CNG + strict TypeScript) app implemented side-by-side in [`mobile/`](../../../mobile/package.json) while keeping the existing Vite + Capacitor 8 web/mobile app (`src/`, `android/`, `ios/`) untouched. Local TypeScript (`tsc --noEmit`), Node core unit tests (`8/8`), Expo Android Prebuild (`in.stryt.app`), and full Metro/Hermes Android bundling (`4672 modules`, `.hbc`) pass. Final binary APK/AAB compilation awaits operator provisioning of `mobile/.env`, `mobile/google-services.json`, and JDK/Android SDK or EAS Cloud Build (`mobile/eas.json`).

> **Goal:** Build a native React Native client for Android & iOS in [`mobile/`](../../../mobile/) sharing the live Supabase backend (PostgreSQL/PostGIS, RLS, Realtime, Storage, and 11 Edge Functions) via a self-contained core layer (`mobile/src/core/`), without altering `src/` or interrupting ongoing web and Play Store releases.

---

## 1. Architecture & Coexistence Principles

1. **Zero Disruption to Web / Capacitor (`src/`):** No files under [`src/`](../../../src/App.tsx) are modified or coupled to Metro/React Native. Root ESLint excludes `mobile/`, and `mobile/` keeps its own dependencies, TypeScript config, and verification commands.
2. **100% Shared Backend (`supabase/`):** All `103` public tables, `3` views, PostGIS RPCs, RLS policies, Realtime channels, and `11` Edge Functions in [`supabase/functions/`](../../../supabase/functions/) remain the single source of truth.
3. **Self-Contained Core in `mobile/src/core/`:** Domain types ([`src/types/`](../../../src/types/index.ts)), case mapping, error/pagination helpers, PII scrubbing, feature flags, state machines, and pure async services are ported cleanly into `mobile/src/core/` behind platform adapters (`storage`, `linking`, `device`, `location`, `authBridge`) with zero browser globals (`window`, `document`, `localStorage`, `sessionStorage`).
4. **Expo Prebuild (CNG + Dev Client):** Custom native SDKs (Firebase Auth, MapLibre GL Native, Background Geolocation Foreground Service, VisionCamera QR, FCM/Notifee) require development builds generated via Prebuild rather than Expo Go.

---

## 2. Capacitor 8 → React Native Capability Mapping

| Capability | Web / Capacitor (`src/`) | React Native (`mobile/`) |
| :--- | :--- | :--- |
| **Runtime & Build** | Vite + Capacitor 8 (`@capacitor/core`) | Expo SDK (Prebuild / Development Builds, TypeScript strict) |
| **Supabase Client** | [`src/lib/supabaseClient.ts`](../../../src/lib/supabaseClient.ts) | `mobile/src/core/supabaseClient.ts` (`react-native-url-polyfill` + `AsyncStorage`) |
| **Google & Phone Auth** | [`src/lib/nativeAuth.ts`](../../../src/lib/nativeAuth.ts) (`@capacitor-firebase/authentication`) | `@react-native-firebase/auth` + `@react-native-google-signin/google-signin` → `signInWithIdToken` |
| **Maps** | `maplibre-gl` (`MapView`) + `leaflet` (`DeliveryLiveMap`, `LocationPicker`, `MiniMap`, `LiveLocationCard`) | Unified `@maplibre/maplibre-react-native` |
| **Foreground Location** | [`src/lib/nativeGeolocation.ts`](../../../src/lib/nativeGeolocation.ts) | `expo-location` |
| **Background Location** | [`src/lib/backgroundLocation.ts`](../../../src/lib/backgroundLocation.ts) (`@capgo/background-geolocation`) | Background location service + Android foreground service (`LIVE_SHARE_NOTICE`, 12s per-owner throttle, Play disclosure parity) |
| **Push Notifications** | [`src/lib/pushNotifications.ts`](../../../src/lib/pushNotifications.ts) | `@react-native-firebase/messaging` + `@notifee/react-native` → `bind_native_push_token` RPC |
| **QR Scanner & QR Render** | `html5-qrcode` + `qrcode.react` | `react-native-vision-camera` + `react-native-qrcode-svg` |
| **OTA Updates** | `@capgo/capacitor-updater` | `expo-updates` |
| **Observability** | `@sentry/react` + [`src/lib/scrubPii.ts`](../../../src/lib/scrubPii.ts) | `@sentry/react-native` + ported `scrubPii.ts` `beforeSend` |

---

## 3. Phased Delivery Roadmap

### Phase 0 — Scaffolding, Core Adapters & Bootable Shell (Current)
- Scaffold Expo TypeScript project in `mobile/` and isolate root linting (`eslint.config.js`).
- Port design tokens from `:root` in [`src/index.css`](../../../src/index.css) into `mobile/src/theme/tokens.ts`.
- Port core types (`database.types.ts`, domain types), `caseMap`, `supabasePage`, `scrubPii`, `features`, `sellerFeatures`, and `accountGate` FSM into `mobile/src/core/`.
- Build platform storage adapter + RN Supabase client + bootable multi-hat shell (`customer`, `business`, `provider`, `delivery`) + core unit smoke tests.

### Phase 1 — Auth, App Shell & Multi-Hat Navigation
- Native Firebase Phone OTP + Google Sign-In bridged into Supabase `signInWithIdToken`.
- Account gate flow (`DeletionPending`, `TermsAccept`, `UserOnboard`), `AppProvider`, `StartupLocation`, and `PinGateSheet`.
- Multi-hat navigation stacks replacing [`src/lib/hatNavigation.ts`](../../../src/lib/hatNavigation.ts) (`BottomNav` + isolated `Business` / `Provider` / `Delivery` navigators).

### Phase 2 — Customer Discovery, Maps & Realtime Chat
- `Home` (Stories, `TodayRail` + conditional `MyStay` card, nearby feed), `Explore`, `Search`, `AllCategories`, `CategoryListing`, `PlaceDetail`, `CommunityHub`, `CommunityPostDetail`.
- Unified native MapLibre `MapView`, `LocationPicker`, and `MiniMap`.
- `BusinessDetail`, `ProviderDetail`, Q&A, reviews, bookmarks/follows/lists, `Notifications`, `ConversationList`, `ChatThread`, and FCM push token binding.

### Phase 3 — Pillar C Transactions, Live Share & Delivery Logistics
- `AskCompose`, `RequestDetail`, `SubmitProposal`, `AgreementScreen`, `Agreements`, `MyAppointments`, `MyQueues`, `RateScreen`, and `MyStay`.
- Native QR scanning (`VisionCamera`) + UPI/cash verification panels.
- `SafetyHub`, `EmergencyContacts`, `LiveShare`, `DeliveryConsole`, and `DeliveryLiveMap` with Android foreground service and Play Store background-location disclosure compliance.

### Phase 4 — Merchant & Provider Consoles & Release Parity
- `BusinessHome`, `ManageDashboard`, native gesture `QuickDial`, `CatalogManager`, `InventoryAlerts`, `QueueManager`, `BusinessAppointments`, `BusinessDeliveries`, `BusinessPayments`, `LeadsInbox`, `PgResidentsManager`, `BusinessAccess`, `VerificationCenter`, and `BusinessSettings`.
- `ProviderHome`, `ProviderDashboard`, `ProviderAvailability`, `ProviderCatalog`, `ProviderJobs`, `ProviderFindWork`, `ProviderMoney`, `ProviderVerification`, `ProviderSettings`, and `screens/settings/*`.
- Keep Web-only: `AdminPanel` (`/admin`), public `TrackingPage` (`/track/:token`), and static legal/guide web builds.
