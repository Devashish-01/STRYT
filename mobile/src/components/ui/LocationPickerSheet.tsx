import React, { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Crosshair, MagnifyingGlass, MapPin } from "phosphor-react-native";
import { Button, InputField } from "@/components/ui/AppPrimitives";
import { MapLibreView } from "@/components/ui/MapLibreView";
import { BottomSheetModal } from "@/components/ui/ModalsAndSheets";
import { config } from "@/core/config";
import { forwardGeocode, reverseGeocode, type GeoPlace } from "@/core/lib/geocode";
import { nativeGeolocation } from "@/core/native/nativeGeolocation";
import { colors, radii, spacing, typography } from "@/theme/tokens";

export interface PickedLocation {
  lat: number;
  lng: number;
  area: string;
  address: string;
}

export function LocationPickerSheet({
  visible,
  initialLat,
  initialLng,
  initialArea,
  initialAddress,
  title = "Pin exact location",
  subtitle = "Search a landmark or tap anywhere on the map",
  onConfirm,
  onClose,
}: {
  visible: boolean;
  initialLat?: number | null;
  initialLng?: number | null;
  initialArea?: string;
  initialAddress?: string;
  title?: string;
  subtitle?: string;
  onConfirm: (loc: PickedLocation) => void;
  onClose: () => void;
}) {
  const [lat, setLat] = useState(initialLat || config.defaultLocation.lat);
  const [lng, setLng] = useState(initialLng || config.defaultLocation.lng);
  const [area, setArea] = useState(initialArea || "");
  const [address, setAddress] = useState(initialAddress || "");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<GeoPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (visible) {
      if (initialLat && initialLng) {
        setLat(initialLat);
        setLng(initialLng);
      }
      setArea(initialArea || "");
      setAddress(initialAddress || "");
      setHits([]);
    }
  }, [visible, initialLat, initialLng, initialArea, initialAddress]);

  const handleTapMap = async (coords: { lat: number; lng: number }) => {
    setLat(coords.lat);
    setLng(coords.lng);
    try {
      const place = await reverseGeocode(coords.lat, coords.lng);
      if (place) {
        setArea(place);
        setAddress((prev) => prev || place);
      }
    } catch {
      // keep coords even if offline
    }
  };

  const handleSearch = async () => {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await forwardGeocode(q);
      setHits(res);
    } finally {
      setSearching(false);
    }
  };

  const handleGps = async () => {
    setLocating(true);
    try {
      const c = await nativeGeolocation.getCurrentCoords({ enableHighAccuracy: true, timeout: 9000 });
      await handleTapMap({ lat: c.lat, lng: c.lng });
    } catch {
      // handled gracefully via manual map tap
    } finally {
      setLocating(false);
    }
  };

  return (
    <BottomSheetModal visible={visible} title={title} subtitle={subtitle} onClose={onClose}>
      <View style={styles.wrap}>
        <View style={styles.searchRow}>
          <InputField
            value={query}
            onChangeText={setQuery}
            placeholder="Search street, landmark, or pincode…"
            style={{ flex: 1 }}
          />
          <TouchableOpacity onPress={handleSearch} style={styles.iconActionBtn}>
            {searching ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <MagnifyingGlass size={18} color={colors.white} weight="bold" />
            )}
          </TouchableOpacity>
          <TouchableOpacity onPress={handleGps} style={styles.gpsActionBtn}>
            {locating ? (
              <ActivityIndicator size="small" color={colors.brand700} />
            ) : (
              <Crosshair size={18} color={colors.brand700} weight="bold" />
            )}
          </TouchableOpacity>
        </View>

        {hits.length > 0 ? (
          <ScrollView style={styles.hitsBox} nestedScrollEnabled>
            {hits.map((hit, i) => (
              <TouchableOpacity
                key={`${hit.lat}-${hit.lng}-${i}`}
                style={styles.hitRow}
                onPress={() => {
                  setLat(hit.lat);
                  setLng(hit.lng);
                  setArea(hit.area);
                  setAddress(hit.full);
                  setHits([]);
                }}
              >
                <MapPin size={15} color={colors.brand600} weight="fill" />
                <Text style={styles.hitText} numberOfLines={2}>
                  {hit.full}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.mapBox}>
          <MapLibreView
            centerLat={lat}
            centerLng={lng}
            zoom={15}
            pins={[{ id: "picked", lat, lng, label: area || "Pin", kind: "user", selected: true }]}
            onPressMap={handleTapMap}
          />
        </View>

        <InputField label="Area / Locality" value={area} onChangeText={setArea} placeholder="e.g. Koregaon Park" />
        <InputField
          label="Full Address / Landmark"
          value={address}
          onChangeText={setAddress}
          placeholder="Shop / flat no., building, street"
          multiline
          numberOfLines={2}
        />

        <Button
          label="Use this location"
          onPress={() => {
            onConfirm({
              lat,
              lng,
              area: area.trim() || "Pinned neighborhood",
              address: address.trim() || area.trim() || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
            });
            onClose();
          }}
        />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  searchRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.xs },
  iconActionBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.brand500,
    alignItems: "center",
    justifyContent: "center",
  },
  gpsActionBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand200,
    alignItems: "center",
    justifyContent: "center",
  },
  hitsBox: {
    maxHeight: 140,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  hitRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  hitText: { ...typography.small, color: colors.ink800, flex: 1 },
  mapBox: { height: 210, borderRadius: radii.md, overflow: "hidden" },
});
