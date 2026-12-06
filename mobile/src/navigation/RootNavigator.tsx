import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { ConsoleScreen } from "../screens/ConsoleScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { TabStubScreen } from "../screens/TabStubScreen";
import { useHat } from "../store/hatStore";
import { colors } from "../theme/tokens";

export type CustomerTabParamList = {
  Home: undefined;
  Explore: undefined;
  Map: undefined;
  Chats: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  CustomerTabs: undefined;
  ConsoleRoot: undefined;
};

const Tab = createBottomTabNavigator<CustomerTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const strytNavTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.brand500,
    background: colors.bg,
    card: colors.surface,
    text: colors.ink900,
    border: colors.line,
    notification: colors.pink500,
  },
};

function CustomerTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand600,
        tabBarInactiveTintColor: colors.ink500,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Explore">
        {() => (
          <TabStubScreen
            title="Explore & Ask Your Street"
            phase="Phase 2"
            description="Nearby businesses, service providers, community posts, and open street requests."
          />
        )}
      </Tab.Screen>
      <Tab.Screen name="Map">
        {() => (
          <TabStubScreen
            title="Live Map (MapLibre Native)"
            phase="Phase 2"
            description="Unified native MapLibre vector map replacing both web maplibre-gl and leaflet surfaces."
          />
        )}
      </Tab.Screen>
      <Tab.Screen name="Chats">
        {() => (
          <TabStubScreen
            title="Realtime Chats"
            phase="Phase 2"
            description="Supabase Realtime messaging, media attachments, and live-location cards."
          />
        )}
      </Tab.Screen>
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { activeContext } = useHat();
  const isCustomer = activeContext.type === "customer";

  return (
    <NavigationContainer theme={strytNavTheme} key={activeContext.type}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {isCustomer ? (
          <Stack.Screen name="CustomerTabs" component={CustomerTabs} />
        ) : (
          <Stack.Screen name="ConsoleRoot" component={ConsoleScreen} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
