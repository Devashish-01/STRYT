import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import {
  Bell,
  CalendarCheck,
  CaretDown,
  CaretRight,
  Compass,
  Handshake,
  MagnifyingGlass,
  MapPin,
  Megaphone,
  Package,
  QrCode,
  ShieldCheck,
  Users,
} from "phosphor-react-native";
import { useAmbientTheme } from "@/core/lib/ambientTheme";
import { GUEST_RADIUS_KM } from "@/core/lib/guestMode";
import { filterMarketplaceCategories } from "@/core/lib/marketplaceScope";
import { firstName } from "@/core/lib/publicName";
import { getRecentlyViewed, type RecentlyViewedEntry } from "@/core/lib/recentlyViewed";
import { claimStartupLocation } from "@/core/lib/startupLocation";
import {
  appointmentService,
  businessService,
  catalogService,
  discoveryService,
  pgService,
  requestService,
  socialService,
} from "@/core/services";
import type { Story } from "@/core/types";
import { navigateFromDeepLink } from "@/navigation/deepLinkRouter";
import {
  ActionIconBadge,
  AmbientSky,
  BrandLockup,
  GradientBox,
} from "@/components/brand/StrytBrand";
import { Avatar, BadgePill, Button, LoadingView, SectionHeader } from "@/components/ui/AppPrimitives";
import {
  BusinessCardSmall,
  ProviderCardSmall,
  RequestCard,
  StoryRail,
  StoryViewerModal,
} from "@/components/ui/ListingCards";
import {
  BottomSheetModal,
  QrScannerModal,
  StartupLocationSheet,
} from "@/components/ui/ModalsAndSheets";
import { useAccountOptions } from "@/hooks/useAccountOptions";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useApp } from "@/store";
import { colors, radii, shadows, spacing, typography } from "@/theme/tokens";

type TodayItem = {
  key: string;
  accent: string;
  icon: string;
  kicker: string;
  live?: boolean;
  title: string;
  stat: string;
  sub: string;
  onPress: () => void;
};

export function HomeScreen() {
  const navigation = useNavigation<any>();
  const { user, area, isGuest, chatUnread, notifUnread, activeContext, markStoryViewed, showToast } = useApp();
  const requireAuth = useRequireAuth();
  const ambient = useAmbientTheme(user.lat || undefined, user.lng || undefined);
  const { options: accountOptions, pick: pickAccount } = useAccountOptions();

  const [locSheetOpen, setLocSheetOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [recentItems, setRecentItems] = useState<RecentlyViewedEntry[]>([]);

  useEffect(() => {
    if (!isGuest && !user.lat && claimStartupLocation()) {
      setLocSheetOpen(true);
    }
  }, [isGuest, user.lat]);

  useFocusEffect(
    useCallback(() => {
      setRecentItems(getRecentlyViewed());
    }, []),
  );

  const feedArgs = useMemo(
    () => ({
      lat: user.lat || undefined,
      lng: user.lng || undefined,
      radius: user.notificationRadiusKm || undefined,
    }),
    [user.lat, user.lng, user.notificationRadiusKm],
  );

  const { data: bizPage, loading: bizLoading, refetch: refetchBiz } = useQuery(
    () => discoveryService.businesses(feedArgs),
    [feedArgs.lat, feedArgs.lng, feedArgs.radius],
    `home:biz:${feedArgs.lat}:${feedArgs.lng}:${feedArgs.radius}`,
  );
  const { data: provPage, refetch: refetchProv } = useQuery(
    () => discoveryService.providers(feedArgs),
    [feedArgs.lat, feedArgs.lng, feedArgs.radius],
    `home:prov:${feedArgs.lat}:${feedArgs.lng}:${feedArgs.radius}`,
  );
  const { data: reqPage, refetch: refetchReq } = useQuery(
    () => requestService.feed({ lat: feedArgs.lat, lng: feedArgs.lng, radiusKm: feedArgs.radius }),
    [feedArgs.lat, feedArgs.lng, feedArgs.radius],
    `home:req:${feedArgs.lat}:${feedArgs.lng}:${feedArgs.radius}`,
  );
  const { data: categories } = useQuery(() => catalogService.getCategories(), [], "home:categories");
  const { data: stories, refetch: refetchStories } = useQuery(
    () =>
      feedArgs.lat != null && feedArgs.lng != null
        ? socialService.storiesNearby(feedArgs.lat, feedArgs.lng, feedArgs.radius)
        : socialService.stories(),
    [feedArgs.lat, feedArgs.lng, feedArgs.radius],
    `home:stories:${feedArgs.lat}:${feedArgs.lng}`,
  );

  const uid = user.id;
  const { data: pgInvites } = useQuery(
    () => (uid ? pgService.myPendingInvites() : Promise.resolve([])),
    [uid],
    uid ? `home:pg-invites:${uid}` : undefined,
  );
  const { data: pgStays } = useQuery(
    () => (uid ? pgService.myStays() : Promise.resolve([])),
    [uid],
    uid ? `home:pg-stays:${uid}` : undefined,
  );
  const { data: myQueues } = useQueryWithRealtime(
    () => (uid ? businessService.myQueues() : Promise.resolve([])),
    "queue_tokens",
    [uid],
    uid ? `customer_user_id=eq.${uid}` : undefined,
    uid ? `home:queues:${uid}` : undefined,
  );
  const { data: myAppointments } = useQuery(
    () => (uid ? appointmentService.listForCustomer(uid) : Promise.resolve([])),
    [uid],
    uid ? `home:appointments:${uid}` : undefined,
  );

  const { refreshing, onRefresh } = usePullToRefresh(async () => {
    await Promise.allSettled([refetchBiz(), refetchProv(), refetchReq(), refetchStories()]);
  });

  const topCategories = useMemo(
    () => filterMarketplaceCategories(categories ?? []).filter((c) => !c.parentId).slice(0, 12),
    [categories],
  );
  const businesses = bizPage?.data ?? [];
  const providers = provPage?.data ?? [];
  const requests = reqPage?.data ?? [];

  const upcomingAppointments = useMemo(
    () => (myAppointments ?? []).filter((a) => a.status === "PENDING" || a.status === "ACCEPTED"),
    [myAppointments],
  );

  const todayItems = useMemo<TodayItem[]>(() => {
    const out: TodayItem[] = [];
    for (const q of myQueues ?? []) {
      out.push({
        key: `q:${q.tokenId}`,
        accent: colors.blue500,
        icon: "🎟️",
        kicker: "Live Queue",
        live: true,
        title: q.businessName,
        stat: q.status === "CALLED" ? "It's your turn" : `Token #${q.position}`,
        sub: q.estWaitMin ? `~${q.estWaitMin} min wait` : `${q.peopleAhead} ahead`,
        onPress: () => navigation.navigate("MyQueues"),
      });
    }
    for (const inv of pgInvites ?? []) {
      out.push({
        key: `pgi:${inv.residentId}`,
        accent: colors.pink500,
        icon: "🏠",
        kicker: "PG Invite",
        title: inv.businessName,
        stat: `Room ${inv.roomLabel}`,
        sub: `₹${inv.monthlyRent}/mo · Tap to accept`,
        onPress: () => navigation.navigate("MyStay"),
      });
    }
    for (const stay of pgStays ?? []) {
      out.push({
        key: `pg:${stay.residentId}`,
        accent: colors.blue600,
        icon: "🏠",
        kicker: "My Stay",
        title: stay.businessName,
        stat: `Room ${stay.roomLabel}`,
        sub: `₹${stay.monthlyRent}/mo`,
        onPress: () => navigation.navigate("MyStay"),
      });
    }
    if (upcomingAppointments[0]) {
      const a = upcomingAppointments[0];
      out.push({
        key: `a:${a.id}`,
        accent: colors.brand600,
        icon: "📅",
        kicker: "Next Visit",
        live: a.status === "ACCEPTED",
        title: a.targetName,
        stat: `${a.dateLabel}, ${a.timeLabel}`,
        sub: a.status === "PENDING" ? "Awaiting confirmation" : "Confirmed",
        onPress: () => navigation.navigate("MyAppointments"),
      });
    }
    return out;
  }, [myQueues, pgInvites, pgStays, upcomingAppointments, navigation]);

  const rawGreetingName = firstName(user.name);
  const greetWho = rawGreetingName && !rawGreetingName.includes("@") ? `, ${rawGreetingName}` : "";

  const handleQrScanned = (value: string) => {
    setScannerOpen(false);
    if (!navigateFromDeepLink(navigation, value)) {
      showToast("QR scanned");
    }
  };

  return (
    <View style={styles.root}>
      {/* Sticky Living Street Light Sky Header */}
      <GradientBox colors={ambient.headerStops} direction="diagonal" style={styles.skyHeader}>
        <AmbientSky glow={ambient.lampGlow} />
        <SafeAreaView edges={["top"]} style={styles.skySafe}>
          <View style={styles.skyInner}>
            <View style={styles.topRow}>
              <BrandLockup size={19} glow={ambient.lampGlow} color="#ffffff" />
              <View style={styles.topActions}>
                {!isGuest ? (
                  <TouchableOpacity
                    onPress={() => setProfileSheetOpen(true)}
                    style={styles.hatPill}
                    accessibilityLabel="Switch workspace"
                  >
                    <Avatar uri={user.avatar} name={activeContext.name || user.name} size={22} />
                    <CaretDown size={12} color="#ffffff" weight="bold" />
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={requireAuth(() => navigation.navigate("Notifications"), "Sign in to view alerts")}
                  style={styles.glassIconBtn}
                  accessibilityLabel="Notifications"
                >
                  <Bell size={19} color="#ffffff" weight="bold" />
                  {notifUnread > 0 ? <View style={styles.amberDot} /> : null}
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={requireAuth(() => navigation.navigate("SafetyHub"), "Sign in to open Safety")}
                  style={styles.glassIconBtn}
                  accessibilityLabel="Safety & My People"
                >
                  <ShieldCheck size={19} color="#ffffff" weight="bold" />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setLocSheetOpen(true)}
              style={styles.locBlock}
            >
              <Text style={styles.greetLine}>
                {ambient.greeting}
                {greetWho}
              </Text>
              <View style={styles.areaPill}>
                <MapPin size={14} color="#ffffff" weight="fill" />
                <Text style={styles.areaPillText} numberOfLines={1}>
                  {area || user.area || "Set your neighbourhood"}
                </Text>
                <CaretDown size={14} color="#ffffff" weight="bold" />
              </View>
              <Text style={styles.ambientSub}>
                {ambient.ambientSubtitle}
                {ambient.weather ? ` · ${Math.round(ambient.weather.tempC)}°C` : ""}
              </Text>
            </TouchableOpacity>

            <View style={[styles.searchBar, shadows.md]}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigation.navigate("Search")}
                style={styles.searchLeft}
              >
                <MagnifyingGlass size={18} color={colors.brand700} weight="bold" />
                <Text style={styles.searchPlaceholder} numberOfLines={1}>
                  Search shops, services, items…
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setScannerOpen(true)}
                style={styles.qrInnerBtn}
                accessibilityLabel="Scan QR code"
              >
                <QrCode size={18} color={colors.brand700} weight="bold" />
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </GradientBox>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollBody}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.brand500}
            colors={[colors.brand500]}
          />
        }
      >
        {isGuest ? (
          <View style={styles.guestNotice}>
            <Text style={styles.guestNoticeText}>
              Guest mode shows places within {GUEST_RADIUS_KM} km. Sign in to unlock your full radius.
            </Text>
          </View>
        ) : null}

        {ambient.banner ? (
          <View style={[styles.seasonalBanner, { borderColor: `${ambient.accent}44` }]}>
            <Text style={styles.seasonalBannerText}>{ambient.banner}</Text>
          </View>
        ) : null}

        {/* Your Day Consolidated Live Rail */}
        {todayItems.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title="Your day"
              actionLabel={myQueues?.length ? "My queues" : undefined}
              onAction={myQueues?.length ? () => navigation.navigate("MyQueues") : undefined}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hRail}
            >
              {todayItems.map((item) => (
                <TouchableOpacity
                  key={item.key}
                  activeOpacity={0.88}
                  onPress={item.onPress}
                  style={[styles.todayCard, shadows.sm]}
                >
                  <View style={[styles.todayAccentBar, { backgroundColor: item.accent }]} />
                  <View style={styles.todayHead}>
                    <View style={styles.todayIconBox}>
                      <Text style={styles.todayEmoji}>{item.icon}</Text>
                    </View>
                    <Text style={[styles.todayKicker, { color: item.accent }]} numberOfLines={1}>
                      {item.kicker.toUpperCase()}
                    </Text>
                    {item.live ? (
                      <View style={styles.livePill}>
                        <Text style={styles.livePillText}>LIVE</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.todayTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.todayStat} numberOfLines={1}>
                    {item.stat}
                  </Text>
                  <Text style={styles.todaySub} numberOfLines={1}>
                    {item.sub}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Stories Rail */}
        {(stories?.length ?? 0) > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title="Live on your street"
              actionLabel="Add story"
              onAction={requireAuth(() => navigation.navigate("StoryCompose"), "Sign in to post a story")}
            />
            <StoryRail
              stories={stories ?? []}
              onOpenStory={(s) => {
                markStoryViewed(s.id);
                void socialService.recordStoryView(s.id).catch(() => {});
                setActiveStory(s);
              }}
            />
          </View>
        ) : null}

        {/* Instagram-Highlight Circular Category Rings */}
        {topCategories.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title="Browse"
              actionLabel="All categories"
              onAction={() => navigation.navigate("AllCategories")}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hRail}
            >
              {topCategories.map((cat) => {
                const ringColor = cat.color || colors.brand500;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    activeOpacity={0.82}
                    onPress={() =>
                      navigation.navigate("CategoryListing", { categoryId: cat.id, title: cat.name })
                    }
                    style={styles.catCircleItem}
                  >
                    <View
                      style={[
                        styles.catCircle,
                        {
                          backgroundColor: `${ringColor}1a`,
                          borderColor: `${ringColor}45`,
                        },
                      ]}
                    >
                      <Text style={styles.catEmoji}>{cat.icon || "🏷️"}</Text>
                    </View>
                    <Text style={styles.catName} numberOfLines={2}>
                      {cat.name.split(" ")[0]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* Signature Purple Gradient LaunchHero ("Need something? Ask your street") */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={requireAuth(() => navigation.navigate("AskCompose"), "Sign in to ask your street")}
          style={[styles.launchHeroWrap, shadows.brand]}
        >
          <GradientBox
            colors={[colors.brand500, colors.brand700]}
            direction="horizontal"
            style={styles.launchHero}
          >
            <View style={styles.launchHeroIcon}>
              <Megaphone size={26} color="#ffffff" weight="duotone" />
            </View>
            <View style={styles.flex}>
              <Text style={styles.launchHeroTitle}>Need something?</Text>
              <Text style={styles.launchHeroDesc}>
                Ask your street & get offers from trusted shops nearby
              </Text>
            </View>
            <CaretRight size={22} color="#ffffff" weight="bold" />
          </GradientBox>
        </TouchableOpacity>

        {/* 2x2 Launch Grid */}
        <View style={styles.launchGrid}>
          <TouchableOpacity
            activeOpacity={0.86}
            onPress={() => navigation.navigate("Explore")}
            style={[styles.launchTile, shadows.sm]}
          >
            <ActionIconBadge icon={Compass} variant="indigo" size="sm" />
            <View style={styles.tileTextGroup}>
              <Text style={styles.tileLabel}>Explore</Text>
              <Text style={styles.tileSub}>Shops & people</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.86}
            onPress={() => navigation.navigate("CommunityHub")}
            style={[styles.launchTile, shadows.sm]}
          >
            <View style={styles.tileTopRow}>
              <ActionIconBadge icon={Users} variant="sunset" size="sm" />
              {chatUnread > 0 ? (
                <View style={styles.tileBadge}>
                  <Text style={styles.tileBadgeText}>{chatUnread}</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.tileTextGroup}>
              <Text style={styles.tileLabel}>Community</Text>
              <Text style={styles.tileSub}>Street feed & polls</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.86}
            onPress={requireAuth(() => navigation.navigate("Agreements"), "Sign in to see your deals")}
            style={[styles.launchTile, shadows.sm]}
          >
            <ActionIconBadge icon={Handshake} variant="emerald" size="sm" />
            <View style={styles.tileTextGroup}>
              <Text style={styles.tileLabel}>My deals</Text>
              <Text style={styles.tileSub}>Quotes & agreements</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.86}
            onPress={requireAuth(
              () => navigation.navigate("MyAppointments"),
              "Sign in to see your bookings",
            )}
            style={[styles.launchTile, shadows.sm]}
          >
            <View style={styles.tileTopRow}>
              <ActionIconBadge icon={CalendarCheck} variant="violet" size="sm" />
              {upcomingAppointments.length > 0 ? (
                <View style={styles.tileBadge}>
                  <Text style={styles.tileBadgeText}>{upcomingAppointments.length}</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.tileTextGroup}>
              <Text style={styles.tileLabel}>Bookings</Text>
              <Text style={styles.tileSub}>
                {upcomingAppointments.length > 0
                  ? `${upcomingAppointments.length} upcoming`
                  : "Your orders"}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Bulk & Group Buys Tinted Banner */}
        <TouchableOpacity
          activeOpacity={0.86}
          onPress={() => navigation.navigate("CommunityHub", { initialTab: "deals" })}
          style={[styles.bulkCard, shadows.sm]}
        >
          <ActionIconBadge icon={Package} variant="cyan" size="md" />
          <View style={styles.flex}>
            <Text style={styles.bulkTitle}>Bulk & group buys</Text>
            <Text style={styles.bulkSub}>Pool with neighbours or grab a wholesale deal</Text>
          </View>
          <CaretRight size={18} color={colors.ink500} weight="bold" />
        </TouchableOpacity>

        {/* Nearby On Your Street — Horizontal Compact Cards */}
        <View style={styles.section}>
          <SectionHeader
            title="Nearby on your street"
            actionLabel="Explore all"
            onAction={() => navigation.navigate("Explore")}
          />
          {bizLoading && businesses.length === 0 ? (
            <LoadingView label="Finding places nearby…" />
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hRail}
            >
              {businesses.slice(0, 8).map((b) => (
                <BusinessCardSmall
                  key={`b:${b.id}`}
                  business={b}
                  onPress={() => navigation.navigate("BusinessDetail", { businessId: b.id })}
                />
              ))}
              {providers.slice(0, 6).map((p) => (
                <ProviderCardSmall
                  key={`p:${p.id}`}
                  provider={p}
                  onPress={() => navigation.navigate("ProviderDetail", { providerId: p.id })}
                />
              ))}
            </ScrollView>
          )}
        </View>

        {/* Recently Viewed Rail */}
        {recentItems.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader title="Recently viewed" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRail}>
              {recentItems.slice(0, 8).map((item) => (
                <TouchableOpacity
                  key={`${item.type}:${item.id}`}
                  activeOpacity={0.86}
                  onPress={() =>
                    navigation.navigate(
                      item.type === "business" ? "BusinessDetail" : "ProviderDetail",
                      item.type === "business" ? { businessId: item.id } : { providerId: item.id },
                    )
                  }
                  style={[styles.recentCard, shadows.sm]}
                >
                  <Avatar uri={item.image} name={item.name} size={36} />
                  <Text style={styles.recentName} numberOfLines={2}>
                    {item.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Open Street Requests */}
        {requests.length > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title="Asked on your street"
              actionLabel="See all"
              onAction={() => navigation.navigate("Explore", { initialTab: "requests" })}
            />
            {requests.slice(0, 3).map((req) => (
              <RequestCard
                key={req.id}
                request={req}
                onPress={() => navigation.navigate("RequestDetail", { requestId: req.id })}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>

      <StartupLocationSheet visible={locSheetOpen} onClose={() => setLocSheetOpen(false)} />
      <QrScannerModal
        visible={scannerOpen}
        title="Scan STRYT QR"
        onScan={handleQrScanned}
        onClose={() => setScannerOpen(false)}
      />
      <StoryViewerModal
        story={activeStory}
        stories={stories ?? undefined}
        initialIndex={activeStory && stories ? Math.max(0, stories.findIndex((s) => s.id === activeStory.id)) : 0}
        onDeleted={() => void refetchStories()}
        onMuted={() => void refetchStories()}
        onNavigateCta={(target) => {
          navigateFromDeepLink(navigation, target);
        }}
        onClose={() => setActiveStory(null)}
      />

      <BottomSheetModal
        visible={profileSheetOpen}
        title="Switch workspace"
        subtitle={activeContext.name || user.name}
        onClose={() => setProfileSheetOpen(false)}
      >
        <View style={{ gap: spacing.xs }}>
          {accountOptions.map((opt) => (
            <TouchableOpacity
              key={`${opt.type}:${opt.id ?? "self"}`}
              onPress={() => {
                setProfileSheetOpen(false);
                pickAccount(opt);
              }}
              style={[styles.hatOption, opt.active && styles.hatOptionActive]}
            >
              <Avatar uri={opt.avatar} name={opt.name} size={38} />
              <View style={{ flex: 1 }}>
                <Text style={styles.hatOptionName} numberOfLines={1}>
                  {opt.name}
                </Text>
                <Text style={typography.small} numberOfLines={1}>
                  {opt.sub}
                </Text>
              </View>
              {opt.active ? <BadgePill label="Active" tone="brand" /> : null}
            </TouchableOpacity>
          ))}
          <View style={{ flexDirection: "row", gap: spacing.xs, marginTop: spacing.xs }}>
            <Button
              label="Manage Hub"
              variant="secondary"
              size="sm"
              onPress={() => {
                setProfileSheetOpen(false);
                navigation.navigate("ManageHub");
              }}
              style={{ flex: 1 }}
            />
            <Button
              label="Handbook"
              variant="ghost"
              size="sm"
              onPress={() => {
                setProfileSheetOpen(false);
                navigation.navigate("GuideIndex");
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  flex: { flex: 1 },
  skyHeader: {
    overflow: "hidden",
  },
  skySafe: {
    zIndex: 2,
  },
  skyInner: {
    paddingHorizontal: spacing.md,
    paddingTop: 8,
    paddingBottom: 16,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  glassIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  amberDot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent500,
    borderWidth: 1.5,
    borderColor: colors.brand900,
  },
  locBlock: {
    alignItems: "flex-start",
    gap: 4,
  },
  greetLine: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  areaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    maxWidth: "90%",
  },
  areaPillText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800",
    flexShrink: 1,
  },
  ambientSub: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 12,
    fontWeight: "500",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.97)",
    borderRadius: 16,
    paddingLeft: 14,
    paddingRight: 8,
    height: 48,
    gap: 8,
  },
  searchLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchPlaceholder: {
    fontSize: 14,
    fontWeight: "500",
    color: colors.ink600,
    flex: 1,
  },
  qrInnerBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.brand50,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { flex: 1 },
  scrollBody: {
    paddingHorizontal: spacing.md,
    paddingTop: 14,
    paddingBottom: spacing.xxxl,
    gap: 16,
  },
  guestNotice: {
    backgroundColor: colors.amber50,
    borderWidth: 1,
    borderColor: colors.amber200,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  guestNoticeText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.amber900,
  },
  section: { gap: 10 },
  hRail: { gap: 10, paddingVertical: 2 },
  todayCard: {
    width: 218,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 12,
    paddingRight: 12,
    paddingLeft: 16,
    gap: 4,
    overflow: "hidden",
    position: "relative",
  },
  todayAccentBar: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  todayHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  todayIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: colors.ink50,
    alignItems: "center",
    justifyContent: "center",
  },
  todayEmoji: { fontSize: 15 },
  todayKicker: {
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.4,
    flex: 1,
  },
  livePill: {
    backgroundColor: colors.red500,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  livePillText: {
    color: "#ffffff",
    fontSize: 9.5,
    fontWeight: "800",
  },
  todayTitle: { fontSize: 13.5, fontWeight: "700", color: colors.ink900 },
  todayStat: { fontSize: 17, fontWeight: "800", color: colors.ink900 },
  todaySub: { fontSize: 11.5, color: colors.ink600, fontWeight: "500" },
  catCircleItem: {
    width: 68,
    alignItems: "center",
    gap: 6,
  },
  catCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  catEmoji: { fontSize: 25 },
  catName: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.ink700,
    textAlign: "center",
    lineHeight: 14,
  },
  launchHeroWrap: {
    borderRadius: 22,
    overflow: "hidden",
  },
  launchHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 18,
    borderRadius: 22,
  },
  launchHeroIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  launchHeroTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: -0.2,
  },
  launchHeroDesc: {
    fontSize: 12.5,
    color: "rgba(255,255,255,0.9)",
    marginTop: 2,
    lineHeight: 17,
  },
  launchGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  launchTile: {
    width: "48%",
    flexGrow: 1,
    minHeight: 110,
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 15,
    justifyContent: "space-between",
    gap: 10,
  },
  tileTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  tileBadge: {
    backgroundColor: colors.brand600,
    borderRadius: 999,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  tileBadgeText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "800",
  },
  tileTextGroup: { gap: 2 },
  tileLabel: { fontSize: 15, fontWeight: "800", color: colors.ink900 },
  tileSub: { fontSize: 12, color: colors.ink500, fontWeight: "500" },
  bulkCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand200,
  },
  bulkTitle: { fontSize: 14, fontWeight: "800", color: colors.ink900 },
  bulkSub: { fontSize: 12, color: colors.ink600, marginTop: 1 },
  hatPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  seasonalBanner: {
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 9,
  },
  seasonalBannerText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink800,
  },
  recentCard: {
    width: 112,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.sm,
    alignItems: "center",
    gap: 6,
  },
  recentName: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.ink900,
    textAlign: "center",
  },
  hatOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  hatOptionActive: {
    backgroundColor: colors.brand50,
    borderColor: colors.brand400,
  },
  hatOptionName: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink900,
  },
});
