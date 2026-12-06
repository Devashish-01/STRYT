import React, { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { attachSupabaseAppStateRefresh } from "./src/core/supabaseClient";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { HatProvider } from "./src/store/hatStore";

export default function App() {
  useEffect(() => {
    return attachSupabaseAppStateRefresh();
  }, []);

  return (
    <SafeAreaProvider>
      <HatProvider>
        <StatusBar style="dark" />
        <RootNavigator />
      </HatProvider>
    </SafeAreaProvider>
  );
}
