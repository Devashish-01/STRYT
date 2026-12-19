# STRYT — Data Retention Policy

**Effective Date:** 12 November 2026
**Last Updated:** 19 December 2026
**Version:** 1.3

This Data Retention Policy explains how long STRYT keeps personal data and content, and what happens when you delete your account or a listing. It forms part of the [Terms & Conditions](terms-and-conditions.md) and [Privacy Policy](privacy-policy.md).


---

## 1. Principles

1.1 We retain personal data only for as long as necessary to fulfil the purposes described in the [Privacy Policy](privacy-policy.md), to operate and secure the Platform, to resolve disputes, and to comply with legal obligations — after which we delete or irreversibly anonymise it.

1.2 We follow **data minimisation** and **storage limitation** consistent with the DPDP Act.

---

## 2. While your account is active

We keep your account and content while your account is active so the Platform works — your profile, listings, transactions, messages, reputation, and preferences. You can edit or delete much of this yourself at any time (profile fields, posts, stories, listings, catalogue items, etc.).

**Self-expiring content:**
- **Stories** expire automatically between **1 hour and 7 days** after posting (as set by you), unless pinned as **Highlights**, and are then removed. "Story views" and reactions on a story are removed with it, and the story's photo is removed from storage in the daily clean-up. Your own list of people or shops whose stories you muted is kept until you unmute them or delete your account.
- **Requests/"asks"** carry an **auto-expiry of up to 24 hours** as chosen by you, after which they stop being shown as open.
- **Live-location shares** run only until you stop them (or the share/session ends); **one-time location grants** are time-limited and revocable.
- **Slot holds / short windows** (e.g. the ~10-minute deal confirmation window, appointment slot holds) lapse automatically.

---

## 3. Account deletion (Customer)

3.1 **Self-service deletion + grace period.** You can delete your account from Settings without contacting support or waiting for an administrator. Your account then enters a **30-day grace period** during which it is hidden from other Users but **recoverable in one tap**. After the grace period, deletion completes automatically. (Admins may still force-delete early for safety or legal reasons.)

3.2 **Guardrails.** Deletion cannot complete while you have **active Deals/Agreements** (not completed, cancelled, or disputed). These must be resolved first. (These are internal status checks; STRYT holds no money — see Terms Section 13.)

3.3 **What permanent deletion does.** When deletion proceeds (automatically after the grace period, or earlier via an authorised admin force-delete), STRYT:
- **anonymises your user record** — for example replacing your name with "Deleted User", zeroing your phone number, clearing your avatar, unlinking and anonymising your personal details in any linked PG/hostel residency records, and marking the account disabled with a deletion timestamp;
- **deletes your uploaded files** from storage, including avatars, stories, request photos, business/catalogue/portfolio photos, and **KYC/verification documents**;
- **deletes the Business and Provider profiles you own**, along with their catalogue items, offers, portfolio items, packages, and stories (deleting them, or where a hard delete is not possible, anonymising and suspending them);
- **deletes your authentication identity** so you can no longer sign in; and
- **updates your deletion request** to completed and **writes an audit-log entry** of the action.

3.4 **What may remain, and why.** After deletion, limited data may persist:
- **Content already shared with, sent to, or copied by other Users** (e.g. a message another User received, or a screenshot) is outside our unilateral control.
- **Records tied to another party's rights or ongoing matters** — for example a completed transaction, a review you left about a Seller, or a dispute — may be retained in anonymised or minimal form for the other party's records, fraud prevention, and legal defence.
- **Registration details, support tickets and bug reports.** Your **registration details** (name, alias, phone number, email address and sign-up date), along with any **support tickets** or **bug reports** you submitted, are kept in restricted storage for **180 days** after deletion (IT Rules 2021, rule 3(1)(h) for registration details; dispute resolution and safety/support auditing for tickets and bug reports), and are then deleted. Bug descriptions logged for triage are automatically scrubbed of detected PII. They are not visible to other Users or used for any other purpose, and are disclosed only in answer to a lawful request.
- **Audit/compliance logs** (`admin_actions`) are retained for security, accountability, and legal-obligation purposes, for up to 3 years.
- **Anonymised or aggregate data** that no longer identifies you may be retained for analytics and service improvement.
- **Residual backups** may hold data briefly until they cycle out (see Section 6).

---

## 4. Business / Provider deletion

4.1 A Business or Provider profile can be deleted (by the owner, subject to the same active-deal guardrails, or by an Admin). On deletion, STRYT purges the profile's catalogue/portfolio/offers/packages/stories and its uploaded photos and KYC documents, and either hard-deletes the profile or, if that is not possible due to linked records, **anonymises and suspends** it (e.g. name set to "Deleted Business"/"Deleted Provider", contact zeroed, photos cleared).

4.2 Deleting a Business/Provider profile does not delete the owner's Customer account; the owner can continue as a Customer.

4.3 Reviews, ratings, and transaction records tied to other Users may be retained in anonymised/minimal form as in Section 3.4.

---

## 5. Suggested retention periods by data category

The periods below are the maximum periods STRYT keeps each kind of data, unless a legal hold applies (Section 7). "Anonymised account" means the deleted account described in Section 3.3: the record stays only as "Deleted User", with no name, phone number, email or photo.

| Data category | Retention target |
|---|---|
| Active account profile & settings | While account is active; deleted/anonymised on account deletion |
| Stories | Auto-expire 1 hour–7 days (product behaviour); Highlights until unpinned/deleted |
| Requests/"asks" | Open until fulfilled or auto-expiry (up to 24h); the record is kept while your account is active and is then linked only to the anonymised account |
| **Delivery partner's live position** | Only the latest position is stored; it is erased automatically when the delivery or run ends *(hard-coded in the product — database trigger)* |
| Delivery records (address, steps and times, hand-over attempts, cash records, proof photo and note, order timeline) | Same as Deals/Agreements below |
| Deals/Agreements, appointments, queue tokens, payment **records** | While your account is active, and up to 3 years after completion for disputes, fraud prevention and legal claims (the general limitation period under Indian law); linked only to the anonymised account after deletion |
| PG & Hostel resident ledgers, rent dues, and maintenance tickets | While the PG residency/business profile is active, and up to 3 years after move-out/completion for rent and dispute records; if a linked resident deletes their STRYT account, their linked resident record is unlinked and their personal details anonymised |
| Direct messages | While your account is active. After deletion, messages you sent stay with the people who received them, shown as from "Deleted User" |
| Reviews, ratings, vouches, endorsements | Retained as community record; anonymised link to a deleted author |
| KYC / verification documents | Automatically deleted from storage **30 days after the verification decision** (approval or rejection), or earlier when the Business/Provider profile or your account is deleted. The verification decision (approved/rejected, when and by whom) is kept in the audit log |
| Push tokens / web-push subscriptions | Until you disable notifications or the token expires/deletion |
| In-app notifications | Up to 12 months |
| Support tickets & bug reports | Up to 24 months while your account is active, or **180 days after account deletion** (then deleted; bug descriptions scrubbed of detected PII before internal triage) |
| Registration details of a deleted account (name, alias, phone, email, sign-up date) | 180 days after deletion, in restricted storage (IT Rules 2021, rule 3(1)(h)); then deleted |
| Reports & appeals | For trust/safety record and any legal need |
| Admin action / audit logs | Up to 3 years, or longer only under a legal hold (Section 7) |
| Client error logs / listing view logs | Up to 12 months |
| In-app usage events ([Privacy Policy](privacy-policy.md) §3.11) | Up to 12 months; linked only to the anonymised account after deletion |
| STRYT AI saved chat (only if you turn on saving: last 10 questions and text replies, no photos) | 30 days, or earlier when you delete it or delete your account |
| STRYT AI usage records (time, feature, success or failure, token count) | 90 days, for daily limits, cost control and abuse prevention |
| STRYT AI questions and photos sent for an answer | Not stored by STRYT unless saved chat is on; processed by the AI service provider to produce the answer |
| Crash reports held by Sentry (error monitoring) | Per Sentry's plan retention — 30 days on the current plan |
| Backups | Short rolling window (Section 6) |


---

## 6. Backups

Encrypted or access-controlled backups maintained by our infrastructure providers may retain copies of data for a limited period after deletion from the live system, purely for disaster recovery. Such copies are not used for normal operations and are overwritten on the backup cycle.

---

## 7. Legal holds

We may retain specific data beyond these periods where required to comply with a legal obligation, respond to a lawful request, or establish, exercise, or defend legal claims. Such data is retained only for as long as the obligation or matter requires.

---

## 8. Your rights

You can access, correct, and request erasure of your personal data, and withdraw consent, as described in the [Privacy Policy](privacy-policy.md) Section 11, subject to the guardrails and retained-data exceptions above. To exercise these rights, use in-app controls or contact the Grievance Officer (see the [Grievance Redressal Policy](grievance-redressal-policy.md)).

---

## 9. Changes

We may update this Policy. We will update the "Last Updated" date and give notice of material changes through the Platform.
