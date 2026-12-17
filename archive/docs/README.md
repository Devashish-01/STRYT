# STRYT Documentation

All project documentation lives under `archive/docs/` (and must stay synchronized with code changes per [`AGENTS.md`](../../AGENTS.md) and `npm run check-docs`).  
**Exception:** `legal/` and `guide/` stay at the repo root because the app bundles them at build time (`src/lib/legalDocs.ts`, `src/lib/guideDocs.ts`).

---

## Quick links

| I want to… | Start here |
|------------|------------|
| **Product screen atlas & Phase 0–4 roadmap** | [product/PRODUCT_SCREEN_ATLAS.md](./product/PRODUCT_SCREEN_ATLAS.md) |
| **System architecture & schema** | [engineering/ARCHITECTURE.md](./engineering/ARCHITECTURE.md) · [database/DATABASE_STRUCTURE.md](./database/DATABASE_STRUCTURE.md) |
| **Closed test checklist (today)** | [launch/PLAY_CLOSED_TEST_TODAY.md](./launch/PLAY_CLOSED_TEST_TODAY.md) · [Google_Play_14_Day_Testing_Tracker.xlsx](./launch/Google_Play_14_Day_Testing_Tracker.xlsx) |
| **Launch the app (Play + website)** | [launch/LAUNCH_DAY_2026-12-17.md](./launch/LAUNCH_DAY_2026-12-17.md) (public launch, 17 Dec 2026) · [launch/LAUNCH_REPORT.md](./launch/LAUNCH_REPORT.md) |
| **Play Store checklist** | [plans/app-plans/PLAY_STORE_CHECKLIST.md](./plans/app-plans/PLAY_STORE_CHECKLIST.md) |
| **Background location (Play Console)** | [launch/play-console/BACKGROUND_LOCATION_DECLARATION.md](./launch/play-console/BACKGROUND_LOCATION_DECLARATION.md) |
| **Deploy / build Android** | [engineering/DEPLOYMENT_GUIDE.md](./engineering/DEPLOYMENT_GUIDE.md) |
| **Understand the codebase** | [engineering/CODEBASE_MAP.md](./engineering/CODEBASE_MAP.md) |
| **Audit & mature flows (Deployment Tracker)** | [gaps/MASTER_FLOW_AUDIT_TRACKER.md](./gaps/MASTER_FLOW_AUDIT_TRACKER.md) |
| **Troubleshoot flows (AI Code Graph)** | [engineering/CODE_GRAPH.md](./engineering/CODE_GRAPH.md) |
| **Product overview** | [product/PRODUCT_GUIDE.md](./product/PRODUCT_GUIDE.md) |
| **Investor pitch deck playbook** | [marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md](./marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md) |
| **Set up STRYT legally in India** | [Company & Legal Documents master guide and offline tracker](./launch/COMPANY_DOCS_MASTER_TRACKER.html) |
| **Legal policies (source)** | [`../legal/README.md`](../../legal/README.md) |
| **In-app user guides (source)** | [`../guide/`](../../guide/) |

---

## Folder structure

```
archive/docs/
├── README.md                 ← you are here
├── CODE_OF_CONDUCT.md        Community guidelines & contributor standards
├── launch/                   Launch readiness, go-live, Play Console
├── product/                  Features, screen atlas, strategy, product guides
├── design/                   UX/UI design docs per role
├── engineering/              Architecture, codebase map, deployment, build, debug
├── database/                 Schema catalog, drift baseline, migration wave reports
├── gaps/                     Field-tested gap logs per flow (Customer, Provider, Business, Community, Team)
├── analysis/                 Deep-dive audits (app-analysis)
├── plans/                    Feature & release remediation plans (app-plans)
├── audits/                   Reviews, readiness, historical MD_FILES
├── marketing/                Pitch playbook, SEO and growth docs
├── qa/                       Device test matrices & QA checklists
├── security/                 Access matrices, storage & edge security audits
└── trackers/                 UI & release trackers
```

---

## security/

| File | Description |
|------|-------------|
| [SECURITY_AUDIT_2026-12-16.md](./security/SECURITY_AUDIT_2026-12-16.md) | **Open findings, none fixed yet** — code-level security audit: 41 findings (3 Critical, 11 High, 11 Medium, 16 Low) with file/line evidence, abuse path and fix for each |
| [SECURITY_AUDIT_PROMPT.md](./security/SECURITY_AUDIT_PROMPT.md) | Copy-paste AI prompts for this repo: one to run a code-level security audit, one to fix a single finding safely |

---

## qa/

| File | Description |
|------|-------------|
| [SELLER_PLAN_MANUAL_CHECKLIST.html](./qa/SELLER_PLAN_MANUAL_CHECKLIST.html) | Interactive owner checks for Business and Provider plans, pricing, activation, seller tools, reminders and expiry across 16 trades per role. Saves local results and exports CSV. |
| [ISSUE_LOG_2026-12-12.md](./qa/ISSUE_LOG_2026-12-12.md) | **Open issue log** — owner-reported issues with screenshots and causes, input for the fix plan |
| [PUBLIC_RELEASE_ENGINEERING_TRACKER.md](./qa/PUBLIC_RELEASE_ENGINEERING_TRACKER.md) | **In progress:** public release tracker — issue register, coverage matrix, database status, verification evidence and resume point |
| [DEVICE_MATRIX.md](./qa/DEVICE_MATRIX.md) | Device test matrix |
| [DEVICE_QA_CHECKLIST.md](./qa/DEVICE_QA_CHECKLIST.md) | Device QA checklist |

---

## gaps/

Field-tested defect, omission, and ready-to-use logs per operational domain:

| File | Description |
|------|-------------|
| [MASTER_FLOW_AUDIT_TRACKER.md](./gaps/MASTER_FLOW_AUDIT_TRACKER.md) | **Master flow maturity & deployment audit tracker (all 51 flows across 12 domains)** |
| [CUSTOMER_ONBOARDING_GAP_LOG.md](./gaps/CUSTOMER_ONBOARDING_GAP_LOG.md) | Customer onboarding & first-beat flow audit |
| [PROVIDER_ONBOARDING_GAP_LOG.md](./gaps/PROVIDER_ONBOARDING_GAP_LOG.md) | Service provider registration & portfolio audit |
| [BUSINESS_ONBOARDING_GAP_LOG.md](./gaps/BUSINESS_ONBOARDING_GAP_LOG.md) | Merchant onboarding & store setup audit |
| [COMMUNITY_POSTS_GAP_LOG.md](./gaps/COMMUNITY_POSTS_GAP_LOG.md) | Community feed, comments & post interaction audit |
| [TEAM_ACCESS_GAP_LOG.md](./gaps/TEAM_ACCESS_GAP_LOG.md) | Business team members, scoped delegation & duty audit |
| [APPOINTMENT_BOOKING_GAP_LOG.md](./gaps/APPOINTMENT_BOOKING_GAP_LOG.md) | Customer appointment booking sheet, availability & scheduling audit |
| [GAPS_LOG.md](./gaps/GAPS_LOG.md) | Master gap log across all subsystems |

---

## launch/

| File | Description |
|------|-------------|
| [LAUNCH_DAY_2026-12-17.md](./launch/LAUNCH_DAY_2026-12-17.md) | Public launch on the Azure backend: what was done the night before, the owner's morning steps (Play version check, TypeSafe, support email, phone test) and the week's deadlines |
| [PLAY_CLOSED_TEST_TODAY.md](./launch/PLAY_CLOSED_TEST_TODAY.md) | Owner step-by-step Google Play closed test checklist |
| [COMPANY_DOCS_MASTER_TRACKER.html](./launch/COMPANY_DOCS_MASTER_TRACKER.html) | **Master guide** for two founders in Indore or Bengaluru. Download or open locally for checklists, budget, calendar, templates, official sources and C/D mapping. Keep progress exports private. |
| [FREE_COMPANY_AND_PRODUCT_CERTIFICATES.md](./launch/FREE_COMPANY_AND_PRODUCT_CERTIFICATES.md) | Free resources and technical verification companion |
| [PVT_LTD_SETUP_GUIDE.md](./launch/PVT_LTD_SETUP_GUIDE.md) | **C-list companion** — Indore and Bengaluru, ordered steps, costs, founders' agreement and other templates (written 2026-12-13) |
| [INDIA_LEGAL_SETUP_GUIDE.md](./launch/INDIA_LEGAL_SETUP_GUIDE.md) | **D-list companion** — licences, policies and records, deadlines, paid help, templates (updated 2026-12-13) |
| [Google_Play_14_Day_Testing_Tracker.xlsx](./launch/Google_Play_14_Day_Testing_Tracker.xlsx) | 14-day closed-test tester & feedback log |
| [DELIVERY_FLOW_GOOGLE_MAPS_PLAYSTORE_BLUEPRINT.md](./launch/DELIVERY_FLOW_GOOGLE_MAPS_PLAYSTORE_BLUEPRINT.md) | Delivery & Maps Play verification video blueprint |
| [CLOSED_TEST_REMEDIATION_STATUS.md](./launch/CLOSED_TEST_REMEDIATION_STATUS.md) | Supabase & closed-test remediation status |
| [LAUNCH_REPORT.md](./launch/LAUNCH_REPORT.md) | **Main launch report** — code fixes done + your manual to-do |
| [GOAL_LIVE.md](./launch/GOAL_LIVE.md) | Launch scope trims (what's in / out for v1) |
| [GOAL_LIVE_AUDIT.md](./launch/GOAL_LIVE_AUDIT.md) | Pre-launch product audit & known bugs |
| [play-console/](./launch/play-console/) | Google Play Console copy & declarations |

---

## product/

| File | Description |
|------|-------------|
| [PRODUCT_SCREEN_ATLAS.md](./product/PRODUCT_SCREEN_ATLAS.md) | Authoritative screen atlas, backend map & Phase 0–4 roadmap |
| [SERVICE_FEATURE_MATRIX.html](./product/SERVICE_FEATURE_MATRIX.html) | Offline service and feature decision matrix. Review code evidence and market sources, decide access by type, role and plan, then export the implementation brief. |
| [STRYT_CEO_REPORT.html](./product/STRYT_CEO_REPORT.html) | CEO decision report for the proposed 15-seller trial. Compare business and provider offers, explore prices and download a draft for the decision matrix. |
| [SELLER_PLAN_STUDIO.html](./product/SELLER_PLAN_STUDIO.html) | Interactive business and provider feature guide. Open locally in a browser to compare signup defaults, edit plans by category and export a copy. |
| [STRYT_SELLER_PLAN_BUILDER.html](./product/STRYT_SELLER_PLAN_BUILDER.html) | Plan builder: all 52 seller features (live, built-not-on-sale, plan ideas) for every business and provider type. Put each feature in Free/Basic/Pro/Premium/add-on/off per type, compare types, edit in a full matrix, export Markdown or JSON (written 2026-12-13). |
| [PRODUCT_GUIDE.md](./product/PRODUCT_GUIDE.md) | End-to-end product guide |
| [PUNE_PLACES_MASTER_CATALOG.md](./product/PUNE_PLACES_MASTER_CATALOG.md) | Draft catalog of Pune & near-Pune places ready for approval before app seeding |
| [PUNE_PLACES_PHOTOS_CATALOG.md](./product/PUNE_PLACES_PHOTOS_CATALOG.md) | Verified Wikimedia Commons cover & gallery URLs for the 139 Pune & near-Pune places |
| [STRYT-FEATURES.md](./product/STRYT-FEATURES.md) | Feature inventory |
| [STRYT-STRATEGY-MAPS.md](./product/STRYT-STRATEGY-MAPS.md) | Strategy & positioning maps |

---

## design/

| File | Description |
|------|-------------|
| [UI_UNIFICATION_WORKLOG.md](./design/UI_UNIFICATION_WORKLOG.md) | UI unification worklog & token history |
| [DESIGN_PRINCIPLES.md](./design/DESIGN_PRINCIPLES.md) | Core design principles |
| [DESIGN_POLISH_ROADMAP.md](./design/DESIGN_POLISH_ROADMAP.md) | UI polish backlog |
| [PRE_RELEASE_UX_POLISH_REPORT.md](./design/PRE_RELEASE_UX_POLISH_REPORT.md) | **Pre-release UX polish report** — surgical fixes across cold start, search, storefront, UPI & tap targets |
| [BUSINESS_DESIGN.md](./design/BUSINESS_DESIGN.md) | Business console UX |
| [PROVIDER_DESIGN.md](./design/PROVIDER_DESIGN.md) | Provider console UX |
| [GUEST_MODE_PLAN.md](./design/GUEST_MODE_PLAN.md) | Guest browse funnel |

---

## database/

| File | Description |
|------|-------------|
| [DATABASE_STRUCTURE.md](./database/DATABASE_STRUCTURE.md) | Authoritative PostgreSQL/PostGIS schema reference (`103` public tables) |
| [HANDOFF.md](./database/HANDOFF.md) | Database rules, drift guardrails & migration verification checklist |
| [DRIFT_BASELINE_2026-09-11.md](./database/DRIFT_BASELINE_2026-09-11.md) | Initial production schema reconciliation baseline |
| `W2`–`W7_COMPLETION_REPORT.md` | Security & notification migration wave completion reports |

---

## engineering/

| File | Description |
|------|-------------|
| [ARCHITECTURE.md](./engineering/ARCHITECTURE.md) | Full-stack technical architecture & telemetry |
| [TEAM_ACCESS_ARCHITECTURE_AND_FLOW.md](./engineering/TEAM_ACCESS_ARCHITECTURE_AND_FLOW.md) | Multi-persona & shop-login access architecture |
| [CODEBASE_MAP.md](./engineering/CODEBASE_MAP.md) | Repo structure & key modules |
| [DELIVERY_SYSTEM_AS_BUILT.md](./engineering/DELIVERY_SYSTEM_AS_BUILT.md) | Implemented delivery dispatch, tracking & COD pipeline |
| [STATE_MACHINES.md](./engineering/STATE_MACHINES.md) | Domain finite state machine transitions |
| [SCALING_RUNBOOK.md](./engineering/SCALING_RUNBOOK.md) | Scaling thresholds, telemetry limits & runbooks |
| [DEPLOYMENT_GUIDE.md](./engineering/DEPLOYMENT_GUIDE.md) | Deploy web + mobile |
| [MUMBAI_MIGRATION.md](./engineering/MUMBAI_MIGRATION.md) | Tokyo → Mumbai dump/restore runbook |
| [android_build_steps.md](./engineering/android_build_steps.md) | Android build steps |
| [debug/PAYMENT_CONFIRMATION_DEBUG.md](./engineering/debug/PAYMENT_CONFIRMATION_DEBUG.md) | Payment flow debugging |

See also: [audits/MD_FILES/CAPACITOR_ANDROID_GUIDE.md](./audits/MD_FILES/CAPACITOR_ANDROID_GUIDE.md) · [database/DATABASE_STRUCTURE.md](./database/DATABASE_STRUCTURE.md)

---

## analysis/

Executive and technical analysis reports (formerly `app-analysis/`):

| # | File |
|---|------|
| 00 | [MASTER_EXECUTIVE_SUMMARY.md](./analysis/app-analysis/00_MASTER_EXECUTIVE_SUMMARY.md) |
| 01 | [ARCHITECTURAL_ANALYSIS.md](./analysis/app-analysis/01_ARCHITECTURAL_ANALYSIS.md) |
| 02 | [BUSINESS_POTENTIAL_AND_MONETIZATION.md](./analysis/app-analysis/02_BUSINESS_POTENTIAL_AND_MONETIZATION.md) |
| 03 | [DATA_AND_ALGORITHMS_SPECIFICATION.md](./analysis/app-analysis/03_DATA_AND_ALGORITHMS_SPECIFICATION.md) |
| 04 | [SECURITY_PERFORMANCE_AND_CODE_AUDIT.md](./analysis/app-analysis/04_SECURITY_PERFORMANCE_AND_CODE_AUDIT.md) |
| 05 | [UX_DESIGN_AND_USER_FLOW_REVIEW.md](./analysis/app-analysis/05_UX_DESIGN_AND_USER_FLOW_REVIEW.md) |

---

## plans/

Feature implementation plans (formerly `app-plans/`):

| File | Description |
|------|-------------|
| [PUBLIC_RELEASE_EXECUTION_PROMPT.md](./plans/PUBLIC_RELEASE_EXECUTION_PROMPT.md) | **In execution (Phases 0–3 local done):** master public relaunch runbook covering all 41 security findings, `ISSUE-044`–`048`, login-required gate, and one-time production data reset |
| [PUBLIC_RELEASE_PROGRESS.md](./plans/PUBLIC_RELEASE_PROGRESS.md) | **In progress:** live item-by-item progress log for `PUBLIC_RELEASE_EXECUTION_PROMPT.md` (Phase 0 verified, Phase 1–3 local implemented, mobile handoff notes, verification log) |
| [`data-reset/2026-12-16/`](./plans/data-reset/2026-12-16/01_backup_in_database.sql) | **Ready for staging rehearsal (`D1`–`D2`):** December 2026 backup, reset, and verification SQL kit (`01_backup_in_database.sql`, `02_reset.sql`, `02_reset_PRODUCTION.sql`, `03_verify.sql`) |
| [PRODUCTION_DATA_RESET_PLAN.md](./plans/PRODUCTION_DATA_RESET_PLAN.md) | **Superseded (2026-10-18 kit in [`data-reset/`](./plans/data-reset/)):** historical October reset notes superseded by `data-reset/2026-12-16/` & Phase 6 |
| [ISSUE_001_011_EXECUTION_PLAN.md](./plans/ISSUE_001_011_EXECUTION_PLAN.md) | **In progress:** Production execution plan & subtask tracker for `ISSUE-001`–`ISSUE-011` |
| [ISSUE_039_043_IMPLEMENTATION_PROMPT.md](./plans/ISSUE_039_043_IMPLEMENTATION_PROMPT.md) | **Web, Supabase DB (`20261215100000`–`120000`) & `send-push` deployed staging + prod (device push test open):** payment claims, booking cards, radius results, map search and audible notifications |
| [ISSUE_039_043_EXECUTION_PLAN.md](./plans/ISSUE_039_043_EXECUTION_PLAN.md) | **Web & Backend live (CI `.aab`/`.apk` + phone push checks remaining):** Engineering audit, root-cause tracker, and verification checklist for `ISSUE-039`–`ISSUE-043` |
| [PG_MANAGEMENT_INTEGRATION_PLAN.md](./plans/PG_MANAGEMENT_INTEGRATION_PLAN.md) | **Phase 1 Implemented & Prod Live (Pending Deploy & Staging E2E):** Verticalized `"stay"` PG package, `"residents"` feature/scope, `pg_residents` / `pg_rent_dues` / `pg_tickets` ledger & RPCs, `/business/:id/manage/residents`, and conditional resident `/my-stay` portal |
| [REACT_NATIVE_MIGRATION_PLAN.md](./plans/REACT_NATIVE_MIGRATION_PLAN.md) | **Phases 0–4 Implemented (`mobile/`):** Side-by-side Expo Prebuild Android/RN app in [`mobile/`](../../mobile/) sharing the live Supabase backend (`mobile/src/core/` + native bridges + customer/seller/delivery UIs) |
| [REACT_NATIVE_1_TO_1_REPLICATION_PLAN.md](./plans/REACT_NATIVE_1_TO_1_REPLICATION_PLAN.md) | **Head-to-Toe 1:1 Web-to-RN Replication & Play Plan:** Strategic architecture (Shared Brain + Component Kit), exact file-by-file `src/` reuse matrix, page-by-page spec for all ~105 routes, and Play Store rollout checklist |
| [REACT_NATIVE_PRODUCTION_RELEASE_PLAN.md](./plans/REACT_NATIVE_PRODUCTION_RELEASE_PLAN.md) | **CTO Audit & Play Release Plan:** Gap analysis of [`mobile/`](../../mobile/) vs web parity, P0 auth/push/Play compliance blockers, missing screens, and phased release roadmap |
| [PRE_RELEASE_2_REMEDIATION_PLAN.md](./plans/PRE_RELEASE_2_REMEDIATION_PLAN.md) | **Delivered in `v1.0.107`:** 6-pillar release hardening spec (logout, delegate/delivery, 12h multi-hat inbox, hat isolation, precise GPS, feature-first sellers) |
| [STRYT_RELEASE_1_GEMINI_HANDOVER.md](./plans/STRYT_RELEASE_1_GEMINI_HANDOVER.md) | Release 1 candidate handover & verification checklist |
| [00_INDEX.md](./plans/app-plans/00_INDEX.md) | Plans index |
| [STRYT_REMEDIATION_PLAN.md](./plans/STRYT_REMEDIATION_PLAN.md) | Phase 0–4 production remediation plan |
| [GEOFENCING_HARDENING_PLAN.md](./plans/GEOFENCING_HARDENING_PLAN.md) | Geofencing & PostGIS latency hardening plan |
| [multi-persona-implementation-plan.md](./plans/multi-persona-implementation-plan.md) | Multi-persona storefront & order implementation plan |
| [brainstorm.md](./plans/brainstorm.md) | Multi-persona specification notes |
| [SERVER_LOCATION_MUMBAI.md](./plans/SERVER_LOCATION_MUMBAI.md) | **Plan:** move Supabase Tokyo → Mumbai |
| [PLAY_STORE_CHECKLIST.md](./plans/app-plans/PLAY_STORE_CHECKLIST.md) | Play Store launch checklist |
| [DONE_SUMMARY.md](./plans/app-plans/DONE_SUMMARY.md) | Completed plan items |
| `01_` – `10_*.md` | Individual feature plans |

---

## audits/

Reviews and historical readiness reports:

| File | Description |
|------|-------------|
| [INVESTOR_DUE_DILIGENCE_REVIEW.md](./audits/INVESTOR_DUE_DILIGENCE_REVIEW.md) | Candid investor due-diligence review, planning critique & 60-day investability milestones |
| [STRYT_CODE_AUDIT.md](./audits/STRYT_CODE_AUDIT.md) | Full-repo code & readiness audit |
| [STATUS_REPORT.md](./audits/STATUS_REPORT.md) | Historical milestone status report |
| [PRODUCTION_READINESS.md](./audits/MD_FILES/PRODUCTION_READINESS.md) | Production ship-readiness |
| [SECURITY_AUDIT.md](./audits/MD_FILES/SECURITY_AUDIT.md) | Security audit |
| [ISSUES.md](./audits/MD_FILES/ISSUES.md) | Tracked issues |
| [TASKS.md](./audits/MD_FILES/TASKS.md) | Task backlog |
| [archive/](./audits/MD_FILES/archive/) | Older audits & pipeline reports |
| [semantic-review/](./audits/semantic-review/) | Automated semantic reviews |

---

## marketing/

| File / Folder | Description |
|---------------|-------------|
| [STRYT_PITCH_DECK_MASTER_PLAYBOOK.md](./marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md) | Investor-ready pitch playbook & market benchmarks |
| [seo/](./marketing/seo/) | SEO master plan, keywords, content calendar, technical SEO |

---

## At repo root (not moved)

| Path | Why it stays |
|------|--------------|
| [`README.md`](../../README.md) | GitHub project home |
| [`AGENTS.md`](../../AGENTS.md) | Compulsory repository documentation & coding agent rules |
| [`legal/`](../../legal/) | Bundled into app for Terms / Privacy screens |
| [`guide/`](../../guide/) | Bundled into app for in-app Help & FAQ |
| [`supabase/README.md`](../../supabase/README.md) | Lives with Supabase config |
| [`.env.example`](../../.env.example) | Environment variable template |
