# STRYT remediation plan

## Acceptance cases

Use synthetic accounts, shops, GPS fixes, and payment references. Confirm the UI, persisted state, and behavior after reload where applicable. A production release requires live-service and native cases in a configured test environment.

| Audit issue | Scenario | Expected outcome |
|---|---|---|
| PRIV-01, FLOW-11 | Open A with a draft and attachment, switch directly to B, and delay B's response. Separately deliver the server chat event before the send response and refresh after loading older messages. | B never displays or submits A's content. One copy of each sent message remains, and refresh preserves loaded history. |
| PRIV-02, RUN-06, RUN-10 | Leave an agreement while GPS is pending, stop a rider session while permissions are pending, and deliver a stale GPS or tracking response after a newer one. | The stopped lifecycle starts no new watch or writes, stale fixes cannot displace newer ones, polls stay single-flight, and an expired agreement has a bounded refresh cadence. |
| PRIV-03, PRIV-12 | Stop sharing offline, relaunch, then reconnect. Separately revoke an open recipient. | GPS remains off, a pending stop is retried for the same account, and the recipient's pin disappears when the backend no longer returns the share. |
| PRIV-04, PRIV-05 | Inject profile, auth, storage-list and storage-delete failures, including more files than one storage page. | Completion requires all steps. A retry safely resumes and all account-owned upload kinds are swept. |
| PRIV-06, PRIV-07, PRIV-08 | Switch between two accounts on one browser. Force sign-out errors, failed appointment reads, and offline REST requests. | Failed server sign-out is surfaced, account-bound data cannot be delivered to another session, and service-worker fallback never serves private API data. |
| PRIV-09, RUN-05, RUN-12 | Fail the second upload and the database write separately. Replace verification files and retry onboarding after a partial response. | Files already attached remain intact. Unattached files are cleaned up, and the UI accurately reports saved and failed portions. |
| PRIV-10 | Expire the Google-backed Supabase session and vary refresh success. | A valid Supabase refresh restores the session. Recovery requiring new credentials opens sign-in and does not submit tokens with a different issuer. |
| PRIV-11, IOS-02 | Log out of A during token cleanup failure, log into B on the same installation, and send a notification to A. Exercise iOS and Android with real test devices. | A's notification content does not reach B's device session. Each transport uses the appropriate platform registration and token. |
| FLOW-01 | Reschedule a paid delivery and an unpaid service. Compare item, price, fulfillment, address, and payment snapshots before and after. | Rescheduling changes the slot only. Preserve the order and financial terms. Explain how to make an address or item change separately. |
| FLOW-02, FLOW-03, FLOW-05 | Lose the auth session before claiming payment, fail packing or acceptance after the first write, and retry a rejected deposit after deposits are disabled. | The UI only confirms server-acknowledged changes, tells the user exactly what succeeded on partial failure, refreshes shared state, and uses one amount across display, UPI, and claim. |
| FLOW-04, FLOW-06 | Reorder a cart with a deleted item, then with current items. Join a queue, complete the visit, and rejoin without reloading. | The reorder preserves item identity and quantity, checks current availability, and shows changed terms. Completed queue visits leave Join available. |
| FLOW-07, FLOW-08, FLOW-09 | Reject a list insert or item write, open a stale group-deal notification twice, and update a business QR on one device. | The UI preserves input for retry. The notification opens the current deal before the user commits. Other devices should reflect persisted QR settings once supported. |
| FLOW-10, FLOW-12, FLOW-13, FLOW-14 | Type in a dispute, switch storefronts while editing, update a cover with an unsaved bio, and submit onboarding before unmount. | Focus stays in the dispute field, shops never share drafts, cover refresh preserves other edits, and submitted drafts stay cleared. |
| FLOW-15, FLOW-16, FLOW-19 | Seed equal timestamps across the page boundary, switch filters with a page pending, replace the newest page, and bulk-read unread older rows. | Every row appears once in its own filter, late results do not cross scopes, and read state agrees with the server. |
| FLOW-17, FLOW-18 | Race polling and realtime approval, leave during the lookup, and open a storefront from outside the app. | Approval changes route once while the screen is active. Direct-entry Back leads to in-app browsing. |
| RUN-01, RUN-02 | Reverse response order, switch identities and keys, visit many searches, and rerender queue and delivery components. | Newest relevant data wins, cache size stays bounded, and subscriptions stop when no longer needed. |
| RUN-03, RUN-04 | Add, replace, reorder, and remove photos, then unmount. | Selected previews stay usable and unused blob URLs are revoked. |
| RUN-07 | Queue two actions from separate tabs and restart after expiry. | Both actions survive, only one flusher claims an action at a time, and expired actions are reported. |
| RUN-08, RUN-09 | Publish a web update during editing, fail rendering after native startup, and unmount during service-worker registration. | An update does not silently discard the draft, OTA readiness follows app mount, and listeners and timers stop on cleanup. |
| RUN-11, IOS-01 | Measure startup on a slower target device and build the checked-in iOS project on macOS. | Record cold load and update separately, prevent unnecessary precaching, and confirm Swift dependency resolution. |

## Implementation sequence

1. Contain identity and privacy risks. Scope UI state to its account and destination, stop caching authenticated REST in the service worker, make tracked location lifecycles cancellable, and make destructive server work retryable.
2. Restore order and payment consistency. Preserve the original order on reschedule, validate server acknowledgments, present recoverable partial states, and use one payment amount across the flow.
3. Repair flow and runtime state. Use a stable pagination cursor, isolate async requests by scope, preserve editable drafts, and pair resources with cleanup.
4. Verify the existing entry points with targeted automated cases. Run type checking, lint, tests, and build. Report native, staging, and device checks separately from local results.

## Product decisions and implementation status

“Implemented” describes the workspace changes. Device and hosted-service verification are tracked separately.

| Issues | Decision and implementation status |
|---|---|
| PRIV-01, FLOW-11, FLOW-12 | **Implemented.** Chat belongs to one account and one recipient thread. The storefront cart, checkout, and Q&A draft belong to one shop. Changing either destination starts a clean screen. Chat refresh merges existing history by message ID, including when realtime delivers a message before the send response. |
| PRIV-02, RUN-02, RUN-06, RUN-10 | **Implemented.** Stop or navigation invalidates pending GPS work. Closed deliveries release broadcast channels. Polls prevent overlap and ignore responses after cleanup. An expired agreement retries at most every 30 seconds. A timed-out GPS request cannot replace a more recent cache entry. |
| PRIV-03, PRIV-12 | **Implemented.** Stop disables GPS immediately and retries ending the exact share ID after reconnect. An already-open recipient card hides coordinates when the server stops returning the share. |
| PRIV-04, PRIV-05 | **Implemented in the migrations and Edge source.** Purge claims a lease before deleting, sweeps the account upload tree, paginates public and private files, surfaces cleanup errors, and records completion after identity deletion. Hosted execution remains a staging check. |
| PRIV-06, PRIV-07, PRIV-08, PRIV-10 | **Implemented.** Sign-out waits for Supabase before confirming, account changes reset client state, former private booking storage and REST caches are removed, and Google users whose sessions cannot refresh sign in again. |
| PRIV-09, RUN-05, RUN-12 | **Implemented.** Onboarding cleans up known unattached public files and retains files whose save outcome is uncertain. Verification requires an updated row. The purge job also removes old, unreferenced private verification files in batches. |
| PRIV-11, IOS-02 | **Android implemented.** Native sign-out requests unregister and clears listeners and notifications. Database binding gives an Android token one owner. iOS transport is pending configuration and device verification. |
| FLOW-01, FLOW-04 | **Implemented in the app and database.** Rescheduling changes the slot while preserving the original purchase, instructions, attachment, and quote. A new order retrieves current item names and prices, retains quantities, and rejects unavailable items before checkout. |
| FLOW-02, FLOW-03, FLOW-05 | **Implemented.** Booking and payment actions require a server receipt. Combined merchant operations succeed or roll back together. The UPI link and claim use the same server-issued amount for priced bookings. |
| FLOW-06, FLOW-07, FLOW-08 | **Implemented.** The queue uses the server's active token. Lists only confirm an acknowledged database write, and an item-save retry reuses its successfully created list. Deal notifications open the current request, where the user can decide whether to join. |
| FLOW-09 | **Implemented.** The QR is a shop setting that follows the owner across devices. Saved device-only QRs require re-upload. |
| FLOW-10, FLOW-13, FLOW-14, FLOW-17, FLOW-18 | **Implemented.** Dispute input retains focus, shop edits survive background refreshes, submitted onboarding drafts stay cleared, approval handlers stop on navigation, and direct-entry storefronts have an in-app Back destination. |
| FLOW-15, FLOW-16, FLOW-19 | **Implemented.** Notification history uses a timestamp-and-ID cursor, guards scope changes, carries forward displaced boundary rows, and updates read state on older loaded pages. |
| RUN-01, RUN-03, RUN-04 | **Implemented.** Query results expire after five minutes and the cache retains up to 160 entries. Late responses cannot win an active request or overwrite a newer shared cache entry. Removed image previews are released while retained previews stay usable. |
| RUN-07 | **Implemented on browsers with Web Locks.** Outbox entries persist independently, and replay is serialized across tabs where Web Locks are available. Expired actions are reported during replay. On platforms without Web Locks, cross-tab replay can still repeat a request. |
| RUN-08, RUN-09 | **Implemented.** A web update prompts the user to save and reload. Update listeners and polling stop on cleanup. The native app acknowledges OTA after the app shell mounts. Device rollback tests are pending. |
| RUN-11, IOS-01 | **Partial.** The committed Swift package paths use portable separators. Xcode verification and slower-device performance measurements are still pending. |

## Approved database changes

1. Enforce slot-only rescheduling in the database so older clients cannot change order terms. Bundle combined merchant actions into transactions and issue a server-authoritative payment amount at checkout.
2. Persist a business payment QR across devices and restrict write access to the appropriate business roles.
3. Make push registration exclusive to the current account for each installation. This requires reviewing existing duplicate token rows and testing the iOS transport before enabling it.
4. Add private verification cleanup with a retention rule that keeps documents needed for an active review, and make account purge and cancellation mutually exclusive. Review the Edge Function changes in staging before deployment.
5. End live sharing by a specific share ID in the database so a delayed stop request cannot close a newer share from another device.

### Implementation and release order

- **Bookings and payments.** The migration preserves all non-slot terms on reschedule, including quotes already shown to the customer. Combined merchant actions use one database transaction. A quote stays valid until an acknowledged claim, so a later deposit setting change cannot change the amount on an existing payment attempt. Bookings without a price still allow a customer-entered amount. [Booking and payment migration](supabase/migrations/20261201090000_booking_payment_integrity.sql)
- **Business QR, push, and sharing.** Only the business owner can set a QR referencing an upload in their own folder. Owners re-upload any QR saved only on an old device. Each Android FCM token has one binding. Ambiguous legacy duplicates are removed until the device registers again. New app builds stop a specific share ID. The old no-argument RPC remains callable during the client transition. iOS push still requires Apple configuration and device verification before enablement. [QR, push, and sharing migration](supabase/migrations/20261201091000_installation_qr_share.sql)
- **Account deletion and verification.** Customers can cancel during the 30-day grace period. Visibility restoration and cancellation run in one transaction. The existing purge job claims a 20-minute lease before destructive work, can retry an expired lease, and sweeps a limited batch of private verification files older than seven days that have no current reference. A request in progress keeps the account in deletion mode. [Purge coordination migration](supabase/migrations/20261201092000_account_purge_coordination.sql)

Apply the migrations to staging before deploying the updated Edge Functions and client. The client requires the new payment and cancellation RPCs. Older clients using direct deletion cancellation require an update once the database disables that write. Verify those upgrade paths before scheduling production rollout. No hosted database or function was changed during preparation.

The three migrations applied to an isolated PostgreSQL fixture. Checks covered quote stability after a deposit change, slot-only rescheduling, transaction rollback on an incomplete merchant action, token transfer, owner-only QR changes, stale share stops, grace-period cancellation, expired purge retries, private-file retention, and service-only permissions. Full Supabase integration with Auth, Storage, payment intents, device notifications and background location remains a staging release gate.

After the database changes, all **1,486 tests across 133 files** passed. The new client cases cover loading server quotes and requiring a persisted result from the combined merchant RPC.

## Verification results

- The full Vitest run passed **1,484 tests across 133 files**. New coverage verifies rejected payment claims, preserved reschedule terms, independent rider outbox writes, expired outbox actions, notification cursor ties, and paginated upload cleanup.
- TypeScript, application lint, ESLint, the production web build, legal page generation, and whitespace validation passed. The web build still reports large chunks and generated a 252-entry precache of approximately 6.47 MiB of built files. End-user startup and memory usage were not measured.
- Migration lint confirmed all 71 recorded applied migrations were unchanged. It reported zero errors and five existing discovery-function warnings.
- No database migration or hosted Edge Function deployment was performed. This checkout has no staging configuration. Live payment, auth, push, deletion and location flows, native iOS build and OTA rollback, and real-device performance still require verification.
