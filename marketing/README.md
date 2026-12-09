# STRYT — External AI Marketing Kit (Closed-Test Edition)

> **Purpose:** This folder is a **completely self-contained marketing pack** designed to be uploaded or pasted into **any external web AI tool** (ChatGPT, Claude, Gemini, Canva AI, invideo AI, etc.) with **no access to the STRYT codebase or VS Code**.
>
> **Current Stage:** Google Play **14-day Closed Testing** (`in.stryt.app`, build line `v1.0.107`).  
> **Primary Goal:** Recruit **25–30+ Android testers** (to safely clear Google Play's **12 continuous opted-in testers for 14 days** requirement) while seeding real neighborhood density and building reusable launch content.

---

## How to Use This Folder With Any Web AI

Upload the markdown files below (plus the relevant images from `reference-assets/`) into your web AI chat or creative tool in this order:

1. **`01_PRODUCT_AND_BRAND_BIBLE.md`** — Gives the AI everything about what STRYT is, exact live features, supported categories, exact Warm Dusk hex colors, typography, brand marks, voice, and **strict "DO NOT INCLUDE" compliance rules** (critical!).
2. **`02_CLOSED_TEST_MARKETING_PLAYBOOK.md`** — Gives the AI the exact closed-test marketing strategy: "Street Zero" micro-neighborhood seeding, Instagram `Comment "STRYT"` → Automated DM funnel, Google Group vs. Email List tester onboarding, Reddit split playbook (`r/AndroidClosedTesting` vs. local/founder subs), Day 1–14 execution plan, and WhatsApp outreach scripts.
3. **`03_PREVIOUS_ASSETS_AUDIT_AND_GUIDE.md`** — Explains the visual style of our previous Instagram posts inside `reference-assets/previous-instagram-posts/` — **what to keep visually** and **the exact flaws/outdated screens that MUST be fixed** when generating new posts and Reels.
4. **`04_AI_ASSET_GENERATION_PROMPTS.md`** — Ready-to-use prompts and exact output specs (1080×1350 posts/carousels, 1080×1920 Reels, invideo scripts, Canva design briefs, and Reddit posts) so any web AI generates **postable** assets immediately.

---

## Folder Contents

```text
marketing/
├── README.md                                  <- Start here
├── 01_PRODUCT_AND_BRAND_BIBLE.md              <- Product facts, brand tokens, voice & compliance guardrails
├── 02_CLOSED_TEST_MARKETING_PLAYBOOK.md       <- Full 14-day closed-test GTM strategy, IG/Reddit funnels & scripts
├── 03_PREVIOUS_ASSETS_AUDIT_AND_GUIDE.md      <- Audit of previous IG creatives (what to keep vs. fix)
├── 04_AI_ASSET_GENERATION_PROMPTS.md          <- Copy-paste prompts for ChatGPT, Gemini, Claude, Canva & invideo
├── posts/                                     <- Ready-to-post 1080x1350 IG PNGs + copy & Reddit templates
│   ├── READY_TO_POST_COPY.md                  <- Captions, IG Bio, auto-DM replies, Story prompts & Reddit posts
│   ├── 01_Ad_Ask_Your_Street.png              <- Standalone Hero Ad 1 (Street dusk photography + Ask Your Street UI)
│   ├── 02_Ad_Skip_The_Wait.png                <- Standalone Hero Ad 2 (3D salon chair + live queue UI)
│   ├── 03_Ad_Zero_Commission_Shops.png        <- Standalone Hero Ad 3 (Cafe/shop photography + 0% UPI hook)
│   ├── 04_Ad_Brand_Poster_Closed_Test.png     <- Standalone Hero Ad 4 (3D glass location-pin diorama brand poster)
│   ├── 01_Ask_Your_Street_Carousel/           <- Cohesive 4-slide editorial carousel (Slide_01..04.png)
│   ├── 02_Tester_Opt_In_Carousel/             <- 3-slide Android tester recruitment & 30-sec opt-in guide
│   └── 03_Tester_Opt_In_Stories/              <- Three 9:16 (1080x1920) Instagram Stories for link/poll stickers
├── reddit/                                    <- Ready-to-post Reddit pack (copy + 16:9 showcase banners)
│   ├── REDDIT_POST_PACK.md                    <- Copy for r/AndroidClosedTesting, r/pune, r/betatests & r/IndiaTech
│   ├── 01_Reddit_Closed_Test_Banner.png       <- 1600x900 banner for r/AndroidClosedTesting test swaps
│   └── 02_Reddit_Local_Beta_Showcase.png      <- 1600x900 showcase graphic for local/beta feedback subs
├── scripts/
│   ├── render-posts.mjs                       <- Re-render standalone hero ads & editorial carousel
│   ├── render-opt-in-posts.mjs                <- Re-render tester opt-in carousel & 9:16 Stories
│   └── render-reddit-posts.mjs                <- Re-render 1600x900 Reddit showcase banners
└── reference-assets/
    ├── brand/
    │   ├── stryt-icon-512.png                 <- Official app icon (512x512)
    │   ├── stryt-favicon.svg                  <- Vector app icon
    │   ├── stryt-og-image.png                 <- Brand banner / social OG card
    │   └── stryt-feature-graphic-1024x500.png <- Play Store hero graphic (streetlamp + floating cards)
    └── previous-instagram-posts/              <- Reference visuals & copy from v1 batch (DO NOT repost as-is)
        ├── Preview.png                        <- Visual contact sheet of all previous IG posts
        ├── STRYT-Simple-Closed-Test.png
        ├── STRYT-Simple-Closed-Test-Caption.txt
        ├── 04_Single_01_Nearby_Discovery.png
        ├── 05_Single_02_Shops_and_Skills.png
        ├── Captions.txt
        ├── 01_The_Good_Stuff_Is_Close/
        ├── 02_For_The_Shops/
        └── 03_Skills_Next_Door/
```

---

## Mandatory Safety Note Before Uploading Anywhere
This folder intentionally excludes internal developer credentials, test OTP numbers, database IDs, and private tester emails so it is **safe to share with external web AIs**. Never paste your private tester Gmail list or Play Console keys into third-party AI tools.
