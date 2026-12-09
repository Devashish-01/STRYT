import React, { useEffect, useRef, useState } from "react";
import {
  Dimensions,
  FlatList,
  Image,
  Modal,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CaretLeft, CaretRight, ShareNetwork, X } from "phosphor-react-native";
import { colors, radii, spacing } from "@/theme/tokens";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

export interface PhotoViewerItem {
  uri: string;
  caption?: string;
}

/** Full-screen lightbox modal matching web PhotoViewer with swipe, prev/next, captions, and share. */
export function PhotoViewerModal({
  visible,
  photos,
  initialIndex = 0,
  onClose,
}: {
  visible: boolean;
  photos: (string | PhotoViewerItem)[];
  initialIndex?: number;
  onClose: () => void;
}) {
  const normalized: PhotoViewerItem[] = photos
    .filter(Boolean)
    .map((p) => (typeof p === "string" ? { uri: p } : p));

  const [index, setIndex] = useState(Math.max(0, Math.min(initialIndex, Math.max(0, normalized.length - 1))));
  const listRef = useRef<FlatList<PhotoViewerItem>>(null);

  useEffect(() => {
    if (visible) {
      const clamped = Math.max(0, Math.min(initialIndex, Math.max(0, normalized.length - 1)));
      setIndex(clamped);
      setTimeout(() => {
        listRef.current?.scrollToIndex({ index: clamped, animated: false });
      }, 40);
    }
  }, [visible, initialIndex, normalized.length]);

  if (!visible || normalized.length === 0) return null;

  const current = normalized[index] ?? normalized[0];

  const jumpTo = (next: number) => {
    if (next < 0 || next >= normalized.length) return;
    setIndex(next);
    listRef.current?.scrollToIndex({ index: next, animated: true });
  };

  return (
    <Modal visible={visible} transparent={false} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onClose} style={styles.iconBtn} hitSlop={8}>
            <X size={20} color={colors.white} weight="bold" />
          </TouchableOpacity>
          <Text style={styles.counter}>
            {index + 1} / {normalized.length}
          </Text>
          <TouchableOpacity
            onPress={() => void Share.share({ message: current.caption ? `${current.caption}\n${current.uri}` : current.uri, url: current.uri })}
            style={styles.iconBtn}
            hitSlop={8}
          >
            <ShareNetwork size={20} color={colors.white} weight="bold" />
          </TouchableOpacity>
        </View>

        <FlatList
          ref={listRef}
          data={normalized}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item, i) => `${item.uri}:${i}`}
          getItemLayout={(_, i) => ({ length: SCREEN_WIDTH, offset: SCREEN_WIDTH * i, index: i })}
          onMomentumScrollEnd={(e) => {
            const nextIdx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
            setIndex(Math.max(0, Math.min(nextIdx, normalized.length - 1)));
          }}
          renderItem={({ item }) => (
            <View style={styles.slide}>
              <Image source={{ uri: item.uri }} style={styles.image} resizeMode="contain" />
            </View>
          )}
        />

        {normalized.length > 1 ? (
          <View style={styles.navOverlay} pointerEvents="box-none">
            <TouchableOpacity
              disabled={index === 0}
              onPress={() => jumpTo(index - 1)}
              style={[styles.navBtn, index === 0 && { opacity: 0.25 }]}
            >
              <CaretLeft size={22} color={colors.white} weight="bold" />
            </TouchableOpacity>
            <TouchableOpacity
              disabled={index >= normalized.length - 1}
              onPress={() => jumpTo(index + 1)}
              style={[styles.navBtn, index >= normalized.length - 1 && { opacity: 0.25 }]}
            >
              <CaretRight size={22} color={colors.white} weight="bold" />
            </TouchableOpacity>
          </View>
        ) : null}

        {current?.caption ? (
          <View style={styles.captionBar}>
            <Text style={styles.captionText}>{current.caption}</Text>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0c0a14" },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  counter: { color: colors.white, fontSize: 13.5, fontWeight: "700" },
  slide: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.74,
    alignItems: "center",
    justifyContent: "center",
  },
  image: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT * 0.72 },
  navOverlay: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    top: "48%",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  navBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  captionBar: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: "rgba(0,0,0,0.65)",
    borderTopLeftRadius: radii.md,
    borderTopRightRadius: radii.md,
  },
  captionText: { color: colors.white, fontSize: 13.5, lineHeight: 19 },
});
