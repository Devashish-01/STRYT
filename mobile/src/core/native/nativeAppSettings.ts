import { Linking, Platform } from "react-native";
import Constants from "expo-constants";

export async function openAppSettings(): Promise<boolean> {
  try {
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}

/**
 * Open Android's system Battery Optimization Settings list without requesting
 * the restricted REQUEST_IGNORE_BATTERY_OPTIMIZATIONS permission (Play allowlisted
 * only for alarms/VoIP/companion apps). Matches root Capacitor BatteryOptimizationPlugin.
 */
export async function requestBatteryOptimizationExemption(): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  try {
    await Linking.sendIntent("android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS");
    return true;
  } catch {
    return openAppSettings();
  }
}

