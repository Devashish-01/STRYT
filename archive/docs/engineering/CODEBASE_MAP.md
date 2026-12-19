# STRYT — Codebase Map

**Release tools.** [OTA storage](../../../scripts/ota-storage.mjs) validates archive names, signed ZIPs and manifest updates using the same [origin and public key](../../../scripts/ota-config.json) as Capacitor. [The drift checker](../../../scripts/check-migration-drift.mjs) follows literal catalog replacements for zero-argument functions and recognises spacing around SQL delimiters outside quotes. [Regression tests](../../../tests/release-drift.test.ts) cover both comparisons.

**Seller plans.** [Offer validation and import](../../../src/lib/sellerPlans.ts) maps the offline matrix to supported tools. [AdminPlans](../../../src/screens/admin/tabs/AdminPlans.tsx) manages versions, promotion settings and extensions. [SellerPlans](../../../src/components/console/SellerPlans.tsx) handles review and confirmation. [SellerWorkflow](../../../src/components/console/SellerWorkflow.tsx) manages staff schedules and private follow-ups. [Seller plan service](../../../src/services/core/sellerPlanService.ts) calls the database. Set `VITE_SELLER_PLANS_ENABLED=false` to hide the live client integration. This leaves database rules in force.

> **Purpose:** one file to orient anyone (human or AI) before touching the code.
> Read this first to know *where* a feature lives and *what* to update to change it.
>
> **For End-to-End Tracing & LLM Troubleshooting:** See [CODE_GRAPH.md](./CODE_GRAPH.md) for Mermaid flow graphs, DB RPC linkages, PII masking rules, and symptom-to-root-cause decision trees.
>
> **Keep it updated:** whenever you add/rename a **service, screen, route, DB table, or store field**,
> update the matching table below in the same change. Sections are ordered so you can jump straight
> to what you need. Line references use `file.ts:line` and may drift — trust the table, verify the line.


---

## 1. Stack & commands

| | |
|---|---|
| **Framework** | React 18 + TypeScript + Vite |
| **Routing** | react-router-dom v6 (lazy routes) |
| **Backend** | Supabase (Postgres + Auth + RLS + Storage + Realtime) |
| **Maps** | MapLibre GL + Leaflet |
| **Icons** | Phosphor Icons (`@phosphor-icons/react`) |
| **Styling** | Hand-rolled CSS design tokens in `src/index.css` (no Tailwind/UI lib) |
| **Shell** | 480px phone shell (`.app-shell`, `--maxw`) — mobile-first PWA |
| **Side-by-side RN App** | [`mobile/`](../../../mobile/package.json) — Expo Prebuild (TypeScript) native app in parallel development (see [REACT_NATIVE_MIGRATION_PLAN.md](../plans/REACT_NATIVE_MIGRATION_PLAN.md)) |

```bash
npm run dev            # vite dev server
npm run build          # tsc -b && vite build   ← run before shipping; noUnusedLocals is enforced
npm run lint           # check colors, tokens, strings, labels, tsc --noEmit & check-docs
npm run verify         # quality gate: lint, eslint (--max-warnings 0), vitest, build
npm run verify:ci:test # CI test runner (lint, eslint, vitest) without requiring .env
npm run check-docs     # verify root doc rules, links, legacy terms & edge-function docs sync
npm run audit          # playwright e2e
npm run brand:assets   # rebuild app icons, splashes & web icons from archive/brand/
npm run brand:assets -- favicon.ico   # rebuild only the named output files
```

**Always run `npm run verify` (or `npm run build` / `npx tsc --noEmit`) after edits** — the project uses `noUnusedLocals`,
so an unused import fails the build, and all PRs and releases are gated on `verify` in CI.

The website deploys to Azure Static Web Apps through [`.github/workflows/web-deploy.yml`](../../../.github/workflows/web-deploy.yml);
its routes and headers are in [`public/staticwebapp.config.json`](../../../public/staticwebapp.config.json)
(see "Website hosting" in [ARCHITECTURE.md](./ARCHITECTURE.md)).

---

## 2. Boot, routing & shell

| Concern | File | Notes |
|---|---|---|
| Entry | `src/main.tsx` | Mounts `<App/>` inside `<AppProvider>` |
| App + route table | `src/App.tsx` | All routes; `ProtectedLayout` / `PublicOnlyLayout` guards; `TAB_ROUTES` decides when BottomNav shows |
| Global state | `src/store.ts` + `src/store/AppProvider.tsx` | `useApp()` and the context live in `store.ts`; the provider is its own module so neither file exports both a component and a hook (Fast Refresh). Import stays `@/store` |
| Bottom nav | `src/components/BottomNav.tsx` | Home · Map · Create(FAB) · You; the FAB opens the create sheet (Ask / Story / Community) |
| Runtime config | `src/config.ts` | `config.*` (env-driven), default location, preset areas |
| Supabase client | `src/lib/supabaseClient.ts` | `getSupabase()` (throws if env unset), `currentUserId()`, `hasSupabaseEnv` |

**Auth guard flow:** `store.authReady` gates routing so OAuth/magic-link redirects aren't bounced.
`ProtectedLayout` requires `isAuthed`; `PublicOnlyLayout` is for `/`, `/auth/phone`, `/auth/otp`.

---

## 3. Route map (from `src/App.tsx`)

Two main layout guards gate the tree: `PublicOnlyLayout` (bounces OUT if already signed in),
fully-unguarded routes, and `ProtectedLayout` (remembers `returnTo` and bounces to `/login` if signed out). Guest browsing was retired on `2026-12-16` (see `GUEST_MODE_PLAN.md` historical archive).

**Public-only (`PublicOnlyLayout`):** `/` (`Landing` on web, `Splash` on native) · `/login` `Splash` · `/auth/phone` `PhoneEntry` · `/auth/otp` `OtpVerify`

**Fully public / unguarded:** `/track/:token` `TrackingPage` · `/admin/login` `AdminLogin` · `/auth/suspended` `AccountSuspended` ·
`/legal` `LegalIndex` · `/legal/:slug` `LegalDoc` · `/guide` `GuideIndex` · `/guide/:slug` `GuideDoc`

**Protected (`ProtectedLayout`) — customer discovery, profiles & feeds:** `/home` `Home` ·
`/explore` `Explore` · `/requests` → redirects to `/explore?tab=requests` · `/request/:id` `RequestDetail` ·
`/business/:id` `BusinessDetail` · `/provider/:id` `ProviderDetail` · `/place/:id` `PlaceDetail` ·
`/bulk` → redirects to `/community-hub` · `/community/activity` `CommunityActivity` · `/search` `Search` ·
`/categories` `AllCategories` · `/category/:id` `CategoryListing` · `/map` `MapView` ·
`/community-hub` `CommunityHub` · `/community/:id` `CommunityPostDetail`

**Protected (`ProtectedLayout`) — auth-adjacent:** `/auth/terms` `TermsAccept` · `/auth/onboard` `UserOnboard`
(beats in `screens/auth/onboard/`) · `/auth/deletion-pending` `DeletionPending`

**Protected — profile/account:** `/profile` `Profile` · `/profile/edit` `ProfileEdit` · `/notifications` ·
`/bookmarks` · `/followers` `Followers` · `/queues` `MyQueues` · `/my-stay` `MyStay` · `/my-activity` `MyActivity` ·
`/account` `AccountSettings` (hub) · `/account/business-access` `BusinessAccess` · `/settings` → redirects to
`/account` · `/settings/notifications|privacy|discovery|language|security|location|data` (one screen each,
`screens/settings/`) · `/support` `Support`

**Protected — requests / deals / appointments:** `/ask` `AskCompose` · `/place/new` `PlaceRequestForm` ·
`/request/:id/propose` `SubmitProposal` · `/agreement/:id` `AgreementScreen` · `/agreements` `Agreements` ·
`/appointments` `MyAppointments` (customer bookings hub) · `/rate/:id` `RateScreen`

**Onboarding:** `/onboard/business` `BusinessOnboard` · `/onboard/provider` `ProviderOnboard` ·
`/manage` `ManageHub`

**Business console** (`/business/:id/manage/*`, behind `BusinessAccessGuard` + `BusinessManageLayout`):
(index) `BusinessHome` (the console's front door: services grid in the business type's own words, open/closed switch,
what needs a look, suggested features) · `dashboard` `ManageDashboard` (action queue, today, money, setup checklist) ·
`business` `BusinessHub` (all three self-filter for scoped team members, not hard-gated) ·
scope **`catalog`**: `store` `BusinessStoreHub` · `catalog` `CatalogManager` · `inventory` `InventoryAlerts` ·
`portfolio` `BusinessPortfolio` · `hours` `HoursEditor` · scope **`queue`**: `queue` `QueueManager` ·
scope **`appointments`**: `appointments` `BusinessAppointments` · `deliveries` `BusinessDeliveries` (live
agent tracking) · `RequireBusinessDeliveryMember`: `my-deliveries` `TeamMyDeliveries` · scope **`leads`**:
`qna` `QnaManager` · `inbox` `LeadsInbox` · `requests` `BusinessRequests` · scope **`residents`**
(`RequireScope("residents")` + `SellerFeatureGuard`): `residents` `PgResidentsManager` (including `tab=setup` `PgSetupPanel`) · **owner-only**
(`RequireOwner`): `profile` `BusinessProfileHub` · `edit-profile` `ProfileEditor` (`#photos` gallery manager) · `broadcast`
`BroadcastRadius` · `reviews` `ReviewsManager` · `payments` `BusinessPayments` · `bulk-deals`
`BulkDealsManager` · `verify` `VerificationCenter` · `settings` `BusinessSettings` · `community`
`BusinessCommunity` (= `screens/ProfileCommunity.tsx`) · `features` `BusinessFeatures` ("Add features": a catalogue of what
to switch on, ranked for the business's package — `lib/businessFeatures.ts`).

**Business console navigation** (`screens/business/manage/ManageNav.tsx`): three slots — Dashboard · a raised round **Home**
button · Profile. Tap Home = go home (already home = open the dial); hold it or swipe up = the **quick dial**
(`components/console/QuickDial.tsx`, geometry in `lib/quickDial.ts`): a rotary fan of round shortcuts to everything the old
six tabs held, plus Messages/Payments/Hours/Reviews/Add features. What appears, in what order and under what names is
`lib/businessDial.ts` (scope-filtered, package-ordered, package-worded). Shared by Home and Dashboard:
`features/business-home/` (`capabilities.ts`, `useShopOpenToggle.ts`, `featureContext.ts`) and
`components/console/BusinessConsoleHeader.tsx`. Provider console keeps its own `ProviderManageNav`.
_(The Offers feature was removed; the `offers` table remains only as the backing store for Wallet coupons —
Wallet itself is now unrouted, see below. Catalog items support FINITE/INFINITE inventory.)_

**Provider console** (`/provider/:id/manage/*`, behind `ProviderAccessGuard`): `` `ProviderDashboard` ·
`profile` `ProviderProfileHub` · `edit-profile` `ProviderProfileEditor` · `availability`
`ProviderAvailability` · `catalog` `ProviderCatalog` · `inventory` `ProviderInventory` · `portfolio`
`ProviderPortfolio` · `inbox` `LeadsInbox` · `jobs` `ProviderJobs` · `find-work` `ProviderFindWork` ·
`money` `ProviderMoney` · `community` `ProviderCommunity` · `verify` `ProviderVerification` · `settings`
`ProviderSettings`

**Delivery agent console:** `/delivery` `DeliveryConsole` (own hat, behind `RequireDeliveryAgent`,
active `delivery` grant + feature flag) — Active/Assigned/History, multi-stop runs, OTP handoff.
**The whole delivery system, action by action (tables, RPCs, triggers, screens, defects): `archive/docs/engineering/DELIVERY_SYSTEM_AS_BUILT.md`.**

**Safety:** `/safety` `SafetyHub` · `/safety/contacts` `EmergencyContacts` (live location sharing)

**Chat:** `/chats` `ConversationList` · `/chat/:id` `ChatThread`

**Community/social (write actions; the read-only feed/detail routes are listed above under
guest-browsable):** `/story/new` `StoryCompose` · `/stories` → `/my-activity` (reaction notifications link here) · `/community/new` `CommunityCompose` · `/lists` `Lists` ·
`/u/:id` `PublicProfile` · `/achievements` `Achievements`

**Admin:** `/admin` `AdminPanel`

**Catch-all:** unmatched paths → `ContextHomeRedirect` (home of whatever hat — customer/business/provider —
is currently active)

**Deleted — `screens/future-enhancement/`:** the 13 unrouted screens (`Wallet`, `SocietyScreen`,
`SubscriptionManager` / `NewSubscription` / `SubscriptionDetail`, `BusinessProUpgrade`, `Neighborhood`,
`AvailableNow`, `Leaderboard`, `LoyaltySetup`, `Promote`, `PhotosManager`, `StoryComposer`) were removed in
P12 under decision D3, along with `societyService`, which nothing else used. Git history holds them. Re-add a lazy
import + `<Route>` in `App.tsx` to bring one back.

---

## 4. Global state — `useApp()` (`src/store.ts`)

One React context holds session + optimistic social state. Import with `import { useApp } from "@/store"`.

| Group | Fields / actions |
|---|---|
| **User/session** | `user` (`CurrentUser`), `refreshUser()`, `isAuthed`, `authReady`, `signIn()`, `signOut()` |
| **Location** | `area`, `city`, `setArea()` |
| **Roles & context** | `activeRole`, `roles`, `setActiveRole()`, `addRole()`, `activeContext` (`customer`/`business`/`provider` "hat"), `setContext()`, `ownedBusinessIds`, `ownedProviderId` |
| **Bookmarks** | `bookmarks`, `toggleBookmark(type,id)`, `isBookmarked(type,id)` → DB `bookmarks` |
| **Follows** | `follows`, `toggleFollow(type,id,name?)`, `isFollowing(type,id)` → DB `follows` |
| **Social** | `vouched`/`toggleVouch`, `endorsed`/`toggleEndorse`, `meToos`/`toggleMeToo`, `likes`/`toggleLike`, `votes`/`votePoll` |
| **Notify/queue** | `notifySubs`/`toggleNotify(key)`, `queuesJoined`/`joinQueue(id)` |
| **Lists** | `lists`, `createList()`, `addToList()`, `isInAnyList()` → DB `user_lists`/`user_list_items` |
| **Coupons/loyalty** | `savedCoupons`/`toggleCoupon`, `extraStamps`/`addStamp` → `walletService` |
| **Counters** | `unreadCount`/`markAllRead()`/`decrementUnread()`, `chatUnread`/`setChatUnread()` |
| **UI** | `toast`, `showToast(msg)` (2.2s auto-dismiss) |

**Pattern:** most toggles are **optimistic** — update state first, persist async, **revert on failure** + toast.
Follow this pattern for any new social toggle. Personal data hydrates via `hydratePersonalData()` on auth.

---

## 5. Data layer conventions (how services work)

Every service is a plain object of async methods in `src/services/*` and re-exported from `src/services/index.ts`.

**The boundary rules:**
1. Get the client: `const sb = getSupabase();` (`src/lib/supabaseClient.ts`).
2. Get the user: `const uid = await currentUserId();`.
3. **Read →** `toCamel(rows)`; **Write →** `toSnake(payload)`. (`src/lib/caseMap.ts`.) DB is snake_case, app is camelCase.
4. Errors: `throwIfError(error)` or `toApiError(err)`; lists → `toPage<T>()` for `{ data, page }` (`src/lib/supabasePage.ts`).
5. For write tables, whitelist columns with a `COLUMNS` set + `pickColumns()` so unknown keys never break inserts (see `businessService`/`providerService`).

**Consuming in screens** (`src/hooks/useApi.ts`):
```ts
const { data, loading, error, refetch } = useQuery(() => svc.method(id), [id]);
const { mutate, pending } = useMutation((args) => svc.write(args), { onSuccess });
// live tables: useQueryWithRealtime(fn, "table_name", deps, filter?)
```
`useQuery` **swallows errors into `error`** — surface it (ErrorView/toast) or it silently loads forever.

**Mocks:** many services short-circuit demo ids (`b1`, `p1`, `biz_mock_*`, `prov_mock_*`) with canned data —
handy for local dev without a backend. Real ids hit Supabase.

---

## 6. Services index (`src/services/`)

32 files split into `core/` (account/platform), `marketplace/` (discovery + listings + commerce), and
`engagement/` (social + ongoing usage) — see the barrel `src/services/index.ts`, which re-exports every
service so existing `@/services` imports keep resolving unchanged. `appealService` isn't re-exported by
the barrel and is imported by its full subfolder path instead (`@/services/core/appealService`).

**`core/`**

| Service | Responsibility | Key methods | Main tables |
|---|---|---|---|
| `authService` | Phone/OTP + OAuth, ensure `users` row, logout | login/verify/logout | `users`, auth |
| `userService` | Current user profile + owned entities | `me()`, `owned()`, `update()` | `users`, `businesses`, `providers` |
| `uploadService` | File upload to Supabase Storage + client image normalization | `upload(file, folder)`, `isImageFile(file)`, `publicUrl`, `publicPath`, `remove` | Storage buckets |
| `adminService` | Admin panel data | moderation/queries | many |
| `appealService` | Suspended/banned account appeals (not in the barrel — import directly) | `submit`, `mine`, `pending`, `resolve` | appeal tables |
| `proService` | Pro plans + lead packs (`PRO_PLANS`, `LEAD_PACKS`) | plans, purchase | pro/billing |
| `aiService` | AI helpers | — | — |
| `supportService` | Support tickets | submit | support |
| `profileControlService` | Privacy / alias / profile visibility | get/set controls | `users` |
| `entityPasswordService` | Business/provider console passwords (replaced the switch PIN) | `isSet`, `set`, `clear`, `verify` | `users`, `entity_password_attempts` |

**`marketplace/`**

| Service | Responsibility | Key methods | Main tables |
|---|---|---|---|
| `catalogService` | Category taxonomy | `getCategories(kind?)` | `categories` |
| `discoveryService` | Search/feed of businesses+providers | feed/search | `businesses`, `providers` |
| `businessService` | **Business CRUD + storefront** (catalog, photos, `stayProfile`, queue, loyalty, Q&A, analytics, boosts, availability, reviews) | see §7 | `businesses`, `catalog_items`, `queue_*`, `ratings`, `leads` |
| `providerService` | **Provider CRUD + service funnel** (packages, portfolio, availability, leads, analytics, reviews) | see §7 | `providers`, `provider_packages`, `portfolio_items`, `ratings`, `leads` |
| `listingPrivacy` | Explicit public select lists + owner/admin private hydration (`BUSINESS_PUBLIC_COLUMNS`, `PROVIDER_PUBLIC_COLUMNS`) | see §7 | `listing_private_contacts`, `listing_verification_notes` |
| `customPaymentService` | UPI-deeplink custom payment flow (STRYT has no payment-gateway integration — this is the real service; the old `paymentService` stub named in earlier docs no longer exists) | create/track payment intent | payment tables |
| `placesService` | User-submitted places (request/approve a new place listing) | `request`, `createAsAdmin`, `get`, `update` | `places` |
| `bulkService` | Bulk/group-buy deals | `deals`, `dealsForBusiness`, `getDeal`, `createDeal`/`updateDeal`/`deleteDeal`, `quote` | bulk deal tables |
| `businessAccessService` | Delegated business login (team members, scoped access) | `getConfig`, `setLogin`, `login`, `grantTeamMember`, `updateTeamMemberScopes` | `businesses`, access/session tables |
| `pgService` | PG resident roster, consent-first stay invites, monthly rent ledger & tickets | `listResidents`, `listRentDues`, `listTickets`, `upsertResident`, `generateMonthlyRent`, `decideRentPayment`, `myStays`, `myPendingInvites`, `claimRentPayment`, `createTicket` | `pg_residents`, `pg_rent_dues`, `pg_tickets` |

**`engagement/`**

| Service | Responsibility | Key methods | Main tables |
|---|---|---|---|
| `appointmentService` | **Bookings** (create/list/updateStatus) — Supabase table + localStorage fallback | `create`, `listForCustomer`, `listForTarget`, `updateStatus`, `acceptWithEta`, `createWalkInPayment`, `bookedSlots` (per-slot usage), `slotCapacities` | `appointments`, `catalog_items` |
| `deliveryService` | **Home delivery** — agent runs, owner tracking, customer progress | `myDeliveries`, `acceptBatch`/`declineBatch`, `updateBatchPosition`, `assignDelivery`/`assignBatch`, `businessDeliveries` (owner), `myProgress` (customer, no coords) | `appointment_deliveries`, `delivery_batches` |
| `slotBlockService` | Owner-blocked slots/dates (holidays, time off) | `list`, `blockDate`, `blockRecurring`, `unblock` | blocked-slot tables |
| `visitPlanService` | **Regular visits** (`ISSUE-050`): fixed days at a fixed hour; the server books each visit as its own appointment a week ahead (cron `visit-plans-daily` 06:00 IST, `visit-plans-reminders` every 15 min) | `getSettings`/`saveSettings`, `request`, `respond`, `setStatus` (pause/resume/cancel), `update`, `listForCustomer`, `listForTarget`, `visitPlanErrorText` | `visit_plans`, `visit_plan_settings`, `appointments.visit_plan_id`, `appointments.visit_disposition` |
| `liveSpotService` | **Provider posts and stories travel with the provider** (`ISSUE-051`): one approximate spot, app-open only; every call is quietly off on a server without the migration. The sync, consent sheet, dashboard card and labels are in `src/features/provider-spot/` | `status`, `setEnabled`, `update`, `context` | `provider_live_spots`, `platform_switches` |

[Community feed](../../../src/services/engagement/communityService.ts) uses the effective coordinates returned by the discovery functions. [Part navigation](../../../src/lib/partNavigation.ts) treats `/visits` as a customer destination. [Native update checks](../../../src/lib/versionGate.ts) send the platform and verify that an iOS update has a usable Apple listing. [Signed-in staging tests](../../../tests/e2e/critical/release-readiness.spec.ts) cover the new screens and scanning a QR image between accounts.
| `requestService` | Requests, proposals, agreements feed | `feed`, `agreements`, propose | `requests`, `proposals`, `agreements` |
| `communityService` | Community posts/comments/likes | `feed`, `byAuthor`, `like`, `comments`, `addComment` | `community_posts`, `post_likes`, `post_comments` |
| `socialService` | Vouches, endorsements, available-now list | add/remove vouch/endorsement, `availableNow()` | `vouches`, `endorsements`, `providers` |
| `chatService` | 1:1 conversations + messages | `getOrCreate`, send, list | `conversations`, `messages` |
| `notificationService` | In-app notifications | `getUnreadCount`, `markAllRead` | `notifications` |
| `walletService` | Coupons + loyalty stamps | save/unsave coupon, `addStamp` | `user_saved_coupons`, loyalty tables |
| `societyService` | Society/neighborhood groups | CRUD | society tables |
| `subscriptionService` | Recurring subscriptions | CRUD | subscriptions |
| `locationService` | Live location sharing grants (safety feature) | `request`, `respond`, `renew`, `revoke`, `getSharedLocation`, `pendingForMe`, `sharedByMe` | location-grant tables |
| `emergencyService` | Emergency contacts + live share sessions | `candidateContacts`, `listContacts`, `addContact`/`removeContact`, `startShare`/`updateShare`/`stopShare` | contact/share tables |

> If you added a method, add it to the "Key methods" cell. If a service touches a new table, add it to "Main tables".

---

## 7. The two seller roles (business vs provider)

The most-edited area. Both follow the same service+screen shape.

**Shared method names (both services):** `mine` · `get` · `reviews` · `update` · `create` ·
`submitVerification` · `recordView` · `leads` · `analytics` · `addReview` · `setAvailability`.

**`businessService` only:** catalog (`addCatalogItem`/`update`/`delete`), portfolio (`addPortfolio`/`updatePortfolio`/`deletePortfolio`),
photos (`addPhoto`/`deletePhoto`/`setCoverPhoto`), queue (`queue`/`queueOwnerState`/`setQueueSettings`/
`callNextToken`/`serveToken`/`joinQueueToken`), `loyaltyCard`, Q&A (`qna`/`askQuestion`/`answerQuestion`),
`buyBoost`/`activeBoosts`, `recordInteraction`, `submitForReview`. (The `Reservations` screen and its
`reservations`/`setReservation`/`team` stub methods were removed entirely — team access is now
`businessAccessService`, and there's no reservations feature.)

**`providerService` only:** packages (`packages`/`addPackage`/`deletePackage`), portfolio
(`addPortfolio`/`updatePortfolio`/`deletePortfolio`), richer `setAvailability(id, availableNow, hours)`.

**Availability model (both):** presence (`isAvailableNow` + `availableUntil`) is **separate** from bookable
working-hour slots (`hours`/`availabilityNote`). Compute open-state with
`evaluateProviderAvailability(...)` in `src/utils/availability.ts`; generate slots with `generateWorkingSlots(...)`.

---

## 8. Appointments subsystem (fully wired reference feature)

A good template for an end-to-end flow.

| Piece | File |
|---|---|
| Booking sheet (date/slot/package/photo, `onBooked` cb) | `src/components/AppointmentSheet.tsx` |
| Slot generation + open/closed eval | `src/utils/availability.ts` |
| Service (Supabase `appointments` + local fallback) | `src/services/engagement/appointmentService.ts` |
| Customer hub (Upcoming/Past, cancel, reschedule, book-again) | `src/screens/requests/MyAppointments.tsx` |
| Business owner console | `src/screens/business/manage/BusinessAppointments.tsx` |
| Provider owner console (bookings/jobs) | `src/screens/provider/manage/ProviderJobs.tsx` |
| Book buttons | `BusinessDetail.tsx`, `ProviderDetail.tsx` |
| Home entry (tile + upcoming badge) | `src/screens/Home.tsx` |
| Type | `AppointmentRecord`, `AppointmentStatus` in `src/types.ts` |
| DB | `supabase/migrations/20260701_appointments.sql` |

---

## 9. Screens map (`src/screens/`)

**Root / customer:** `AccountSettings`, `Achievements`, `AllCategories`, `Bookmarks`, `BusinessAccess`,
`CategoryListing`, `CommunityActivity`, `CommunityCompose`, `CommunityHub`, `CommunityPostDetail`,
`Explore`, `Followers`, `Home`, `Landing`, `Lists`, `ManageHub`, `MapView/` (folder — see below), `MyActivity`,
`MyQueues`, `Notifications`, `Profile`, `ProfileCommunity`, `ProfileEdit`, `PublicProfile`, `Search`,
`Splash`, `StoryCompose`, `Support`, `TrackingPage`.

**`MapView/`** is a folder, not a file — entry is `index.tsx` (1-tap `Use GPS` button + browse-only area switching, no customer manual pin drop per `ISSUE-048`), plus `AvatarPin`, `MapCarousel`, `MapControllers`, `MapFilterStrip`, `MapMarkers`, `MapSheet`, `SearchBar`, `SearchThisArea`, `mapCameraPadding.ts`, `mapIcons.ts`, `mapPalette.ts`, `mapSearchHelpers.ts`, `mapboxFallback.ts`, `useMapViewport.ts`, `__tests__/`. (`NativeUpdateGate.tsx`, `versionGate.ts`, `sessionValidity.ts`, `pushPayload.ts`, `adminAuth.ts` live under `src/components/` & `src/lib/`.)

**auth/** `PhoneEntry`, `OtpVerify`, `TermsAccept`, `UserOnboard`, `DeletionPending`;
**auth/onboard/** (`UserOnboard`'s beats) `BeatFrame`, `BeatHandle`, `BeatIdentity`, `BeatInterests`,
`BeatLocation`.

**requests/** `AskCompose`, `SubmitProposal`, `AgreementScreen`, `Agreements`, `RequestDetail`,
`RateScreen`, `MyAppointments`.

**business/** `BizCatalogGrid`, `BusinessDetail`, `BusinessOnboard`; **business/manage/**
`ManageDashboard`, `ManageNav`, `BusinessHub`, `BusinessStoreHub`, `BusinessProfileHub`, `ProfileEditor`,
`BroadcastRadius`, `HoursEditor`, `CatalogManager`, `InventoryAlerts`, `BusinessPortfolio`,
`QueueManager`, `QnaManager`, `ReviewsManager`, `BusinessAppointments`, `BusinessDeliveries`,
`TeamMyDeliveries`, `BusinessPayments`, `BulkDealsManager`, `VerificationCenter`, `BusinessSettings`,
`BusinessRequests`.

**provider/** `ProviderDetail`, `ProviderOnboard`; **provider/manage/** `ProviderDashboard`,
`ProviderManageNav`, `ProviderProfileHub`, `ProviderProfileEditor`, `ProviderAvailability`,
`ProviderCatalog`, `ProviderInventory`, `ProviderPortfolio`, `ProviderJobs`, `ProviderFindWork`,
`ProviderMoney`, `ProviderCommunity`, `ProviderVerification`, `ProviderSettings`.

**settings/** (each row of the `/account` hub opens one of these) `NotificationSettings`,
`PrivacySettings`, `DiscoverySettings`, `LanguageSettings`, `SecuritySettings`, `LocationSettings`,
`DataSettings`.

**safety/** `SafetyHub`, `EmergencyContacts` (live location sharing). **places/** `PlaceDetail`,
`PlaceRequestForm`. **manage/** `LeadsInbox` (shared by both consoles via an `entityType` prop).

**chat/** `ConversationList`, `ChatThread` (one-time location messages: `src/components/chat/ShareLocationSheet.tsx`, `LocationMessageCard.tsx`, `locationMessage.ts`). **delivery/** `DeliveryConsole`.
**admin/** `AdminLogin`, `AdminPanel`. **legal/** `LegalIndex`, `LegalDoc`. **guide/** `GuideIndex`,
`GuideDoc`.

**future-enhancement/** — gone. Those 13 unrouted screens were deleted in P12 under decision D3, together with
`societyService`, which nothing else imported. An older note mentioning the folder is out of date; git history
holds the files.

---

## 10. Shared components (`src/components/`)

| Component | Use |
|---|---|
| `common.tsx` | Primitives: `AppBar`, `EmptyState`, `SafeImg` (direct public URLs unless `VITE_SUPABASE_IMAGE_TRANSFORM="true"`), `Rating`, `StarRow`, `VegDot`, `inr()` |
| `business/PgSetupPanel.tsx` | PG occupancy type, target audience, meals/mess, amenities, due day, notice period, typical deposit, rules, UPI/QR & quick photo/room links |
| `states.tsx` | `Skeleton`, `ListSkeleton`, `ErrorView` |
| `AppointmentSheet.tsx` | Booking bottom-sheet (§8) |
| `appointments/` | `BookingAppointmentCard.tsx`, `bookingPresentation.ts`, `CompactOrderCard.tsx` (distinct business/provider booking cards) |
| `PaymentClaimStatusBanner.tsx`, `PaymentMethodPanel.tsx`, `PaymentStatusCard.tsx` | Accessible inline payment claim guidance (`Check status`, `Contact support`), UPI/Cash panels & status badges |
| `ReviewSheet.tsx` | Write-a-review sheet |
| `ReportSheet.tsx` | Report entity |
| `ShareCard.tsx` | Shareable card modal |
| `AddToListSheet.tsx` | Save to custom list |
| `QrScannerSheet.tsx` | QR scanner (heavy chunk) |
| `MyQrPanel.tsx` | A person's own QR (`stryt.in/u/<id>`), the second tab of the scan sheet |
| `features/provider-spot/*` | `syncProviderSpot`, `ProviderLiveSpotHost` (mounted in `App.tsx`), `LiveSpotCard`, `LiveSpotConsentSheet`, `ProviderSpotLine` + `providerContextLoader` (one batched call for many cards); `src/lib/timeAgo.ts` for "2 hours ago" |
| `features/live-share/MyPeopleSheet.tsx` | The sheet the My People button opens |
| `LocationPicker*.tsx` | Location choose/sheet |
| `Stories` (`src/components/Stories` → `src/components/stories/`) | Stories: `StoriesBar` (rail on Home + Community hub), `StoryViewer` (+ `useStoryPlayer` clock/gestures, `useStoryViews`, `StorySheets`, `storyReply`); logic in `src/lib/stories.ts`; see `archive/docs/gaps/STORIES_GAP_LOG.md` |
| `BottomNav.tsx` | Tab bar + create sheet |
| `AccountSwitcher.tsx` | Switch customer/business/provider hat |
| `ErrorBoundary.tsx` | Top-level error boundary |

---

## 11. Types & lib

- **`src/types.ts`** — the single source of domain types: `CurrentUser` (+ `alias`), `Role`, `Business`, `CatalogItem` (+ inventory),
  `Provider`, `ProviderPackage`, `PortfolioItem`, `RequestPost`, `Review`, `AppointmentRecord`,
  `AppointmentStatus`, `ReservationReq`, `QnaItem`, `BookmarkTarget`, etc. **Add new domain shapes here.**
  Public identity uses `aliasName()` in `src/lib/publicName.ts` (alias-first; real name only in active relationships).
- **`src/lib/`** — `supabaseClient.ts`, `caseMap.ts`, `supabasePage.ts`, `apiClient.ts` (`ApiError`, `Page`),
  `auth.ts` (`tokenStore`), `geocode.ts` (`haversineKm`, reverse geocode), `alias.ts` (privacy alias),
  `i18n.ts` (context + `useI18n`; the provider is `i18n/I18nProvider.tsx`), `format.ts` (`inr`, `distanceLabel`,
  `formatDate`), `notificationTone.ts`, `notificationAlerts.ts` (quiet hours, `AlertDeduplicator`, foreground sound chime),
  `paymentClaims.ts` (`createPaymentClaimEngine`, `resolveWalkInPaymentOperation`, `canOfferWalkInCatalogPay`, `classifyPaymentClaimError`, `sanitizePaymentDiagnostic`),
  `searchResults.ts` (`computeExactDistanceKm`, `partitionSearchListings` monotone merge-frontier pagination),
  `categoryTree.ts`, `deliveryStatus.ts`, `businessAccess.ts`
  (`useBusinessAccess`), `pinGateState.ts` (`resolveConsolePinGate` cold-reload PIN gate check), `openExternal.ts` (every external link; `tel:` is the one exception),
  `clipboard.ts`, `returnTo.ts`, `pushNotifications.ts`, `leafletIcon.ts`, `mock.ts`.
  `phone.ts` (normalise, format and check numbers; `contactNumberProblem` is the rule for listing numbers) and
  `listingSubmission.ts` (contact number for a new listing, submission id, likely-duplicate check used by both onboarding flows).
  `viewerRadius.ts` (the app-wide discovery radius and its saved/unsaved state; read it through `hooks/useViewerRadius.ts`,
  written to the account by `store/saveRadius.ts`) and `searchText.ts` (one spelling of a typed search).
- **`src/hooks/`** — `useApi.ts` (`useQuery`/`useMutation`/`useQueryWithRealtime`), `useGeolocation.ts`, `useViewerRadius.ts`, `useDraft.ts` / `useFormDraft.ts` (debounced autosave for the composer and onboarding) with `useFlushOnHide.ts` (saves when the page is hidden or reloaded).
- **`src/utils/`** — `availability.ts` (hours/slots), `constants.ts`.
- **`src/features/`** — `ambient/` (time-of-day theme, `useAmbientTheme`), `neighborhood-today/`.

---

## 12. Supabase (`supabase/`)

- **Schema baseline:** `schema.sql`, `rls.sql`, `functions.sql`, `seed_core.sql`, `seed_listings.sql`.
- **Migrations (apply in order):** `migration_r3` … `migration_r17_agreement_expiry`, `migration_writes.sql`,
  `migration_phase2_supply.sql`, `migration_launch_hardening.sql`, `migration_chat_subject.sql`,
  `migrations/20240901_trust_layer.sql`, **`migrations/20260701_appointments.sql`**.
- **Conventions:** text PKs with prefixes (`apt_`, `cv_`, …), `references public.users(id)`, RLS via
  `auth.uid()::text`, idempotent `create ... if not exists` + `do $$ ... exception when duplicate_object then null; end $$;`.
- ⚠️ **The MCP connection is often down** — write SQL to a migration file and have the user run it in the
  Supabase SQL editor. Any new table needs: table + indexes + `enable row level security` + policies.

---

## 13. Styling & config

- **Design tokens** live in `src/index.css` `:root` — token families `--brand-*` (purple),
  `--accent-*` (orange), `--ink-*` (greys), `--green-*`, plus `--line`, `--bg`, `--shadow-*`, `--maxw`.
- **Utility classes** (used everywhere): layout `screen`/`screen-scroll`/`page-pad`/`row`/`col`/`grow`/
  `gap-N`/`between`/`center`; surfaces `card`/`divider`; buttons `btn`+`btn-primary|green|outline|ghost|
  purple|sm|block`; `chip`/`chip.active`; `badge`+`badge-green|gray|amber|purple|red|new`; text `bold`/
  `semi`/`small`/`tiny`/`muted`. **Match nearby markup — don't invent new classes casually.**
- **Brand assets (`2026-12-17`):** the three approved masters live in [`archive/brand/`](../../brand/) (`stryt-icon-master.png` lamp + light + S, `stryt-lockup-master.png` lamp lighting STRYT, `stryt-wordmark-master.png`). `npm run brand:assets` (`scripts/gen-brand-assets.mjs`) only scales them onto their own purple and writes the Android launcher (adaptive foreground on `#8C52FF`, legacy square/round) and splashes, the iOS app icon and splash, `public/` icons, `favicon.svg`, `favicon.ico` (16/32/48 px, added 2026-12-18 because Google Search asks for `/favicon.ico` first and the site fallback answered it with the HTML page, so search results kept the old pin), and `og-image.png`, plus the website's transparent lockup (`public/brand/stryt-lockup.png`, purple un-blended out, used by the landing page), the Play listing and developer-page icons (`archive/playstore-assets/graphics/icon-512.png`, `developer-page/developer-icon-512.png`; the developer-page header `developer-header-4096x2304.png` is a one-off file) and the `marketing/reference-assets/brand/` icon, favicon and link-preview copies; the Play feature graphic and screenshots are kept as they are (owner, 2026-12-17). In the app, `AppMark` (sign-in screens, share cards, public tracking header) shows the same icon (`/icon-192.png`); the old pin mark is retired everywhere, including the cold-boot `AuthSplash` in `App.tsx`, which now shows the lockup. `BrandArt.tsx` renders the lockup image (`BRAND_LOCKUP_SRC`) on the sign-in screens (`Splash`, `PhoneEntry`), the in-session loader (`RouteFallback`, on its purple `plate`), the boot screen and the landing page. The in-app headers (Home, desktop sidebar, business/provider console headers via `BrandHome`) keep the live, ambient-lit SVG `BrandLockup.tsx` (owner, 2026-12-17). The unused `HomeWordmark.tsx` was deleted. It replaced `scripts/gen-icons.mjs` and `scripts/generate-png-icons.js` (old pin mark).
- **Env vars:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_USE_MOCKS`, `VITE_MAPBOX_TOKEN`,
  `VITE_DEFAULT_LAT/LNG/COUNTRY`. Never commit service tokens. If categories/posting "don't load" in prod,
  it's almost always missing env on the host or a stale deploy.

---

## 14. Playbook — adding a feature

For a typical new capability, touch these in order:

1. **Type** → add/extend interface in `src/types.ts`.
2. **DB** (if persisted) → new `supabase/migrations/<date>_<name>.sql` (table + indexes + RLS). Tell the user to run it.
3. **Service** → method in the right `src/services/*.ts` (use `getSupabase`/`currentUserId`/`toCamel`/`toSnake`/
   `throwIfError`; whitelist write columns). Export from `services/index.ts` if new file.
4. **Screen/UI** → consume with `useQuery`/`useMutation`; render `loading`/`error` via `states.tsx`; **surface errors**.
5. **Route** → add `<Route>` in `src/App.tsx` (+ lazy import); add nav entry (BottomNav / ManageNav / ProviderManageNav / a dashboard tile).
6. **Store** (if it's cross-screen personal state) → add the field to `AppState` in `src/store.ts` and the optimistic action in `src/store/AppProvider.tsx`.
7. **Verify** → `npx tsc --noEmit` then `npm run build`.
8. **Update this file** → adjust the relevant table(s).

---

## 15. Gotchas & conventions

- **Optimistic + revert:** social toggles update UI first, persist async, revert + toast on failure (see `store/AppProvider.tsx`).
- **Denormalized counters:** `likes_count`/`comments_count` are caches; the source of truth is the join table
  (e.g. `post_likes`). Recount from source after writes and clamp display with `Math.max(0, …)`.
- **RLS-safe reads:** don't join other users' rows you can't read (e.g. `users(phone)`); store the needed value
  on the row and gate visibility in code.
- **localStorage fallback:** `appointmentService` (and demo/mock ids) fall back to local when signed-out/mock —
  real cross-device data requires the DB path + a signed-in user.
- **`noUnusedLocals`:** remove unused imports or the build fails.
- **Deep-link auth:** `authReady` must resolve before route guards redirect (OAuth/magic-link).
- **Windows/PowerShell env:** dev shell is PowerShell; a Bash tool is also available for POSIX scripts.

---

### Files P12 split (2026-09-18)

| Was | Now |
|---|---|
| `components/cards.tsx` (1144 lines) | `components/cards/` — `businessCards.tsx`, `providerCards.tsx`, `RequestCard.tsx`, `PostSummaryRow.tsx`, `CommunityCard.tsx`. `cards.tsx` stays as the re-export barrel, so `@/components/cards` still works |
| `screens/admin/AdminPanel.tsx` (1253) | `screens/admin/tabs/` — one module per tab; the panel is 110 lines and only picks between them. `Tab`/`QueueType` in `screens/admin/types.ts` |
| `screens/Notifications.tsx` (1111) | 409 lines. The 700-line action chain is `screens/notifications/actions.ts`, a registry keyed by action name, with `actions.test.ts` beside it |
| `screens/CommunityPostDetail.tsx` (1757) | 1175. `EditPostSheet` and `CommentRow` moved to `screens/community/`; `hoistPinned` to `lib/communityPost.ts` |
| `store.tsx` (770) | `store.ts` (types, context, `useApp`) + `store/AppProvider.tsx` |
| `lib/i18n.tsx` | `lib/i18n.ts` + `lib/i18n/I18nProvider.tsx` |
| `features/live-share/useLiveShare.tsx` | `useLiveShare.ts` + `LiveShareProvider.tsx` |

Five screens were **not** split and are still over 700 lines — `BusinessDetail` (1268),
`CommunityCompose` (1205), `CommunityPostDetail` (1175), `AppointmentSheet` (1147),
`BusinessAppointments` (1014). Each is one component with 20–30 pieces of state, where cutting the JSX
into sub-components means 18–25 prop interfaces. See P12's report for what they need instead.

*Last mapped: 2026-09-03 — refreshed §3/§6/§9 against the actual current `App.tsx` route table,
`src/services/**` (32 files across `core/`/`marketplace/`/`engagement/`), and `src/screens/**` (new
`settings/`, `safety/`, `places/`, `manage/`, `auth/onboard/` folders). **2026-09-17 (P12):**
`future-enhancement/`'s 13 screens and `societyService` deleted under D3. Removed the stale `kycService`/`paymentService`
entries (neither exists under `src/services/`, confirmed by grep — nothing imports them); added
`customPaymentService`, `appealService`, `placesService`, `bulkService`, `businessAccessService`,
`slotBlockService`, `locationService`, `emergencyService`, `leaderboardService` to the index.
**2026-09-18 (P12):** recorded the file splits above; `store.tsx`/`i18n.tsx` are now `.ts` with their
providers in separate modules; demo mode (`isMockTarget` and the fabricated listings behind ids `b1`,
`p1`, `biz_mock_*`, `prov_mock_*`) is gone from every service and screen.

**2026-12-10 (bug sweep):** `src/hooks/useLoadMore.ts` + `src/components/LoadMoreButton.tsx` append further pages under a query-owned first page (Followers, My Activity, profile Posts; `communityService.byAuthorPage`/`byAuthorRefPage`, `socialService.followers(userId, offset)` + `followerCount`); `src/components/TargetReviewSheet.tsx` opens the order review sheet on the person's existing review; `useRealtimeInserts` takes an `accept` row test; `src/lib/phone.ts` `isSamplePhone` rejects stock example numbers (Play pre-launch robots typed the old `9876543210` hint). See the atlas "Bug sweep" section. Account suspension: `src/screens/auth/AccountSuspended.tsx` (`/auth/suspended`), `src/screens/admin/tabs/SuspendAccountSheet.tsx`, `adminService.suspendUser` / `unsuspendUser` / `suspendedUserIds`, `accountGate` state `SUSPENDED` (`userService.me` reads `account_suspensions`), `authErrors` maps `account_suspended` / `user_banned`.

**2026-12-09 (release blockers):** `src/lib/optInSurfaces.ts` (`showOptIn`, `needsPgData`, `notifyEngagementChanged`) + `src/hooks/useEngagementSummary.ts` (RPC `my_engagement_summary`, shared cache `engagement-summary:<uid>`) hide PG stay / queues / deals rows until used (`searchOnly` rows in `profileGrid.filterProfileMenuGroups` and `AccountSettings`); map `RecenterButton` auto-locates once per session (`autoLocateOnce`) and the pin-drop has a locate button; `src/lib/backButtonCoverage.test.ts` guards Android Back on full-screen layers. **2026-12-09:** daily customer numbers. `src/lib/dayNumber.ts` (`formatDayNo`, `indiaBusinessDate`, `matchesOrderQuery`, `upiOrderNote`), `src/components/DayNumberBadge.tsx` (#N, Nth order today, tap-to-copy `ST-XXXXXX`), `src/hooks/useMyDayNo.ts` (pay-first UPI note via `appointmentService.myDayNoAt` → RPC `my_day_no_at`). The database assigns `day_no`/`day_seq`/`order_code` on insert (`20261209010000_daily_customer_numbers.sql`); the client only reads them.

Earlier: home delivery (per-business `delivery_enabled`, two-way ETA, multi-stop
routing via `src/lib/routeLink.ts`, owner live-tracking page, customer restricted to progress-only);
business/provider console passwords replaced the switch PIN; cart Buy-now vs Book-later
(`CartCheckoutSheet`). Earlier still: offers removed; catalog inventory; business portfolio; alias/privacy
model; wallet sourcing + routing; community replies; appointment/queue notifications; My Activity
archive; native safe-area.*

**Slot capacity (multi-booking).** A time slot can hold more than one booking. Capacity is per catalogue
item (`catalog_items.slot_capacity`, falling back to `businesses.default_slot_capacity`), one customer may
take several spots (`catalog_items.max_party_size` → `appointments.party_size`), and an optional
`businesses.max_concurrent_bookings` caps all services combined. Enforcement is the
`trg_enforce_slot_capacity` trigger — it **replaced the old `appointments_no_double_book` UNIQUE index**,
and takes `pg_advisory_xact_lock` because a counting check (unlike a unique index) is not atomic.
Everything defaults to 1, reproducing the old one-per-slot rule exactly. Providers are always capacity-1.
`generateWorkingSlots(...)` takes optional capacity opts; **omit them and it behaves exactly as before**.

⚠️ **A migration file in `supabase/migrations/` is NOT proof it ran.** `20260848` and `20260851`
(entity password recovery) both sat committed and unapplied long enough to break booking and password
setup in production, respectively. Verify with `list_migrations` (Supabase MCP) against the DB before
assuming schema state. Note also that widening a function's `RETURNS TABLE` requires `DROP FUNCTION`
first — `CREATE OR REPLACE` rejects a return-type change. **`npm run check-migrations`**
(`scripts/check-migration-drift.mjs`, needs `DATABASE_URL`) scans every migration file for the
functions/tables it creates and confirms they exist in the live DB — run it after any migration work.

⚠️ **Before rewriting an existing RPC, read its current definition first** (`pg_get_functiondef` via
MCP, or the migration that last defined it) — don't reconstruct from memory/summary. A same-session
rewrite of `reschedule_appointment` this way silently dropped four guards (`is_walk_in` rejection, an
optimistic-concurrency check, the "Rescheduled" note, notes truncation) that had to be restored in a
follow-up migration once caught by a functional test.
- **2026-12-15 (`ISSUE-039`–`043`):** Added `paymentClaims.ts` + `usePaymentClaimController.ts` + `PaymentClaimStatusBanner.tsx` (safe itemized walk-in service claims & lost-response reconciliation), `searchResults.ts` + `discoveryService.searchUnified` (exact unrounded `Within {radius}` / `Farther away` / `Distance unknown` sorting across merged results), `MapView/mapSearchHelpers.ts` (map query submit, deconflicted pins & bidirectional card<->pin sync), `BookingAppointmentCard.tsx` + `bookingPresentation.ts` (distinct business vs provider booking presentation), and `notificationAlerts.ts` + `NotificationChannelSettingsPlugin.java` + APNs/Web Push foreground/sound/channel hardening.
- **Release `v1.0.107` additions (`2f3645a` – `19b1d0f`):**
- **Hat navigation isolation & session teardown:** `src/lib/hatNavigation.ts`, `src/lib/accountSessionStorage.ts`, `src/lib/providerSignOut.ts`, `src/lib/nativeAppSettings.ts`, and `src/components/notifications/RecentHatsNotifications.tsx` (last 12h multi-hat login digest).
- **Feature-first storefronts & startup location:** `src/lib/sellerFeatures.ts`, `src/components/common/SellerFeatureGuard.tsx`, `src/screens/provider/ProviderFeatures.tsx`, `src/lib/startupLocation.ts`, and `src/components/location/StartupLocation.tsx`.
- **Category moderation & security hardening:** `src/components/business/ListingCategoryChangeStatus.tsx`, `src/components/admin/CategoryChangeQueue.tsx`, `listing_category_change_requests`, `follow_requests`, `20261205000100_protect_lead_identities.sql`, `20261205000200_fix_rating_reply_notification_access.sql`.
- **Documentation gate:** `AGENTS.md` + `scripts/check-docs-sync.mjs` (`npm run check-docs` wired into `npm run lint`).
- **Legal & privacy alignment (`2026-12-06`):** Explicit clickwrap enforced across both Google Sign-In and Phone OTP (`TermsAccept.tsx`, `20261206020000_clickwrap_and_legal_version_sync.sql`), all 12 policies pre-rendered via `scripts/generate-static-legal-pages.mjs` + `vercel.json`, PII-scrubbed bug-sheet submission (`supportService.ts`), 30-day post-review KYC document purge (`purge-deleted-accounts`), and `112` safety notice (`SafetyHub.tsx`).

*Updated through `v1.0.107` (`19b1d0f`); update the section above and re-run `npm run check-docs` whenever structure changes.*


## Optional STRYT AI assistant

- `src/features/ai/Assistant.tsx` — the STRYT AI chat with a fixed composer, first-send disclosure, optional saved chat, photos, report action and local results. `src/features/ai/experience.ts` holds role starters, local help detection and versioned per-account consent preferences. Mounted on Home (customer), `BusinessOnboard` / `ProviderOnboard` (`newBusiness` / `newProvider`, fills empty fields) and the business and provider dashboards (seller modes). Renders nothing unless `VITE_STRYT_AI === "true"` (set in `web-deploy.yml`, `android-release.yml` and `ota-release.yml`) and a user is signed in.
- `src/features/ai/assistantTools.ts` — response validation (`readDraft`), the fixed action-to-route registry (`destination`) and photo re-encoding to JPEG (`encodePhoto`).
- `src/features/ai/operations.ts` — catalogue row parsing and checks, IST period filters for records, paid totals and the history transcript (no records or photos).
- `src/features/ai/CatalogReview.tsx` — editable catalogue preview and confirmation (`ai_catalog_preview` / `ai_catalog_confirm`).
- `src/features/ai/AiAdmin.tsx` — admin dashboard card for usage, budget and switches (`ai_admin`).
- `supabase/functions/stryt-ai/` — the Gemini Edge Function; offline handler tests in `supabase/tests/stryt_ai_http.mjs`.
- Unit tests: `src/features/ai/assistantTools.test.ts`, `src/features/ai/operations.test.ts`.
