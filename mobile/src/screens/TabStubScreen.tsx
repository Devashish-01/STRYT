import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radii, shadows, spacing, typography } from "../theme/tokens";

interface TabStubScreenProps {
  title: string;
  phase: string;
  description: string;
}

export function TabStubScreen({ title, phase, description }: TabStubScreenProps) {
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.container}>
        <View style={[styles.card, shadows.sm]}>
          <View style={styles.pill}>
            <Text style={styles.pillText}>{phase}</Text>
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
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
  container: {
    flex: 1,
    padding: spacing.md,
    justifyContent: "center",
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.line,
    gap: spacing.sm,
  },
  pill: {
    alignSelf: "flex-start",
    backgroundColor: colors.brand50,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  pillText: {
    color: colors.brand700,
    fontSize: 11,
    fontWeight: "700",
  },
  title: {
    ...typography.h1,
  },
  description: {
    ...typography.body,
  },
});
