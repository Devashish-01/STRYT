import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useHat } from "../store/hatStore";
import { colors, radii, shadows, spacing, typography } from "../theme/tokens";

export function ConsoleScreen() {
  const { activeContext, resetToCustomer } = useHat();
  const isDelivery = activeContext.type === "delivery";
  const accentColor = isDelivery ? colors.delivery600 : colors.brand600;
  const headerBg = isDelivery ? colors.consoleTeamFrom : colors.consoleDelegateFrom;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={[styles.header, { backgroundColor: headerBg }]}>
        <Text style={styles.kicker}>{activeContext.type.toUpperCase()} HAT</Text>
        <Text style={styles.title}>{activeContext.name}</Text>
        <Text style={styles.subtitle}>
          Isolated navigation stack ready for Phase 3–4 console routes.
        </Text>
      </View>

      <View style={styles.body}>
        <View style={[styles.card, shadows.sm]}>
          <Text style={styles.cardTitle}>Stack Isolation Active</Text>
          <Text style={styles.cardBody}>
            Switching out of {activeContext.type} resets back to the Customer root navigator without carrying stale history entries.
          </Text>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: accentColor }]}
            onPress={resetToCustomer}
          >
            <Text style={styles.buttonText}>Back to Customer Mode</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    padding: spacing.lg,
    gap: spacing.xs,
  },
  kicker: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    color: colors.white,
    opacity: 0.8,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.white,
  },
  subtitle: {
    fontSize: 13,
    color: colors.white,
    opacity: 0.9,
  },
  body: {
    padding: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    gap: spacing.sm,
  },
  cardTitle: {
    ...typography.h3,
  },
  cardBody: {
    ...typography.body,
  },
  button: {
    borderRadius: radii.sm,
    paddingVertical: spacing.sm,
    alignItems: "center",
    marginTop: spacing.xs,
  },
  buttonText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 14,
  },
});
