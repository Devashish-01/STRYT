# 02 — Closed-Test Marketing Playbook (Today Through Day 14 + Day 15 Switch)

Use this playbook to design every campaign post, Reel, DM flow, Reddit thread, and tester message between **now and Google Play Production graduation**.

---

## 1. The Golden Strategic Rule of Closed Testing
**Do NOT run broad paid ads or pan-India viral consumer campaigns during the 14-day closed test.**

Why:
1. **Play Store Access Gate:** Strangers outside your closed-test invite list hit an unavailable Play link and bounce permanently.
2. **Hyperlocal Cold-Start Problem:** STRYT works via a 1–5 km neighborhood radius. If 30 testers open the app in 30 random pin codes with zero local shops, the map feels empty in 30 seconds.
3. **What Google Play Actually Grades at Day 14:**
   - At least **12 testers continuously opted in for 14 consecutive days** (so recruit **25–30+** as a safety buffer against uninstalls/opt-outs).
   - Genuine testing activity, real feedback collected, and product updates/fixes shipped *during* the closed test (Google asks about this in the Production Access questionnaire).

**Strategy Summary:** Run **"Street Zero" Micro-Cluster Seeding + Controlled Social Funnel + Content Stockpiling**.

---

## 2. Target Mix: "Street Zero" (25–30+ Testers)
Instead of scattering invites randomly, anchor your core testing group in **one walkable 2–3 km neighborhood** (e.g., 1–2 dense Pune clusters like Kothrud/Karve Nagar or Baner/Aundh, or your immediate local neighborhood):

- **5–7 Founding Local Shops & Solo Pros** on that street:
  - 1–2 kiranas / general stores, 1 cafe or bakery, 1 salon/barber, 1–2 solo pros (electrician, tutor, photographer, home baker).
  - Help them publish real items, timings, and UPI QRs so the neighborhood map looks alive on Day 1.
- **18–23 Local Consumers / Neighbors** within 2–3 km:
  - Friends, college students, society residents, colleagues who can actually browse those real local shops and test **Ask Your Street**.
- **Optional Safety Buffer (from `r/AndroidClosedTesting`):**
  - Test-for-test indie Android developers solely to guarantee your continuous 14-day opt-in count never dips near 12 even if a friend resets their phone.

---

## 3. Two-Lane Social Funnel: Instagram vs. Reddit

### Lane A — Instagram (`@strytindia`): `Comment "STRYT"` → Automated DM
This is our main visual & builder-story channel during closed testing.

- **Post CTA:** Ask viewers to **comment `"STRYT"`** (do **not** ask them to comment their personal email publicly).
- **Automation Safety:** Run automation strictly through an official **Meta API tool** (e.g., ManyChat, LinkDM)—never unofficial browser scripts that trigger Instagram action blocks on a young account.
- **Fixing the Drop-Off Gap (`Email Collected ≠ Opted-In Tester`):**
  Google's 14-day timer only starts **after** the user opens the Play opt-in link, taps **"Become a tester"**, and installs from Play. A manual 24-hour delay kills 50%+ of conversions. Pick one of these two DM setups:
  - **Setup A — Google Group + Instant Auto-DM (Zero Wait, Best for Social Strangers):**  
    Link a Google Group (e.g., `stryt-testers@googlegroups.com`) to your Play Closed Testing track. The automated DM immediately replies with a 2-step link:
    1. *Join the Google Group with your active Play Store Gmail.*
    2. *Tap the Play Store Opt-In link, tap **Become a tester**, and install STRYT.*
  - **Setup B — Curated Email List + 2-Field Form (Best for "Street Zero" Local Control):**  
    The automated DM sends a tiny 2-field form asking for **City/Area + Active Play Store Gmail**. You batch-add Gmails into Play Console once/twice a day, and an automated email (Apps Script / Zapier) immediately sends the Play Opt-In link + 3-step install instructions.

#### Ready-to-Use IG Automated DM Script (Setup A — Instant Google Group Flow)
> **DM Triggered on Comment `"STRYT"`:**  
> Hey! Thanks for helping test **STRYT** (*Your Street. Your People.* — discover local shops, live queues & ask nearby pros without middlemen fees). 🙌  
>
> **How to join the Android Closed Test (takes 30 sec):**  
> 1️⃣ Join our tester group using the **exact Gmail signed into your Google Play Store**: `https://groups.google.com/g/stryt`  
> 2️⃣ Tap **"Become a tester"**: `https://play.google.com/apps/testing/in.stryt.app`  
> 3️⃣ Download STRYT on Google Play: `https://play.google.com/store/apps/details?id=in.stryt.app`  
>
> ⚠️ **Important:** Please keep STRYT installed & opted in for **14 continuous days** (Google requires this before public launch). Drop any bugs or your area/city by replying right here!

#### Ready-to-Use IG Automated DM Script (Setup B — Email Form Flow)
> **DM Triggered on Comment `"STRYT"`:**  
> Hey! Thanks for checking out **STRYT** (*Your Street. Your People.*). 🙌  
>
> We're in our **14-day Android closed test** right now. Drop your **Play Store Gmail + neighborhood/city** in this 20-second form so I can whitelist your invite: `[FORM_LINK]`  
>
> As soon as you're added, you'll get the official Google Play opt-in link. Only ask: please keep the app installed for 14 days and tell us honestly what feels broken or helpful!

---

### Lane B — Reddit: NO "Comment STRYT" Bait & NO Automated DMs
Reddit moderators delete *"comment X for a DM"* engagement-bait posts immediately, and automated unsolicited DMs trigger Reddit shadowbans/suspensions. Use **two distinct human-written approaches**:

1. **`r/AndroidClosedTesting` (Volume & 14-Day Compliance Safety Net):**
   - Straightforward developer-to-developer post with app summary, screenshots, Google Group link + Play opt-in link + Web opt-in link, and a genuine offer to test their apps for 14 days in return.
2. **Local & Indian Tech/Startup Subreddits (e.g., `r/pune`, `r/indianstartups`, `r/developersIndia`):**
   - **Check each subreddit's self-promotion rules first.**
   - Write a grounded, transparent founder text post (no graphic ad flyer, no `"Comment STRYT"`): explain the real problem (*WhatsApp society spam, 30% aggregator cuts, invisible salon wait times*), share 1–2 honest screenshots, ask for 15–20 brutally honest local testers, and include a direct signup form link or ask interested locals to reply/DM manually.

---

## 4. Day-by-Day Execution Plan (Days 1 to 15)

### Days 1–3: Lock the 25–30 Testers & Light Up "Street Zero"
- Publish 1 clean Instagram closed-test post/Reel (`Comment "STRYT"`) + 1 `r/AndroidClosedTesting` post + direct WhatsApp outreach to local neighbors and 5–7 shops.
- Verify every tester sees **"You are a tester"** and installs from Google Play.
- Start one private **STRYT Founding Neighbors WhatsApp Group** (25–30 people max).

### Days 4–9: Guided Tester Missions + Capture Real Launch Content
Don't just say *"try the app."* Run **3 short missions** (one every 2 days) in your WhatsApp group to generate real usage and actionable feedback:
- **Mission 1 (Day 4 — Discovery):** Browse Explore & Map, check which local spots show Open, bookmark 1 spot.
- **Mission 2 (Day 6 — Hero Wedge: "Ask Your Street"):** Post 1 real local request (e.g., custom cake, haircut slot, repair quote); have your 5 seeded shops/pros reply with quotes in real time.
- **Mission 3 (Day 8 — Live Action & Honest Roast):** Try joining a queue, booking a slot, or testing checkout/chat, then drop **1 bug + 1 confusing thing** in the group.

**Stockpile Day-15 Content During Days 4–9 (Hold Paid Ads Until Production):**
- Screen-record real `"Ask Your Street → live quotes in minutes"` loops for Reels.
- Record 15-second phone clips of your founding shop owners talking about **0% commission direct UPI** vs. 30% aggregator apps.

### Days 10–14: Ship Fixes, Gather Proof & Prep Day-15 Public Launch
- Ship at least **1 visible improvement/fix** based on tester feedback (via closed track / OTA) and log every feedback item + fix for Google Play's Production Access questions.
- Collect **5–8 real tester/shop quotes** for launch carousels and social proof.
- Prepare Day-15 switch-over assets:
  - Counter QR tent cards/stickers for your 5–7 founding shops (*"Skip the wait / Order direct at 0% fee on STRYT"*).
  - Updated Instagram bio link + captions pointing directly to the public Google Play Store listing (replacing all *"Comment STRYT for invite"* CTAs).

---

## 5. Ready-to-Use Direct WhatsApp Outreach Scripts

### Script 1: For Friends / Neighbors (Consumer Testers)
> Hey! Need a 2-minute favour 🙏 We built **STRYT** — a hyperlocal app to discover nearby shops, check live salon/shop wait times, and post **"Ask Your Street"** requests to get quotes from local pros without spamming 5 WhatsApp groups.  
>
> We're in Google Play's mandatory **14-day closed test** before public launch. Can you join with your Play Store Gmail, install it from Play, and just keep it on your phone for 14 days? (Trying 1–2 features & sharing honest feedback helps tons!)  
> 1. Join tester group: https://groups.google.com/g/stryt
> 2. Tap "Become a tester": https://play.google.com/apps/testing/in.stryt.app
> 3. Download on Play Store: https://play.google.com/store/apps/details?id=in.stryt.app

### Script 2: For Local Shop Owners / Solo Pros ("Street Zero" Supply)
> Namaste [Name], we're launching **STRYT** in [Neighborhood] — a neighborhood app where nearby customers within 1–5 km can see your catalog/services, check when you're open, book slots or join queues, and pay you **directly via your own UPI with 0% commission** (unlike 25–30% aggregator apps).  
>
> Before our public Play Store release in 2 weeks, we're onboarding **5–7 founding local shops** in [Neighborhood] for our closed test — completely free, and I'll set up your storefront & catalog with you in 10 minutes. Can I drop by or help you get listed today?
