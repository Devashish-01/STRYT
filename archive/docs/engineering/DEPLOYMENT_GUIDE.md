# STRYT — Deployment Guide

> Release paths checked on 18 December 2026. The website and API run on Azure. The Capacitor iOS updater reads signed web bundles from the same API. Android receives new builds through Google Play.

## 1. Release paths

| Surface | Trigger | Destination |
|---|---|---|
| Website and web app | Eligible pushes to `main` or manual dispatch | Azure Static Web Apps |
| Capacitor Android | Android release workflow | Google Play |
| Capacitor iOS web bundle | Manual production OTA workflow | Signed files in `app-updates` |
| Database | Owner-approved individual migrations | Staging first, then Azure production |

## 2. Website and web app

[Web deployment](../../../.github/workflows/web-deploy.yml) builds the app and legal pages and publishes to `stryt-web`. Check the protected routes and public website after deploying. Keep the Vercel rollback configuration during the transition. Web and Capacitor clients use `api.stryt.in` for the backend.

## 3. Path 2 — Android APK via GitHub Actions (Auto)

**Trigger:** Every `git push` to `main` OR manual trigger from GitHub Actions tab

**Workflow file:** `.github/workflows/android-release.yml`

**What happens step by step:**

```
git push origin main
        ↓
GitHub Actions runner (ubuntu-latest) spins up
        ↓
1. npm ci                          (install dependencies)
2. Write .env from GitHub Secrets  (Supabase, Firebase, Mapbox keys)
3. npm run build                   (Vite web bundle → dist/)
4. npx cap sync android            (copy dist/ into Android project)
5. ./gradlew assembleRelease       (compile signed APK)
   — Signs with keystore from ANDROID_KEYSTORE_BASE64 secret
        ↓
6. node scripts/upload-apk.mjs    (upload stryt.apk to Supabase Storage)
7. GitHub Release created          (tag: android-latest, file: stryt.apk)
        ↓
https://stryt.in/stryt.apk now serves the new APK
```

**Build time:** ~5 minutes end-to-end.

**GitHub Secrets required** (set in repo Settings → Secrets):

| Secret | What it is |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon/public key |
| `VITE_FIREBASE_API_KEY` | Firebase API key |
| `VITE_FIREBASE_APP_ID` | Firebase app ID |
| `VITE_MAPBOX_TOKEN` | Mapbox map token |
| `ANDROID_KEYSTORE_BASE64` | Release keystore (base64 encoded) |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Key alias |
| `ANDROID_KEY_PASSWORD` | Key password |

**Who gets this update?**
- New users downloading the APK get the new version
- **Existing installed users do NOT** — they need an OTA update (see Path 3)

---

## 4. Signed Capacitor iOS updates

Use [the manual iOS workflow](../../../.github/workflows/ota-release.yml) on `main` with `PUBLISH_IOS_OTA` only for an approved web bundle. The workflow runs CI first and uses the `production-ota` environment. Changes to permissions, plugins, the embedded verification key or native code need a store build.

- [OTA configuration](../../../scripts/ota-config.json) supplies the same origin and public key to Capacitor and the release scripts. The app requests `https://api.stryt.in/functions/v1/app-update`.
- For a local release, `npm run ota:publish` uses the current package version. Use a new version for every bundle. The storage credential must belong to the active backend and the private signing key must match the installed public key. Keep both out of client configuration.
- The publisher verifies the signed checksum before uploading the ZIP and versioned manifest. It updates `latest.json` last. Versioned files are immutable. If the pointer write fails after both files have uploaded, use the rollback command for that exact version.
- `npm run ota:rollback -- <version>` verifies the downloaded ZIP against its archived signature before changing the pointer. It rejects missing manifests, unsigned releases and modified archives. It only changes the version offered on future checks. To restore an older release lacking a signed archive, publish a reviewed build under a fresh version.

## 5. Version gates

Deploy [app-update](../../../supabase/functions/app-update/index.ts) with the client change. Android checks `MIN_NATIVE_VERSION` and opens Google Play. The iOS store gate requires both `IOS_MIN_NATIVE_VERSION` and a valid `IOS_APP_STORE_URL`. Leave the iOS floor unset until the corresponding App Store release is available. The OTA compatibility floor remains independent of the iOS store prompt. A missing or unreachable server leaves the installed app usable.

## 6. Database releases

Follow [the owner directives](../../../AGENTS.md) and [apply log](../../../supabase/APPLY_LOG.md). Verify the live definitions and create a rollback from the catalog. Obtain approval for the specific files, apply them individually to staging and run the transaction tests. Record the versions and checks. Take a fresh verified restore point before any approved production database change. Never use real customers as test fixtures.

The older hosted project is retained for old clients. Production is the self-hosted Supabase instance at `api.stryt.in`. Do not infer the target from a local historical connection string. Update [database types](../../../src/types/database.types.ts) and the [database guide](../database/DATABASE_STRUCTURE.md) when the schema changes.

## 7. Payment Model — UPI Direct (No Platform Fee)

STRYT does **not process payments**. It is a coordination layer only.

### How it works

```
Customer taps "Pay" in STRYT
        ↓
STRYT opens UPI intent deeplink:
upi://pay?pa=business@ybl&pn=ShopName&am=100&cu=INR&tn=Booking+Payment
        ↓
Customer's UPI app (GPay / PhonePe / BHIM / Paytm) opens
Customer enters PIN → payment goes DIRECTLY bank-to-bank
STRYT never sees the money — zero cut, zero processing fee
        ↓
If business has a PhonePe Soundbox linked to their merchant UPI ID:
→ Soundbox announces payment regardless of which app customer used 🔊
        ↓
Customer taps "I've Paid" in STRYT
Status → PENDING_CONFIRM
        ↓
Business taps "Confirm" in STRYT console
Status → PAID ✓
```

### Why this model

| Fact | Detail |
|---|---|
| **Legally compliant** | UPI deeplinks are an official NPCI standard — used by Zomato, Swiggy, Amazon |
| **Zero platform fee** | ₹10 paid → ₹10 received. No gateway MDR cut |
| **No RBI license needed** | STRYT doesn't touch the money flow at any point |
| **Soundbox compatible** | Any payment to a merchant UPI ID rings the soundbox, any UPI app |
| **Safe for customer** | PIN and bank details never reach STRYT servers |

### Current gap — No auto-confirm timer

When a customer claims payment (`PENDING_CONFIRM`), there is currently no timeout fallback.

**What exists today:**

| Timer | What it does | Duration |
|---|---|---|
| ✅ Payment reminder notification | Nudges customer who never paid | After 24 hours |
| ✅ Auto-CANCEL agreement | Kills deal if no payment ever made | After 72 hours |
| ❌ Auto-confirm PENDING_CONFIRM | Not built yet | — |

**Planned migration** — add to `cancel_expired_agreements()`:

```sql
-- Auto-confirm stale payment claims the business ignored for 4+ hours
UPDATE public.appointments
SET payment_status = 'PAID'
WHERE payment_status = 'PENDING_CONFIRM'
  AND payment_claimed_at < now() - interval '4 hours';

UPDATE public.agreements
SET payment_status = 'PAID'
WHERE payment_status = 'PENDING_CONFIRM'
  AND payment_claimed_at < now() - interval '4 hours';
```

---

## 8. Local Development

```bash
# Install dependencies
npm install

# Start local dev server (hot reload at localhost:5173)
npm run dev

# Type-check without building
npm run lint

# Run unit tests
npm test

# Run full Playwright E2E audit
npm run audit

# Build production bundle only
npm run build

# Build + sync to Android (requires Android Studio + connected device or emulator)
npm run cap:sync

# Build + run directly on connected Android device
npm run cap:run

# Publish an approved, signed iOS web bundle with a new version
npm run ota:publish

# Roll back the OTA pointer to a previously-published version
SUPABASE_SERVICE_ROLE_KEY=... npm run ota:rollback -- 0.1.15
```

---

## 9. Quick Reference

| Action | Command / Trigger | Automated? |
|---|---|---|
| Update web app at stryt.in | `git push` to main | Azure workflow |
| Build new Android APK | `git push` to main | ✅ Auto (GitHub Actions) |
| Publish a signed iOS web update | Manual OTA workflow | Manual |
| Apply a database migration | Approved file, staging first | Manual |
| Regenerate TypeScript DB types | `npx supabase gen types typescript ...` | ❌ Manual |
