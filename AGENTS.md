# STRYT Engineering & Documentation Rules (`AGENTS.md`)

> Universal workspace instructions for all AI agents (`Antigravity`, `Codex`, `Claude Code`, `Cursor`, `Gemini CLI`, `Windsurf`, `Devin`) and contributors working in `STRYT`.

## 1. Stack & Source-of-Truth Anchors

- **Client:** React 18 + TypeScript (`strict`, Vite PWA + Workbox `injectManifest`), CSS design tokens in [`src/index.css`](src/index.css), MapLibre GL + Leaflet, Phosphor Icons.
- **Backend:** Supabase (PostgreSQL + PostGIS + RLS + Realtime + Storage + 12 Deno Edge Functions in [`supabase/functions/`](supabase/functions/)).
- **Native:** Capacitor 8 (`android/` + `ios/`) + `@capgo/capacitor-updater` OTA updates.
- **Schema Truth:** [`src/types/database.types.ts`](src/types/database.types.ts) + [`supabase/migrations/`](supabase/migrations/). Never assume a migration has been applied just because the `.sql` file exists; inspect live/staging state before altering RPCs or policies (`pg_get_functiondef` / `list_migrations`).

---

## 2. Compulsory Documentation Sync Policy (MANDATORY)

**Every code, schema, edge-function, route, feature-flag, or build-pipeline change MUST update the corresponding living documentation in the same change before handoff.**

| What You Changed | Living Docs You MUST Update |
|---|---|
| Routes, screens, guards, user/seller flows, feature flags (`src/lib/features.ts`, `src/lib/sellerFeatures.ts`), Play Store config, Edge Functions (`supabase/functions/*`) | [`archive/docs/product/PRODUCT_SCREEN_ATLAS.md`](archive/docs/product/PRODUCT_SCREEN_ATLAS.md) |
| System architecture, auth/delegation/RBAC (`business_access_sessions`, `has_business_scope`), multi-hat navigation (`hatNavigation.ts`), Realtime channels, scaling tiers | [`archive/docs/engineering/ARCHITECTURE.md`](archive/docs/engineering/ARCHITECTURE.md) |
| Directory layout, core services/libraries, npm commands, slot capacity or dispatch mechanics | [`archive/docs/engineering/CODEBASE_MAP.md`](archive/docs/engineering/CODEBASE_MAP.md) |
| SQL migrations (`supabase/migrations/`), tables, views, RPCs, triggers, RLS patterns | [`archive/docs/database/DATABASE_STRUCTURE.md`](archive/docs/database/DATABASE_STRUCTURE.md) |
| Top-level summary, npm entrypoints, root Quick Start / workflow overview | [`README.md`](README.md) |
| Investor metrics, launch phase status, monetization/milestone readiness | [`archive/docs/marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md`](archive/docs/marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md) |
| Added, renamed, moved, or archived any document under `archive/docs/` | [`archive/docs/README.md`](archive/docs/README.md) |

### Documentation Placement & Hygiene Rules

1. **Keep repo root clean:** Never create new standalone `.md`, `.pdf`, `.xlsx`, `.docx`, or scratch files at the repository root. Only `README.md` and `AGENTS.md` (plus optional assistant config files `GEMINI.md` / `CLAUDE.md`) live at root as markdown docs (`legal/` and `guide/` are app-bundled directories). Place all new architecture, product, launch, QA, plan, and design docs under the appropriate subfolder in [`archive/docs/`](archive/docs/README.md) and index them in [`archive/docs/README.md`](archive/docs/README.md).
2. **Use relative links only:** In tracked repository markdown, always use workspace-relative links (e.g., `./src/App.tsx` or `../engineering/ARCHITECTURE.md`). Never commit workstation-specific `file://` URIs.
3. **Never reintroduce retired terminology in active living docs:**
   - Do not describe STRYT as using financial escrow holding (`escrow` wording is retired; STRYT uses direct UPI/cash verification and milestone agreements).
   - Do not link `src/store.tsx` (replaced by `src/store.ts` + domain services) or outdated schema/table counts (`94 tables` -> `103` public tables / `3` views).
   - Keep `business_team_members` clearly marked as retired/legacy where mentioned; active staff delegation uses `business_access_sessions` and `has_business_scope()`.
4. **Update Status Banners:** When a plan doc in `archive/docs/plans/` is implemented, update its top status banner to record shipped status and commits/PRs so future work does not re-implement completed items.

---

## 3. Mandatory Pre-Handoff Verification Gate

Before concluding any implementation or documentation change, run and pass:

```bash
npm run check-docs      # Enforces doc links, Edge Function sync, root cleanliness & banned legacy phrases (part of npm run lint)
npm run lint            # CSS tokens, hardcoded strings, label association, tsc --noEmit, check-docs
npm run lint:eslint     # ESLint (--max-warnings 0)
npm run verify:ci:test  # Full CI gate: lint + eslint + full Vitest suite
```

Additional gates when relevant:
- `npm run verify` — when changing app bundle, Vite config, PWA/SW, or legal static generation (`dist/` build).
- `npm run lint:migrations` — whenever adding or modifying files under `supabase/migrations/`.
- `npm run check-migrations` / `npm run check-policy-grants` — when verifying live/staging DB parity (`DATABASE_URL` required).

---

## 4. Owner Directives (Standing Instructions — Read First)

Standing instructions from the product owner. **Any agent that receives a new lasting instruction from the owner MUST add it here in the same change**, dated, so every future agent knows it without being told again. Remove or update an entry only when the owner changes it.

| Since | Directive |
|---|---|
| 2026-12-09 | **Area ownership** (updated 2026-12-12). A dedicated native agent owns `mobile/` (the React Native app). The web/backend agent is the **CTO for everything else**: the web app, the Capacitor apps (`android/`, plus the `ios/` wrapper), `src/`, `supabase/`, `scripts/` and `archive/docs/`. Never edit the other agent's area; hand findings over through the owner. |
| 2026-12-09 | **Plans vs. work.** When the owner asks for a plan or review ("only make plan, do not implement"), deliver the plan and change nothing. Implement only after the owner says so. |
| 2026-12-09 | **Database changes.** Every change is a migration file applied **staging first (`laswruzdyqehziyupmdm`), then production (`gnswxlfmcwyhmzlfipql`)**, only after the owner approves that specific change, via `apply_migration` named after the file. Test on staging before production and record each apply in [`supabase/APPLY_LOG.md`](supabase/APPLY_LOG.md). An applied migration file is never edited; fixes go in a new file. |
| 2026-12-10 | **Supabase plan.** The project stays on the Free plan for now (Pro later), so production has **no restorable backups**. Take a manual restore point (`node scripts/export-live-data.mjs <dir-outside-repo> --verify`) before risky changes. `SUPABASE_PERSONAL_ACCESS_TOKEN` in `.env` expired on 2026-12-09 and must be renewed by the owner before those scripts work. |
| 2026-12-10 | **Goal: public release.** The target is a public Play Store / App Store release. Fix every known bug at its root (no workarounds), keep living docs in sync, and pass every gate in §3 before handing off. |
| 2026-12-10 | **Git.** Commit or push only when the owner asks. |
| 2026-12-10 | **Releases are split.** The owner commits and pushes `mobile/` separately. When asked to push, the web/backend agent stages and pushes only its own area (root `src/`, `supabase/`, `scripts/`, `archive/docs/`, root docs and config) and never includes `mobile/`. |
| 2026-12-10 | **Play pre-launch robot accounts stay.** The Google Play pre-launch test accounts in production (Google sign-in, phone `+919876543210`) are not to be deleted. Exclude them from metrics instead of removing them. **Changed 2026-12-16:** the one-time relaunch reset (row below) deletes every account except the admin, these included; Play's robots sign in afresh afterwards. Keep excluding them from metrics. |
| 2026-12-13 | **Company form.** STRYT is to be run by a **Private Limited company with two founders**. The registered office city is not yet decided; Indore and Bengaluru are both covered in [`archive/docs/launch/PVT_LTD_SETUP_GUIDE.md`](archive/docs/launch/PVT_LTD_SETUP_GUIDE.md). |
| 2026-12-14 | **Advisor role.** Beyond engineering, act for the owner as CTO, CEO, market analyst and strategist: think through every product, market and company question the owner raises and give a clear recommendation with its reasoning, risks and the evidence behind it, not a neutral list of options. Separate verified facts from assumptions (for example, projections in the pitch playbook are unvalidated until real usage proves them). |
| 2026-12-16 | **Login required to see the app.** Signed-out browsing (guest mode, [`archive/docs/design/GUEST_MODE_PLAN.md`](archive/docs/design/GUEST_MODE_PLAN.md)) is to be closed. On the web, a signed-out visitor sees the STRYT website and reaches the web app from there by logging in. The Capacitor apps stay apps: they open on login, not on the website. The owner wants this without changing settings or credentials. Implemented in Phase 2 (`L1`–`L12`). Live on the Azure production backend since 2026-12-17, where anonymous reads of user content are revoked by `20261217100600` (written as `20261216105000`); see [`supabase/APPLY_LOG.md`](supabase/APPLY_LOG.md). |
| 2026-12-16 | **Public relaunch: fix everything, then start fresh.** Before the public relaunch, fix every known issue (all 41 findings of [`SECURITY_AUDIT_2026-12-16.md`](archive/docs/security/SECURITY_AUDIT_2026-12-16.md) and every open item of the release tracker), implement the login-required decision above, then **reset production once**: delete every account and all user data, from notifications to photos, keeping only the admin account (login ID `admin`, the "zetax" admin). Kept: reference data (categories, moderation settings, seller-plan catalog), the admin audit trail, the 180-day legal registration copies, cron jobs, and the `app-updates` bucket. The work and its safety steps (staging rehearsal, backups, the owner's typed confirmation) are in [`PUBLIC_RELEASE_EXECUTION_PROMPT.md`](archive/docs/plans/PUBLIC_RELEASE_EXECUTION_PROMPT.md); progress in [`PUBLIC_RELEASE_PROGRESS.md`](archive/docs/plans/PUBLIC_RELEASE_PROGRESS.md). Not yet run. |
| 2026-12-16 | **Relaunch product decisions: the recommended option.** The owner accepted the recommended option for every open relaunch product question, so agents use those answers instead of asking again. They are listed in section 9 of [`PUBLIC_RELEASE_EXECUTION_PROMPT.md`](archive/docs/plans/PUBLIC_RELEASE_EXECUTION_PROMPT.md); among them: server changes that need the new app ship with the relaunch; anonymous API reads of user content are revoked once the login wall ships; the Play review accounts are recreated after the reset; on the map, a user's own spot comes only from GPS (ISSUE-048). This changes no approval rule: database changes still need the owner's approval (staging, then production; one request may list several named files), the data reset still needs the typed confirmation, and commit and push still wait for the owner. |
| 2026-12-16 | **Backend move to Azure.** The owner decided to run the production backend (self-hosted Supabase) on an Azure free trial whose credit ends about 2027-01-15, and to move back to Supabase Pro afterwards. Website, web app and Capacitor app reach the backend through `api.stryt.in`, so each move is a change of what that name points to and needs no further app update. The owner tests after the Play Store release; no separate test APK. |
| 2026-12-17 | **Fresh start, no data migration.** The owner decided that production starts fresh on the Azure backend (`api.stryt.in`): no user data is copied from the hosted Supabase project `gnswxlfmcwyhmzlfipql`. Azure keeps only the schema, reference data, the admin, and whatever users create there from now on. This takes the place of the one-time production reset in the relaunch row above. The hosted project is left as it is (not wiped, not copied) while older app versions still reach it. When the backend moves to Supabase Pro, the data created on Azure does move with it. |
| 2026-12-17 | **Website move to Azure.** The owner decided to move hosting of the website and web app (`stryt.in`, `www.stryt.in`) from Vercel to Azure Static Web Apps (app `stryt-web`, resource group `stryt-azure`), deployed by [`.github/workflows/web-deploy.yml`](.github/workflows/web-deploy.yml). The Vercel project and `vercel.json` stay as the rollback for about two weeks after the DNS switch. |
| 2026-12-17 | **One brand, live headers kept.** The approved lamp-and-STRYT artwork in [`archive/brand/`](archive/brand/) is the logo for the app icon, splash, boot screen, sign-in screens, loaders, website and store assets (`BrandArt.tsx`). The in-app headers (Home, side menu, business and provider dashboards) keep the live, ambient-lit lamp lockup (`BrandLockup.tsx`): the owner likes its live feel, so do not replace it. The old location-pin mark is retired. Rebuild sizes with `npm run brand:assets` and never redraw or enhance the masters unless the owner asks. |
| 2026-12-18 | **Provider location stays as it is.** The owner reviewed how a provider's location shows (the public pin rounded for privacy, "serves within X km" on the profile) and keeps it unchanged. Do not propose a service-area circle or area label for providers unless the owner raises it again. |
| 2026-12-18 | **Provider posts and stories travel with the provider (planned, `ISSUE-051`).** A provider's posts and stories always show at the provider's current spot, never pinned to a place; when the provider goes offline they stay at the last spot where the provider was online. The spot is approximate (about 1 km), updated only while the app is open, and only the latest spot is kept: the owner wants **no new Google Play location review**, so never add background location for this. Overrides the "provider location stays as it is" row above once built. Design: [`ISSUE-051`](archive/docs/qa/ISSUE_LOG_2026-12-12.md#issue-051--provider-posts-and-stories-do-not-move-with-the-provider). |
| 2026-12-18 | **Daily and regular visits approved.** Providers and businesses may offer visits on fixed days at a fixed hour (a cook every day at 8 am); the customer books a plan the seller accepts once, and each visit becomes its own booking. Design: [`ISSUE-050`](archive/docs/qa/ISSUE_LOG_2026-12-12.md#issue-050--no-daily-visit-at-a-fixed-hour-for-providers-and-businesses). |
| 2026-12-18 | **First real customer.** Production now holds the first real provider (STRYT's first customer). Take a restore point before every production database change, and never edit, reset or test against real users' data. |
| 2026-12-18 | **World feed and world chat on hold.** The owner halted the "World" view (a global feed or chat for everyone). Do not build or propose it again unless the owner raises it. Community posts stay local. |
| 2026-12-18 | **No pop-ups from the bottom when the app opens.** The owner removed the "Last 12 hours across your hats" sheet that slid up on opening the app: it looked cheap. Nothing should open by itself from the bottom on app open or return to the app; recent notifications stay one tap away on the Notifications screen. |
