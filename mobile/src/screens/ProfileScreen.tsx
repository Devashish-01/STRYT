import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useHat, type ContextType } from "../store/hatStore";
import { colors, radii, shadows, spacing, typography } from "../theme/tokens";

const HATS: { type: ContextType; title: string; subtitle: string }[] = [
  { type: "customer", title: "Customer", subtitle: "Discovery, Ask your Street, bookings & My Stay" },
  { type: "business", title: "Business Console", subtitle: "Catalog, queues, appointments, PG residents & team" },
  { type: "provider", title: "Provider Console", subtitle: "Availability, rate cards, leads & jobs" },
  { type: "delivery", title: "Delivery Console", subtitle: "Active rider duty, multi-stop routes & OTP handoff" },
];

export function ProfileScreen() {
  const { activeContext, setContext } = useHat();

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.heading}>You & Multi-Hat Switcher</Text>
        <Text style={styles.subheading}>
          Each hat opens an isolated React Navigation root so back navigation never leaks across personas.
        </Text>

        {HATS.map((hat) => {
          const isActive = activeContext.type === hat.type;
          return (
            <TouchableOpacity
              key={hat.type}
              style={[styles.card, shadows.sm, isActive && styles.cardActive]}
              onPress={() =>
                setContext({
                  type: hat.type,
                  id: hat.type === "customer" ? null : `${hat.type}_preview`,
                  name: hat.title,
                })
              }
            >
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{hat.title}</Text>
                <Text style={[styles.statusTag, isActive && styles.statusTagActive]}>
                  {isActive ? "ACTIVE" : "SWITCH"}
                </Text>
              </View>
              <Text style={styles.cardSubtitle}>{hat.subtitle}</Text>
            </TouchableOpacity>
          );
        })}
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
    gap: spacing.sm,
  },
  heading: {
    ...typography.h1,
  },
  subheading: {
    ...typography.small,
    marginBottom: spacing.xs,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    gap: spacing.xxs,
  },
  cardActive: {
    borderColor: colors.brand500,
    backgroundColor: colors.brand50,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardTitle: {
    ...typography.h3,
  },
  cardSubtitle: {
    ...typography.small,
  },
  statusTag: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.ink500,
  },
  statusTagActive: {
    color: colors.brand700,
  },
});
