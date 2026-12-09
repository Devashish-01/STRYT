import React, { useEffect, useState } from "react";
import {
  Alert,
  Dimensions,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PaperPlaneTilt, Prohibit, Sparkle, Trash, X } from "phosphor-react-native";
import { Avatar, BadgePill, Button } from "@/components/ui/AppPrimitives";
import { resolveReplyTarget } from "@/core/lib/storyReply";
import { chatService } from "@/core/services/engagement/chatService";
import { socialService } from "@/core/services/engagement/socialService";
import type { Story } from "@/core/types";
import { useApp } from "@/store";
import { colors, radii, spacing } from "@/theme/tokens";

const STORY_REACTIONS = ["🔥", "❤️", "🙌", "🎉", "😍"];
const { width: SCREEN_WIDTH } = Dimensions.get("window");

/**
 * Interactive 1:1 STRYT Story Viewer:
 * - Multi-story segmented progress bars + auto-advance timer
 * - Press-and-hold to pause; tap left/right edges to skip
 * - Emoji reactions, DM story reply (`resolveReplyTarget` -> `chatService.replyToStory`),
 *   highlight indicator, CTA action, mute author, and owner delete.
 */
export function StoryViewerModal({
  story,
  stories,
  initialIndex = 0,
  onDeleted,
  onMuted,
  onNavigateCta,
  onClose,
}: {
  story: Story | null;
  stories?: Story[];
  initialIndex?: number;
  onDeleted?: (id: string) => void;
  onMuted?: (ownerKey: string) => void;
  onNavigateCta?: (tapTarget: string) => void;
  onClose: () => void;
}) {
  const { user, markStoryViewed, showToast } = useApp();
  const list = stories && stories.length > 0 ? stories : story ? [story] : [];
  const [idx, setIdx] = useState(initialIndex);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (story || (stories && stories.length > 0)) {
      setIdx(Math.max(0, Math.min(initialIndex, Math.max(0, list.length - 1))));
      setProgress(0);
    }
  }, [story?.id, initialIndex, stories?.length, list.length]);

  const active = list[idx] ?? null;

  useEffect(() => {
    if (active) {
      markStoryViewed(active.id);
      void socialService.recordStoryView(active.id).catch(() => {});
    }
  }, [active?.id, markStoryViewed]);

  useEffect(() => {
    if (!active || paused || replyText.length > 0) return;
    const stepMs = 80;
    const durationMs = 5500;
    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev + stepMs / durationMs;
        if (next >= 1) {
          if (idx + 1 < list.length) {
            setIdx((i) => i + 1);
            return 0;
          } else {
            onClose();
            return 1;
          }
        }
        return next;
      });
    }, stepMs);
    return () => clearInterval(timer);
  }, [active, paused, idx, list.length, replyText.length, onClose]);

  if (!active) return null;

  const isOwn = Boolean(user.id && active.userId === user.id && active.authorType === "user");
  const ownerIdForMute =
    active.authorType === "business"
      ? active.businessId
      : active.authorType === "provider"
        ? active.providerId
        : active.userId;

  const goPrev = () => {
    setProgress(0);
    if (idx > 0) setIdx(idx - 1);
  };

  const goNext = () => {
    setProgress(0);
    if (idx + 1 < list.length) setIdx(idx + 1);
    else onClose();
  };

  const handleReact = async (emoji: string) => {
    try {
      await socialService.reactToStory(active.id, emoji);
      showToast(`Reacted ${emoji}`);
    } catch {
      showToast("Could not send reaction");
    }
  };

  const handleSendReply = async () => {
    const clean = replyText.trim();
    if (!clean) return;
    setSending(true);
    try {
      const target = await resolveReplyTarget(active);
      await chatService.replyToStory({
        recipientUserId: target.recipientUserId,
        subject: target.subject,
        text: clean,
        story: { id: active.id, image: active.image, caption: active.caption || "" },
      });
      setReplyText("");
      showToast("Reply sent in chat");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not reply to story");
    } finally {
      setSending(false);
    }
  };

  const handleDelete = () => {
    Alert.alert("Delete story?", "This removes your story from everyone's feed.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await socialService.deleteStory({ id: active.id, image: active.image });
            showToast("Story deleted");
            onDeleted?.(active.id);
            goNext();
          } catch (e) {
            showToast(e instanceof Error ? e.message : "Could not delete story");
          }
        },
      },
    ]);
  };

  const handleMute = async () => {
    if (!ownerIdForMute) return;
    try {
      await socialService.muteStoryAuthor(active.authorType, ownerIdForMute);
      showToast(`Muted stories from ${active.authorName}`);
      onMuted?.(`${active.authorType}:${ownerIdForMute}`);
      goNext();
    } catch {
      showToast("Could not mute stories");
    }
  };

  return (
    <Modal visible={Boolean(active)} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.viewer} edges={["top", "bottom"]}>
        {active.image ? (
          <Image source={{ uri: active.image }} style={styles.fullImg} resizeMode="cover" />
        ) : (
          <View style={[styles.fullImg, { backgroundColor: colors.brand700 }]} />
        )}

        <Pressable
          style={StyleSheet.absoluteFill}
          onPressIn={() => setPaused(true)}
          onPressOut={() => setPaused(false)}
          onPress={(e) => {
            const x = e.nativeEvent.locationX;
            if (x < SCREEN_WIDTH * 0.32) goPrev();
            else goNext();
          }}
        />

        <View style={styles.topOverlay}>
          <View style={styles.progressRow}>
            {list.map((s, i) => (
              <View key={s.id} style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width:
                        i < idx ? "100%" : i === idx ? `${Math.round(progress * 100)}%` : "0%",
                    },
                  ]}
                />
              </View>
            ))}
          </View>

          <View style={styles.authorRow}>
            <Avatar uri={active.authorAvatar} name={active.authorName} size={36} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={styles.authorName} numberOfLines={1}>
                  {active.authorName}
                </Text>
                {active.isHighlighted ? (
                  <BadgePill label="Highlight" tone="amber" />
                ) : null}
              </View>
              <Text style={styles.postedAt}>{active.postedAt}</Text>
            </View>
            {isOwn ? (
              <TouchableOpacity onPress={handleDelete} style={styles.actionCircle}>
                <Trash size={17} color={colors.red400} weight="bold" />
              </TouchableOpacity>
            ) : ownerIdForMute ? (
              <TouchableOpacity onPress={() => void handleMute()} style={styles.actionCircle}>
                <Prohibit size={17} color={colors.white} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={onClose} style={styles.actionCircle}>
              <X size={19} color={colors.white} weight="bold" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.bottomOverlay}>
          {active.caption ? (
            <View style={styles.captionBox}>
              <Text style={styles.captionText}>{active.caption}</Text>
            </View>
          ) : null}

          {active.cta && active.tapTarget && onNavigateCta ? (
            <Button
              label={active.cta}
              icon={<Sparkle size={15} color={colors.white} weight="fill" />}
              onPress={() => {
                onClose();
                onNavigateCta(active.tapTarget);
              }}
            />
          ) : null}

          {!isOwn ? (
            <>
              <View style={styles.reactRow}>
                {STORY_REACTIONS.map((em) => (
                  <TouchableOpacity key={em} onPress={() => void handleReact(em)} style={styles.reactChip}>
                    <Text style={styles.reactEmoji}>{em}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.replyRow}>
                <TextInput
                  value={replyText}
                  onChangeText={setReplyText}
                  placeholder={`Reply to ${active.authorName}…`}
                  placeholderTextColor="rgba(255,255,255,0.65)"
                  style={styles.replyInput}
                />
                <TouchableOpacity
                  disabled={!replyText.trim() || sending}
                  onPress={() => void handleSendReply()}
                  style={[styles.sendBtn, (!replyText.trim() || sending) && { opacity: 0.45 }]}
                >
                  <PaperPlaneTilt size={18} color={colors.white} weight="fill" />
                </TouchableOpacity>
              </View>
            </>
          ) : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: "#0c0a14", justifyContent: "space-between" },
  fullImg: { ...StyleSheet.absoluteFill },
  topOverlay: { paddingHorizontal: spacing.md, paddingTop: spacing.xs, gap: spacing.sm },
  progressRow: { flexDirection: "row", gap: 4 },
  progressTrack: {
    flex: 1,
    height: 3,
    backgroundColor: "rgba(255,255,255,0.28)",
    borderRadius: 2,
    overflow: "hidden",
  },
  progressFill: { height: "100%", backgroundColor: colors.white },
  authorRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  authorName: { color: colors.white, fontSize: 14, fontWeight: "800" },
  postedAt: { color: "rgba(255,255,255,0.75)", fontSize: 11.5 },
  actionCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  bottomOverlay: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
  captionBox: {
    backgroundColor: "rgba(0,0,0,0.58)",
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  captionText: { color: colors.white, fontSize: 14, lineHeight: 20 },
  reactRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing.xs },
  reactChip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: "rgba(0,0,0,0.46)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  reactEmoji: { fontSize: 18 },
  replyRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  replyInput: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    color: colors.white,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 14,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.brand500,
    alignItems: "center",
    justifyContent: "center",
  },
});
