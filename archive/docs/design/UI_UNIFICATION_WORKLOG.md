# STRYT Feature Map & Recent Work Log

> Agent onboarding map + change log for **STRYT** (`main`). Every route, screen, shared component, guard, and service listed below reflects the current codebase.

---

## 1. Architecture & Navigation Guards (`src/App.tsx`)

- **Shell & Chrome**: Mobile screens use `.screen` + sticky `BottomNav` on tab routes; desktop (`>= 768px`) renders `DesktopSidebar` alongside `.app-shell-container.has-sidebar`. Global overlays in `App.tsx`: `UserProfileSheet`, `PinGateSheet`, `BatteryOptimizationSheet`, `DeliveryTrackingRunner`, `LiveNotificationBanner`, `LiveShareBanner`, `OfflineBanner`, `NotificationPermissionExplainer`.
- **Route Guards**:
  - `PublicOnlyLayout`: `/`, `/auth/phone`, `/auth/otp`.
  - Un-guarded public info: `/track/:token`, `/admin/login`, `/legal`, `/legal/:slug`, `/guide`, `/guide/:slug`.
  - `GuestOrAuthLayout` *(signed-out browse capped to 1 km radius; writes gated via `useRequireAuth()`)*: `/home`, `/explore`, `/request/:id`, `/business/:id`, `/provider/:id`, `/place/:id`, `/community-hub`, `/community/:id`, `/community/activity`, `/search`, `/categories`, `/category/:id`, `/map`.
  - `ProtectedLayout` *(requires auth + Terms + Onboarding)*: `/profile*`, `/u/:id`, `/notifications`, `/bookmarks`, `/followers`, `/queues`, `/my-activity`, `/account*`, `/settings/*`, `/ask`, `/agreements`, `/agreement/:id`, `/appointments`, `/chats`, `/chat/:id`, `/story/new`, `/community/new`, `/lists`, `/safety*`, `/manage`, `/onboard/*`, `/admin`.
  - `BusinessAccessGuard` + `RequireScope` (`catalog | queue | appointments | leads`) / `RequireOwner` / `RequireBusinessDeliveryMember`: `/business/:id/manage/*`.
  - `ProviderAccessGuard`: `/provider/:id/manage/*`.
  - `RequireDeliveryAgent`: `/delivery`.
- **State & Services**:
  - **Store (`src/store/`)**: `AppProvider.tsx` composes `useAuthSession`, `useCommerceSlice`, `useSocialSlice`, `useGuestLocation`, `useNotificationBadges`, and `useToast` (access via `useApp()`).
  - **Services (`src/services/index.ts`)**: `core/` (`authService`, `userService`, `adminService`, `uploadService`, `supportService`, `aiService`, `proService`, `profileControlService`, `entityPasswordService`), `marketplace/` (`discoveryService`, `businessService`, `providerService`, `catalogService`, `placesService`, `bulkService`, `businessAccessService`, `customPaymentService`), `engagement/` (`communityService`, `socialService`, `requestService`, `appointmentService`, `deliveryService`, `slotBlockService`, `chatService`, `notificationService`, `walletService`, `locationService`, `emergencyService`).

---

## 2. Full Feature Map

| Domain | Routes | Key Screens & UI Components | Logic, Hooks & Services |
|---|---|---|---|
| **Auth, Roles & Switching** | `/`, `/auth/phone`, `/auth/otp`, `/auth/terms`, `/auth/onboard`, `/auth/deletion-pending`, `/account`, `/account/business-access`, `/business-login`, `/manage` | `PhoneEntry`, `OtpVerify`, `TermsAccept`, `UserOnboard` (`BeatFrame`, `BeatHandle`, `BeatIdentity`, `BeatInterests`, `BeatLocation`), `AccountSwitcher`, `HatSwitcherCard`, `PinGateSheet`, `BusinessAccess`, `ManageHub` | `authService`, `profileControlService`, `entityPasswordService`, `loginAcceptance.ts`, `onboardingService.ts` |
| **Home & Ambient Discovery** | `/home` | `Home`, `HomeWordmark`, `AmbientSky`, `StoriesBar`, `NeighborhoodTodayCard`, `MarketplaceFeed`, `SetupChecklist`, `LocationPickerSheet` | `useAmbientTheme`, `useWeather`, `useNeighborhoodToday`, `stories.ts`, `discoveryService` |
| **Explore, Search & Map** | `/explore`, `/search`, `/categories`, `/category/:id`, `/map`, `/place/:id`, `/place/new` | `Explore`, `Search`, `AllCategories`, `CategoryListing`, `PlaceDetail`, `PlaceRequestForm`, `MapView/*` (`MapMarkers`, `AvatarPin`, `MapCarousel`, `MapFilterStrip`, `MapSheet`, `LocationPinDrop`), `RadiusDropdown`, `RadiusSelector`, `ExpandableCardParts`, `businessCards`, `providerCards` | `discoveryService`, `placesService`, `exploreFilter.ts`, `categoryTree.ts`, `useRadiusPresets`, `mapRadiusBounds.ts`, `20261129_discovery_rpc_sort.sql` |
| **Customer & Public Profiles** | `/profile`, `/profile/edit`, `/u/:id`, `/followers`, `/achievements`, `/bookmarks`, `/lists`, `/my-activity` | `Profile`, `ProfileEdit`, `PublicProfile`, `Followers`, `Achievements`, `Bookmarks`, `Lists`, `MyActivity`, `components/profile/*` (`ProfileTopBar`, `ProfileHeader`, `ProfileHighlights`, `ProfileRightNow`, `ProfileTabs`, `ProfileCreateSheet`, `ProfileMenuSheet`, `tabs/*`, `public/*`), `AvatarRing`, `AvatarActionSheet`, `UserProfileSheet`, `ShareCard`, `PhotoViewer` | `useProfileData`, `profileGrid.ts`, `publicProfileHelpers.ts`, `userService`, `socialService`, `publicName.ts` |
| **Business & Provider Storefronts** | `/business/:id`, `/provider/:id` | `BusinessDetail`, `ProviderDetail`, `BizCatalogGrid`, `components/profile/storefront/*` (`StorefrontTopBar`, `StorefrontHeaderCard`, `StorefrontMoreSheet`), `CompactOrderCard`, `MiniMap`, `ReviewSheet`, `ReportSheet`, `AddToListSheet`, `AppointmentSheet`, `CartCheckoutSheet`, `PaymentSheet`, `QueuePaymentSheet`, `WalkInPaySheet`, `CustomPaySheet` | `businessService`, `providerService`, `appointmentService`, `socialService`, `storefrontActions.ts`, `storefrontProfileHelpers.ts`, `businessPackages.ts`, `deliveryTerms.ts`, `availability.ts` |
| **Requests, Proposals, Deals & Queues** | `/ask`, `/request/:id`, `/request/:id/propose`, `/agreements`, `/agreement/:id`, `/appointments`, `/queues`, `/rate/:id` | `AskCompose`, `RequestDetail`, `SubmitProposal`, `Agreements`, `AgreementScreen`, `MyAppointments`, `MyQueues`, `RateScreen`, `RequestCard`, `RequestsFeedPanel`, `PaymentStatusCard` | `requestService`, `appointmentService`, `walletService`, `agreementMachine.ts`, `appointmentMachine.ts`, `queueMath.ts`, `orderLists.ts` |
| **Community, Stories & Group Buys** | `/community-hub`, `/community/:id`, `/community/new`, `/community/activity`, `/story/new` | `CommunityHub`, `CommunityPostDetail`, `CommunityCompose`, `CommunityActivity`, `StoryCompose`, `CommunityCard`, `PostSummaryRow`, `EditPostSheet`, `CommentRow`, `StoryViewer`, `BulkDealCard`, `BulkOrderSheet`, `GroupBuyClaimPassModal`, `DealUpiSheet` | `communityService`, `socialService`, `bulkService`, `communityTypes.ts`, `commentPolicy.ts`, `feedSort.ts`, `mentions.ts`, `groupBuy.ts` |
| **Business Console (`/manage`)** | `/business/:id/manage/*` (`dashboard`, `business`, `store`, `catalog`, `inventory`, `portfolio`, `hours`, `queue`, `appointments`, `deliveries`, `my-deliveries`, `bulk-deals`, `qna`, `inbox`, `requests`, `profile`, `profile/preview`, `edit-profile`, `broadcast`, `reviews`, `payments`, `verify`, `settings`, `community`, `features`) | `BusinessHome`, `ManageDashboard`, `BusinessHub`, `BusinessStoreHub`, `CatalogManager`, `InventoryAlerts`, `BusinessPortfolio`, `HoursEditor`, `QueueManager`, `BusinessAppointments`, `BusinessDeliveries`, `TeamMyDeliveries`, `BulkDealsManager`, `BulkDealDetail`, `QnaManager`, `LeadsInbox`, `BusinessRequests`, `BusinessProfileHub`, `ProfileEditor`, `BroadcastRadius`, `ReviewsManager`, `BusinessPayments`, `VerificationCenter`, `BusinessSettings`, `BusinessCommunity`, `BusinessFeatures`, `ManageNav`, `ConsoleHeader` | `businessAccessService`, `businessConsoleData.ts`, `capabilities.ts`, `useShopStatus`, `catalogKind.ts`, `businessFeatures.ts` |
| **Provider Console (`/manage`)** | `/provider/:id/manage/*` (`dashboard`, `profile`, `edit-profile`, `availability`, `catalog`, `inventory`, `portfolio`, `inbox`, `jobs`, `find-work`, `money`, `community`, `reviews`, `verify`, `settings`) | `ProviderHome`, `ProviderDashboard`, `ProviderProfileHub`, `ProviderProfileEditor`, `ProviderAvailability`, `ProviderCatalog`, `ProviderInventory`, `ProviderPortfolio`, `ProviderJobs`, `ProviderFindWork`, `ProviderMoney`, `ProviderCommunity`, `ProviderVerification`, `ProviderSettings`, `ProviderManageNav`, `ProviderManageLayout`, `ProviderOverviewLayout` | `providerService`, `slotBlockService`, `providerNavigation.ts`, `providerOverview.ts`, `useProviderStatus`, `providerAppointments.ts` |
| **Delivery & Live Tracking** | `/delivery`, `/track/:token` | `DeliveryConsole`, `TrackingPage`, `components/delivery/*` (`DeliveryLiveMap`, `DeliveryOwnerPanels`, `RiderMission`, `OwnerOrderJourney`, `LeaveAtDoorProof`, `DeliveryAssignControl`, `DeliveryTrackControl`, `DeliveryTrackingModal`, `HandoffCodeInput`) | `deliveryService`, `DeliveryTrackingRunner`, `trackingStore.ts`, `riderQueue.ts`, `backgroundLocation.ts`, `nativeGeolocation.ts` |
| **Chat, Notifications & Live Safety** | `/chats`, `/chat/:id`, `/notifications`, `/safety`, `/safety/contacts` | `ConversationList`, `ChatThread`, `PreSendAttributionBar`, `Notifications`, `NotificationRow`, `NotificationContent`, `SafetyHub`, `EmergencyContacts`, `features/live-share/*` (`LiveLocationCard`, `LiveShareBanner`, `MyPeopleToggle`, `BackgroundLocationDisclosure`), `QrScannerSheet` | `chatService`, `notificationService`, `locationService`, `emergencyService`, `notifications/actions.ts`, `shareSession.ts`, `pushNotifications.ts` |
| **Settings, Support, Legal & Admin** | `/settings/*` (`notifications`, `privacy`, `muted-stories`, `discovery`, `language`, `security`, `location`, `data`), `/support`, `/legal*`, `/guide*`, `/admin*` | `AccountSettings`, `NotificationSettings`, `PrivacySettings`, `MutedStories`, `DiscoverySettings`, `LanguageSettings`, `SecuritySettings`, `LocationSettings`, `DataSettings`, `Support`, `LegalIndex`, `LegalDoc`, `GuideIndex`, `GuideDoc`, `AdminPanel`, `AdminLogin`, `admin/tabs/*`, `UnderReviewNotice` | `adminService`, `supportService`, `accountDeletion.ts`, `lib/i18n/{en,hi,mr}.ts` |

---

## 3. Recent Work Summary (Current Working Tree)

1. **Explore, Radius Sorting & Expandable Cards**
   - Added `in_sort` (`'nearby' | 'rating' | 'new'`) inside `businesses_nearby` and `providers_nearby` (`20261129_discovery_rpc_sort.sql` + `discoveryService.ts`) so sorted views respect radius filtering.
   - Fixed radius picker behavior (`RadiusDropdown`, `RadiusSelector`, `useRadiusPresets`), added `openNow` / `deliveryOnly` / `verifiedOnly` quick filters (`exploreFilter.ts`, `Explore`, `CategoryListing`), and added expandable down-arrow card drawers (`ExpandableCardParts`, `businessCards`, `providerCards`).
   - Added rising `storefront-cart-bar` footer CTA when items are selected in `BusinessDetail`.
2. **Instagram-Style Customer Profile (`/profile`)**
   - Built Living Sky `ProfileTopBar`, `.pf-ig-head` `ProfileHeader` (`AvatarRing`, 3 inline stats, privacy pills, handle claim, Edit/Share/Public View), `ProfileCreateSheet` (with `/ask?returnTo=...` in `AskCompose`), searchable `ProfileMenuSheet`, `ProfileHighlights`, live `ProfileRightNow` strip, sticky `ProfileTabs`, and 4 tab panels (`ProfilePostsGrid`, `ProfileActivityTab`, `ProfileSavedTab`, `ProfileBadgesTab`) across mobile and desktop 2-column layouts.
3. **Public Profile (`/u/:id`) & Story / Media Fixes**
   - Fixed `owner_type` case sensitivity (`user` vs `USER`) in `socialService.ts` (`myStories`, `myHighlights`), added `userStories` / `userHighlights`, and upgraded `userService.publicProfile()` to map full personal post media.
   - Rebuilt `PublicProfile` using `PublicProfileTopBar`, `PublicProfileHeader` (with self-preview **Polish your public profile** checklist), `PublicAsksTab`, `PublicBadgesTab`, and `PublicVisitorSheet` (Share / Block / Report), plus compact clickable `.pf-seller-tag` shop/provider pills on both `ProfileHeader` and `PublicProfileHeader`.
4. **Unified Business & Provider Storefronts (`/business/:id`, `/provider/:id`)**
   - Extracted shared `StorefrontTopBar`, `StorefrontHeaderCard`, `StorefrontMoreSheet`, and `storefrontProfileHelpers.ts` across `BusinessDetail` and `ProviderDetail` (unifying Follow / Message / Pay-or-Vouch buttons, compact `.pf-seller-tags` utility pills, `socialService.activeFor()` live rings, `ProfileHighlights`, scrollable `ProfileTabs`, `ProfilePostsGrid`, and 2-column desktop showcase layouts; removed superseded `BusinessStorefrontIdentity.tsx`).

---

## 4. Verification Commands & Engineering Guardrails

- **Design Tokens & Accessibility**: Zero hardcoded brand colors outside `src/index.css`; all `var(--token)` references checked; i18n keys must exist in `en.ts` and stay symmetric across `hi.ts` and `mr.ts`; every interactive control requires accessible labels/`htmlFor`.
- **Standard Verification Commands** *(latest observed full pass after UI unification edits: `npm run lint`, `npx eslint src tests --max-warnings 0`, `npx vitest run` with `138` files / `1500` tests, and `npm run build` with `5587` modules)*:
  ```powershell
  npm run lint
  npx eslint src tests --max-warnings 0
  npx vitest run
  npm run build
  ```
