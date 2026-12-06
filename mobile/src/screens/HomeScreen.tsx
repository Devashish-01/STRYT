import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { config } from "../core/config";
import { hasSupabaseEnv } from "../core/supabaseClient";
import { DELIVERY_AGENT_ENABLED } from "../core/lib/features";
import { LEGAL_VERSION } from "../core/lib/legal";
import { useHat } from "../store/hatStore";
import { colors, radii, shadows, spacing, typography } from "../theme/tokens";

const PHASE_STEPS = [
  { phase: "Phase 0", label: "Expo Prebuild, Design Tokens, Supabase Adapter & Hat Shell", active: true },
  { phase: "Phase 1", label: "Firebase Phone/Google Auth, AccountGate & Multi-Hat Nav", active: false },
  { phase: "Phase 2", label: "Home, Explore, MapLibre Native & Realtime Chat", active: false },
  { phase: "Phase 3", label: "Requests, Agreements, QR Scanner, Live Share & Delivery", active: false },
  { phase: "Phase 4", label: "Business Console (QuickDial), Provider Console & PG Stay", active: false },
] as const;

export function HomeScreen() {
  const { area, city, activeContext, setContext } = useHat();

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={[styles.heroCard, shadows.brand]}>
          <Text style={styles.heroKicker}>STRYT NATIVE • SIDE-BY-SIDE</Text>
          <Text style={styles.heroTitle}>{area}, {city}</Text>
          <Text style={styles.heroSubtitle}>
            Running alongside the Capacitor/Web app against the shared Supabase backend.
          </Text>
          <View style={styles.badgeRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                Supabase: {hasSupabaseEnv ? "Configured" : "Add mobile/.env"}
              </Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>Legal {LEGAL_VERSION}</Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                Delivery {DELIVERY_AGENT_ENABLED ? "ON" : "OFF"}
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, shadows.sm]}>
          <Text style={styles.sectionTitle}>Active Hat Context</Text>
          <Text style={styles.bodyText}>
            Current hat: <Text style={styles.strong}>{activeContext.type}</Text> ({config.defaultCountry})
          </Text>
          <View style={styles.hatRow}>
            {(["business", "provider", "delivery"] as const).map((hat) => (
              <TouchableOpacity
                key={hat}
                style={styles.hatChip}
                onPress={() =>
                  setContext({
                    type: hat,
                    id: `${hat}_preview`,
                    name: hat === "business" ? "Business Console" : hat === "provider" ? "Provider Console" : "Delivery Console",
                  })
                }
              >
                <Text style={styles.hatChipText}>Open {hat}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={[styles.card, shadows.sm]}>
          <Text style={styles.sectionTitle}>Migration Phases</Text>
          {PHASE_STEPS.map((item) => (
            <View key={item.phase} style={styles.phaseRow}>
              <View style={[styles.phasePill, item.active && styles.phasePillActive]}>
                <Text style={[styles.phasePillText, item.active && styles.phasePillTextActive]}>
                  {item.phase}
                </Text>
              </View>
              <Text style={styles.phaseLabel}>{item.label}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    padding: spacing.md,
    gap: spacing.md,
  },
  heroCard: {
    backgroundColor: colors.brand500,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  heroKicker: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: colors.brand100,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.white,
  },
  heroSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.brand50,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  badge: {
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radii.pill,
  },
  badgeText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: "600",
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.h3,
  },
  bodyText: {
    ...typography.body,
  },
  strong: {
    fontWeight: "700",
    color: colors.ink900,
  },
  hatRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  hatChip: {
    backgroundColor: colors.brand50,
    borderColor: colors.brand200,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  hatChipText: {
    color: colors.brand700,
    fontWeight: "700",
    fontSize: 12,
  },
  phaseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  phasePill: {
    backgroundColor: colors.ink100,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xxs,
    borderRadius: radii.sm,
  },
  phasePillActive: {
    backgroundColor: colors.brand100,
  },
  phasePillText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.ink600,
  },
  phasePillTextActive: {
    color: colors.brand700,
  },
  phaseLabel: {
    ...typography.small,
    flex: 1,
  },
});
