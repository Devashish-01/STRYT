import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "STRYT",
  slug: "stryt",
  scheme: "stryt",
  version: "1.0.107",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  backgroundColor: "#8b47f5",
  ios: {
    bundleIdentifier: "in.stryt.app",
    supportsTablet: false,
  },
  android: {
    package: "in.stryt.app",
    adaptiveIcon: {
      backgroundColor: "#8b47f5",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: ["expo-dev-client"],
};

export default config;
