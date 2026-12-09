import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { MagnifyingGlass } from "phosphor-react-native";
import { EVENTS, track } from "@/core/lib/analytics";
import { filterMarketplaceCategories } from "@/core/lib/marketplaceScope";
import { catalogService, discoveryService, requestService } from "@/core/services";
import {
  AppHeader,
  AppScreen,
  EmptyState,
  InputField,
  LoadingView,
} from "@/components/ui/AppPrimitives";
import { BusinessCard, ProviderCard, RequestCard } from "@/components/ui/ListingCards";
import { useDebounce } from "@/hooks/useDraft";
import { useQuery } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

export function SearchScreen() {
  const navigation = useNavigation<any>();
  const { user, isGuest } = useApp();
  const [queryText, setQueryText] = useState("");
  const debounced = useDebounce(queryText.trim(), 280);

  const { data: results, loading } = useQuery(
    async () => {
      if (!debounced) return null;
      const [res, reqFeed] = await Promise.all([
        discoveryService.search(debounced, {
          lat: user.lat || undefined,
          lng: user.lng || undefined,
        }),
        requestService
          .feed({ lat: user.lat || undefined, lng: user.lng || undefined, radiusKm: user.notificationRadiusKm || 5 })
          .catch(() => ({ data: [] })),
      ]);
      const qLower = debounced.toLowerCase();
      const matchedReqs = reqFeed.data.filter(
        (r) => r.title.toLowerCase().includes(qLower) || r.description.toLowerCase().includes(qLower),
      );
      const flat = {
        businesses: res.businesses.data,
        providers: res.providers.data,
        requests: matchedReqs,
      };
      track(EVENTS.SEARCH_PERFORMED, {
        surface: "search",
        has_query: true,
        result_count: flat.businesses.length + flat.providers.length + flat.requests.length,
        is_guest: isGuest,
      });
      return flat;
    },
    [debounced, user.lat, user.lng, user.notificationRadiusKm, isGuest],
  );

  const { data: saved } = useQuery(
    () => (user.id ? discoveryService.savedSearches() : Promise.resolve([])),
    [user.id],
    user.id ? `search:saved:${user.id}` : undefined,
  );

  return (
    <AppScreen>
      <AppHeader title="Search STRYT" />
      <View style={styles.body}>
        <View style={styles.searchPillWrap}>
          <MagnifyingGlass size={18} color={colors.brand700} weight="bold" />
          <View style={styles.flex}>
            <InputField
              value={queryText}
              onChangeText={setQueryText}
              placeholder="Search shops, plumbers, tiffin, items…"
            />
          </View>
        </View>

        {!debounced && (saved?.length ?? 0) > 0 ? (
          <View style={styles.section}>
            <Text style={typography.h3}>Recent searches</Text>
            <View style={styles.chips}>
              {(saved ?? []).map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={styles.savedChip}
                  onPress={() => setQueryText(s.query)}
                >
                  <Text style={styles.savedChipText}>{s.query}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}

        {loading ? <LoadingView label="Searching…" /> : null}

        {debounced && results ? (
          <View style={styles.section}>
            {results.businesses.map((b) => (
              <BusinessCard
                key={b.id}
                business={b}
                onPress={() => navigation.navigate("BusinessDetail", { businessId: b.id })}
              />
            ))}
            {results.providers.map((p) => (
              <ProviderCard
                key={p.id}
                provider={p}
                onPress={() => navigation.navigate("ProviderDetail", { providerId: p.id })}
              />
            ))}
            {results.requests.map((r) => (
              <RequestCard
                key={r.id}
                request={r}
                onPress={() => navigation.navigate("RequestDetail", { requestId: r.id })}
              />
            ))}
            {results.businesses.length === 0 &&
            results.providers.length === 0 &&
            results.requests.length === 0 ? (
              <EmptyState title={`No results for "${debounced}"`} />
            ) : null}
          </View>
        ) : null}
      </View>
    </AppScreen>
  );
}

export function AllCategoriesScreen() {
  const navigation = useNavigation<any>();
  const { data, loading } = useQuery(() => catalogService.getCategories(), [], "all:categories");
  const filtered = filterMarketplaceCategories(data ?? []);
  const roots = filtered.filter((c) => !c.parentId);

  return (
    <AppScreen>
      <AppHeader title="All Categories" />
      {loading ? (
        <LoadingView />
      ) : (
        <ScrollView contentContainerStyle={styles.gridWrap}>
          {roots.map((cat) => {
            const tint = cat.color || colors.brand500;
            return (
              <TouchableOpacity
                key={cat.id}
                activeOpacity={0.84}
                onPress={() =>
                  navigation.navigate("CategoryListing", { categoryId: cat.id, title: cat.name })
                }
                style={styles.gridItem}
              >
                <View
                  style={[
                    styles.catCircle,
                    { backgroundColor: `${tint}1a`, borderColor: `${tint}45` },
                  ]}
                >
                  <Text style={styles.catEmoji}>{cat.icon || "🏷️"}</Text>
                </View>
                <Text style={styles.catName} numberOfLines={2}>
                  {cat.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </AppScreen>
  );
}

export function CategoryListingScreen({ route }: { route?: any }) {
  const navigation = useNavigation<any>();
  const { user } = useApp();
  const categoryId: string = route?.params?.categoryId ?? "";
  const title: string = route?.params?.title ?? "Category";

  const { data: bizPage, loading } = useQuery(
    () =>
      discoveryService.businesses({
        category: categoryId,
        lat: user.lat || undefined,
        lng: user.lng || undefined,
        radius: user.notificationRadiusKm || undefined,
      }),
    [categoryId, user.lat, user.lng, user.notificationRadiusKm],
  );
  const { data: provPage } = useQuery(
    () =>
      discoveryService.providers({
        category: categoryId,
        lat: user.lat || undefined,
        lng: user.lng || undefined,
        radius: user.notificationRadiusKm || undefined,
      }),
    [categoryId, user.lat, user.lng, user.notificationRadiusKm],
  );

  const businesses = bizPage?.data ?? [];
  const providers = provPage?.data ?? [];

  return (
    <AppScreen>
      <AppHeader title={title} subtitle={user.area || "Nearby"} />
      {loading ? (
        <LoadingView />
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          {businesses.map((b) => (
            <BusinessCard
              key={b.id}
              business={b}
              onPress={() => navigation.navigate("BusinessDetail", { businessId: b.id })}
            />
          ))}
          {providers.map((p) => (
            <ProviderCard
              key={p.id}
              provider={p}
              onPress={() => navigation.navigate("ProviderDetail", { providerId: p.id })}
            />
          ))}
          {businesses.length === 0 && providers.length === 0 ? (
            <EmptyState title={`No listings in ${title} yet`} />
          ) : null}
        </ScrollView>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: spacing.md, gap: spacing.sm },
  searchPillWrap: { flexDirection: "row", alignItems: "center", gap: 8 },
  section: { gap: spacing.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  savedChip: {
    backgroundColor: colors.brand50,
    borderColor: colors.brand200,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  savedChipText: { fontSize: 13, fontWeight: "600", color: colors.brand700 },
  gridWrap: {
    padding: spacing.md,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
  },
  gridItem: {
    width: "29%",
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 8,
  },
  catCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  catEmoji: { fontSize: 26 },
  catName: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink800,
    textAlign: "center",
  },
});
