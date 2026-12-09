import "react-native-url-polyfill/auto";
import React, { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  LiveNotificationBanner,
  OfflineBanner,
  ToastBanner,
} from "@/components/ui/AppPrimitives";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { I18nProvider } from "@/core/lib/i18n/I18nProvider";
import { initNetworkListener } from "@/core/native/network";
import { installGlobalErrorTelemetry } from "@/core/native/errorTelemetry";
import { attachSupabaseAppStateRefresh } from "@/core/supabaseClient";
import { RootNavigator, navigationRef } from "@/navigation/RootNavigator";
import { navigateFromDeepLink } from "@/navigation/deepLinkRouter";
import { AppProvider } from "@/store/AppProvider";

export default function App() {
  useEffect(() => {
    const unsubTelemetry = installGlobalErrorTelemetry();
    const unsubNet = initNetworkListener();
    const unsubApp = attachSupabaseAppStateRefresh();
    return () => {
      unsubTelemetry();
      unsubNet();
      unsubApp();
    };
  }, []);

  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <I18nProvider>
          <AppProvider>
            <StatusBar style="dark" />
            <OfflineBanner />
            <RootNavigator />
            <LiveNotificationBanner
              onOpen={(deepLink) => {
                if (navigationRef.isReady()) {
                  navigateFromDeepLink(navigationRef, deepLink);
                }
              }}
            />
            <ToastBanner />
          </AppProvider>
        </I18nProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
