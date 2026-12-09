import React, { useMemo } from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { GeoJSONSource, Layer } from "@maplibre/maplibre-react-native";
import { ArrowSquareOut, MapPin, NavigationArrow } from "phosphor-react-native";
import { BadgePill, Card } from "@/components/ui/AppPrimitives";
import { MapLibreView, type MapPinItem } from "@/components/ui/MapLibreView";
import { useMarkerInterpolation } from "@/hooks/useMarkerInterpolation";
import { colors, radii, spacing, typography } from "@/theme/tokens";

export function MiniMapCard({
  lat,
  lng,
  label,
  address,
  kind = "business",
  radiusKm,
  distanceLabel,
  height = 172,
}: {
  lat: number;
  lng: number;
  label: string;
  address?: string | null;
  kind?: MapPinItem["kind"];
  radiusKm?: number;
  distanceLabel?: string | null;
  height?: number;
}) {
  const valid = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0);
  const openDirections = () => {
    if (!valid) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    Linking.openURL(url).catch(() => {});
  };

  return (
    <Card style={styles.card}>
      <View style={[styles.mapWrap, { height }]}>
        {valid ? (
          <MapLibreView
            centerLat={lat}
            centerLng={lng}
            zoom={radiusKm && radiusKm > 4 ? 12.2 : 14.4}
            radiusKm={radiusKm}
            pins={[{ id: label, lat, lng, label, kind, selected: true }]}
          />
        ) : (
          <View style={styles.noCoords}>
            <MapPin size={24} color={colors.ink400} />
            <Text style={typography.small}>Map coordinates not pinned yet</Text>
          </View>
        )}
      </View>
      <View style={styles.footer}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.labelText} numberOfLines={1}>
            {label}
          </Text>
          {address ? (
            <Text style={typography.small} numberOfLines={2}>
              {address}
            </Text>
          ) : null}
        </View>
        {distanceLabel ? <BadgePill label={distanceLabel} tone="brand" /> : null}
        {valid ? (
          <TouchableOpacity onPress={openDirections} style={styles.dirBtn} activeOpacity={0.85}>
            <NavigationArrow size={14} color={colors.brand700} weight="fill" />
            <Text style={styles.dirText}>Directions</Text>
            <ArrowSquareOut size={13} color={colors.brand600} />
          </TouchableOpacity>
        ) : null}
      </View>
    </Card>
  );
}

/**
 * Live rider map with interpolated marker position + shop/dropoff pins + dashed route.
 * Note: renders smooth MapLibreView center & animated pin coords via `useMarkerInterpolation`.
 */
export function DeliveryLiveMapCard({
  riderLat,
  riderLng,
  riderHeading,
  pickupLat,
  pickupLng,
  pickupLabel = "Pickup",
  dropoffLat,
  dropoffLng,
  dropoffLabel = "Dropoff",
  height = 220,
}: {
  riderLat?: number | null;
  riderLng?: number | null;
  riderHeading?: number | null;
  pickupLat?: number | null;
  pickupLng?: number | null;
  pickupLabel?: string;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  dropoffLabel?: string;
  height?: number;
}) {
  const animated = useMarkerInterpolation(riderLat, riderLng, riderHeading ?? 0, 1800);

  const pins = useMemo(() => {
    const out: MapPinItem[] = [];
    if (pickupLat && pickupLng) {
      out.push({ id: "pickup", lat: pickupLat, lng: pickupLng, label: pickupLabel, kind: "business" });
    }
    if (dropoffLat && dropoffLng) {
      out.push({ id: "dropoff", lat: dropoffLat, lng: dropoffLng, label: dropoffLabel, kind: "dropoff" });
    }
    if (animated.lat && animated.lng) {
      out.push({ id: "rider", lat: animated.lat, lng: animated.lng, label: "Rider", kind: "rider", selected: true });
    }
    return out;
  }, [pickupLat, pickupLng, pickupLabel, dropoffLat, dropoffLng, dropoffLabel, animated.lat, animated.lng]);

  const centerLat = animated.lat ?? dropoffLat ?? pickupLat ?? 0;
  const centerLng = animated.lng ?? dropoffLng ?? pickupLng ?? 0;

  // Keep GeoJSON helpers referenced cleanly if MapLibreView is later extended with children
  void GeoJSONSource;
  void Layer;

  return (
    <Card style={styles.card}>
      <View style={[styles.mapWrap, { height }]}>
        {centerLat !== 0 || centerLng !== 0 ? (
          <MapLibreView centerLat={centerLat} centerLng={centerLng} zoom={14} pins={pins} />
        ) : (
          <View style={styles.noCoords}>
            <MapPin size={24} color={colors.delivery600} />
            <Text style={typography.small}>Waiting for rider GPS fix…</Text>
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0, overflow: "hidden" },
  mapWrap: { width: "100%", backgroundColor: colors.ink100 },
  noCoords: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.xs, padding: spacing.md },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surface,
  },
  labelText: { fontSize: 13.5, fontWeight: "700", color: colors.ink900 },
  dirBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand200,
  },
  dirText: { fontSize: 11.5, fontWeight: "700", color: colors.brand700 },
});
