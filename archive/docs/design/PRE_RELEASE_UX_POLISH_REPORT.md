# STRYT — Pre-Release UX Polish Report & Action Plan

**Status:** Proposed (Pre-Release Polish Pass)  
**Target Baseline:** `stryt@1.0.109` (Web PWA + Capacitor Android/iOS client in [`src/`](../../../src/))  
**Scope Rule:** Polish the **existing** app and user journeys ahead of public release—**zero route removals, zero `BottomNav` information-architecture changes, and zero breaking changes to E2E/Play Store contracts**.

---

## 1. Executive Summary

STRYT already has a strong design system ([`src/index.css`](../../../src/index.css)), clear role isolation ([`RoleSwitcher.tsx`](../../../src/components/RoleSwitcher.tsx)), shimmer skeletons ([`states.tsx`](../../../src/components/states.tsx)), and solid accessibility foundations. Before opening public traffic from Play Store closed testing and community launches, the highest-leverage UX work is **eliminating first-30-second dead ends, reducing vertical header/filter friction, clarifying guest and UPI payment states, and tightening mobile tap-target and visual consistency**.

### Engineering Guardrails (Verified Baseline)
Any implementation executed from this report must respect existing repository gates:
- **Hardcoded string budget:** `npm run check-strings` currently reports `963 / 970` allowed hardcoded user-facing strings (only **7 strings** of headroom). **All new copy and button labels MUST be added via `useI18n()`** in [`src/lib/i18n/en.ts`](../../../src/lib/i18n/en.ts).
- **Color & token purity:** `npm run check-colors` and `npm run check-tokens` pass with zero raw brand color leaks outside `index.css`; new styles must consume CSS custom properties (`var(--surface)`, `var(--brand-*)`, `var(--ink-*)`).
- **Accessible labels & sheets:** `npm run check-labels` passes with `0` unassociated labels; modal bottom sheets should converge on [`AccessibleSheet`](../../../src/components/ui/AccessibleSheet.tsx).
- **Guest-wall Playwright contract:** [`tests/e2e/critical/guest-wall.spec.ts`](../../../tests/e2e/critical/guest-wall.spec.ts) explicitly asserts that guest users do **not** see exact buttons named `"Book Appointment"`, `"Follow"`, `"Notify me"`, `"Join queue"`, or `"Message"`. Guest affordances must use prompt copy (e.g., `"Sign in to …"`) rather than rendering those exact action labels.

---

## 2. Release-Safe Scope Boundary

| Polish Now (Pre-Release · Low Regression Risk) | Defer Intentionally to `v1.1` (Post-Launch Telemetry) |
|---|---|
| Fix empty-radius dead end & duplicate location prompts on `Home` | Merging `/agreements`, `/appointments`, `/queues`, `/community/activity` |
| Unstick greeting/sky top bar while keeping compact search + area sticky | Restructuring `BottomNav` tabs or merging `Explore` / `Community` into nav |
| Defer 2,000 ms cold notification modal until first user intent | Refactoring `Home.tsx` `.mobile-only` / `.desktop-only` into one DOM tree |
| Add *"Ask your street"* & area-switch recovery on zero-result `Search` | Full Dark Mode theme (`prefers-color-scheme`) |
| Clarify `CartCheckoutSheet`, `PaymentMethodPanel` 2-step UPI, & `PaymentSheet` | Flipping `LANGUAGES_ENABLED` (`hi` / `mr`) in [`features.ts`](../../../src/lib/features.ts) |
| Tighten `Explore` mobile filter height, `RequestDetail` edge cases, 44px targets & `ActionIconBadge` consistency | Changing Business / Provider / Delivery console navigation |

---

## 3. Detailed UX Polish Plan (Prioritized)

### Workstream A — First 30 Seconds & Cold Discovery (`P0`)

#### A1. Fix the Silent Empty-Radius Dead End on Home
- **Location:** [`src/screens/Home.tsx`](../../../src/screens/Home.tsx#L837-L866), [`src/screens/Home.tsx`](../../../src/screens/Home.tsx#L1040-L1073), [`src/lib/guestMode.ts`](../../../src/lib/guestMode.ts#L23), [`src/store/useGuestLocation.ts`](../../../src/store/useGuestLocation.ts#L85-L89)
- **Current Behavior:** Guests are clamped to `GUEST_RADIUS_KM = 1`, and web visits trigger geolocation immediately. When `nearbyBiz.length === 0 && nearbyProv.length === 0` (true for almost any tester outside active Pune pilot pockets), the *Nearby on your street* rail returns `null`, and `EmptyStreetCard` only renders when `(categories ?? []).length === 0`—which is practically never true because categories are seeded globally in the database.
- **User Friction:** Cold visitors see headers, category icons, and menu tiles followed by empty space below *Bulk & group buys*, leading them to believe STRYT has no shops.
- **Planned Fix:**
  1. Render an empty-radius fallback whenever `nearbyBiz.length === 0 && nearbyProv.length === 0` (decoupled from `categories.length`), preserving existing behavior when local listings exist.
  2. Inside that empty-radius card, provide clear next actions tailored to state:
     - **Change / pick area** (opens `LocationPickerSheet`).
     - **Guest pilot preview** (one-tap option to preview the active Pune pilot coordinates via `setGuestLocation` + `setArea` when outside active supply).
     - **Ask your street** / **List a spot** (preserving existing `EmptyStreetCard` CTAs).
  3. Add all new copy keys to [`src/lib/i18n/en.ts`](../../../src/lib/i18n/en.ts).
- **Verification:** Check both guest and signed-in views at `(lat, lng)` outside seeded areas on `360×800` and desktop; confirm [`guest-wall.spec.ts`](../../../tests/e2e/critical/guest-wall.spec.ts) continues passing unchanged.

#### A2. Reclaim Mobile Viewport & Remove Duplicate Location Prompts
- **Location:** [`src/screens/Home.tsx`](../../../src/screens/Home.tsx#L576-L676), [`src/screens/Home.tsx`](../../../src/screens/Home.tsx#L714-L747)
- **Current Behavior:** The entire `.living-sky-header` (wordmark, bell, `MyPeopleToggle`, greeting, area pill, precision/no-location hint, ambient subtitle, and search + QR bar) stays `position: sticky; top: 0` during scroll (~215–240px on mobile). Below it, when location is unset, Home can stack `AmbientBanner`, pending location-share alert, `GuestRadiusNotice`, *and* a separate `noLocation` prompt card (`L722-L747`) that repeats the header's own location selector.
- **User Friction:** Over a third of a small Android viewport remains locked on scroll, and stacked banners push real discovery down the page.
- **Planned Fix:**
  1. Split `.living-sky-header` into a scrolling top brand/greeting strip and a compact sticky sub-header containing **Area selector pill + Search/QR bar** (preserving the Living Street Light ambient visual at top of screen while freeing ~120–135px during scroll).
  2. Suppress the duplicate `noLocation` banner card when the compact header or `GuestRadiusNotice` already surfaces the missing-location prompt, limiting top-of-feed notices to at most one contextual strip.
  3. Optionally elevate *Nearby on your street* ahead of the `2×2` launch tiles once validated visually, or ensure the recovered header + single strip keeps *Nearby* visible near/above the fold.
- **Verification:** Visual scroll check on `360×800` and `390×844` mobile viewports (no header jitter, sticky search bar clears `.native-safe` top inset cleanly).

#### A3. Defer the 2-Second Notification Permission Modal
- **Location:** [`src/screens/Home.tsx`](../../../src/screens/Home.tsx#L434-L441), [`src/components/NotificationPermissionExplainer.tsx`](../../../src/components/NotificationPermissionExplainer.tsx)
- **Current Behavior:** Once Home finishes initial nearby fetch, `offerNotificationPermission()` fires automatically after a `2000` ms timeout (`setTimeout(..., 2000)`).
- **User Friction:** Interrupts brand-new users with a permission modal two seconds into browsing before they have experienced any value or taken any action.
- **Planned Fix:**
  1. Remove the cold 2,000 ms mount timer on `Home.tsx`.
  2. Trigger `offerNotificationPermission()` right after a meaningful user intent milestone (e.g., posting a request in `AskCompose`, joining a queue in `BusinessDetail`, confirming a booking in `AppointmentSheet`, or on a subsequent session).
- **Verification:** Confirm fresh session on `/home` remains modal-free while idle; confirm explainer triggers cleanly after first transaction action.

---

### Workstream B — Search & Exploration Recovery (`P0 / P1`)

#### B1. Turn Zero-Result Searches into "Ask Your Street"
- **Location:** [`src/screens/Search.tsx`](../../../src/screens/Search.tsx#L317-L324)
- **Current Behavior:** When a search returns `0` businesses, providers, and categories (without `openOnly` active), `Search` shows `EmptyState` plus a single `"Notify me"` button (`toggleSaveSearch`).
- **User Friction:** Users who can't find a specific niche item or service hit a passive dead end instead of being routed into STRYT's reverse-request superpower.
- **Planned Fix:**
  1. Add a primary-style or prominent outline CTA alongside *"Notify me"*: **`Ask your street for "{debounced}"`** navigating to `/ask` (passing the query so `AskCompose` pre-fills the request title when no draft exists).
  2. Add a subtle **Change area / Check Explore** link for users searching in a sparse radius.
- **Verification:** Type an unmatched query in `/search`, click *"Ask your street"*, verify `/ask` opens pre-populated (and respects guest auth gating via `ProtectedLayout` / `returnTo`).

#### B2. Tighten Mobile Header & Filter Stack in Explore
- **Location:** [`src/screens/Explore.tsx`](../../../src/screens/Explore.tsx#L511-L665)
- **Current Behavior:** `.explore-mobile-header` stacks the title + area toggle row, optional `LocationSearchBox`, a horizontally scrollable filter + parent category strip, a second horizontally scrollable sub-category strip (when a parent category is chosen), and the 4-tab bar (`All | Businesses | Providers | Requests`), followed by the sort/count row in the scroll area.
- **User Friction:** Before seeing the first card on a 360px phone, nearly half the screen is filter chrome.
- **Planned Fix:**
  1. Tighten vertical padding/margins inside `.explore-mobile-header` and merge the sort trigger cleanly onto the same compact row as the results count (`"X places within Y km"` + compact `Sort ▾`).
  2. Keep the primary quick chips (`Radius`, `Open now`, `Delivery`, `Verified`, parent categories) crisp and ensure selected filters have a clear active count and 1-tap reset.
- **Verification:** Inspect `/explore` on `360×800` with and without a selected parent category; confirm no horizontal page overflow and ≥44px touch height on tab buttons.

---

### Workstream C — Storefront, Cart & Direct UPI Trust (`P1`)

#### C1. Replace Confusing Checkout Copy ("Buy in place")
- **Location:** [`src/components/CartCheckoutSheet.tsx`](../../../src/components/CartCheckoutSheet.tsx#L90-L103)
- **Current Behavior:** The instant-pay card reads `"Buy in place"` / `"Pay now by UPI or cash — the shop confirms and it's done"`.
- **User Friction:** `"Buy in place"` reads like an engineering label rather than everyday Indian retail phrasing, and sounds ambiguous compared to pickup vs. delivery.
- **Planned Fix:** Update title/subtitle copy (via `i18n`) to **"Pay & pick up now"** (or **"Pay at shop / counter now"**) so the three checkout forks—*in-shop pickup*, *home delivery*, and *schedule for later*—are instantly self-explanatory.

#### C2. Make Guest Affordances Explicit on Storefronts
- **Location:** [`src/screens/business/BusinessDetail.tsx`](../../../src/screens/business/BusinessDetail.tsx#L853-L863), [`src/screens/business/BusinessDetail.tsx`](../../../src/screens/business/BusinessDetail.tsx#L1028-L1045)
- **Current Behavior:** `renderLiveQueueBanner` hides the queue CTA entirely when `isGuest` is true (`isGuest ? null : ...`), and catalog items hide `ADD` when `isGuest` is true (`isGuest || isOwner || !bizTheme.showCartStepper ? null : ...`), relying on a single bottom conversion CTA.
- **User Friction:** Guests browsing a storefront's menu or live queue box see prices and wait times with no interactive cue right beside the item/queue status.
- **Planned Fix:**
  1. In the live queue card for guests, render a compact sign-in trigger (e.g., `"Sign in to join"` using `navigateToAuth` / `returnTo`, **not** the exact label `"Join queue"` so [`guest-wall.spec.ts`](../../../tests/e2e/critical/guest-wall.spec.ts#L22-L24) stays 100% green).
  2. On catalog cards for guests (where cart ordering is enabled), consider showing a subtle muted `"Sign in to order"` pill or keeping the sticky conversion CTA clearly anchored while scrolling the catalog.
  3. Ensure the `ADD` stepper button (`L1029-L1043`) meets comfortable touch-target sizing without clipping at `bottom: -10` on narrow cards.

#### C3. Guide the 2-Step Direct UPI Flow & Upgrade `PaymentSheet`
- **Location:** [`src/components/PaymentMethodPanel.tsx`](../../../src/components/PaymentMethodPanel.tsx#L83-L157), [`src/components/PaymentSheet.tsx`](../../../src/components/PaymentSheet.tsx#L77-L140)
- **Current Behavior:**
  - `PaymentMethodPanel` displays the info notice, 180px QR code, copyable UPI ID, `"Open in UPI app →"`, optional transaction ID field, and `"I have paid"` simultaneously in one long sheet.
  - `PaymentSheet` uses a custom raw `overlay` wrapper (`background: "#fff"`) with `<X size={20} />` missing an `aria-label`, and renders an unstyled `<p role="status">Loading payment amount…</p>` while `quotePayment()` loads.
- **User Friction:** A customer on Android who taps `"Open in UPI app →"` and pays in GPay/PhonePe can return to the app and assume payment is done—forgetting to tap `"I have paid"`, leaving the merchant with an unrecorded payment.
- **Planned Fix:**
  1. In `PaymentMethodPanel`, track `upiAppOpened` / `upiCopied` local state: visually label **Step 1: Pay via UPI app or QR** and **Step 2: Tap "I have paid" below**, and once the user taps `"Open in UPI app →"` (or copies the UPI ID), highlight Step 2 (`"Done paying in your UPI app? Tap below so {businessName} can confirm"` + subtle emphasis on `"I have paid"`).
  2. In `PaymentSheet`, replace the plain loading `<p>` with a `Skeleton` matching the ₹ amount block, add `aria-label={t("close")}` to the close button, and migrate the modal wrapper onto [`AccessibleSheet`](../../../src/components/ui/AccessibleSheet.tsx) (using `var(--surface)` instead of raw `#fff`).
- **Verification:** Verify UPI + Cash flow in `CartCheckoutSheet`, `PaymentSheet`, `QueuePaymentSheet`, and `WalkInPaySheet` on mobile width; confirm Escape key and backdrop dismissal work consistently.

---

### Workstream D — Requests, Tap Targets & Visual Consistency (`P1 / P2`)

#### D1. Polish Proposal & Counter-Offer Micro-UX
- **Location:** [`src/screens/requests/RequestDetail.tsx`](../../../src/screens/requests/RequestDetail.tsx#L151-L163), [`L440-L448`](../../../src/screens/requests/RequestDetail.tsx#L440-L448), [`L514`](../../../src/screens/requests/RequestDetail.tsx#L514)
- **Current Behavior & Fixes:**
  1. **Negative placeholder bug (`L514`):** `placeholder={`e.g. ${p.price - 50}`}` displays `"e.g. -10"` if a quote is under ₹50. Fix to `Math.max(10, p.price - 50)`.
  2. **Accept redirect feedback (`L158`):** `setTimeout(() => nav(...), 700)` leaves a 700ms gap with only a toast. Keep an explicit inline `"Opening deal…"` indicator on the accepted proposal card during navigation so users never think a tap stalled.
  3. **Chat icon target (`L440`):** `style={{ width: 36, padding: 0 }}` uses `title` without `aria-label` and falls under 44×44px. Expand to `minWidth: 44, minHeight: 44` and add `aria-label`.

#### D2. Sweep Sub-44px Icon Targets & Proactive Mic Check
- **Location:** [`src/screens/Search.tsx`](../../../src/screens/Search.tsx#L230), [`src/components/PaymentMethodPanel.tsx`](../../../src/components/PaymentMethodPanel.tsx#L104-L108), [`src/screens/requests/AskCompose.tsx`](../../../src/screens/requests/AskCompose.tsx#L145-L157)
- **Planned Fix:**
  1. Give the Search clear `X` button (`Search.tsx:230`) and UPI copy button (`PaymentMethodPanel.tsx:106`, currently `36×36`) at least `minWidth: 44, minHeight: 44` hit areas (keeping visual badge compact if needed via centered icon or hit-slop padding).
  2. In `AskCompose.tsx`, detect `Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)` upfront and omit the mic button when unsupported instead of showing a toast error only after tap.

#### D3. Unify Iconography & Clean Remaining Token/Doc Drift
- **Location:** [`src/screens/Home.tsx`](../../../src/screens/Home.tsx#L222), [`L554-L561`](../../../src/screens/Home.tsx#L554-L561), [`src/screens/auth/PhoneEntry.tsx`](../../../src/screens/auth/PhoneEntry.tsx#L82-L84), [`src/components/BottomNav.tsx`](../../../src/components/BottomNav.tsx#L97), [`archive/docs/design/DESIGN_PRINCIPLES.md`](../../../archive/docs/design/DESIGN_PRINCIPLES.md#L17)
- **Planned Fix:**
  1. Replace raw OS emojis (`📋 🧭 🏘️ 🤝 📅` in `Home.tsx` `LaunchHero` + `LaunchTilesGrid`, and `🔒 ⚡ 🏘️` in `PhoneEntry.tsx`) with [`ActionIconBadge`](../../../src/components/ActionIconBadge.tsx) / Phosphor icons so every primary home card matches `Bulk & group buys` and `BottomNav`.
  2. Replace `Home.tsx` line `215` inline `rgba(139, 92, 246, 0.2)` and `BottomNav.tsx` line `97` `#ffffff` with `var(--brand-500)` / `var(--surface)` tokens.
  3. Align [`DESIGN_PRINCIPLES.md`](../../../archive/docs/design/DESIGN_PRINCIPLES.md#L17) (`--brand-500 #bb47f5` → `#8b47f5`, matching [`src/index.css`](../../../src/index.css#L9)).

---

## 4. Recommended Implementation Sequence

To keep every step easy to review and revert safely before public launch:

1. **Batch 1 — Cold Start & Discovery (`A1`, `A2`, `A3`, `B1`):**
   - `Home.tsx` empty-radius fallback + compact sticky header + deduplicated location banner + deferred notification prompt.
   - `Search.tsx` zero-results *"Ask your street"* recovery + `en.ts` keys.
2. **Batch 2 — Storefront & UPI Checkout (`C1`, `C2`, `C3`, `B2`):**
   - `CartCheckoutSheet.tsx` copy, `BusinessDetail.tsx` guest queue/item cues, `PaymentMethodPanel.tsx` 2-step UPI guidance, `PaymentSheet.tsx` `AccessibleSheet` + `Skeleton`, `Explore.tsx` mobile header spacing.
3. **Batch 3 — Requests, Tap Targets & Visual Polish (`D1`, `D2`, `D3`):**
   - `RequestDetail.tsx` placeholder/accept state/44px button, `AskCompose.tsx` speech check, `ActionIconBadge` migration on `Home.tsx` & `PhoneEntry.tsx`, minor token/doc sync.

---

## 5. Verification Gate (Run After Each Batch)

```bash
npm run verify:ci:test   # lint (colors, tokens, strings <= 970, labels, tsc, check-docs) + eslint (0 warnings) + vitest
npm run build            # production bundle + static legal pages check
```

Plus manual visual smoke check on a **`360×800`** mobile viewport (logged-out guest outside Pune, logged-out guest inside Pune, logged-in customer ordering via UPI, and posting/accepting a street request) and targeted Playwright specs (`tests/e2e/critical/guest-wall.spec.ts`, `tests/e2e/flows/accessibility.spec.ts`).
