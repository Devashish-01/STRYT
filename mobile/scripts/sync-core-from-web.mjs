import fs from "node:fs";
import path from "node:path";

const MOBILE_ROOT = path.resolve(import.meta.dirname, "..");
const WEB_SRC = path.resolve(MOBILE_ROOT, "..", "src");
const CORE_DEST = path.join(MOBILE_ROOT, "src", "core");

const LIB_FILES = [
  "dbTypes.ts",
  "accountDeletion.ts",
  "accountSessionStorage.ts",
  "actionQueue.ts",
  "adminAuth.ts",
  "aliasSuggest.ts",
  "auth.ts",
  "authErrors.ts",
  "badges.ts",
  "bulkFeed.ts",
  "businessAccess.ts",
  "businessDial.ts",
  "businessFeatures.ts",
  "businessPackages.ts",
  "businessTools.ts",
  "categoryLabels.ts",
  "categoryMatch.ts",
  "categoryTree.ts",
  "celebrated.ts",
  "commentPolicy.ts",
  "communityDraft.ts",
  "communityPost.ts",
  "communityRecommendations.ts",
  "communityTypes.ts",
  "consoleStatus.ts",
  "consoleSteps.ts",
  "contextHome.ts",
  "curatedImages.ts",
  "dashboardOrders.ts",
  "deliveryHealth.ts",
  "deliveryStage.ts",
  "deliveryStatus.ts",
  "deliveryTerms.ts",
  "dismissedCards.ts",
  "entityPasswordRecovery.ts",
  "errorMessage.ts",
  "exploreFilter.ts",
  "feedSort.ts",
  "fetchJson.ts",
  "format.ts",
  "geocode.ts",
  "groupBuy.ts",
  "guestMode.ts",
  "interestRank.ts",
  "leadText.ts",
  "locationPrompt.ts",
  "mapTiles.ts",
  "marketplaceScope.ts",
  "mentions.ts",
  "moderationQueue.ts",
  "notificationCard.ts",
  "notificationTone.ts",
  "orderJourney.ts",
  "orderLines.ts",
  "orderLists.ts",
  "orderStockEnrichment.ts",
  "otpDevTest.ts",
  "otpThrottle.ts",
  "partNavigation.ts",
  "phone.ts",
  "placeholders.ts",
  "postInteractions.ts",
  "profileGrid.ts",
  "profileSheet.ts",
  "providerSignOut.ts",
  "publicName.ts",
  "publicProfileHelpers.ts",
  "queueMath.ts",
  "quoteTemplates.ts",
  "recentlyViewed.ts",
  "requestDraft.ts",
  "resolvedFollows.ts",
  "riderMission.ts",
  "routeLink.ts",
  "startupLocation.ts",
  "statusBadges.ts",
  "storefrontActions.ts",
  "stories.ts",
  "teamConsole.ts",
  "trackingLink.ts",
  "tradeCopy.ts",
  "trending.ts",
  "widenRadius.ts",
  "geo/deliveryRoute.ts",
  "geo/hysteresis.ts",
  "geo/index.ts",
  "geo/mapbox.ts",
  "geo/nominatim.ts",
  "geo/routing.ts",
  "geo/types.ts",
  "i18n/all.ts",
  "i18n/en.ts",
  "i18n/hi.ts",
  "i18n/mr.ts",
  "machines/agreement.ts",
  "machines/appointment.ts",
];

const UTIL_FILES = ["availability.ts", "constants.ts", "paymentSummary.ts"];

const SERVICE_DIRS = ["core", "marketplace", "engagement"];
const SKIP_SERVICES = new Set(["authService.ts", "uploadService.ts"]);

function transformSource(src, relPath) {
  let out = src;

  // Rewrite @/ aliases to mobile's @/core/...
  out = out
    .replaceAll("@/lib/supabaseClient", "@/core/supabaseClient")
    .replaceAll("@/lib/supabasePage", "@/core/lib/apiError")
    .replaceAll("@/lib/apiClient", "@/core/lib/apiError")
    .replaceAll("@/lib/nativeAuth", "@/core/native/nativeAuth")
    .replaceAll("@/lib/nativeGeolocation", "@/core/native/nativeGeolocation")
    .replaceAll("@/lib/backgroundLocation", "@/core/native/backgroundLocation")
    .replaceAll("@/lib/pushNotifications", "@/core/native/pushNotifications")
    .replaceAll("@/lib/haptics", "@/core/native/haptics")
    .replaceAll("@/lib/", "@/core/lib/")
    .replaceAll("@/utils/", "@/core/utils/")
    .replaceAll("@/types/", "@/core/types/")
    .replaceAll('"@/types"', '"@/core/types"')
    .replaceAll("'@/types'", "'@/core/types'")
    .replaceAll("@/services/", "@/core/services/")
    .replaceAll('"@/services"', '"@/core/services"')
    .replaceAll("'@/services'", "'@/core/services'")
    .replaceAll('"@/config"', '"@/core/config"')
    .replaceAll("'@/config'", "'@/core/config'");

  // Relative fixes for files moved under mobile/src/core/lib
  if (relPath.startsWith("lib/")) {
    out = out
      .replaceAll('"./supabaseClient"', '"../supabaseClient"')
      .replaceAll("'./supabaseClient'", "'../supabaseClient'")
      .replaceAll('"./supabasePage"', '"./apiError"')
      .replaceAll("'./supabasePage'", "'./apiError'")
      .replaceAll('"./apiClient"', '"./apiError"')
      .replaceAll("'./apiClient'", "'./apiError'");
  }

  // Replace browser storage & globals
  let needsSyncStore = false;
  if (/\b(?:globalThis\.)?(?:localStorage|sessionStorage)\b/.test(out)) {
    needsSyncStore = true;
    out = out
      .replaceAll("globalThis.localStorage?.", "syncStore.")
      .replaceAll("globalThis.localStorage", "syncStore")
      .replaceAll("globalThis.sessionStorage?.", "syncStore.")
      .replaceAll("globalThis.sessionStorage", "syncStore")
      .replace(/typeof\s+sessionStorage\s*!==\s*"undefined"\s*\?\s*sessionStorage\s*:\s*undefined/g, "syncStore")
      .replace(/typeof\s+localStorage\s*!==\s*"undefined"\s*\?\s*localStorage\s*:\s*undefined/g, "syncStore")
      .replace(/\[localStorage,\s*sessionStorage\]/g, "[syncStore]")
      .replace(/\blocalStorage\b/g, "syncStore")
      .replace(/\bsessionStorage\b/g, "syncStore");
  }

  // Replace window.location.origin fallback in postInteractions.ts
  out = out.replace(
    /origin\s*\?\?\s*\(typeof window !== "undefined"\s*\?\s*window\.location\.origin\s*:\s*""\)/g,
    'origin ?? "https://stryt.in"',
  );

  // Replace navigator.userAgent in userService.ts with RN Platform info
  if (out.includes("navigator.userAgent")) {
    out = out.replace(
      /typeof navigator !== "undefined"\s*\?\s*navigator\.userAgent\s*:\s*undefined/g,
      '"STRYT-Android-RN"',
    );
  }

  // Replace import.meta.env references
  out = out
    .replaceAll("(import.meta as any).env?.VITE_", "process.env.EXPO_PUBLIC_")
    .replaceAll("import.meta.env.VITE_", "process.env.EXPO_PUBLIC_")
    .replaceAll("import.meta.env.DEV", "__DEV__")
    .replaceAll("import.meta.env.MODE", '(process.env.EXPO_PUBLIC_ENV ?? "production")');

  // Replace crypto.randomUUID() for Hermes safety
  out = out.replace(
    /crypto\.randomUUID\(\)/g,
    '`${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`',
  );

  if (needsSyncStore && !out.includes("@/core/adapters/storage")) {
    out = `import { syncStore } from "@/core/adapters/storage";\n${out}`;
  }

  return out;
}

function copyAndTransform(srcRel, destRel) {
  const srcPath = path.join(WEB_SRC, srcRel);
  const destPath = path.join(CORE_DEST, destRel);
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Missing source file: ${srcPath}`);
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const raw = fs.readFileSync(srcPath, "utf8");
  const transformed = transformSource(raw, srcRel);
  fs.writeFileSync(destPath, transformed, "utf8");
}

for (const f of LIB_FILES) copyAndTransform(`lib/${f}`, `lib/${f}`);
for (const f of UTIL_FILES) copyAndTransform(`utils/${f}`, `utils/${f}`);

// Types (re-sync all non-test files, fixing sellerFeatures path in marketplace.ts)
for (const entry of fs.readdirSync(path.join(WEB_SRC, "types"))) {
  if (!entry.endsWith(".ts") || entry.endsWith(".test.ts")) continue;
  copyAndTransform(`types/${entry}`, `types/${entry}`);
}

for (const dir of SERVICE_DIRS) {
  const dirPath = path.join(WEB_SRC, "services", dir);
  for (const entry of fs.readdirSync(dirPath)) {
    if (!entry.endsWith(".ts") || entry.endsWith(".test.ts") || SKIP_SERVICES.has(entry)) continue;
    copyAndTransform(`services/${dir}/${entry}`, `services/${dir}/${entry}`);
  }
}
copyAndTransform("services/index.ts", "services/index.ts");

console.log("[sync-core] Synced libs, utils, types, and services into mobile/src/core/.");

