import React, { useMemo, useRef, useState } from "react";
import { Dimensions, Modal, PanResponder, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import {
  CalendarCheck,
  ChatCircleText,
  Clock,
  CurrencyInr,
  HouseLine,
  Package,
  Queue,
  SlidersHorizontal,
  Star,
  Storefront,
  Truck,
  X,
} from "phosphor-react-native";
import type { DialId, DialItem } from "@/core/lib/businessDial";
import { useI18n } from "@/core/lib/i18n";
import {
  DIAL_ITEM,
  dialRadius,
  dialSlot,
  isRing,
  offsetFromDrag,
  snapOffset,
  stepOffset,
} from "@/core/lib/quickDial";
import { colors, radii, shadows, spacing } from "@/theme/tokens";

const ICON_MAP: Record<DialId, (color: string) => React.ReactNode> = {
  residents: (c) => <HouseLine size={22} color={c} weight="duotone" />,
  appointments: (c) => <CalendarCheck size={22} color={c} weight="duotone" />,
  queue: (c) => <Queue size={22} color={c} weight="duotone" />,
  deliveries: (c) => <Truck size={22} color={c} weight="duotone" />,
  "my-deliveries": (c) => <Truck size={22} color={c} weight="duotone" />,
  store: (c) => <Package size={22} color={c} weight="duotone" />,
  business: (c) => <Storefront size={22} color={c} weight="duotone" />,
  messages: (c) => <ChatCircleText size={22} color={c} weight="duotone" />,
  payments: (c) => <CurrencyInr size={22} color={c} weight="duotone" />,
  hours: (c) => <Clock size={22} color={c} weight="duotone" />,
  reviews: (c) => <Star size={22} color={c} weight="duotone" />,
  features: (c) => <SlidersHorizontal size={22} color={c} weight="duotone" />,
};

export function QuickDialSheet({
  visible,
  items,
  onSelect,
  onClose,
}: {
  visible: boolean;
  items: DialItem[];
  onSelect: (item: DialItem) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [offset, setOffset] = useState(0);
  const dragBaseRef = useRef(0);
  const screenW = Dimensions.get("window").width;
  const radius = useMemo(() => dialRadius(screenW), [screenW]);
  const ring = isRing(items.length);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => ring && Math.abs(g.dx) > 8,
        onPanResponderGrant: () => {
          dragBaseRef.current = offset;
        },
        onPanResponderMove: (_, g) => {
          if (!ring) return;
          setOffset(offsetFromDrag(dragBaseRef.current, g.dx));
        },
        onPanResponderRelease: (_, g) => {
          if (!ring) return;
          setOffset(snapOffset(offsetFromDrag(dragBaseRef.current, g.dx), items.length));
        },
      }),
    [ring, offset],
  );

  if (!visible || items.length === 0) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.stage} {...panResponder.panHandlers}>
          {items.map((item, i) => {
            const slot = dialSlot(i, offset, items.length, radius);
            if (!slot.visible) return null;
            const title = item.label || (item.labelKey ? t(item.labelKey) : item.id);
            return (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.86}
                onPress={() => {
                  onClose();
                  onSelect(item);
                }}
                style={[
                  styles.dialCircle,
                  shadows.md,
                  {
                    opacity: slot.opacity,
                    borderColor: slot.focused ? colors.brand500 : colors.line,
                    backgroundColor: slot.focused ? colors.brand50 : colors.surface,
                    transform: [
                      { translateX: slot.x },
                      { translateY: slot.y },
                      { scale: slot.scale },
                    ],
                  },
                ]}
              >
                {ICON_MAP[item.id](slot.focused ? colors.brand600 : colors.ink700)}
                {item.badge && item.badge > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{item.badge > 99 ? "99+" : item.badge}</Text>
                  </View>
                ) : null}
                <Text style={styles.dialLabel} numberOfLines={2}>
                  {title}
                </Text>
              </TouchableOpacity>
            );
          })}

          {ring ? (
            <View style={styles.turnRow}>
              <TouchableOpacity onPress={() => setOffset((o) => stepOffset(o, items.length, -1))} style={styles.turnBtn}>
                <Text style={styles.turnBtnText}>‹ Turn</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setOffset((o) => stepOffset(o, items.length, 1))} style={styles.turnBtn}>
                <Text style={styles.turnBtnText}>Turn ›</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <X size={22} color={colors.white} weight="bold" />
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(18, 12, 32, 0.56)",
    justifyContent: "flex-end",
  },
  stage: {
    height: 260,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 34,
  },
  dialCircle: {
    position: "absolute",
    bottom: 62,
    width: DIAL_ITEM,
    height: DIAL_ITEM,
    borderRadius: DIAL_ITEM / 2,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  dialLabel: {
    position: "absolute",
    top: DIAL_ITEM + 4,
    width: 82,
    textAlign: "center",
    fontSize: 10.5,
    fontWeight: "700",
    color: colors.white,
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.pink500,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: colors.white, fontSize: 10, fontWeight: "800" },
  turnRow: {
    position: "absolute",
    bottom: 24,
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  turnBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  turnBtnText: { color: colors.white, fontSize: 12, fontWeight: "700" },
  closeBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.brand600,
    alignItems: "center",
    justifyContent: "center",
  },
});
