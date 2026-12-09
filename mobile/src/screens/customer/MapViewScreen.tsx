import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Crosshair, MagnifyingGlass, Plus, SlidersHorizontal } from "phosphor-react-native";
import { GradientBox } from "@/components/brand/StrytBrand";
import { config } from "@/core/config";
import { GUEST_RADIUS_KM } from "@/core/lib/guestMode";
import { bulkService, discoveryService, requestService } from "@/core/services";
import {
  AppScreen,
  Avatar,
  BadgePill,
  Button,
  Card,
  ChipRow,
} from "@/components/ui/AppPrimitives";
import { MapLibreView, type MapPinItem } from "@/components/ui/MapLibreView";
import { RadiusSelector, StartupLocationSheet } from "@/components/ui/ModalsAndSheets";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useQuery } from "@/hooks/useApi";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useApp } from "@/store";
import { colors, radii, shadows, spacing, typography } from "@/theme/tokens";

type LayerFilter = "all" | "business" | "provider" | "request" | "bulk";

type RichPin = MapPinItem & {
  meta?: string;
  ratingAvg?: number;
  distanceKm?: number;
  isOpenNow?: boolean;
};

function haversineKmApprox(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * 111;
  const dLng = (lng2 - lng1) * 111 * Math.cos((lat1 * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
}

export function MapViewScreen() {
  const navigation = useNavigation<any>();
  const { user, isGuest } = useApp();
  const requireAuth = useRequireAuth();

  const [layer, setLayer] = useState<LayerFilter>("all");
  const [radiusKm, setRadiusKm] = useState<number>(isGuest ? GUEST_RADIUS_KM : user.notificationRadiusKm || 5);
  const [selectedPin, setSelectedPin] = useState<RichPin | null>(null);
  const [locSheetOpen, setLocSheetOpen] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [openNowOnly, setOpenNowOnly] = useState(false);

  const geo = useGeolocation({ storedLat: user.lat, storedLng: user.lng });
  const baseLat = geo.lat || user.lat || config.defaultLocation.lat;
  const baseLng = geo.lng || user.lng || config.defaultLocation.lng;
  const [searchCenter, setSearchCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [pannedCenter, setPannedCenter] = useState<{ lat: number; lng: number } | null>(null);

  const centerLat = searchCenter?.lat ?? baseLat;
  const centerLng = searchCenter?.lng ?? baseLng;

  const { data: bizPage } = useQuery(
    () => discoveryService.businesses({ lat: centerLat, lng: centerLng, radius: radiusKm }),
    [centerLat, centerLng, radiusKm],
    `map:biz:${centerLat.toFixed(3)}:${centerLng.toFixed(3)}:${radiusKm}`,
  );
  const { data: provPage } = useQuery(
    () => discoveryService.providers({ lat: centerLat, lng: centerLng, radius: radiusKm }),
    [centerLat, centerLng, radiusKm],
    `map:prov:${centerLat.toFixed(3)}:${centerLng.toFixed(3)}:${radiusKm}`,
  );
  const { data: reqPage } = useQuery(
    () => requestService.feed({ lat: centerLat, lng: centerLng, radiusKm }),
    [centerLat, centerLng, radiusKm],
    `map:req:${centerLat.toFixed(3)}:${centerLng.toFixed(3)}:${radiusKm}`,
  );
  const { data: dealsList } = useQuery(
    () => bulkService.deals(),
    [],
    "map:bulk:deals",
  );

  const pins = useMemo<RichPin[]>(() => {
    const out: RichPin[] = [
      { id: "me", lat: centerLat, lng: centerLng, label: "You", kind: "user" },
    ];
    if (layer === "all" || layer === "business") {
      for (const b of bizPage?.data ?? []) {
        if (openNowOnly && !b.isOpenNow) continue;
        out.push({
          id: b.id,
          lat: b.lat,
          lng: b.lng,
          label: b.name,
          kind: "business",
          avatarUri: b.coverImage,
          meta: b.categoryName,
          ratingAvg: b.ratingAvg,
          distanceKm: b.distanceKm,
          isOpenNow: b.isOpenNow,
          selected: selectedPin?.id === b.id && selectedPin.kind === "business",
        });
      }
    }
    if (layer === "all" || layer === "provider") {
      for (const p of provPage?.data ?? []) {
        out.push({
          id: p.id,
          lat: p.lat,
          lng: p.lng,
          label: p.displayName,
          kind: "provider",
          avatarUri: p.avatar,
          meta: p.categoryName,
          ratingAvg: p.ratingAvg,
          distanceKm: p.distanceKm,
          selected: selectedPin?.id === p.id && selectedPin.kind === "provider",
        });
      }
    }
    if (layer === "all" || layer === "request") {
      for (const r of reqPage?.data ?? []) {
        if (r.lat && r.lng) {
          out.push({
            id: r.id,
            lat: r.lat,
            lng: r.lng,
            label: r.title,
            kind: "request",
            meta: r.budgetMax ? `₹${r.budgetMin ?? 0}–₹${r.budgetMax}` : r.categoryName || "Street Ask",
            distanceKm: r.distanceKm,
            selected: selectedPin?.id === r.id && selectedPin.kind === "request",
          });
        }
      }
    }
    if (layer === "bulk") {
      for (const d of dealsList ?? []) {
        const b = (bizPage?.data ?? []).find((shop) => shop.id === d.businessId);
        if (b) {
          out.push({
            id: d.id,
            lat: b.lat,
            lng: b.lng,
            label: d.title,
            kind: "business",
            avatarUri: d.image || b.coverImage,
            meta: `Bulk · ${d.tiers?.[0]?.unitPrice ? `₹${d.tiers[0].unitPrice}` : b.name}`,
            distanceKm: b.distanceKm,
            selected: selectedPin?.id === d.id,
          });
        }
      }
    }
    return out;
  }, [centerLat, centerLng, layer, openNowOnly, bizPage, provPage, reqPage, dealsList, selectedPin]);

  const openSelected = () => {
    if (!selectedPin) return;
    if (layer === "bulk") {
      navigation.navigate("BulkDealDetail", { dealId: selectedPin.id });
    } else if (selectedPin.kind === "business") {
      navigation.navigate("BusinessDetail", { businessId: selectedPin.id });
    } else if (selectedPin.kind === "provider") {
      navigation.navigate("ProviderDetail", { providerId: selectedPin.id });
    } else if (selectedPin.kind === "request") {
      navigation.navigate("RequestDetail", { requestId: selectedPin.id });
    }
  };

  const showSearchThisArea =
    pannedCenter !== null && haversineKmApprox(centerLat, centerLng, pannedCenter.lat, pannedCenter.lng) > 0.45;

  return (
    <AppScreen scroll={false}>
      <View style={styles.root}>
        <MapLibreView
          centerLat={centerLat}
          centerLng={centerLng}
          radiusKm={radiusKm}
          pins={pins}
          onSelectPin={(p) => {
            if (p.kind !== "user") {
              setSelectedPin(pins.find((item) => item.id === p.id && item.kind === p.kind) ?? p);
            }
          }}
          onRegionDidChange={(ev) => {
            if (ev.userInteraction) {
              setPannedCenter({ lat: ev.lat, lng: ev.lng });
            }
          }}
        />

        {/* Top Floating Controls */}
        <View style={styles.topOverlay}>
          <View style={[styles.searchRow, shadows.md]}>
            <TouchableOpacity
              onPress={() => navigation.navigate("Search")}
              style={styles.searchBtn}
            >
              <MagnifyingGlass size={18} color={colors.ink600} weight="bold" />
              <Text style={styles.searchText}>Search on map…</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setFilterDrawerOpen((v) => !v)}
              style={[styles.filterBtn, filterDrawerOpen && styles.filterBtnActive]}
              accessibilityLabel="Filters"
            >
              <SlidersHorizontal size={16} color={filterDrawerOpen ? colors.white : colors.brand700} weight="bold" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setLocSheetOpen(true)}
              style={styles.areaChip}
            >
              <Text style={styles.areaChipText} numberOfLines={1}>
                {user.area || "Area"}
              </Text>
            </TouchableOpacity>
          </View>

          <ChipRow<LayerFilter>
            selected={layer}
            onSelect={setLayer}
            items={[
              { key: "all", label: "All" },
              { key: "business", label: "Shops" },
              { key: "provider", label: "Pros" },
              { key: "request", label: "Asks" },
              { key: "bulk", label: "Bulk" },
            ]}
          />

          {filterDrawerOpen ? (
            <Card style={styles.filterDrawer}>
              <RadiusSelector
                value={radiusKm}
                maxKm={isGuest ? GUEST_RADIUS_KM : undefined}
                onChange={(km) => setRadiusKm(km)}
              />
              <View style={styles.openToggleRow}>
                <Text style={styles.openToggleText}>Open shops only</Text>
                <Switch
                  value={openNowOnly}
                  onValueChange={setOpenNowOnly}
                  trackColor={{ false: colors.ink200, true: colors.brand400 }}
                  thumbColor={colors.white}
                />
              </View>
            </Card>
          ) : null}

          {showSearchThisArea && pannedCenter ? (
            <TouchableOpacity
              onPress={() => {
                setSearchCenter(pannedCenter);
                setPannedCenter(null);
              }}
              style={[styles.searchAreaPill, shadows.md]}
            >
              <MagnifyingGlass size={14} color={colors.white} weight="bold" />
              <Text style={styles.searchAreaText}>Search this area</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Bottom Floating Controls & Carousel Sheet */}
        <View style={styles.bottomOverlay}>
          <View style={styles.fabRow}>
            <TouchableOpacity
              onPress={() => {
                setSearchCenter(null);
                setPannedCenter(null);
                void geo.request(true);
              }}
              style={[styles.fab, shadows.md]}
            >
              <Crosshair size={20} color={colors.brand600} weight="bold" />
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={requireAuth(() => navigation.navigate("AskCompose"), "Sign in to ask your street")}
              style={[styles.askFabWrap, shadows.brand]}
            >
              <GradientBox
                colors={[colors.brand500, colors.brand700]}
                direction="horizontal"
                style={styles.askFab}
              >
                <Plus size={18} color={colors.white} weight="bold" />
                <Text style={styles.askFabText}>Ask Street</Text>
              </GradientBox>
            </TouchableOpacity>
          </View>

          {selectedPin ? (
            <Card style={styles.previewCard}>
              <View style={styles.previewTop}>
                <BadgePill label={selectedPin.meta || selectedPin.kind.toUpperCase()} tone="brand" />
                {selectedPin.isOpenNow ? <BadgePill label="Open" tone="green" /> : null}
                <TouchableOpacity onPress={() => setSelectedPin(null)} style={{ marginLeft: "auto" }}>
                  <Text style={styles.dismissText}>Dismiss</Text>
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                {selectedPin.avatarUri ? (
                  <Avatar uri={selectedPin.avatarUri} name={selectedPin.label} size={42} />
                ) : null}
                <View style={{ flex: 1 }}>
                  <Text style={typography.h3} numberOfLines={1}>
                    {selectedPin.label}
                  </Text>
                  <Text style={typography.small}>
                    {selectedPin.distanceKm ? `${selectedPin.distanceKm.toFixed(1)} km away` : "Nearby"}
                    {selectedPin.ratingAvg ? ` · ★ ${selectedPin.ratingAvg.toFixed(1)}` : ""}
                  </Text>
                </View>
              </View>
              <Button label="Open details" size="sm" onPress={openSelected} />
            </Card>
          ) : pins.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.carouselRow}
            >
              {pins
                .filter((p) => p.kind !== "user")
                .slice(0, 12)
                .map((p) => (
                  <TouchableOpacity
                    key={`${p.kind}:${p.id}`}
                    activeOpacity={0.88}
                    onPress={() => {
                      if (layer === "bulk") {
                        navigation.navigate("BulkDealDetail", { dealId: p.id });
                      } else if (p.kind === "business") {
                        navigation.navigate("BusinessDetail", { businessId: p.id });
                      } else if (p.kind === "provider") {
                        navigation.navigate("ProviderDetail", { providerId: p.id });
                      } else if (p.kind === "request") {
                        navigation.navigate("RequestDetail", { requestId: p.id });
                      }
                    }}
                    style={[styles.carouselCard, shadows.md]}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Avatar uri={p.avatarUri} name={p.label} size={28} />
                      <BadgePill
                        label={layer === "bulk" ? "BULK" : p.kind === "business" ? "SHOP" : p.kind === "provider" ? "PRO" : "ASK"}
                        tone={p.kind === "request" ? "pink" : "brand"}
                      />
                    </View>
                    <Text style={styles.carouselTitle} numberOfLines={1}>
                      {p.label}
                    </Text>
                    <Text style={styles.carouselHint} numberOfLines={1}>
                      {p.distanceKm ? `${p.distanceKm.toFixed(1)} km` : p.meta || "Tap to open"}
                    </Text>
                  </TouchableOpacity>
                ))}
            </ScrollView>
          ) : null}
        </View>

        <StartupLocationSheet visible={locSheetOpen} onClose={() => setLocSheetOpen(false)} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topOverlay: {
    position: "absolute",
    top: spacing.sm,
    left: spacing.md,
    right: spacing.md,
    gap: spacing.xs,
  },
  searchRow: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  searchBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: 6,
  },
  searchText: { fontSize: 13, color: colors.ink500 },
  areaChip: {
    backgroundColor: colors.brand50,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.sm,
    maxWidth: 120,
  },
  areaChipText: { fontSize: 12, fontWeight: "700", color: colors.brand700 },
  bottomOverlay: {
    position: "absolute",
    bottom: spacing.md,
    left: spacing.md,
    right: spacing.md,
    gap: spacing.sm,
  },
  fabRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  fab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  askFabWrap: {
    borderRadius: radii.pill,
    overflow: "hidden",
  },
  askFab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: radii.pill,
  },
  askFabText: { color: colors.white, fontWeight: "700", fontSize: 13 },
  carouselRow: { gap: 10, paddingVertical: 2 },
  carouselCard: {
    width: 176,
    backgroundColor: "rgba(255,255,255,0.97)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    gap: 6,
  },
  carouselTitle: { fontSize: 14, fontWeight: "700", color: colors.ink900 },
  carouselHint: { fontSize: 11.5, fontWeight: "600", color: colors.brand600 },
  previewCard: { gap: spacing.xs },
  previewTop: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  dismissText: { fontSize: 12, fontWeight: "700", color: colors.ink500 },
  filterBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    backgroundColor: colors.brand50,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBtnActive: {
    backgroundColor: colors.brand600,
  },
  filterDrawer: {
    padding: spacing.sm,
    gap: spacing.xs,
  },
  openToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
  openToggleText: { fontSize: 13, fontWeight: "700", color: colors.ink800 },
  searchAreaPill: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.ink900,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  searchAreaText: { color: colors.white, fontSize: 12.5, fontWeight: "700" },
});
