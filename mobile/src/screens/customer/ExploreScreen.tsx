import React, { useMemo, useState } from "react";
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import {
  ArrowLeft,
  CaretDown,
  ChatCircleText,
  MagnifyingGlass,
  MapTrifold,
  SlidersHorizontal,
} from "phosphor-react-native";
import { GUEST_RADIUS_KM } from "@/core/lib/guestMode";
import { filterMarketplaceCategories } from "@/core/lib/marketplaceScope";
import { catalogService, discoveryService, requestService } from "@/core/services";
import type { Business, Provider } from "@/core/types";
import {
  BadgePill,
  ChipRow,
  EmptyState,
  ErrorView,
  InputField,
  LoadingView,
} from "@/components/ui/AppPrimitives";
import { BusinessCard, ProviderCard, RequestCard } from "@/components/ui/ListingCards";
import { RadiusSelector, StartupLocationSheet } from "@/components/ui/ModalsAndSheets";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useQuery } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing } from "@/theme/tokens";

type Tab = "all" | "businesses" | "providers" | "requests";
type SortMode = "nearby" | "rating" | "new";

type MixedEntry =
  | { kind: "business"; key: string; data: Business }
  | { kind: "provider"; key: string; data: Provider };

export function ExploreScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user, area, isGuest, chatUnread } = useApp();

  const initialRaw = route.params?.initialTab;
  const initialTab: Tab =
    initialRaw === "providers" || initialRaw === "requests" || initialRaw === "businesses"
      ? initialRaw
      : "all";

  const [tab, setTab] = useState<Tab>(initialTab);
  const [sort, setSort] = useState<SortMode>("nearby");
  const [radiusKm, setRadiusKm] = useState<number>(
    isGuest ? GUEST_RADIUS_KM : user.notificationRadiusKm || 5,
  );
  const [openNow, setOpenNow] = useState(false);
  const [deliveryOnly, setDeliveryOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [filterText, setFilterText] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [locSheetOpen, setLocSheetOpen] = useState(false);

  const coords = useMemo(
    () => ({
      lat: user.lat || undefined,
      lng: user.lng || undefined,
      radius: radiusKm,
      category: selectedCat || undefined,
    }),
    [user.lat, user.lng, radiusKm, selectedCat],
  );

  const { data: categories } = useQuery(() => catalogService.getCategories(), [], "explore:categories");
  const topCategories = useMemo(
    () => filterMarketplaceCategories(categories ?? []).filter((c) => !c.parentId),
    [categories],
  );

  const bizQuery = useQuery(
    () =>
      tab === "all" || tab === "businesses"
        ? discoveryService.businesses({ ...coords, sort })
        : Promise.resolve({ data: [], page: { next_cursor: null, has_more: false } }),
    [tab, coords.lat, coords.lng, coords.radius, coords.category, sort],
    `explore:biz:${tab}:${coords.lat}:${coords.lng}:${radiusKm}:${selectedCat ?? ""}:${sort}`,
  );

  const provQuery = useQuery(
    () =>
      tab === "all" || tab === "providers"
        ? discoveryService.providers({ ...coords, sort })
        : Promise.resolve({ data: [], page: { next_cursor: null, has_more: false } }),
    [tab, coords.lat, coords.lng, coords.radius, coords.category, sort],
    `explore:prov:${tab}:${coords.lat}:${coords.lng}:${radiusKm}:${selectedCat ?? ""}:${sort}`,
  );

  const reqQuery = useQuery(
    () =>
      tab === "requests"
        ? requestService.feed({ lat: coords.lat, lng: coords.lng, radiusKm })
        : Promise.resolve({ data: [], page: { next_cursor: null, has_more: false } }),
    [tab, coords.lat, coords.lng, radiusKm],
    `explore:req:${coords.lat}:${coords.lng}:${radiusKm}`,
  );

  const activeLoading =
    tab === "requests"
      ? reqQuery.loading
      : tab === "providers"
        ? provQuery.loading
        : bizQuery.loading || provQuery.loading;
  const activeError =
    tab === "requests" ? reqQuery.error : bizQuery.error || provQuery.error;

  const { refreshing, onRefresh } = usePullToRefresh(async () => {
    await Promise.allSettled([bizQuery.refetch(), provQuery.refetch(), reqQuery.refetch()]);
  });

  const needle = filterText.trim().toLowerCase();

  const businesses = useMemo(
    () =>
      (bizQuery.data?.data ?? []).filter((b) => {
        if (openNow && !b.isOpenNow) return false;
        if (deliveryOnly && !b.deliveryEnabled) return false;
        if (verifiedOnly && !b.isVerified) return false;
        if (
          needle &&
          !b.name.toLowerCase().includes(needle) &&
          !b.categoryName.toLowerCase().includes(needle)
        ) {
          return false;
        }
        return true;
      }),
    [bizQuery.data, openNow, deliveryOnly, verifiedOnly, needle],
  );

  const providers = useMemo(
    () =>
      (provQuery.data?.data ?? []).filter((p) => {
        if (openNow && !p.isAvailableNow) return false;
        if (verifiedOnly && !p.isVerified) return false;
        if (
          needle &&
          !p.displayName.toLowerCase().includes(needle) &&
          !p.categoryName.toLowerCase().includes(needle)
        ) {
          return false;
        }
        return true;
      }),
    [provQuery.data, openNow, verifiedOnly, needle],
  );

  const requests = useMemo(
    () =>
      (reqQuery.data?.data ?? []).filter(
        (r) =>
          !needle ||
          r.title.toLowerCase().includes(needle) ||
          r.categoryName.toLowerCase().includes(needle),
      ),
    [reqQuery.data, needle],
  );

  const mixedAll = useMemo<MixedEntry[]>(() => {
    const out: MixedEntry[] = [];
    const maxLen = Math.max(businesses.length, providers.length);
    for (let i = 0; i < maxLen; i++) {
      if (businesses[i]) {
        out.push({ kind: "business", key: `b:${businesses[i].id}`, data: businesses[i] });
      }
      if (providers[i]) {
        out.push({ kind: "provider", key: `p:${providers[i].id}`, data: providers[i] });
      }
    }
    return out;
  }, [businesses, providers]);

  return (
    <SafeAreaView style={styles.root} edges={["top"]}>
      {/* Sticky Explore Mobile Header matching src/screens/Explore.tsx */}
      <View style={styles.header}>
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => navigation.canGoBack() && navigation.goBack()}
            style={styles.iconBtn}
          >
            <ArrowLeft size={20} color={colors.ink800} weight="bold" />
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setLocSheetOpen(true)}
            style={styles.titleBlock}
          >
            <Text style={styles.title}>Explore</Text>
            <View style={styles.nearRow}>
              <Text style={styles.nearText} numberOfLines={1}>
                near {area || user.area || "your area"}
              </Text>
              <CaretDown size={13} color={colors.brand700} weight="bold" />
            </View>
          </TouchableOpacity>
          <View style={styles.topActions}>
            <TouchableOpacity onPress={() => navigation.navigate("Search")} style={styles.iconBtn}>
              <MagnifyingGlass size={20} color={colors.ink800} weight="bold" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.navigate("Map")} style={styles.iconBtn}>
              <MapTrifold size={20} color={colors.ink800} weight="bold" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate("ConversationList")}
              style={styles.iconBtn}
            >
              <ChatCircleText size={20} color={colors.ink800} weight="bold" />
              {chatUnread > 0 ? <View style={styles.redDot} /> : null}
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.searchFilterRow}>
          <View style={styles.flex}>
            <InputField
              value={filterText}
              onChangeText={setFilterText}
              placeholder="Filter shops, pros, asks…"
            />
          </View>
          <TouchableOpacity
            onPress={() => setFiltersOpen((v) => !v)}
            style={[styles.filterBtn, filtersOpen && styles.filterBtnOn]}
          >
            <SlidersHorizontal
              size={18}
              color={filtersOpen ? "#ffffff" : colors.brand700}
              weight="bold"
            />
          </TouchableOpacity>
        </View>

        {filtersOpen ? (
          <View style={styles.filterDrawer}>
            <RadiusSelector
              value={radiusKm}
              maxKm={isGuest ? GUEST_RADIUS_KM : undefined}
              onChange={setRadiusKm}
            />
            {tab !== "requests" ? (
              <ChipRow<SortMode>
                selected={sort}
                onSelect={setSort}
                items={[
                  { key: "nearby", label: "Nearest" },
                  { key: "rating", label: "Top Rated" },
                  { key: "new", label: "Newest" },
                ]}
              />
            ) : null}
          </View>
        ) : null}

        {/* Horizontal Filter & Category Pill Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipStrip}
        >
          {isGuest ? <BadgePill label={`Guest ≤${GUEST_RADIUS_KM} km`} tone="amber" /> : null}
          {tab !== "requests" ? (
            <>
              <TouchableOpacity
                onPress={() => setOpenNow((v) => !v)}
                style={[styles.chip, openNow && styles.chipActive]}
              >
                <Text style={[styles.chipText, openNow && styles.chipTextActive]}>Open Now</Text>
              </TouchableOpacity>
              {tab !== "providers" ? (
                <TouchableOpacity
                  onPress={() => setDeliveryOnly((v) => !v)}
                  style={[styles.chip, deliveryOnly && styles.chipActive]}
                >
                  <Text style={[styles.chipText, deliveryOnly && styles.chipTextActive]}>Delivery</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={() => setVerifiedOnly((v) => !v)}
                style={[styles.chip, verifiedOnly && styles.chipActive]}
              >
                <Text style={[styles.chipText, verifiedOnly && styles.chipTextActive]}>Verified</Text>
              </TouchableOpacity>
            </>
          ) : null}

          <TouchableOpacity
            onPress={() => setSelectedCat(null)}
            style={[styles.chip, !selectedCat && styles.chipActive]}
          >
            <Text style={[styles.chipText, !selectedCat && styles.chipTextActive]}>
              All categories
            </Text>
          </TouchableOpacity>
          {topCategories.map((c) => {
            const on = selectedCat === c.id;
            return (
              <TouchableOpacity
                key={c.id}
                onPress={() => setSelectedCat(on ? null : c.id)}
                style={[styles.chip, on && styles.chipActive]}
              >
                <Text style={[styles.chipText, on && styles.chipTextActive]}>
                  {c.icon} {c.name.split(" ")[0]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Underlined Tab Strip matching src/screens/Explore.tsx */}
        <View style={styles.tabStrip}>
          {(
            [
              { key: "all", label: "All" },
              { key: "businesses", label: "Shops" },
              { key: "providers", label: "Pros" },
              { key: "requests", label: "Requests" },
            ] as { key: Tab; label: string }[]
          ).map((tItem) => {
            const active = tab === tItem.key;
            return (
              <TouchableOpacity
                key={tItem.key}
                onPress={() => setTab(tItem.key)}
                style={[styles.tabCell, active && styles.tabCellActive]}
              >
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {tItem.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {activeLoading &&
      businesses.length === 0 &&
      providers.length === 0 &&
      requests.length === 0 ? (
        <LoadingView />
      ) : activeError ? (
        <ErrorView
          onRetry={() => {
            void bizQuery.refetch();
            void provQuery.refetch();
            void reqQuery.refetch();
          }}
        />
      ) : tab === "all" ? (
        <FlatList
          data={mixedAll}
          keyExtractor={(item) => item.key}
          refreshing={refreshing}
          onRefresh={onRefresh}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState
              title="No listings matching filters"
              subtitle="Try expanding your radius or clearing filters."
            />
          }
          renderItem={({ item }) =>
            item.kind === "business" ? (
              <BusinessCard
                business={item.data}
                onPress={() => navigation.navigate("BusinessDetail", { businessId: item.data.id })}
              />
            ) : (
              <ProviderCard
                provider={item.data}
                onPress={() => navigation.navigate("ProviderDetail", { providerId: item.data.id })}
              />
            )
          }
        />
      ) : tab === "businesses" ? (
        <FlatList
          data={businesses}
          keyExtractor={(item) => item.id}
          refreshing={refreshing}
          onRefresh={onRefresh}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState title="No shops nearby" subtitle="Try expanding your radius." />
          }
          renderItem={({ item }) => (
            <BusinessCard
              business={item}
              onPress={() => navigation.navigate("BusinessDetail", { businessId: item.id })}
            />
          )}
        />
      ) : tab === "providers" ? (
        <FlatList
          data={providers}
          keyExtractor={(item) => item.id}
          refreshing={refreshing}
          onRefresh={onRefresh}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<EmptyState title="No service pros found" />}
          renderItem={({ item }) => (
            <ProviderCard
              provider={item}
              onPress={() => navigation.navigate("ProviderDetail", { providerId: item.id })}
            />
          )}
        />
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(item) => item.id}
          refreshing={refreshing}
          onRefresh={onRefresh}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState
              title="No open requests nearby"
              actionLabel="Ask your street"
              onAction={() => navigation.navigate("AskCompose")}
            />
          }
          renderItem={({ item }) => (
            <RequestCard
              request={item}
              onPress={() => navigation.navigate("RequestDetail", { requestId: item.id })}
            />
          )}
        />
      )}

      <StartupLocationSheet visible={locSheetOpen} onClose={() => setLocSheetOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  header: {
    backgroundColor: colors.surface,
    paddingTop: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
    marginBottom: 8,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.ink100,
    alignItems: "center",
    justifyContent: "center",
  },
  redDot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.red500,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  titleBlock: { flex: 1 },
  title: { fontSize: 19, fontWeight: "800", color: colors.ink900 },
  nearRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  nearText: { fontSize: 12.5, fontWeight: "700", color: colors.brand700 },
  topActions: { flexDirection: "row", gap: 6 },
  searchFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: spacing.md,
    marginBottom: 8,
  },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand200,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBtnOn: {
    backgroundColor: colors.brand600,
    borderColor: colors.brand600,
  },
  filterDrawer: {
    paddingHorizontal: spacing.md,
    paddingBottom: 8,
    gap: 8,
  },
  chipStrip: {
    paddingHorizontal: spacing.md,
    paddingBottom: 8,
    gap: 8,
    alignItems: "center",
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: {
    backgroundColor: colors.brand500,
    borderColor: colors.brand500,
  },
  chipText: { fontSize: 12.5, fontWeight: "600", color: colors.ink700 },
  chipTextActive: { color: "#ffffff" },
  tabStrip: {
    flexDirection: "row",
    paddingHorizontal: spacing.md,
  },
  tabCell: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabCellActive: {
    borderBottomColor: colors.brand600,
  },
  tabLabel: { fontSize: 13.5, fontWeight: "600", color: colors.ink500 },
  tabLabelActive: { color: colors.brand700, fontWeight: "800" },
  listContent: {
    padding: spacing.md,
    gap: spacing.sm,
    paddingBottom: 32,
  },
});
