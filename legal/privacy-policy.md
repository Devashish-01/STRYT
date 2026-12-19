# STRYT — Privacy Policy

**Effective Date:** 12 November 2026
**Last Updated:** 18 December 2026
**Version:** 1.5

---

## 1. Who we are (Data Fiduciary)

STRYT (the "Platform" — the app, **https://stryt.in**, and the native Android and iOS apps) is operated by Devashish Patel, 434 A, Vyanktesh Vihar, Chota Bangarda Road, Indore, Madhya Pradesh 452005 ("STRYT", "we", "us"). For the purposes of the **Digital Personal Data Protection Act, 2023 ("DPDP Act")**, STRYT is the **Data Fiduciary** that determines the purposes and means of processing your personal data. In these terms "you" / "Data Principal" means the individual whose personal data we process.

This Policy explains what personal data we collect, why, how, with whom we share it, how long we keep it, and the rights you have. It should be read with the [Terms & Conditions](terms-and-conditions.md), [Cookie Policy](cookie-policy.md), and [Data Retention Policy](data-retention-policy.md).

---

## 2. Scope and consent

2.1 This Policy applies to personal data we process about Users (Customers, Business owners, Providers, Delegated Users) and people who contact us.

2.2 By creating an Account and using signed-in features, you consent to the processing described here for the stated purposes. Where the DPDP Act permits, we also process certain data for **legitimate uses** (for example, to provide a service you asked for, for security, and to comply with law) and to perform our contract with you. Where we rely on your consent, you may withdraw it (see Section 11); withdrawal does not affect processing already carried out, and may mean you can no longer use features that depend on that data.

2.3 **Sign-in is required.** The app and the signed-in website need an Account. Before you sign in, our public website shows only general information, and we process only the basic technical and analytics data needed to serve it. We do not show nearby listings to people who are not signed in.

---

## 3. The personal data we collect

We collect only what the features you use require. Grouped by purpose:

### 3.1 Account and profile
- Your name (real name — **kept private by default**), your public handle (**alias**), profile photo or emoji avatar, phone number, email address, neighbourhood/area, city, preferred language, roles/"hats", and your notification/discovery radius.
- Authentication identifiers. **Google Sign-In (via Firebase Authentication)** gives us your Google account email and basic profile. **Phone sign-in** uses your mobile number. Google (Firebase Authentication) verifies it by SMS, and we keep the verified number to identify your account. Your sign-in number is private on your profile. Section 3.12 explains the contact details shared during an active delivery.
- If you choose to add a **WhatsApp contact number**, we store it separately. Your personal profile displays it only when you turn on the WhatsApp visibility setting. You can hide or remove it in your profile settings.
- Your choices for sharing your name, posts, asks, badges, WhatsApp number, email, city, rating and location, as well as your onboarding and account status.

### 3.2 Location data
- Your **exact device location (latitude/longitude)** when you grant permission, used to show what's nearby and to set your area; on the native app this may use native GPS.
- Your area, city, and PIN code derived by **reverse geocoding**, primarily through **Mapbox**, with OpenStreetMap/Nominatim used only as a fallback.
- Manual location choices (dropping a pin, setting a remote/"World" location, typed place searches — which are sent to **Mapbox** to return candidate places, with Nominatim as a fallback).
- Map tiles are served by OpenStreetMap-based tile providers (e.g. OpenFreeMap); your approximate map viewport is sent to load the relevant tiles.
- If you submit a **Place** (a point of interest for the Map — see Section 3.6), the coordinates and address you provide for it.
- **Providers: approximate working area.** If you are a Provider and switch on "Posts and stories travel with me", we store one approximate spot (rounded to about 1 km) while the app is open and you are online, so your posts and stories can be shown to customers near where you are working. Only the latest spot is kept, never a trail. It is updated only while the app is open and never in the background. When you go offline, your posts and stories stay at the last spot where you were online, shown as "Last active". You can switch this off or tap "Hide me now" at any time. When you are at your base area (within about 300 m), your base service area is shown instead of a live spot. This does not use background location.
- **We store your last-known location, not a location history/trail.**

### 3.3 Verification / KYC data (sensitive)
- If you choose to seek a **STRYT Verified** badge for a Business or Provider, the business or identity documents you upload (such as GST registration, trade/shop licence, PAN, or a **masked** Aadhaar with the first 8 digits hidden — do not upload unmasked Aadhaar images). These are stored in restricted cloud storage (`verification-docs`) and reviewed by a human. Raw verification files are automatically deleted from storage **30 days after the verification decision** (approval or rejection), or earlier if you delete the profile or account; only the verification status and admin audit record are retained. This is sensitive personal data and is used only for verification and trust/safety.

### 3.4 Listings and commercial data (Sellers)
- Business/Provider details: name, category, description, address and pinned coordinates, hours, service area/radius, photos, catalogue/service items and prices, portfolio images, offers, and **UPI ID / payment QR** you add for receiving payments.
- Team roster entries (name, phone, role) and delegated-access grants you create.

### 3.5 Transactions and activity
- Requests/"asks" (including description, budget, optional photos, voice-to-text you dictate, and whether posted anonymously), quotes/proposals and counter-offers, deals/agreements and their status and tracking, appointments/bookings and blocked slots, live-queue tokens and party size, and cart/checkout selections.
- **Bulk Deals and Group Buys**: a Business's bulk-offer listings; the quantity and notes you pledge when you join a Group Buy; and, once a pool's initiator accepts a Quote, your **claim pass** (a QR code, its quantity/price, and its redemption status and time).
- **Payment records as entered in the app**: method (UPI/cash), amount, an optional note/reference you type, and the claim/confirm/reject status — including **custom/freeform payments** you send a Business or Provider with no booking attached ("Pay any amount"). **We do not receive or store your bank details, UPI PIN, card numbers, or actual UPI transaction data — those stay with your bank and UPI app** (see Section 6). Records for the not-yet-live paid tiers (subscriptions, pro-payments, settlements) exist in the schema but are not activated for end-user charging.

### 3.5A PG & Hostel stays and resident ledgers
- If a PG or Hostel Business enables the **Residents** feature, the Business operator may record resident details (full name, mobile number, room and bed label, monthly rent, security deposit amount, monthly due day, move-in/move-out dates, and optional notes), generate monthly rent or extra-charge dues, and track maintenance tickets.
- If you are added as a resident, you link your Account only after accepting an invite or entering the PG's join code; once linked, you can view your stay details, submit UPI or cash rent payment claims (recorded as status labels — STRYT never holds rent or security deposits), and raise maintenance tickets.

### 3.6 Social, community, and reputation
- Community posts, comments, likes, poll votes, stories and who viewed them, follows, personal follow requests, bookmarks, saved lists, and saved searches/alerts.
- Ratings and reviews, vouches, skill endorsements, Q&A and upvotes, leaderboard points, and achievement badges.
- **Places to Visit** you submit (name, category, description, location, and photos) and their review status (pending/approved/rejected). Until approved, a submission is visible only to you and STRYT Admins.

### 3.7 Messaging
- Direct messages between Users, including text and photo attachments, and conversation metadata (participants, timestamps, read/typing status).
- **A location you send in a chat.** If you choose "Share location" in a chat, the place you pick (your current location, or your shop's location if you are replying as a business) is sent as a message and is visible to the other person in that conversation, like any other message. It is a one-time point, not live tracking, and is deleted with the message.

### 3.8 Safety and location-sharing
- Live-location shares and their recipients, one-time location-share grants (requests/approvals), your chosen emergency contacts (limited to people you've chatted with), and public tracking tokens for shareable tracking links.
- When you start a **live share with My People**, we collect your **precise location in the background** (including when the app is closed or not in use) until you stop sharing, so your chosen contacts can follow you on a map. We show an in-app disclosure before the system permission prompt, and a persistent notification while sharing is active. Nearby discovery without a live share uses while-in-use location only.
- (The society/gate-pass module exists in the schema but is **not currently enabled** for users.)

### 3.9 Device, notifications, and technical data
- Web-push subscriptions and Firebase Cloud Messaging device tokens (to deliver notifications), your in-app notifications, and technical data such as IP address, device/browser type, and app interactions collected to operate and secure the service.
- For the recent activity summary, we record when you last opened the app and when we last showed or sent the summary. We use those timestamps to limit repeated reminders across devices. You can choose whether to receive this summary as an Android notification.
- **Camera access** — used only when you actively take a photo (e.g. for a listing, profile, or Content) or scan a QR code; we do not access your camera at any other time.
- **Client error logs and crash reports** — when something goes wrong in the app we record the error message and where it happened, the app version, and basic device/browser details, so we can fix it. These are stored by us and sent to our error-monitoring processor (**Sentry**, Section 8.2). Personal data — phone numbers, email addresses, identity-document references, payment handles, coordinates and access tokens — is removed before an error report leaves your device.
- Listing **view counts** (business/provider view logs) for reliability and analytics.

### 3.10 Support, moderation, and audit
- Support tickets (category, your reply-to email, subject, message — delivered to us by email), bug reports (your opaque account identifier if signed in, the role you were using, timestamp, and description — which may also be logged to an internal bug-triage Google Sheet after automatic PII masking), reports you file about content/people, and account appeals.
- Administrative action logs (audit records of moderation/verification/deletion actions).
- Automated content-safety results about public content you post (for example a category such as "spam" or "abusive language", and how confident the check was), and whether a post, comment, review, request, story or deal is hidden while it is reviewed (Section 7.3).

### 3.11 Analytics
- **In-app usage events.** We record what happens in the app: for example that a screen was opened, a request was sent, a booking was made or answered, or a sign-in step failed. Each event carries the time, the app version, the platform (website or Android) and, for actions taken inside a Business or Provider console, the Business or Provider and the role you acted in. If you are signed in, the event is **linked to your Account**. If you are not, it is linked only to a random identifier that lasts for one browser session and is not kept on your device after it. Events do not contain your messages, phone number, email address or exact location. We use them to understand how the Platform is used, find where people get stuck, see whether Sellers are getting customers, and fix problems. They are stored in our own database (Supabase), and they are not sold or shared with advertisers or analytics companies.
- **Website hosting.** We do not use a third-party analytics service on the website. As with any website, our hosting provider receives your IP address and basic request details in order to deliver the pages to you.

### 3.12 Home delivery
Some Businesses offer home delivery. It involves three kinds of people, and each sees different data.

- **If you order for delivery (customer):** the delivery address you give (the text you type and the pin you drop), your name, your phone number, the items you ordered and any note or requested time, how you plan to pay, and a six-digit **hand-over code** you read out to the delivery partner. Your phone number is shown to the delivery partner **only once they are on their way to you**, and your real name only while the delivery is active. If you share a **tracking link**, anyone with the link sees the delivery's progress (for example "on the way"), never a location.
- **If you deliver for a Business (delivery partner):** the Business adds you to its team with a delivery role. While you are **on duty and have an accepted delivery**, we collect your **precise location, including in the background** (when the app is closed or the screen is off), so the Business can see where you are and the customer gets an accurate arrival time. We show an in-app disclosure before the system permission prompt and a persistent notification while it is on. We keep **only your latest position — not a trail of where you have been** — and it is erased as soon as the delivery or run ends. We also record each step of the delivery (assigned, picked up, on the way, arrived, delivered, or why it could not be delivered) with the time and who did it, hand-over code attempts, any cash you collect and record, and, where the Business allows an order to be left at the door, the **photo and note** you take as proof. Once you set off, the customer sees your name, photo and phone number.
- **If you are the Business:** you see the order, the customer's name and delivery address, your delivery partners' live location while they are delivering, proof photos, and a timeline of the order.
- **Customers never see a delivery partner's location.** They see progress and an estimated "minutes away", which our servers work out from the partner's position.

We do **not** intentionally collect special categories such as biometric, health, or financial-account credentials. Do not submit such data in free-text fields, photos, or documents unless a feature specifically requires it.

---

## 4. How and why we use your data (purposes)

We process personal data to:

- create, secure, and operate your Account and roles;
- show you relevant nearby shops, providers, requests, and community content based on your location and radius;
- enable core features — requests/quotes, deals, bookings, queues, walk-ins, cart/checkout, and the payment claim/confirm records;
- power reputation and trust features (reviews, vouches, verification, reports);
- enable messaging and safety features (live location, emergency contacts, tracking links) at your instruction;
- run home deliveries: assign and track them, confirm the hand-over, record cash collected, show customers progress and an arrival estimate, and keep a timeline of each order to resolve disputes;
- send you service/transactional notifications and, where enabled, respond to support requests;
- provide the statistical "smart price" suggestion (see Section 7);
- prevent fraud, abuse, and security incidents, enforce our Terms, and moderate content;
- maintain, debug, and improve the Platform (including error logs and analytics); and
- comply with legal obligations and respond to lawful requests.

We use personal data only for purposes compatible with those for which it was collected, consistent with the DPDP Act's purpose-limitation and data-minimisation principles.

---

## 5. Privacy by default (what other Users see)

5.1 **Your real name is private by default.** Strangers see your alias. Your profile privacy settings control whether other users see your name, WhatsApp contact, email, city, posts, asks, badges and rating. Personal follows require acceptance by the person you request to follow. Public Business and Provider listings can be followed directly.

5.2 **Exact location is private by default — from other Users.** Distances shown to other Users are computed server-side from the viewer's own location; your raw coordinates are not exposed **to them**. Exact location reaches another User only when you globally opt in, approve a specific one-time location request, start a live share, or — as a delivery partner — go on duty and accept a delivery, in which case the Business you deliver for sees it until the delivery ends.

This is about other Users, not about our processors. To turn coordinates into an area name, and to answer a place search, those coordinates or that query are sent to our geocoding provider (Section 8.2). Displaying a map also sends the area you are looking at to the map-tile provider. These are service providers acting on our instructions, not other Users, but they do receive location data.

5.2A **Providers' working area.** A Provider who switches on "Posts and stories travel with me" shows other Users an approximate area (about 1 km) together with their posts and stories, so that customers can find help nearby. It is never the Provider's exact position or home, and it is the Provider's choice, which can be turned off at any time.

5.3 **Sellers are more public by nature.** If you list a Business or Provider, your listing details (including business address, hours, catalogue, and contact options you enable) are public so customers can find and reach you.

5.4 **Anonymous posting.** Where a feature offers anonymous posting (e.g. certain requests/community posts), we still associate the content with your Account internally for safety and moderation, even though your identity is hidden from other Users.

---

## 6. Payments and your financial data

6.1 STRYT is **not** a payment processor and does not collect, hold, or transmit your money (see Terms Section 13). When you pay by UPI, you do so in your own UPI app; your **UPI PIN, bank account, and card details are never entered into or seen by STRYT**.

6.2 What STRYT stores is limited to the **record you and the Seller create** in the app: the amount, method, an optional reference you type, and the claim/confirm/reject status. A Seller's **UPI ID / QR** that they add to receive payments is stored so payment links/QRs can be generated.

6.3 Actual payment processing is performed by the **UPI ecosystem (NPCI, your bank, and your UPI app)** under their own terms and privacy policies, outside STRYT's control.

---

## 7. Automated processing and "AI"

7.1 The "smart price suggestion" is a **statistical aggregation** (median/quartiles) of recent comparable quote prices in your area, computed by our `ai-assist` server function using our own data. **It is not AI/LLM processing and it does not read or send your free-text content to any external AI service.**

7.2 We use automated logic for discovery, ranking, "nearby" results, wait-time estimates, and matching (e.g. saved-search alerts, request-to-seller matches). These are convenience features, are not "decisions" that produce legal or similarly significant effects on you, and may be inaccurate.

7.3 **Automated content-safety checks.** To keep public spaces safe, the text of public content you post or edit — community posts and comments, reviews, service requests, story captions, bulk deals, and business listings and provider profiles — may be checked automatically, and reports about such content may be triaged the same way. The check is done by **TypeSafe**, an AI service acting as our processor (Section 8.2). It returns judgments, not text: for example whether the content contains abusive language, a threat, a request for money or an OTP, someone else's personal details, or signs that someone may harm themselves. Before the text is sent, phone numbers, email addresses, ID numbers and UPI IDs in it are masked, and no account identifiers are sent. **Private chat messages and offer (proposal) messages are not checked.** Photos are not checked automatically. We carry out these checks on the basis of the consent you give when you create an Account (Section 2.2), only for the specified purpose of keeping public spaces on the Platform safe, and only on content you have chosen to publish or that has been reported.

7.4 **What happens with the result.** If the check finds a clear problem, the content may be hidden from other Users while a STRYT moderator reviews it; content that is only possibly a problem is flagged for review without being hidden. A post or comment is also hidden automatically when several different Users report it. Business listings and provider profiles are never hidden by the automated check. Content that is hidden stays visible to you, marked as under review. **A person decides** whether it is removed or restored — the automated check does not remove anything on its own. If you think your content was hidden by mistake, contact our Grievance Officer (Section 13).

7.5 Apart from Sections 7.3–7.4, we do not send your content to an external AI service. If that changes, we will update this Policy and give any notice, and obtain any consent, the law requires before doing so.

---

## 8. Who we share data with

We do **not sell** your personal data. We share it only as follows:

### 8.1 With other Users
As inherent to the features you use — e.g. a Seller sees your name/alias and details for a booking or deal you make with them; the recipient of a live-location share sees your live location; for a delivery, the delivery partner sees the customer's name, address and (once on the way) phone number, the customer sees the delivery partner's name, photo and phone number once they set off, and the Business sees the delivery partner's live location while they deliver; other Users see content you post per your privacy settings.

### 8.2 With processors / third-party services (Data Processors)
- **Supabase** — database, authentication, and file storage infrastructure that hosts app data on our behalf, including the in-app usage events described in Section 3.11.
- **Google / Firebase** — Google Sign-In and phone sign-in (Firebase Authentication, which sends the one-time SMS code and confirms it; your phone number is shared with Google for that purpose) and Firebase Cloud Messaging (push notifications).
- **Microsoft Azure** — website hosting, and the servers our backend (database, authentication and file storage) runs on.
- **Mapbox** — primary geocoding and place search; when you search a place or we reverse-geocode your coordinates, that query/those coordinates are sent to Mapbox to return results.
- **OpenStreetMap / Nominatim** — fallback geocoding, and the source of the underlying map tile data.
- **Map tile providers** — OpenFreeMap, CARTO, and Mapbox when a Mapbox style is in use. Showing you a map sends the map area you are viewing to whichever of these serves the tiles.
- **Overpass API (OpenStreetMap)** — queried for nearby public places when you browse the map.
- **Google (Gmail / Apps Script)** — sends and holds support-ticket emails in our support inbox (your reply-to email, category, subject, and message are included). Where configured, in-app bug reports (timestamp, opaque user ID, active role, and PII-scrubbed bug description) are also forwarded via Google Apps Script to an internal bug-tracking Google Sheet. Our stryt.in mailboxes are hosted by **Hostinger**, which therefore holds emails you send us at those addresses.
- **Web Push services** — the browser's push service to deliver web notifications.
- **Google (Gemini API)** — only if you use the optional STRYT AI assistant: your AI question, recent AI conversation summary, selected photos, language and form category names, to draft suggestions (see "Optional STRYT AI assistant" below).
- **Your browser's speech service** — on the website, the voice-to-text button uses your browser's built-in speech recognition where the browser offers it. Your browser's maker (for example Google, for Chrome) may process the audio under its own terms; STRYT receives only the resulting text. The Android app does not record audio.
- **Font and image providers** — the app and website load fonts from **Google Fonts** and some stock images from **Unsplash**. Your device fetches these files directly, so those providers receive your IP address and basic device and browser information.
- **Sentry** — error and crash monitoring (Section 3.9). Receives the technical details of an error after personal data has been removed from it; it does not receive your content, contacts or location.
- **TypeSafe** — automated content-safety checks (Section 7.3). Receives the text of public content and of reports about it, with phone numbers, email addresses, ID numbers and UPI IDs masked and no account identifiers; never private chat or offer messages.
- **NPCI/UPI and your bank/UPI app** — you interact with these directly to make payments (not a STRYT processor, but essential to the payment you initiate).

Each processor is engaged to process data on our instructions for the purposes above; they have their own privacy terms for the parts they control.

### 8.3 For legal, safety, and business reasons
We may disclose data where required by law, court order, or a lawful government request; to protect the rights, safety, or property of Users, the public, or STRYT; to prevent or investigate fraud, abuse, or security incidents; and, if STRYT is involved in a merger, acquisition, financing, or asset transfer, to the relevant party subject to this Policy.

---

## 9. Cross-border storage and transfers

9.1 Our infrastructure providers (Supabase, Microsoft Azure, Google/Firebase), our email providers (Google, Hostinger), our error-monitoring processor (Sentry), our content-safety processor (TypeSafe) and the other providers listed in Section 8.2 may store or process data on servers **outside India**, depending on region configuration. Where personal data is stored or transferred outside India, we will comply with the DPDP Act and any restrictions notified by the Central Government.

9.2 Our primary product audience is India. Infrastructure regions depend on each provider's project configuration (Supabase database/auth/storage, Microsoft Azure hosting, Google/Firebase). If you need the current hosting region details for a data-rights request, contact us at contact@stryt.in and we will provide them.

---

## 10. Data retention

We keep personal data only as long as needed for the purposes above or as required by law, and then delete or anonymise it. Account deletion is **self-serve** from Settings: a **30-day recoverable grace period**, then automatic permanent removal or irreversible anonymisation (including uploaded files and KYC documents), subject to guardrails (no active deals) and legally required retention. After deletion, your **registration details** (name, alias, phone number, email address and sign-up date), together with any **support tickets** and **bug reports** you submitted, are kept in restricted storage for **180 days** (per the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021, rule 3(1)(h), and for support/dispute auditing) and are then deleted. They are not visible to other Users or used for any other purpose, and are disclosed only in answer to a lawful request. In-app usage events, error logs and listing view logs are kept for up to 12 months; after an account is deleted, any that remain are linked only to the anonymised account. Full details and periods are in the [Data Retention Policy](data-retention-policy.md).

---

## 11. Your rights (DPDP Act)

As a Data Principal you have the right to:

- **Access** — a summary of the personal data we process about you and the processing activities.
- **Correction and updating** — correct or complete inaccurate or incomplete data (much of which you can do directly in your profile/settings).
- **Erasure** — delete your account and personal data from Settings (self-serve: hidden immediately, permanently purged after a 30-day grace period you can cancel — no administrator approval required), where retention is not legally mandated.
- **Withdraw consent** — as easily as you gave it, for processing based on consent.
- **Grievance redressal** — a readily available means to raise grievances with us (Section 13 and the [Grievance Redressal Policy](grievance-redressal-policy.md)).
- **Nominate** — nominate another individual to exercise your rights in the event of death or incapacity.

To exercise these rights, use the in-app controls or contact our Grievance Officer (Section 13). We may need to verify your identity, and we will respond within the timelines required by law. Some requests may be limited by legal-retention obligations or the rights of others (e.g. content already shared with other Users).

You also have the right to complain to the **Data Protection Board of India** if you are not satisfied with our response.

---

## 12. Security

12.1 We apply reasonable technical and organisational measures appropriate to the sensitivity of the data, including database **row-level security** (so Users can only access data they're permitted to), rate-limiting on sensitive actions (e.g. verification/admin/login flows), restricted server-side secrets kept out of the browser, origin-restricted server functions, and access controls on stored files.

12.2 No method of transmission or storage is completely secure; we cannot guarantee absolute security. You are responsible for the security of the Google account or mobile number you sign in with, the one-time codes sent to you (never share them), and any Business/Provider password you set.

12.3 In the event of a personal-data breach, we will follow the notification obligations under the DPDP Act, including notifying the Data Protection Board and affected Data Principals as required.

---

## 13. Grievance Officer and contact

For any question, request, or grievance about your personal data:

- **Grievance Officer:** Devashish Patel (Grievance Officer) — **grievance@stryt.in**, **+91 95897 81311**. Timelines and escalation are in the [Grievance Redressal Policy](grievance-redressal-policy.md).
- **Email:** contact@stryt.in (general) / support@stryt.in (support)
- **In app:** Account → Help & Support
- **Postal:** 434 A, Vyanktesh Vihar, Chota Bangarda Road, Indore, Madhya Pradesh 452005

We will acknowledge and address grievances within the timelines set out in the Grievance Redressal Policy and applicable law.

---

## 14. Children

The Platform is for Users **18 and older** and is not directed at children (persons under 18 under the DPDP Act). We do not knowingly process children's personal data without verifiable parental/guardian consent. If we learn we have, we will delete it and close the account. You confirm you are 18 or older when you sign up; we do not otherwise verify age. See Terms Section 48.

---

## 15. Cookies and local storage

The Platform uses cookies and browser local storage (for example to keep you signed in and remember preferences such as language and dismissed prompts). Details and choices are in the [Cookie Policy](cookie-policy.md).

---

## 16. Third-party links and content

The Platform may contain links or content from third parties (e.g. a Seller's external contact, or map data). We are not responsible for the privacy practices of third parties; review their policies.

---

## 17. Changes to this Policy

We may update this Policy from time to time. We will update the "Last Updated" date and, for material changes, provide notice through the Platform. Continued use after changes take effect constitutes acceptance, to the extent permitted by law.


## Optional STRYT AI assistant

STRYT AI is optional and stays off until you use it. Manual onboarding and every screen remain available without it.

- **What goes to Google Gemini.** When you select **Agree & send**, this device remembers your consent for this account. To withdraw it, open the STRYT AI menu and select **Ask again before sending**. For each online request, STRYT sends your question, recent AI chat text, any photos you select (re-encoded as JPEG, which removes location and camera metadata), your app language and the category names of the form you are filling. STRYT does not send your bookings, orders, payments, contact details or other account records to Gemini. Those are looked up inside STRYT, on your device, after Gemini suggests which screen or list you asked for.
- **Saved chat (optional).** If you turn on saving in the STRYT AI menu, STRYT stores your last 10 questions and the AI's text replies (no photos and no booking details) for 30 days, linked to your account. You can load it again or delete it at any time with "Delete saved chat". It is deleted automatically after 30 days or when your account is deleted. Otherwise the conversation is kept only on screen until you clear or close the app.
- **Catalogue changes.** For a business or provider you own, the AI can suggest catalogue items and prices. Nothing changes until you review each row and press confirm; the confirmation expires after 5 minutes.
- **Usage records.** STRYT keeps the time of each AI request, the feature used, the result (success or failure) and the token count, linked to your account, for 90 days to enforce daily limits, control costs and prevent abuse.
- **Reports.** "Report reply" sends the reply text and your account identifier to STRYT support as a bug report.

Do not put sensitive personal information in AI questions or photos. AI suggestions can be wrong: check them before you use them.
