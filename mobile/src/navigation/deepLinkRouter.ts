import { Linking } from "react-native";
import { parseDeepLink } from "@/core/lib/deepLinkParser";

type NavLike = {
  navigate: (name: string, params?: Record<string, any>) => void;
};

/**
 * Shared deep-link & notification router used by NotificationsScreen,
 * LiveNotificationBanner, and Expo push-notification response handlers.
 */
export function navigateFromDeepLink(navigation: NavLike | null | undefined, rawLink?: string | null): boolean {
  if (!navigation) return false;
  const parsed = parseDeepLink(rawLink);
  if (!parsed) return false;

  if (parsed.kind === "external") {
    Linking.openURL(parsed.url).catch(() => {});
    return true;
  }

  navigation.navigate(parsed.screen, parsed.params);
  return parsed.screen !== "Notifications" || rawLink?.includes("notifications") || false;
}
