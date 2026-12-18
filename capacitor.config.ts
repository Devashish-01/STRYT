import type { CapacitorConfig } from '@capacitor/cli';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// iOS OTA bundles use package.json versions. The Android updater uses the
// native version to reset downloaded bundles on an app update.
let appVersion = '0.1.0';
try {
  appVersion = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).version || appVersion;
} catch { /* keep default */ }
const ota = JSON.parse(readFileSync(join(process.cwd(), 'scripts', 'ota-config.json'), 'utf8'));
const isIosSync = process.argv.includes('ios');

const config: CapacitorConfig = {
  appId: 'in.stryt.app',
  appName: 'STRYT',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  android: {
    backgroundColor: '#8b47f5',
    // Smoother scrolling / fewer paint glitches in the web view.
    webContentsDebuggingEnabled: false,
    // Keeps the Capacitor bridge alive so background location / HTTP keep
    // working after several minutes in the background (Capgo BG geo).
    useLegacyBridge: true,
  },
  ios: {
    backgroundColor: '#8b47f5',
    contentInset: 'automatic',
    // Permission / URL-scheme strings live in ios/App/App/Info.plist
    // (usage descriptions + CFBundleURLTypes + LSApplicationQueriesSchemes).
    // PrivacyInfo.xcprivacy ships Required Reason API declarations for review.
  },
  plugins: {
    // Native HTTP so live-share / Supabase calls keep working when Android
    // throttles WebView networking after several minutes in the background.
    CapacitorHttp: {
      enabled: true,
    },
    SplashScreen: {
      // We hide it from JS once React mounts (initNativeApp), so don't let the
      // native splash linger or flash white underneath.
      launchShowDuration: 0,
      launchAutoHide: false,
      backgroundColor: '#8b47f5',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    Keyboard: {
      resize: 'native' as any,
    },
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com', 'phone'],
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    CapacitorUpdater: {
      // Self-hosted OTA updates for JS/CSS/HTML changes — no new APK/Play Store
      // release needed for pure web-bundle fixes. Manifest + zip live in the
      // public "app-updates" Supabase Storage bucket, published by
      // scripts/publish-ota-update.mjs (never written to from client code).
      //
      // "atBackground": the plugin checks + downloads the new bundle in the
      // background and applies it automatically when the app is minimized/sent
      // to the background. This provides a silent update experience like Swiggy/Zepto.
      // The non-medical Android release must boot its bundled code. An older
      // OTA may still include healthcare features. iOS sync keeps its OTA lane.
      autoUpdate: isIosSync ? 'atBackground' : false,
      statsUrl: '',
      resetWhenUpdate: true,
      // The plugin POSTs the update check (a static Storage file rejects POST
      // with 400), so updateUrl points at an edge function that returns the
      // manifest { version, url, checksum }. The zip it references is a public
      // Storage object the plugin fetches over GET, which Storage does allow.
      // RSA-2048 PKCS#1 public key verifies signed bundle checksums (SEC-25).
      publicKey: ota.publicKey,
      updateUrl: ota.origin + '/functions/v1/app-update',
      version: isIosSync ? appVersion : undefined,
    },
  },
};

export default config;
