import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Linking from "expo-linking";
import { createBottomTabNavigator, type BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { DefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import {
  Camera,
  CaretRight,
  ChatCircleText,
  Compass,
  House,
  MapTrifold,
  Megaphone,
  Plus,
  UserCircle,
  Users,
} from "phosphor-react-native";

import {
  BusinessAccessGuard,
  ProviderAccessGuard,
  RequireBusinessDeliveryMember,
  RequireDeliveryAgent,
  RequireOwner,
  RequireScope,
  SellerFeatureGuard,
} from "@/components/guards/ConsoleGuards";
import { ActionIconBadge, GradientBox } from "@/components/brand/StrytBrand";
import { Avatar, Button, ErrorView } from "@/components/ui/AppPrimitives";
import {
  BottomSheetModal,
  DeliveryTrackingRunner,
  NotificationPermissionModal,
  PinGateSheet,
} from "@/components/ui/ModalsAndSheets";
import { LEGAL_VERSION } from "@/core/lib/legal";
import { accountGate } from "@/core/machines/accountGate";
import { getInitialPushUrl, onPushNavigate } from "@/core/native/pushNotifications";
import { hasSupabaseEnv } from "@/core/supabaseClient";
import { navigateFromDeepLink } from "@/navigation/deepLinkRouter";
import { navigateByPathOrScreen, navigationRef } from "@/navigation/navRef";
import { useApp } from "@/store";
import { colors, shadows, spacing } from "@/theme/tokens";

// Auth screens
import { DeletionPendingScreen } from "@/screens/auth/DeletionPendingScreen";
import { LegalDocScreen } from "@/screens/auth/LegalDocScreen";
import { LegalIndexScreen } from "@/screens/auth/LegalIndexScreen";
import { OtpVerifyScreen } from "@/screens/auth/OtpVerifyScreen";
import { PhoneEntryScreen } from "@/screens/auth/PhoneEntryScreen";
import { SplashLandingScreen } from "@/screens/auth/SplashLandingScreen";
import { SplashScreen } from "@/screens/auth/SplashScreen";
import { TermsAcceptScreen } from "@/screens/auth/TermsAcceptScreen";
import { UserOnboardScreen } from "@/screens/auth/UserOnboardScreen";

// Customer screens
import { BusinessDetailScreen } from "@/screens/customer/BusinessDetailScreen";
import { ExploreScreen } from "@/screens/customer/ExploreScreen";
import { HomeScreen } from "@/screens/customer/HomeScreen";
import { MapViewScreen } from "@/screens/customer/MapViewScreen";
import { BulkDealDetailScreen, PlaceDetailScreen } from "@/screens/customer/PlaceAndBulkScreens";
import { ProviderDetailScreen } from "@/screens/customer/ProviderDetailScreen";
import {
  AllCategoriesScreen,
  CategoryListingScreen,
  SearchScreen,
} from "@/screens/customer/SearchAndCategories";

// Community & saved screens
import {
  CommunityComposeScreen,
  CommunityHubScreen,
  CommunityPostDetailScreen,
  PublicProfileScreen,
  StoryComposeScreen,
} from "@/screens/community/CommunityScreens";
import { CommunityActivityScreen } from "@/screens/community/CommunityActivityScreen";
import {
  AchievementsScreen,
  BookmarksScreen,
  FollowersScreen,
  ListsScreen,
} from "@/screens/community/SavedAndListsScreens";

// Flows: Requests, Agreements, Orders, Queues, Stay, Chats, Notifications, Safety
import {
  AgreementScreen,
  AgreementsScreen,
  AskComposeScreen,
  RateScreen,
  RequestDetailScreen,
  SubmitProposalScreen,
} from "@/screens/flows/RequestsAndAgreementsScreens";
import {
  MyAppointmentsScreen,
  MyQueuesScreen,
  MyStayScreen,
} from "@/screens/flows/OrdersQueuesStayScreens";
import {
  ChatThreadScreen,
  ConversationListScreen,
  NotificationsScreen,
} from "@/screens/flows/ChatAndNotifsScreens";
import { EmergencyContactsScreen, SafetyHubScreen } from "@/screens/flows/SafetyScreens";
import { TrackingScreen } from "@/screens/flows/TrackingScreen";

// Account & Profile
import {
  AccountSettingsScreen,
  BusinessAccessScreen,
  MyActivityScreen,
  ProfileEditScreen,
  ProfileScreen,
  SettingsDetailScreen,
  SupportScreen,
} from "@/screens/account/AccountAndProfileScreens";
import { GuideDocScreen } from "@/screens/account/GuideDocScreen";
import { GuideIndexScreen } from "@/screens/account/GuideIndexScreen";

// Consoles & Seller Onboarding
import {
  BusinessLoginScreen,
  BusinessOnboardScreen,
  ManageHubScreen,
  ProviderOnboardScreen,
} from "@/screens/consoles/OnboardingAndHubScreens";
import {
  BroadcastRadiusScreen,
  BulkDealsManagerScreen,
  BusinessAppointmentsScreen,
  BusinessCommunityScreen,
  BusinessDeliveriesScreen,
  BusinessFeaturesScreen,
  BusinessHomeScreen,
  BusinessHubScreen,
  BusinessPaymentsScreen,
  BusinessPortfolioScreen,
  BusinessProfileEditorScreen,
  BusinessProfileHubScreen,
  BusinessRequestsScreen,
  BusinessSettingsScreen,
  BusinessStoreHubScreen,
  CatalogManagerScreen,
  HoursEditorScreen,
  InventoryAlertsScreen,
  LeadsInboxScreen,
  ManageDashboardScreen,
  PgResidentsManagerScreen,
  QnaManagerScreen,
  QueueManagerScreen,
  ReviewsManagerScreen,
  TeamMyDeliveriesScreen,
  VerificationCenterScreen,
} from "@/screens/consoles/BusinessConsoleScreens";
import {
  ProviderCommunityScreen,
  ProviderInventoryScreen,
  ProviderPortfolioScreen,
  ProviderProfileEditorScreen,
  ProviderProfileHubScreen,
} from "@/screens/consoles/ProviderExtraScreens";
import {
  ProviderAvailabilityScreen,
  ProviderCatalogScreen,
  ProviderDashboardScreen,
  ProviderFeaturesScreen,
  ProviderFindWorkScreen,
  ProviderHomeScreen,
  ProviderJobsScreen,
  ProviderMoneyScreen,
  ProviderSettingsScreen,
  ProviderVerificationScreen,
} from "@/screens/consoles/ProviderConsoleScreens";
import { DeliveryConsoleScreen } from "@/screens/consoles/DeliveryConsoleScreen";
import type { SellerFeature } from "@/core/lib/sellerFeatures";
import type { Scope } from "@/core/services/marketplace/businessAccessService";

function guardBusiness(
  ScreenComp: React.ComponentType<any>,
  opts?: { scope?: Scope; ownerOnly?: boolean; deliveryMember?: boolean; feature?: SellerFeature },
) {
  return function GuardedBusinessScreen(props: any) {
    let content = <ScreenComp {...props} />;
    if (opts?.feature) {
      content = (
        <SellerFeatureGuard kind="business" feature={opts.feature}>
          {content}
        </SellerFeatureGuard>
      );
    }
    if (opts?.ownerOnly) {
      content = <RequireOwner>{content}</RequireOwner>;
    }
    if (opts?.deliveryMember) {
      content = <RequireBusinessDeliveryMember>{content}</RequireBusinessDeliveryMember>;
    } else if (opts?.scope) {
      content = <RequireScope scope={opts.scope}>{content}</RequireScope>;
    }
    return <BusinessAccessGuard>{content}</BusinessAccessGuard>;
  };
}

function guardProvider(ScreenComp: React.ComponentType<any>, opts?: { feature?: SellerFeature }) {
  return function GuardedProviderScreen(props: any) {
    let content = <ScreenComp {...props} />;
    if (opts?.feature) {
      content = (
        <SellerFeatureGuard kind="provider" feature={opts.feature}>
          {content}
        </SellerFeatureGuard>
      );
    }
    return <ProviderAccessGuard>{content}</ProviderAccessGuard>;
  };
}

function GuardedDeliveryConsole(props: any) {
  return (
    <RequireDeliveryAgent>
      <DeliveryConsoleScreen {...props} />
    </RequireDeliveryAgent>
  );
}

const GuardedBusinessHome = guardBusiness(BusinessHomeScreen);
const GuardedManageDashboard = guardBusiness(ManageDashboardScreen);
const GuardedCatalogManager = guardBusiness(CatalogManagerScreen, { scope: "catalog", feature: "catalog" });
const GuardedInventoryAlerts = guardBusiness(InventoryAlertsScreen, { scope: "catalog", feature: "inventory" });
const GuardedHoursEditor = guardBusiness(HoursEditorScreen, { scope: "catalog" });
const GuardedQueueManager = guardBusiness(QueueManagerScreen, { scope: "queue", feature: "queue" });
const GuardedBusinessAppointments = guardBusiness(BusinessAppointmentsScreen, { scope: "appointments", feature: "bookings" });
const GuardedBusinessDeliveries = guardBusiness(BusinessDeliveriesScreen, { deliveryMember: true, feature: "delivery" });
const GuardedBusinessPayments = guardBusiness(BusinessPaymentsScreen, { ownerOnly: true, feature: "payments" });
const GuardedQnaManager = guardBusiness(QnaManagerScreen, { ownerOnly: true, feature: "qna" });
const GuardedReviewsManager = guardBusiness(ReviewsManagerScreen, { ownerOnly: true });
const GuardedLeadsInbox = guardBusiness(LeadsInboxScreen, { scope: "leads", feature: "leads" });
const GuardedBulkDealsManager = guardBusiness(BulkDealsManagerScreen, { ownerOnly: true, feature: "bulk_deals" });
const GuardedPgResidentsManager = guardBusiness(PgResidentsManagerScreen, { scope: "residents", feature: "residents" });
const GuardedBusinessFeatures = guardBusiness(BusinessFeaturesScreen, { ownerOnly: true });
const GuardedVerificationCenter = guardBusiness(VerificationCenterScreen, { ownerOnly: true });
const GuardedBusinessSettings = guardBusiness(BusinessSettingsScreen, { ownerOnly: true });
const GuardedBusinessHub = guardBusiness(BusinessHubScreen);
const GuardedBusinessStoreHub = guardBusiness(BusinessStoreHubScreen, { scope: "catalog" });
const GuardedBusinessProfileHub = guardBusiness(BusinessProfileHubScreen);
const GuardedBusinessProfileEditor = guardBusiness(BusinessProfileEditorScreen, { ownerOnly: true });
const GuardedBusinessPortfolio = guardBusiness(BusinessPortfolioScreen, { scope: "catalog", feature: "portfolio" });
const GuardedBroadcastRadius = guardBusiness(BroadcastRadiusScreen, { ownerOnly: true });
const GuardedBusinessRequests = guardBusiness(BusinessRequestsScreen, { scope: "leads", feature: "leads" });
const GuardedTeamMyDeliveries = guardBusiness(TeamMyDeliveriesScreen, { deliveryMember: true, feature: "delivery" });
const GuardedBusinessCommunity = guardBusiness(BusinessCommunityScreen, { feature: "posts" });

const GuardedProviderHome = guardProvider(ProviderHomeScreen);
const GuardedProviderDashboard = guardProvider(ProviderDashboardScreen);
const GuardedProviderAvailability = guardProvider(ProviderAvailabilityScreen, { feature: "bookings" });
const GuardedProviderCatalog = guardProvider(ProviderCatalogScreen, { feature: "catalog" });
const GuardedProviderJobs = guardProvider(ProviderJobsScreen, { feature: "bookings" });
const GuardedProviderFindWork = guardProvider(ProviderFindWorkScreen, { feature: "leads" });
const GuardedProviderMoney = guardProvider(ProviderMoneyScreen, { feature: "payments" });
const GuardedProviderFeatures = guardProvider(ProviderFeaturesScreen);
const GuardedProviderVerification = guardProvider(ProviderVerificationScreen);
const GuardedProviderSettings = guardProvider(ProviderSettingsScreen);
const GuardedProviderProfileHub = guardProvider(ProviderProfileHubScreen);
const GuardedProviderProfileEditor = guardProvider(ProviderProfileEditorScreen);
const GuardedProviderPortfolio = guardProvider(ProviderPortfolioScreen, { feature: "portfolio" });
const GuardedProviderInventory = guardProvider(ProviderInventoryScreen, { feature: "inventory" });
const GuardedProviderCommunity = guardProvider(ProviderCommunityScreen, { feature: "posts" });
const GuardedProviderReviews = guardProvider(function ProviderReviewsWrapper(props: any) {
  return (
    <ReviewsManagerScreen
      {...props}
      route={{ ...props.route, params: { ...(props.route?.params ?? {}), entityType: "PROVIDER" } }}
    />
  );
});
const GuardedProviderLeadsInbox = guardProvider(
  function ProviderLeadsWrapper(props: any) {
    return (
      <LeadsInboxScreen
        {...props}
        route={{ ...props.route, params: { ...(props.route?.params ?? {}), entityType: "PROVIDER" } }}
      />
    );
  },
  { feature: "leads" },
);

export { navigationRef };

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
const AuthStack = createNativeStackNavigator();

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

function StrytTabBar({
  state,
  navigation,
  onPressCreate,
}: BottomTabBarProps & { onPressCreate: () => void }) {
  const insets = useSafeAreaInsets();
  const { chatUnread, isGuest, user } = useApp();

  const renderRouteTab = (routeIndex: number) => {
    const route = state.routes[routeIndex];
    if (!route) return null;
    const focused = state.index === routeIndex;
    const tint = focused ? colors.brand600 : colors.ink500;
    const weight = focused ? "fill" : "regular";

    const onPress = () => {
      if (route.name === "Profile" && isGuest) {
        navigation.navigate("PhoneEntry");
        return;
      }
      const event = navigation.emit({
        type: "tabPress",
        target: route.key,
        canPreventDefault: true,
      });
      if (!focused && !event.defaultPrevented) {
        navigation.navigate(route.name);
      }
    };

    let label = route.name;
    let iconNode: React.ReactNode = null;
    if (route.name === "Home") {
      iconNode = <House size={22} color={tint} weight={weight} />;
    } else if (route.name === "Map") {
      iconNode = <MapTrifold size={22} color={tint} weight={weight} />;
    } else if (route.name === "Chats") {
      iconNode = (
        <View>
          <ChatCircleText size={22} color={tint} weight={weight} />
          {chatUnread > 0 ? (
            <View style={tabStyles.badge}>
              <Text style={tabStyles.badgeText}>{chatUnread > 99 ? "99+" : chatUnread}</Text>
            </View>
          ) : null}
        </View>
      );
    } else if (route.name === "Profile") {
      label = isGuest ? "Sign in" : "Profile";
      iconNode = isGuest ? (
        <UserCircle size={22} color={tint} weight={weight} />
      ) : (
        <View style={[tabStyles.avatarRing, focused && tabStyles.avatarRingActive]}>
          <Avatar uri={user.avatar} name={user.name || user.alias || "U"} size={22} />
        </View>
      );
    }

    return (
      <TouchableOpacity
        key={route.key}
        accessibilityRole="button"
        activeOpacity={0.8}
        onPress={onPress}
        style={tabStyles.item}
      >
        {iconNode}
        <Text style={[tabStyles.label, { color: tint }]} numberOfLines={1}>
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[tabStyles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      {renderRouteTab(0)}
      {renderRouteTab(1)}

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Create"
        activeOpacity={0.88}
        onPress={onPressCreate}
        style={tabStyles.fabSlot}
      >
        <View style={[tabStyles.fabRing, shadows.md]}>
          <GradientBox
            colors={[colors.accent500, colors.accent600]}
            style={tabStyles.fabCircle}
          >
            <Plus size={25} color="#ffffff" weight="bold" />
          </GradientBox>
        </View>
        <Text style={[tabStyles.label, { color: colors.ink600, marginTop: 2 }]}>Create</Text>
      </TouchableOpacity>

      {renderRouteTab(2)}
      {renderRouteTab(3)}
    </View>
  );
}

function CustomerTabs({ navigation }: { navigation: any }) {
  const { isGuest, showToast } = useApp();
  const [createOpen, setCreateOpen] = useState(false);

  const openCreate = () => {
    if (isGuest) {
      showToast("Sign in to post on your street");
      navigation.navigate("PhoneEntry");
      return;
    }
    setCreateOpen(true);
  };

  const launchAction = (screen: string) => {
    setCreateOpen(false);
    navigation.navigate(screen);
  };

  return (
    <>
      <Tab.Navigator
        screenOptions={{ headerShown: false }}
        tabBar={(props) => <StrytTabBar {...props} onPressCreate={openCreate} />}
      >
        <Tab.Screen name="Home" component={HomeScreen} />
        <Tab.Screen name="Map" component={MapViewScreen} />
        <Tab.Screen name="Chats" component={ConversationListScreen} />
        <Tab.Screen name="Profile" component={ProfileScreen} />
      </Tab.Navigator>

      <BottomSheetModal
        visible={createOpen}
        title="Create on your street"
        onClose={() => setCreateOpen(false)}
      >
        <View style={tabStyles.sheetList}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => launchAction("AskCompose")}
            style={tabStyles.actionRow}
          >
            <ActionIconBadge icon={Megaphone} variant="amber" size="md" />
            <View style={tabStyles.actionText}>
              <Text style={tabStyles.actionTitle}>Ask Your Street</Text>
              <Text style={tabStyles.actionSub}>Post a need and get quotes from trusted locals</Text>
            </View>
            <CaretRight size={18} color={colors.ink400} />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => launchAction("StoryCompose")}
            style={tabStyles.actionRow}
          >
            <ActionIconBadge icon={Camera} variant="sunset" size="md" />
            <View style={tabStyles.actionText}>
              <Text style={tabStyles.actionTitle}>Add a 24h Story</Text>
              <Text style={tabStyles.actionSub}>Share a live moment or update nearby</Text>
            </View>
            <CaretRight size={18} color={colors.ink400} />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => launchAction("CommunityCompose")}
            style={tabStyles.actionRow}
          >
            <ActionIconBadge icon={Users} variant="violet" size="md" />
            <View style={tabStyles.actionText}>
              <Text style={tabStyles.actionTitle}>Share in Community</Text>
              <Text style={tabStyles.actionSub}>Alert, lost & found, poll, giveaway, or rec</Text>
            </View>
            <CaretRight size={18} color={colors.ink400} />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => launchAction("Explore")}
            style={tabStyles.actionRow}
          >
            <ActionIconBadge icon={Compass} variant="indigo" size="md" />
            <View style={tabStyles.actionText}>
              <Text style={tabStyles.actionTitle}>Explore Shops & Pros</Text>
              <Text style={tabStyles.actionSub}>Browse verified businesses and service pros</Text>
            </View>
            <CaretRight size={18} color={colors.ink400} />
          </TouchableOpacity>
        </View>
      </BottomSheetModal>
    </>
  );
}

const tabStyles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "rgba(255,255,255,0.97)",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 6,
    minHeight: 66,
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 4,
  },
  fabSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: -24,
    paddingBottom: 4,
  },
  fabRing: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.surface,
    padding: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  fabCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -9,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.pink600,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  badgeText: {
    color: "#ffffff",
    fontSize: 9,
    fontWeight: "800",
  },
  avatarRing: {
    borderRadius: 14,
    padding: 1,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  avatarRingActive: {
    borderColor: colors.brand600,
  },
  sheetList: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.ink100,
  },
  actionText: {
    flex: 1,
    gap: 2,
  },
  actionTitle: {
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.ink900,
  },
  actionSub: {
    fontSize: 12,
    color: colors.ink500,
  },
});

function AuthNavigator({ onEnterGuest }: { onEnterGuest: () => void }) {
  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
      <AuthStack.Screen name="SplashLanding">
        {() => <SplashLandingScreen onEnterGuest={onEnterGuest} />}
      </AuthStack.Screen>
      <AuthStack.Screen name="PhoneEntry">
        {() => <PhoneEntryScreen onEnterGuest={onEnterGuest} />}
      </AuthStack.Screen>
      <AuthStack.Screen name="OtpVerify" component={OtpVerifyScreen} />
      <AuthStack.Screen name="LegalIndex" component={LegalIndexScreen} />
      <AuthStack.Screen name="LegalDoc" component={LegalDocScreen} />
    </AuthStack.Navigator>
  );
}

function TermsGateNavigator() {
  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false }}>
      <AuthStack.Screen name="TermsAccept" component={TermsAcceptScreen} />
      <AuthStack.Screen name="LegalIndex" component={LegalIndexScreen} />
      <AuthStack.Screen name="LegalDoc" component={LegalDocScreen} />
    </AuthStack.Navigator>
  );
}

export function RootNavigator() {
  const {
    authReady,
    isAuthed,
    user,
    profileReady,
    profileLoadError,
    refreshUser,
    signOut,
    requestGuestLocation,
  } = useApp();

  const [guestBrowsing, setGuestBrowsing] = useState(false);
  const pendingLaunchUrlRef = useRef<string | null>(null);

  const flushOrQueueUrl = useCallback((url: string | null) => {
    if (!url) return;
    if (navigationRef.isReady()) {
      navigateFromDeepLink(navigationRef, url);
      pendingLaunchUrlRef.current = null;
    } else {
      pendingLaunchUrlRef.current = url;
    }
  }, []);

  // If user signs in, reset guest flag cleanly
  useEffect(() => {
    if (isAuthed && guestBrowsing) {
      setGuestBrowsing(false);
    }
  }, [isAuthed, guestBrowsing]);

  // Route push notification taps & deep links (warm + cold-killed start) to native screens
  useEffect(() => {
    const unsubPush = onPushNavigate((url) => {
      flushOrQueueUrl(url);
    });

    const handleUrl = ({ url }: { url: string }) => {
      flushOrQueueUrl(url);
    };

    const sub = Linking.addEventListener("url", handleUrl);
    Linking.getInitialURL()
      .then((initialUrl) => flushOrQueueUrl(initialUrl))
      .catch(() => {});
    getInitialPushUrl()
      .then((pushUrl) => flushOrQueueUrl(pushUrl))
      .catch(() => {});

    return () => {
      unsubPush();
      sub.remove();
    };
  }, [flushOrQueueUrl]);

  if (!authReady || (isAuthed && !profileReady && !profileLoadError)) {
    return <SplashScreen />;
  }

  if (isAuthed && profileLoadError) {
    return (
      <View style={{ flex: 1, justifyContent: "center", backgroundColor: colors.bg }}>
        <ErrorView
          message="Could not load your profile. Check your connection and try again."
          onRetry={() => void refreshUser({ throwOnError: true })}
        />
        <View style={{ paddingHorizontal: 32, marginTop: 12 }}>
          <Button label="Sign out" variant="ghost" onPress={() => void signOut()} />
        </View>
      </View>
    );
  }

  let body: React.ReactNode;

  const gate = isAuthed ? accountGate(user, LEGAL_VERSION) : null;

  if (!isAuthed && !guestBrowsing) {
    body = (
      <AuthNavigator
        onEnterGuest={() => {
          requestGuestLocation();
          setGuestBrowsing(true);
        }}
      />
    );
  } else if (gate === "DELETION_PENDING") {
    body = <DeletionPendingScreen />;
  } else if (gate === "TERMS") {
    body = <TermsGateNavigator />;
  } else if (gate === "ONBOARD") {
    body = <UserOnboardScreen />;
  } else {
    body = (
      <Stack.Navigator screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
        <Stack.Screen name="CustomerTabs" component={CustomerTabs} />

        {/* Auth routes accessible from guest prompts & settings */}
        <Stack.Screen name="PhoneEntry" component={PhoneEntryScreen} />
        <Stack.Screen name="OtpVerify" component={OtpVerifyScreen} />
        <Stack.Screen name="LegalIndex" component={LegalIndexScreen} />
        <Stack.Screen name="LegalDoc" component={LegalDocScreen} />
        <Stack.Screen name="GuideIndex" component={GuideIndexScreen} />
        <Stack.Screen name="GuideDoc" component={GuideDocScreen} />

        {/* Customer Discovery & Details */}
        <Stack.Screen name="Explore" component={ExploreScreen} />
        <Stack.Screen name="Search" component={SearchScreen} />
        <Stack.Screen name="AllCategories" component={AllCategoriesScreen} />
        <Stack.Screen name="CategoryListing" component={CategoryListingScreen} />
        <Stack.Screen name="BusinessDetail" component={BusinessDetailScreen} />
        <Stack.Screen name="ProviderDetail" component={ProviderDetailScreen} />
        <Stack.Screen name="PlaceDetail" component={PlaceDetailScreen} />
        <Stack.Screen name="BulkDealDetail" component={BulkDealDetailScreen} />

        {/* Community & Saved */}
        <Stack.Screen name="CommunityHub" component={CommunityHubScreen} />
        <Stack.Screen name="CommunityPostDetail" component={CommunityPostDetailScreen} />
        <Stack.Screen name="CommunityCompose" component={CommunityComposeScreen} />
        <Stack.Screen name="CommunityActivity" component={CommunityActivityScreen} />
        <Stack.Screen name="StoryCompose" component={StoryComposeScreen} />
        <Stack.Screen name="PublicProfile" component={PublicProfileScreen} />
        <Stack.Screen name="Bookmarks" component={BookmarksScreen} />
        <Stack.Screen name="Followers" component={FollowersScreen} />
        <Stack.Screen name="Lists" component={ListsScreen} />
        <Stack.Screen name="Achievements" component={AchievementsScreen} />

        {/* Flows: Requests, Agreements, Orders, Queues, Stay, Chats, Notifications, Safety */}
        <Stack.Screen name="AskCompose" component={AskComposeScreen} />
        <Stack.Screen name="RequestDetail" component={RequestDetailScreen} />
        <Stack.Screen name="SubmitProposal" component={SubmitProposalScreen} />
        <Stack.Screen name="Agreements" component={AgreementsScreen} />
        <Stack.Screen name="Agreement" component={AgreementScreen} />
        <Stack.Screen name="Rate" component={RateScreen} />
        <Stack.Screen name="MyAppointments" component={MyAppointmentsScreen} />
        <Stack.Screen name="MyQueues" component={MyQueuesScreen} />
        <Stack.Screen name="MyStay" component={MyStayScreen} />
        <Stack.Screen name="ConversationList" component={ConversationListScreen} />
        <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="SafetyHub" component={SafetyHubScreen} />
        <Stack.Screen name="EmergencyContacts" component={EmergencyContactsScreen} />
        <Stack.Screen name="Tracking" component={TrackingScreen} />

        {/* Account & Settings */}
        <Stack.Screen name="ProfileEdit" component={ProfileEditScreen} />
        <Stack.Screen name="AccountSettings" component={AccountSettingsScreen} />
        <Stack.Screen name="SettingsDetail" component={SettingsDetailScreen} />
        <Stack.Screen name="BusinessAccess" component={BusinessAccessScreen} />
        <Stack.Screen name="Support" component={SupportScreen} />
        <Stack.Screen name="MyActivity" component={MyActivityScreen} />

        {/* Onboarding & Workspace Switch Hub */}
        <Stack.Screen name="ManageHub" component={ManageHubScreen} />
        <Stack.Screen name="BusinessOnboard" component={BusinessOnboardScreen} />
        <Stack.Screen name="ProviderOnboard" component={ProviderOnboardScreen} />
        <Stack.Screen name="BusinessLogin" component={BusinessLoginScreen} />

        {/* Business Console (Guarded 1:1 with web App.tsx) */}
        <Stack.Screen name="BusinessHome" component={GuardedBusinessHome} />
        <Stack.Screen name="ManageDashboard" component={GuardedManageDashboard} />
        <Stack.Screen name="CatalogManager" component={GuardedCatalogManager} />
        <Stack.Screen name="InventoryAlerts" component={GuardedInventoryAlerts} />
        <Stack.Screen name="HoursEditor" component={GuardedHoursEditor} />
        <Stack.Screen name="QueueManager" component={GuardedQueueManager} />
        <Stack.Screen name="BusinessAppointments" component={GuardedBusinessAppointments} />
        <Stack.Screen name="BusinessDeliveries" component={GuardedBusinessDeliveries} />
        <Stack.Screen name="BusinessPayments" component={GuardedBusinessPayments} />
        <Stack.Screen name="QnaManager" component={GuardedQnaManager} />
        <Stack.Screen name="ReviewsManager" component={GuardedReviewsManager} />
        <Stack.Screen name="LeadsInbox" component={GuardedLeadsInbox} />
        <Stack.Screen name="BulkDealsManager" component={GuardedBulkDealsManager} />
        <Stack.Screen name="PgResidentsManager" component={GuardedPgResidentsManager} />
        <Stack.Screen name="BusinessFeatures" component={GuardedBusinessFeatures} />
        <Stack.Screen name="VerificationCenter" component={GuardedVerificationCenter} />
        <Stack.Screen name="BusinessSettings" component={GuardedBusinessSettings} />
        <Stack.Screen name="BusinessHub" component={GuardedBusinessHub} />
        <Stack.Screen name="BusinessStoreHub" component={GuardedBusinessStoreHub} />
        <Stack.Screen name="BusinessProfileHub" component={GuardedBusinessProfileHub} />
        <Stack.Screen name="BusinessProfileEditor" component={GuardedBusinessProfileEditor} />
        <Stack.Screen name="BusinessPortfolio" component={GuardedBusinessPortfolio} />
        <Stack.Screen name="BroadcastRadius" component={GuardedBroadcastRadius} />
        <Stack.Screen name="BusinessRequests" component={GuardedBusinessRequests} />
        <Stack.Screen name="TeamMyDeliveries" component={GuardedTeamMyDeliveries} />
        <Stack.Screen name="BusinessCommunity" component={GuardedBusinessCommunity} />

        {/* Provider Console (Guarded 1:1 with web App.tsx) */}
        <Stack.Screen name="ProviderHome" component={GuardedProviderHome} />
        <Stack.Screen name="ProviderDashboard" component={GuardedProviderDashboard} />
        <Stack.Screen name="ProviderAvailability" component={GuardedProviderAvailability} />
        <Stack.Screen name="ProviderCatalog" component={GuardedProviderCatalog} />
        <Stack.Screen name="ProviderJobs" component={GuardedProviderJobs} />
        <Stack.Screen name="ProviderFindWork" component={GuardedProviderFindWork} />
        <Stack.Screen name="ProviderMoney" component={GuardedProviderMoney} />
        <Stack.Screen name="ProviderFeatures" component={GuardedProviderFeatures} />
        <Stack.Screen name="ProviderVerification" component={GuardedProviderVerification} />
        <Stack.Screen name="ProviderSettings" component={GuardedProviderSettings} />
        <Stack.Screen name="ProviderProfileHub" component={GuardedProviderProfileHub} />
        <Stack.Screen name="ProviderProfileEditor" component={GuardedProviderProfileEditor} />
        <Stack.Screen name="ProviderPortfolio" component={GuardedProviderPortfolio} />
        <Stack.Screen name="ProviderInventory" component={GuardedProviderInventory} />
        <Stack.Screen name="ProviderCommunity" component={GuardedProviderCommunity} />
        <Stack.Screen name="ProviderReviews" component={GuardedProviderReviews} />
        <Stack.Screen name="ProviderLeadsInbox" component={GuardedProviderLeadsInbox} />

        {/* Delivery Rider Console (Guarded) */}
        <Stack.Screen name="DeliveryConsole" component={GuardedDeliveryConsole} />
      </Stack.Navigator>
    );
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={strytNavTheme}
      onReady={() => {
        const pending = pendingLaunchUrlRef.current;
        if (pending) {
          pendingLaunchUrlRef.current = null;
          navigateFromDeepLink(navigationRef, pending);
        }
      }}
    >
      {!hasSupabaseEnv ? (
        <View style={{ backgroundColor: colors.amber500, paddingHorizontal: 14, paddingVertical: 6 }}>
          <Text style={{ color: "#ffffff", fontSize: 12, fontWeight: "700", textAlign: "center" }}>
            Setup needed: copy mobile/.env.example to mobile/.env with your Supabase keys
          </Text>
        </View>
      ) : null}
      {body}
      <PinGateSheet
        onUnlocked={(dest) => {
          if (dest) {
            navigateByPathOrScreen(dest);
          }
        }}
      />
      <DeliveryTrackingRunner />
      <NotificationPermissionModal />
    </NavigationContainer>
  );
}
