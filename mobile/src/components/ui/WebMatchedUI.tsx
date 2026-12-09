import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChartBar, House, SquaresFour, UserCircle } from "phosphor-react-native";
import { GradientBox } from "@/components/brand/StrytBrand";
import { colors, shadows, spacing } from "@/theme/tokens";

/**
 * Pastel capability action tile matching web `.pf-tile` in `src/components/console/ConsoleTile.tsx`.
 */
export function ConsoleActionTile({
  icon,
  label,
  sub,
  tint,
  badge,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  sub?: string;
  tint: string;
  badge?: string | number;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onPress}
      style={[styles.pfTile, shadows.sm]}
    >
      {badge !== undefined && badge !== "" && badge !== 0 ? (
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>{String(badge)}</Text>
        </View>
      ) : null}
      <View style={[styles.pfTileIcon, { backgroundColor: tint }]}>{icon}</View>
      <View style={styles.pfTileBody}>
        <Text style={styles.pfTileLabel} numberOfLines={1}>
          {label}
        </Text>
        {sub ? (
          <Text style={styles.pfTileSub} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

/**
 * Raised 3-slot bottom navigation bar for Business & Provider consoles,
 * matching web `ManageNav` (`Dashboard · Raised Home / Quick Tools · Profile`).
 */
export function ConsoleBottomBar({
  active = "home",
  onPressDashboard,
  onPressHome,
  onPressPersonal,
  accentGradient = [colors.brand500, colors.brand700],
  thirdLabel = "Personal",
}: {
  active?: "dashboard" | "home" | "personal";
  onPressDashboard: () => void;
  onPressHome: () => void;
  onPressPersonal: () => void;
  accentGradient?: string[];
  thirdLabel?: string;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.consoleBar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onPressDashboard}
        style={styles.consoleBarItem}
      >
        <ChartBar
          size={22}
          color={active === "dashboard" ? colors.brand600 : colors.ink500}
          weight={active === "dashboard" ? "fill" : "regular"}
        />
        <Text
          style={[
            styles.consoleBarLabel,
            { color: active === "dashboard" ? colors.brand600 : colors.ink500 },
          ]}
        >
          Dashboard
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.88}
        onPress={onPressHome}
        style={styles.consoleFabSlot}
      >
        <View style={[styles.consoleFabRing, shadows.md]}>
          <GradientBox colors={accentGradient} style={styles.consoleFabCircle}>
            {active === "home" ? (
              <SquaresFour size={22} color="#ffffff" weight="fill" />
            ) : (
              <House size={22} color="#ffffff" weight="fill" />
            )}
          </GradientBox>
        </View>
        <Text
          style={[
            styles.consoleBarLabel,
            { color: active === "home" ? colors.brand600 : colors.ink600, marginTop: 2 },
          ]}
        >
          {active === "home" ? "Tools" : "Home"}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onPressPersonal}
        style={styles.consoleBarItem}
      >
        <UserCircle
          size={22}
          color={active === "personal" ? colors.brand600 : colors.ink500}
          weight={active === "personal" ? "fill" : "regular"}
        />
        <Text
          style={[
            styles.consoleBarLabel,
            { color: active === "personal" ? colors.brand600 : colors.ink500 },
          ]}
        >
          {thirdLabel}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const DELIVERY_STEPS = ["Confirmed", "Picked up", "On the way", "Arrived", "Delivered"] as const;

/**
 * Customer-facing delivery tracker card matching `.trk` & `.trk-head` in `src/index.css`.
 */
export function DeliveryTrackCard({
  shopName,
  status,
  etaText,
  stepIndex,
  onPress,
}: {
  shopName: string;
  status: string;
  etaText?: string;
  stepIndex: number;
  onPress?: () => void;
}) {
  const isDone = status === "COMPLETED" || status === "DELIVERED";
  const grad = isDone
    ? [colors.green50, colors.green100]
    : [colors.delivery50, colors.delivery100];

  const inner = (
    <View
      style={[
        styles.trkCard,
        { borderColor: isDone ? colors.green200 : colors.delivery200 },
      ]}
    >
      <GradientBox colors={grad} direction="horizontal" style={styles.trkHead}>
        <View style={[styles.trkEmojiCircle, shadows.sm]}>
          <Text style={{ fontSize: 24 }}>{isDone ? "✅" : "🛵"}</Text>
        </View>
        <View style={styles.flex}>
          <Text
            style={[
              styles.trkTitle,
              { color: isDone ? colors.green700 : colors.delivery800 },
            ]}
            numberOfLines={1}
          >
            {shopName}
          </Text>
          <Text
            style={[
              styles.trkSub,
              { color: isDone ? colors.green600 : colors.delivery700 },
            ]}
          >
            {etaText ? `ETA ${etaText} · ${status}` : status}
          </Text>
        </View>
      </GradientBox>

      <View style={styles.trkStepsRow}>
        {DELIVERY_STEPS.map((label, idx) => {
          const reached = idx <= stepIndex;
          return (
            <View key={label} style={styles.trkStep}>
              <View
                style={[
                  styles.trkDot,
                  reached && {
                    backgroundColor: isDone ? colors.green600 : colors.delivery600,
                    borderColor: isDone ? colors.green600 : colors.delivery600,
                  },
                ]}
              />
              <Text
                style={[styles.trkStepLabel, reached && styles.trkStepLabelOn]}
                numberOfLines={1}
              >
                {label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.86} onPress={onPress}>
        {inner}
      </TouchableOpacity>
    );
  }
  return inner;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pfTile: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    gap: 10,
    position: "relative",
  },
  pfTileIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  pfTileBody: { gap: 2 },
  pfTileLabel: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.ink900,
  },
  pfTileSub: {
    fontSize: 11.5,
    fontWeight: "500",
    color: colors.ink600,
    lineHeight: 15,
  },
  countBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.pink600,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    zIndex: 2,
  },
  countBadgeText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "800",
  },
  consoleBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "rgba(255,255,255,0.97)",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 6,
    minHeight: 66,
  },
  consoleBarItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    paddingVertical: 4,
  },
  consoleBarLabel: {
    fontSize: 11,
    fontWeight: "700",
  },
  consoleFabSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: -22,
    paddingBottom: 4,
  },
  consoleFabRing: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.surface,
    padding: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  consoleFabCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  trkCard: {
    borderRadius: 20,
    borderWidth: 1,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  trkHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
  },
  trkEmojiCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  trkTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  trkSub: {
    fontSize: 12.5,
    fontWeight: "600",
    marginTop: 2,
  },
  trkStepsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    gap: 4,
  },
  trkStep: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  trkDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.ink200,
    borderWidth: 1.5,
    borderColor: colors.ink300,
  },
  trkStepLabel: {
    fontSize: 9.5,
    fontWeight: "600",
    color: colors.ink400,
  },
  trkStepLabelOn: {
    color: colors.ink800,
    fontWeight: "700",
  },
});

