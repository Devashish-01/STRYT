import React, { useMemo } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Camera, GeoJSONSource, Layer, Map, Marker } from "@maplibre/maplibre-react-native";
import { Avatar } from "@/components/ui/AppPrimitives";
import { config } from "@/core/config";
import { colors, radii } from "@/theme/tokens";

export const FREE_MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

export interface MapPinItem {
  id: string;
  lat: number;
  lng: number;
  label: string;
  kind: "business" | "provider" | "request" | "rider" | "dropoff" | "user";
  avatarUri?: string | null;
  selected?: boolean;
}

function createCircleGeoJSON(lat: number, lng: number, radiusKm: number): GeoJSON.FeatureCollection {
  const points = 48;
  const coords: [number, number][] = [];
  const kmPerLat = 110.574;
  const kmPerLng = 111.32 * Math.cos((lat * Math.PI) / 180);
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const dLat = (radiusKm * Math.sin(angle)) / kmPerLat;
    const dLng = (radiusKm * Math.cos(angle)) / (kmPerLng || 1);
    coords.push([lng + dLng, lat + dLat]);
  }
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Polygon",
          coordinates: [coords],
        },
      },
    ],
  };
}

function pinColor(kind: MapPinItem["kind"], selected?: boolean): string {
  if (selected) return colors.pink500;
  switch (kind) {
    case "business":
      return colors.brand600;
    case "provider":
      return colors.accent600;
    case "request":
      return colors.pink600;
    case "rider":
      return colors.delivery600;
    case "dropoff":
      return colors.green600;
    case "user":
      return colors.blue600;
  }
}

export function MapLibreView({
  centerLat,
  centerLng,
  zoom = 13.5,
  radiusKm,
  pins = [],
  onSelectPin,
  onPressMap,
  onRegionDidChange,
  style,
}: {
  centerLat: number;
  centerLng: number;
  zoom?: number;
  radiusKm?: number;
  pins?: MapPinItem[];
  onSelectPin?: (pin: MapPinItem) => void;
  onPressMap?: (coords: { lat: number; lng: number }) => void;
  onRegionDidChange?: (ev: { lat: number; lng: number; zoom: number; userInteraction: boolean }) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const safeLat = Number.isFinite(centerLat) && centerLat !== 0 ? centerLat : config.defaultLocation.lat;
  const safeLng = Number.isFinite(centerLng) && centerLng !== 0 ? centerLng : config.defaultLocation.lng;

  const circleData = useMemo(
    () => (radiusKm && radiusKm > 0 && radiusKm < 200 ? createCircleGeoJSON(safeLat, safeLng, radiusKm) : null),
    [safeLat, safeLng, radiusKm],
  );

  return (
    <View style={[styles.container, style]}>
      <Map
        style={styles.map}
        mapStyle={FREE_MAP_STYLE}
        onPress={(e) => {
          const coords = e?.nativeEvent?.lngLat;
          if (coords && Array.isArray(coords) && coords.length >= 2 && onPressMap) {
            onPressMap({ lng: coords[0], lat: coords[1] });
          }
        }}
        onRegionDidChange={(e) => {
          if (!onRegionDidChange) return;
          const c = e?.nativeEvent?.center;
          if (c && Array.isArray(c) && c.length >= 2) {
            onRegionDidChange({
              lng: c[0],
              lat: c[1],
              zoom: e.nativeEvent.zoom ?? zoom,
              userInteraction: Boolean(e.nativeEvent.userInteraction),
            });
          }
        }}
      >
        <Camera center={[safeLng, safeLat]} zoom={zoom} duration={400} easing="ease" />

        {circleData ? (
          <GeoJSONSource id="radius-circle" data={circleData}>
            <Layer
              id="radius-circle-fill"
              type="fill"
              paint={{ "fill-color": colors.brand500, "fill-opacity": 0.08 }}
            />
            <Layer
              id="radius-circle-line"
              type="line"
              paint={{ "line-color": colors.brand500, "line-width": 1.5, "line-opacity": 0.45 }}
            />
          </GeoJSONSource>
        ) : null}

        {pins
          .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat !== 0 || p.lng !== 0))
          .map((pin) => {
            const bg = pinColor(pin.kind, pin.selected);
            return (
              <Marker
                key={`${pin.kind}:${pin.id}`}
                id={`${pin.kind}:${pin.id}`}
                lngLat={[pin.lng, pin.lat]}
                onPress={() => onSelectPin?.(pin)}
              >
                <View
                  style={[
                    styles.pinBubble,
                    { backgroundColor: bg },
                    pin.avatarUri ? styles.pinAvatarRow : null,
                    pin.selected && styles.pinSelected,
                  ]}
                >
                  {pin.avatarUri ? <Avatar uri={pin.avatarUri} name={pin.label} size={20} /> : null}
                  <Text style={styles.pinText} numberOfLines={1}>
                    {pin.label}
                  </Text>
                </View>
              </Marker>
            );
          })}
      </Map>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: "hidden",
    borderRadius: radii.md,
    backgroundColor: colors.ink100,
  },
  map: {
    flex: 1,
  },
  pinBubble: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.white,
    maxWidth: 152,
  },
  pinAvatarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingLeft: 4,
  },
  pinSelected: {
    transform: [{ scale: 1.12 }],
  },
  pinText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: "700",
  },
});
