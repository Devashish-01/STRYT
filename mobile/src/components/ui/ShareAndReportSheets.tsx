import React, { useEffect, useState } from "react";
import { ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { Check, Copy, Flag, ListPlus, PaperPlaneTilt, ShareNetwork, Star } from "phosphor-react-native";
import { Avatar, Button, InputField } from "@/components/ui/AppPrimitives";
import { BottomSheetModal } from "@/components/ui/ModalsAndSheets";
import { copyToClipboard } from "@/core/lib/nativeUtils";
import { supportService } from "@/core/services/core/supportService";
import { chatService } from "@/core/services/engagement/chatService";
import type { BookmarkTarget, Conversation } from "@/core/types";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

export function ShareCardModal({
  visible,
  title,
  subtitle,
  shareUrl,
  shareMessage,
  onClose,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  shareUrl: string;
  shareMessage?: string;
  onClose: () => void;
}) {
  const { showToast } = useApp();
  const [copied, setCopied] = useState(false);

  return (
    <BottomSheetModal visible={visible} title={`Share ${title}`} subtitle={subtitle ?? shareUrl} onClose={onClose}>
      <View style={styles.center}>
        <View style={styles.qrFrame}>
          <QRCode value={shareUrl} size={168} color={colors.ink900} backgroundColor={colors.white} />
        </View>
        <Text style={styles.urlPreview} numberOfLines={2}>
          {shareUrl}
        </Text>
        <View style={styles.row}>
          <Button
            label={copied ? "Copied!" : "Copy Link"}
            variant="secondary"
            icon={copied ? <Check size={16} color={colors.green600} /> : <Copy size={16} color={colors.brand700} />}
            onPress={async () => {
              if (await copyToClipboard(shareUrl)) {
                setCopied(true);
                showToast("Link copied");
                setTimeout(() => setCopied(false), 1800);
              }
            }}
            style={{ flex: 1 }}
          />
          <Button
            label="Share"
            icon={<ShareNetwork size={16} color={colors.white} />}
            onPress={() => {
              void Share.share({
                message: shareMessage ? `${shareMessage}\n${shareUrl}` : shareUrl,
                url: shareUrl,
              });
            }}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </BottomSheetModal>
  );
}

export function ShareToChatSheet({
  visible,
  messageText,
  onClose,
}: {
  visible: boolean;
  messageText: string;
  onClose: () => void;
}) {
  const { showToast } = useApp();
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    chatService
      .conversations()
      .then((list) => setConvs(list))
      .catch(() => setConvs([]))
      .finally(() => setLoading(false));
  }, [visible]);

  const sendTo = async (conv: Conversation) => {
    setSendingId(conv.id);
    try {
      await chatService.send(conv.id, messageText, conv);
      showToast(`Sent to ${conv.otherUser?.name ?? conv.subjectName ?? "chat"}`);
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not send message");
    } finally {
      setSendingId(null);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title="Share to Chat"
      subtitle="Send this directly into an existing conversation"
      onClose={onClose}
    >
      {loading ? (
        <Text style={typography.small}>Loading conversations…</Text>
      ) : convs.length === 0 ? (
        <Text style={typography.small}>No active conversations yet.</Text>
      ) : (
        <ScrollView style={{ maxHeight: 280 }}>
          {convs.map((c) => (
            <View key={c.id} style={styles.chatRow}>
              <Avatar uri={c.otherUser?.avatar ?? c.subjectAvatar} name={c.otherUser?.name ?? c.subjectName ?? "Chat"} size={38} />
              <View style={{ flex: 1 }}>
                <Text style={styles.chatName} numberOfLines={1}>
                  {c.otherUser?.name ?? c.subjectName ?? "Neighbor"}
                </Text>
                <Text style={typography.small} numberOfLines={1}>
                  {c.lastMessagePreview || "Tap to share"}
                </Text>
              </View>
              <Button
                label="Send"
                size="sm"
                loading={sendingId === c.id}
                icon={<PaperPlaneTilt size={14} color={colors.white} weight="fill" />}
                onPress={() => void sendTo(c)}
              />
            </View>
          ))}
        </ScrollView>
      )}
    </BottomSheetModal>
  );
}

const REPORT_REASONS = [
  "Fake or misleading info",
  "Spam / suspicious link",
  "Harassment or unsafe behavior",
  "Pricing / payment misrepresentation",
  "Wrong category or closed shop",
  "Other",
];

export function ReportSheet({
  visible,
  targetLabel,
  targetType,
  targetId,
  onClose,
}: {
  visible: boolean;
  targetLabel: string;
  targetType: string;
  targetId: string;
  onClose: () => void;
}) {
  const { user, showToast } = useApp();
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [sending, setSending] = useState(false);

  const submit = async () => {
    setSending(true);
    try {
      await supportService.submitTicket({
        category: "Moderation Report",
        email: user.email || "report@stryt.in",
        subject: `Report ${targetType}:${targetId} — ${reason}`,
        message: `Target: ${targetLabel} (${targetType} #${targetId})\nReason: ${reason}\nDetails: ${details.trim() || "None"}`,
      });
      showToast("Report submitted for safety review.");
      setDetails("");
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not submit report");
    } finally {
      setSending(false);
    }
  };

  return (
    <BottomSheetModal visible={visible} title={`Report ${targetLabel}`} subtitle="Reviewed privately by STRYT safety moderators" onClose={onClose}>
      <View style={styles.gapSm}>
        {REPORT_REASONS.map((r) => {
          const active = r === reason;
          return (
            <TouchableOpacity
              key={r}
              onPress={() => setReason(r)}
              style={[styles.reasonRow, active && styles.reasonRowActive]}
            >
              <Flag size={15} color={active ? colors.red600 : colors.ink500} weight={active ? "fill" : "regular"} />
              <Text style={[styles.reasonText, active && { color: colors.ink900, fontWeight: "700" }]}>{r}</Text>
            </TouchableOpacity>
          );
        })}
        <InputField
          label="Additional details (optional)"
          value={details}
          onChangeText={setDetails}
          placeholder="Describe what happened so we can investigate quickly"
          multiline
          numberOfLines={3}
        />
        <Button label="Submit Report" variant="danger" loading={sending} onPress={() => void submit()} />
      </View>
    </BottomSheetModal>
  );
}

export function AddToListSheet({
  visible,
  targetType,
  targetId,
  targetName,
  onClose,
}: {
  visible: boolean;
  targetType: BookmarkTarget;
  targetId: string;
  targetName: string;
  onClose: () => void;
}) {
  const { lists, createList, addToList, removeFromList, showToast } = useApp();
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const toggle = async (listId: string, hasItem: boolean) => {
    if (hasItem) {
      await removeFromList(listId, targetType, targetId);
      showToast("Removed from list");
    } else {
      await addToList(listId, targetType, targetId);
      showToast("Saved to list");
    }
  };

  const handleCreate = async () => {
    const clean = newName.trim();
    if (!clean) return;
    setCreating(true);
    try {
      const id = await createList(clean, "📌");
      if (id) await addToList(id, targetType, targetId);
      setNewName("");
      showToast(`Created "${clean}" and saved ${targetName}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <BottomSheetModal visible={visible} title="Save to List" subtitle={targetName} onClose={onClose}>
      <View style={styles.gapSm}>
        {lists.map((l) => {
          const saved = l.items.some((it) => it.type === targetType && it.id === targetId);
          return (
            <TouchableOpacity
              key={l.id}
              onPress={() => void toggle(l.id, saved)}
              style={[styles.listRow, saved && styles.listRowActive]}
            >
              <Text style={{ fontSize: 18 }}>{l.emoji || "📌"}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.listTitle}>{l.name}</Text>
                <Text style={typography.small}>{l.items.length} saved</Text>
              </View>
              {saved ? <Check size={18} color={colors.brand600} weight="bold" /> : <ListPlus size={18} color={colors.ink500} />}
            </TouchableOpacity>
          );
        })}

        <View style={styles.row}>
          <InputField
            value={newName}
            onChangeText={setNewName}
            placeholder="New list name…"
            style={{ flex: 1 }}
          />
          <Button label="Create & Save" size="sm" loading={creating} onPress={() => void handleCreate()} />
        </View>
      </View>
    </BottomSheetModal>
  );
}

export function ReviewSheet({
  visible,
  targetName,
  submitting = false,
  onSubmit,
  onClose,
}: {
  visible: boolean;
  targetName: string;
  submitting?: boolean;
  onSubmit: (rating: number, text: string) => void | Promise<void>;
  onClose: () => void;
}) {
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");

  return (
    <BottomSheetModal visible={visible} title={`Review ${targetName}`} subtitle="Share your genuine neighborhood experience" onClose={onClose}>
      <View style={styles.gapSm}>
        <View style={styles.starRow}>
          {[1, 2, 3, 4, 5].map((n) => (
            <TouchableOpacity key={n} onPress={() => setRating(n)} hitSlop={8}>
              <Star size={32} color={n <= rating ? colors.accent500 : colors.ink300} weight={n <= rating ? "fill" : "regular"} />
            </TouchableOpacity>
          ))}
        </View>
        <InputField
          label="Your review"
          value={text}
          onChangeText={setText}
          placeholder="Quality, friendliness, pricing, timings…"
          multiline
          numberOfLines={4}
        />
        <Button
          label="Publish Review"
          loading={submitting}
          disabled={!text.trim()}
          onPress={() => void onSubmit(rating, text.trim())}
        />
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", gap: spacing.sm },
  qrFrame: {
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  urlPreview: { fontSize: 12, color: colors.ink500, textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs, alignSelf: "stretch" },
  gapSm: { gap: spacing.sm },
  chatRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  chatName: { fontSize: 14, fontWeight: "700", color: colors.ink900 },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
  },
  reasonRowActive: { backgroundColor: colors.red50, borderColor: colors.red400 },
  reasonText: { fontSize: 13.5, color: colors.ink700 },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
  },
  listRowActive: { backgroundColor: colors.brand50, borderColor: colors.brand400 },
  listTitle: { fontSize: 14, fontWeight: "700", color: colors.ink900 },
  starRow: { flexDirection: "row", justifyContent: "center", gap: spacing.sm, paddingVertical: spacing.xs },
});

