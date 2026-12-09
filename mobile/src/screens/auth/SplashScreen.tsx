import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { BrandLockup, GradientBox, StreetScene } from "@/components/brand/StrytBrand";
import { colors, spacing } from "@/theme/tokens";

export function SplashScreen() {
  return (
    <GradientBox
      colors={[colors.brand500, colors.brand700, colors.ink900]}
      direction="steep"
      style={styles.root}
    >
      <StreetScene height={124} />
      <View style={styles.center}>
        <BrandLockup size={36} glow={0.9} withTagline color="#ffffff" />
        <ActivityIndicator size="small" color={colors.white} style={styles.spinner} />
      </View>
    </GradientBox>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  center: {
    alignItems: "center",
    gap: spacing.lg,
    zIndex: 2,
  },
  spinner: {
    marginTop: spacing.xs,
  },
});
