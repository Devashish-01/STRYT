import fs from "node:fs";
import path from "node:path";
import type { ExpoConfig } from "expo/config";

const hasGoogleServicesAndroid = fs.existsSync(path.join(__dirname, "google-services.json"));
const hasGoogleServicesIos = fs.existsSync(path.join(__dirname, "GoogleService-Info.plist"));
const isDevVariant = (process.env.EXPO_APP_VARIANT ?? process.env.APP_VARIANT ?? "production") === "development";

let rootVersion = "1.0.109";
try {
  const pkgRaw = fs.readFileSync(path.resolve(__dirname, "..", "package.json"), "utf8");
  const parsed = JSON.parse(pkgRaw) as { version?: string };
  if (parsed?.version) rootVersion = parsed.version;
} catch {
  // Fallback when packaged outside repo root.
}

const basePlugins: NonNullable<ExpoConfig["plugins"]> = [
  ...(isDevVariant ? (["expo-dev-client"] as NonNullable<ExpoConfig["plugins"]>) : []),
  "expo-web-browser",
  [
    "expo-splash-screen",
    {
      backgroundColor: "#8b47f5",
      image: "./assets/splash-icon.png",
      imageWidth: 180,
    },
  ],
  [
    "expo-location",
    {
      locationAlwaysAndWhenInUsePermission:
        "STRYT uses your location to discover nearby shops and keep live delivery/safety tracking active when you start a live share or delivery run.",
      locationWhenInUsePermission:
        "STRYT uses your location to show nearby businesses, services, and street requests.",
      isAndroidBackgroundLocationEnabled: true,
      isAndroidForegroundServiceEnabled: true,
    },
  ],
  [
    "expo-camera",
    {
      cameraPermission:
        "STRYT uses your camera to scan delivery/claim QR codes and capture storefront or proof photos.",
      recordAudioAndroid: false,
    },
  ],
  [
    "expo-image-picker",
    {
      photosPermission:
        "STRYT uses your photo library to upload storefront photos, stories, community posts, and verification documents.",
    },
  ],
  [
    "expo-notifications",
    {
      icon: "./assets/icon.png",
      color: "#8b47f5",
    },
  ],
  "@maplibre/maplibre-react-native",
];

if (hasGoogleServicesAndroid || hasGoogleServicesIos) {
  basePlugins.push("@react-native-firebase/app", "@react-native-firebase/auth");
}

if (process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME) {
  basePlugins.push([
    "@react-native-google-signin/google-signin",
    { iosUrlScheme: process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME },
  ]);
} else {
  basePlugins.push("@react-native-google-signin/google-signin");
}

const config: ExpoConfig = {
  name: "STRYT",
  slug: "stryt",
  scheme: "stryt",
  version: rootVersion,
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  backgroundColor: "#8b47f5",
  ios: {
    bundleIdentifier: "in.stryt.app",
    supportsTablet: false,
    ...(hasGoogleServicesIos ? { googleServicesFile: "./GoogleService-Info.plist" } : {}),
  },
  android: {
    package: "in.stryt.app",
    ...(hasGoogleServicesAndroid ? { googleServicesFile: "./google-services.json" } : {}),
    blockedPermissions: ["android.permission.RECORD_AUDIO"],
    permissions: [
      "ACCESS_COARSE_LOCATION",
      "ACCESS_FINE_LOCATION",
      "ACCESS_BACKGROUND_LOCATION",
      "FOREGROUND_SERVICE",
      "FOREGROUND_SERVICE_LOCATION",
      "CAMERA",
      "POST_NOTIFICATIONS",
      "VIBRATE",
    ],
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [
          "stryt.in",
          "www.stryt.in",
        ].flatMap((host) =>
          [
            "/business/",
            "/provider/",
            "/place/",
            "/bulk/",
            "/request/",
            "/agreement/",
            "/community/",
            "/u/",
            "/user/",
            "/track/",
            "/chats",
            "/chat/",
            "/my-stay",
            "/appointments",
            "/notifications",
            "/delivery",
            "/explore",
            "/guide",
            "/legal",
          ].map((pathPrefix) => ({ scheme: "https", host, pathPrefix })),
        ),
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
    adaptiveIcon: {
      backgroundColor: "#8b47f5",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: basePlugins,
};

export default config;
