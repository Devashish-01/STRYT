import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "@react-navigation/native";
import {
  Bell,
  Camera,
  ChatCircleText,
  Checks,
  Image as ImageIcon,
  MapPin,
  PaperPlaneRight,
  Trash,
  WarningCircle,
} from "phosphor-react-native";
import {
  AppHeader,
  AppScreen,
  Avatar,
  BadgePill,
  Button,
  Card,
  ChipRow,
  EmptyState,
  ErrorView,
  InputField,
  LoadingView,
} from "@/components/ui/AppPrimitives";
import { ActionIconBadge, type IconBadgeVariant } from "@/components/brand/StrytBrand";
import { PartSwitchSheet } from "@/components/guards/ConsoleGuards";
import { distinctPill, initialsOf } from "@/core/lib/notificationCard";
import { openExternalUrl } from "@/core/lib/openExternal";
import { switchTarget, type Part } from "@/core/lib/partNavigation";
import { uploadService } from "@/core/services/core/uploadService";
import {
  chatService,
  relativeTime,
  type ChatScope,
} from "@/core/services/engagement/chatService";
import { emergencyService, type LiveShareView } from "@/core/services/engagement/emergencyService";
import {
  NOTIFICATION_PAGE_SIZE,
  notificationService,
  type NotifScope,
  type UnreadBreakdown,
} from "@/core/services/engagement/notificationService";
import { adminService } from "@/core/services/core/adminService";
import { socialService } from "@/core/services/engagement/socialService";
import type { AppNotification, Conversation, Message } from "@/core/types";
import { useApi } from "@/hooks/useApi";
import { useApp } from "@/store";
import { navigateFromDeepLink } from "@/navigation/deepLinkRouter";
import { colors, radii, spacing, typography } from "@/theme/tokens";

/* ──────────────────────────────────────────────────────────────────────────
 * 1. ConversationListScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function ConversationListScreen({ route, navigation }: { route?: any; navigation: any }) {
  const {
    isAuthed,
    activeContext,
    delegatedBusinessIds,
    setChatUnread,
  } = useApp();

  const paramScope = route?.params?.scope as "CUSTOMER" | "BUSINESS" | "PROVIDER" | undefined;
  const paramEntityId = (route?.params?.entityId ?? route?.params?.id) as string | undefined;

  const [scopeMode, setScopeMode] = useState<"CONTEXT" | "ALL">(
    paramScope || activeContext.type === "business" || activeContext.type === "provider"
      ? "CONTEXT"
      : "ALL",
  );
  const [query, setQuery] = useState("");

  const chatScope: ChatScope | undefined = useMemo(() => {
    if (scopeMode === "ALL") return undefined;
    if (paramScope === "BUSINESS") {
      return {
        scope: "BUSINESS",
        id: paramEntityId ?? (activeContext.type === "business" ? activeContext.id ?? undefined : undefined),
        teamEntityIds: delegatedBusinessIds,
      };
    }
    if (paramScope === "PROVIDER") {
      return {
        scope: "PROVIDER",
        id: paramEntityId ?? (activeContext.type === "provider" ? activeContext.id ?? undefined : undefined),
      };
    }
    if (paramScope === "CUSTOMER") {
      return { scope: "CUSTOMER", teamEntityIds: delegatedBusinessIds };
    }
    if (activeContext.type === "business") {
      return {
        scope: "BUSINESS",
        id: activeContext.id ?? undefined,
        teamEntityIds: delegatedBusinessIds,
      };
    }
    if (activeContext.type === "provider") {
      return { scope: "PROVIDER", id: activeContext.id ?? undefined };
    }
    return { scope: "CUSTOMER", teamEntityIds: delegatedBusinessIds };
  }, [scopeMode, paramScope, paramEntityId, activeContext, delegatedBusinessIds]);

  const { data: conversations, loading, error, reload } = useApi<Conversation[]>(
    () => (isAuthed ? chatService.conversations(chatScope, delegatedBusinessIds) : Promise.resolve([])),
    [isAuthed, scopeMode, activeContext.type, activeContext.id, delegatedBusinessIds.join(",")],
  );

  useFocusEffect(
    useCallback(() => {
      if (isAuthed) reload();
    }, [isAuthed, reload]),
  );

  useEffect(() => {
    if (!isAuthed) return;
    chatService.totalUnread(chatScope).then(setChatUnread).catch(() => {});
  }, [isAuthed, chatScope, conversations, setChatUnread]);

  const filtered = useMemo(() => {
    const items = conversations ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (c) =>
        (c.otherUser?.name ?? "").toLowerCase().includes(q) ||
        (c.subjectName ?? "").toLowerCase().includes(q) ||
        (c.lastMessagePreview ?? "").toLowerCase().includes(q),
    );
  }, [conversations, query]);

  if (!isAuthed) {
    return (
      <AppScreen>
        <AppHeader title="Messages" showBack={false} />
        <EmptyState
          icon={<ChatCircleText size={32} color={colors.brand500} />}
          title="Sign in to view messages"
          message="Direct chats with local shops, service pros, and street neighbours appear here."
          action={
            <Button title="Sign in" onPress={() => navigation.navigate("PhoneEntry")} />
          }
        />
      </AppScreen>
    );
  }

  return (
    <AppScreen
      refreshing={loading}
      onRefresh={reload}
      contentStyle={{ paddingBottom: spacing.xxxl }}
    >
      <AppHeader
        title="Messages"
        subtitle={activeContext.type !== "customer" ? activeContext.name : undefined}
        showBack={navigation.canGoBack()}
        right={
          <TouchableOpacity
            onPress={() => navigation.navigate("Notifications")}
            style={styles.iconBtn}
            hitSlop={8}
          >
            <Bell size={20} color={colors.ink700} weight="bold" />
          </TouchableOpacity>
        }
      />

      <View style={styles.sectionPad}>
        {activeContext.type === "business" || activeContext.type === "provider" ? (
          <ChipRow
            options={[
              { value: "CONTEXT", label: `${activeContext.name} inbox` },
              { value: "ALL", label: "All chats" },
            ]}
            value={scopeMode}
            onChange={setScopeMode}
            style={{ marginBottom: spacing.sm }}
          />
        ) : null}

        <InputField
          placeholder="Search conversations or listings…"
          value={query}
          onChangeText={setQuery}
          style={{ marginBottom: spacing.md }}
        />

        {loading && !conversations ? <LoadingView label="Loading chats…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {!loading && !error && filtered.length === 0 ? (
          <EmptyState
            icon={<ChatCircleText size={32} color={colors.ink400} />}
            title={query.trim() ? "No matching chats" : "No messages yet"}
            message={
              query.trim()
                ? "Try a different person or shop name."
                : "Start a chat from any local shop, provider profile, or street request."
            }
          />
        ) : null}

        {filtered.map((conv) => {
          const isMeA = conv.otherUser?.id !== conv.participantA;
          const unread = isMeA ? conv.hasUnreadA : conv.hasUnreadB;
          const displayName = conv.otherUser?.name || conv.subjectName || "Chat";
          return (
            <TouchableOpacity
              key={conv.id}
              activeOpacity={0.85}
              onPress={() =>
                navigation.navigate("ChatThread", {
                  conversationId: conv.id,
                  title: displayName,
                })
              }
            >
              <Card style={[styles.convCard, unread && styles.convCardUnread]}>
                <View style={styles.rowStart}>
                  <Avatar name={displayName} uri={conv.otherUser?.avatar || conv.subjectAvatar} size={46} />
                  <View style={styles.convMeta}>
                    <View style={styles.rowBetween}>
                      <Text style={[typography.h3, unread && { fontWeight: "800" }]} numberOfLines={1}>
                        {displayName}
                      </Text>
                      <Text style={styles.timeText}>
                        {conv.lastMessageAt ? relativeTime(conv.lastMessageAt) : ""}
                      </Text>
                    </View>
                    {conv.subjectName && conv.otherUser?.name !== conv.subjectName ? (
                      <Text style={styles.subjectTag} numberOfLines={1}>
                        Re: {conv.subjectName}
                      </Text>
                    ) : null}
                    <View style={[styles.rowBetween, { marginTop: 2 }]}>
                      <Text
                        style={[styles.previewText, unread && { color: colors.ink900, fontWeight: "600" }]}
                        numberOfLines={1}
                      >
                        {conv.lastMessagePreview || "Tap to open chat"}
                      </Text>
                      {unread ? <View style={styles.unreadDot} /> : null}
                    </View>
                  </View>
                </View>
              </Card>
            </TouchableOpacity>
          );
        })}
      </View>
    </AppScreen>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 2. ChatThreadScreen
 * ────────────────────────────────────────────────────────────────────────── */

function LiveLocationBubble({ shareId }: { shareId: string }) {
  const { data: share, loading, reload } = useApi<LiveShareView | null>(
    () => emergencyService.getShare(shareId),
    [shareId],
  );

  if (loading && !share) {
    return (
      <View style={styles.liveCard}>
        <Text style={styles.liveCardTitle}>Live Location Share</Text>
        <Text style={styles.liveCardSub}>Fetching current coordinates…</Text>
      </View>
    );
  }

  if (!share) {
    return (
      <View style={styles.liveCard}>
        <Text style={styles.liveCardTitle}>Live Location Share</Text>
        <Text style={styles.liveCardSub}>Session unavailable</Text>
      </View>
    );
  }

  return (
    <View style={styles.liveCard}>
      <View style={styles.rowBetween}>
        <View style={styles.rowStart}>
          <MapPin size={16} color={share.status === "ACTIVE" ? colors.green500 : colors.ink500} weight="fill" />
          <Text style={styles.liveCardTitle}>
            {share.status === "ACTIVE" ? `${share.sharerName} is sharing live` : "Live share ended"}
          </Text>
        </View>
        <BadgePill
          label={share.status === "ACTIVE" ? "LIVE" : "ENDED"}
          tone={share.status === "ACTIVE" ? "success" : "neutral"}
        />
      </View>
      {share.lat != null && share.lng != null ? (
        <View style={{ marginTop: spacing.xs, gap: spacing.xs }}>
          <Text style={styles.liveCardSub}>
            {share.lat.toFixed(5)}, {share.lng.toFixed(5)}
          </Text>
          <View style={styles.rowStart}>
            <Button
              title="Open Map"
              size="sm"
              variant="secondary"
              onPress={() =>
                openExternalUrl(`https://www.openstreetmap.org/?mlat=${share.lat}&mlon=${share.lng}#map=16/${share.lat}/${share.lng}`)
              }
            />
            <Button title="Refresh" size="sm" variant="ghost" onPress={reload} />
          </View>
        </View>
      ) : (
        <Text style={styles.liveCardSub}>Waiting for GPS fix…</Text>
      )}
    </View>
  );
}

export function ChatThreadScreen({ route, navigation }: { route: any; navigation: any }) {
  const { conversationId: paramConvId, recipientUserId, subject, title: initialTitle } = route.params ?? {};
  const { user, activeContext, showToast } = useApp();

  const [conv, setConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasOlder, setHasOlder] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);

  const typingHandleRef = useRef<{ send: (uid: string) => void; unsubscribe: () => void } | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flatListRef = useRef<FlatList<Message> | null>(null);

  const loadThread = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let resolvedConv: Conversation | undefined;
      if (paramConvId) {
        const list = await chatService.conversations();
        resolvedConv = list.find((c) => c.id === paramConvId);
      } else if (recipientUserId) {
        resolvedConv = await chatService.getOrCreate(recipientUserId, subject);
      }

      if (!resolvedConv) {
        throw new Error("Conversation not found.");
      }
      setConv(resolvedConv);
      const msgs = await chatService.messages(resolvedConv.id);
      setMessages(msgs);
      setHasOlder(msgs.length >= 50);
      chatService.markRead(resolvedConv.id, resolvedConv).catch(() => {});
    } catch (e: any) {
      setError(e?.message || "Failed to load conversation.");
    } finally {
      setLoading(false);
    }
  }, [paramConvId, recipientUserId, subject]);

  useEffect(() => {
    loadThread();
  }, [loadThread]);

  useEffect(() => {
    if (!conv?.id) return;
    const unsubMsg = chatService.subscribe(conv.id, (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (msg.senderId !== user.id) {
        chatService.markRead(conv.id, conv).catch(() => {});
      }
    });

    const typing = chatService.connectTyping(conv.id, (uid) => {
      if (uid === user.id) return;
      setPeerTyping(true);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => setPeerTyping(false), 3000);
    });
    typingHandleRef.current = typing;

    return () => {
      unsubMsg();
      typing.unsubscribe();
      typingHandleRef.current = null;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [conv?.id, user.id, conv]);

  const loadOlder = async () => {
    if (!conv || loadingOlder || messages.length === 0) return;
    setLoadingOlder(true);
    try {
      const oldest = messages[0];
      const older = await chatService.messages(conv.id, oldest.createdAt);
      if (older.length < 50) setHasOlder(false);
      if (older.length > 0) {
        setMessages((prev) => {
          const existing = new Set(prev.map((m) => m.id));
          return [...older.filter((m) => !existing.has(m.id)), ...prev];
        });
      }
    } catch (e: any) {
      showToast(e?.message || "Could not load older messages");
    } finally {
      setLoadingOlder(false);
    }
  };

  const buildSenderExtra = () => {
    if (activeContext.type === "business" && activeContext.id) {
      return {
        senderRole: conv?.subjectOwnerId === user.id ? "business_owner" : "business_agent",
        entityId: activeContext.id,
        entityName: activeContext.name,
        staffAlias: user.alias || user.name,
      };
    }
    if (activeContext.type === "provider" && activeContext.id) {
      return {
        senderRole: "provider",
        entityId: activeContext.id,
        entityName: activeContext.name,
      };
    }
    if (activeContext.type === "delivery") {
      return { senderRole: "rider" };
    }
    return { senderRole: "customer" };
  };

  const sendText = async () => {
    const text = draft.trim();
    if (!conv || !text || sending) return;
    setSending(true);
    try {
      const sent = await chatService.send(conv.id, text, conv, undefined, buildSenderExtra());
      setDraft("");
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (e: any) {
      showToast(e?.message || "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  const pickAndSendImage = async (fromCamera = false) => {
    if (!conv || uploadingPhoto) return;
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showToast(fromCamera ? "Camera permission is needed" : "Gallery permission is needed to attach photos");
      return;
    }
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.78 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.78 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    const asset = res.assets[0];
    setUploadingPhoto(true);
    try {
      const publicUrl = await uploadService.upload(
        { uri: asset.uri, type: asset.mimeType || "image/jpeg", name: asset.fileName || "chat.jpg" },
        "chat",
      );
      const sent = await chatService.send(conv.id, draft.trim(), conv, publicUrl, buildSenderExtra());
      setDraft("");
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
    } catch (e: any) {
      showToast(e?.message || "Could not send photo");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const headerTitle = conv?.otherUser?.name || conv?.subjectName || initialTitle || "Chat";

  const openSafetyMenu = () => {
    const counterpartId = conv?.otherUser?.id;
    if (!counterpartId) return;
    Alert.alert("Chat options", headerTitle, [
      {
        text: "View profile",
        onPress: () => {
          if (conv?.subjectType === "business" && conv.subjectId && conv.otherUser?.kind === "business") {
            navigation.navigate("BusinessDetail", { businessId: conv.subjectId });
          } else if (conv?.subjectType === "provider" && conv.subjectId && conv.otherUser?.kind === "provider") {
            navigation.navigate("ProviderDetail", { providerId: conv.subjectId });
          } else {
            navigation.navigate("PublicProfile", { userId: counterpartId });
          }
        },
      },
      {
        text: "Report user",
        onPress: async () => {
          await adminService.submitReport({
            targetType: "USER",
            targetId: counterpartId,
            targetName: headerTitle,
            reason: "Reported from chat",
          });
          showToast("Report submitted for review");
        },
      },
      {
        text: "Block user",
        style: "destructive",
        onPress: async () => {
          await socialService.blockUser(counterpartId);
          showToast("User blocked");
          navigation.goBack();
        },
      },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <AppHeader
        title={headerTitle}
        subtitle={peerTyping ? "Typing…" : conv?.subjectName ? `About ${conv.subjectName}` : undefined}
        right={
          <TouchableOpacity onPress={openSafetyMenu} style={styles.iconBtn} hitSlop={8}>
            <WarningCircle size={20} color={colors.ink700} weight="bold" />
          </TouchableOpacity>
        }
      />

      {loading ? (
        <LoadingView label="Opening conversation…" />
      ) : error ? (
        <ErrorView message={error} onRetry={loadThread} />
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
        >
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.threadList}
            ListHeaderComponent={
              hasOlder && messages.length > 0 ? (
                <TouchableOpacity
                  onPress={loadOlder}
                  disabled={loadingOlder}
                  style={styles.loadOlderBtn}
                >
                  <Text style={styles.loadOlderText}>
                    {loadingOlder ? "Loading older messages…" : "Load older messages"}
                  </Text>
                </TouchableOpacity>
              ) : undefined
            }
            renderItem={({ item }) => {
              const mine = item.senderId === user.id;
              return (
                <View style={[styles.bubbleRow, mine ? styles.bubbleRowMine : styles.bubbleRowPeer]}>
                  <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubblePeer]}>
                    {!mine && item.entityName ? (
                      <Text style={styles.bubbleSenderLabel}>
                        {item.entityName}
                        {item.staffAlias ? ` · ${item.staffAlias}` : ""}
                      </Text>
                    ) : null}

                    {item.kind === "STORY_REPLY" && item.meta?.imageUrl ? (
                      <View style={styles.storyQuote}>
                        <Image source={{ uri: String(item.meta.imageUrl) }} style={styles.storyQuoteImg} />
                        <Text style={styles.storyQuoteText} numberOfLines={2}>
                          Replied to story{item.meta.caption ? `: ${String(item.meta.caption)}` : ""}
                        </Text>
                      </View>
                    ) : null}

                    {item.kind === "LIVE_LOCATION" && item.meta?.share_id ? (
                      <LiveLocationBubble shareId={String(item.meta.share_id)} />
                    ) : null}

                    {item.imageUrl ? (
                      <Image source={{ uri: item.imageUrl }} style={styles.chatImage} resizeMode="cover" />
                    ) : null}

                    {item.body ? (
                      <Text style={[styles.bubbleText, mine && { color: "#ffffff" }]}>
                        {item.body}
                      </Text>
                    ) : null}

                    <Text style={[styles.bubbleTime, mine && { color: "rgba(255,255,255,0.75)" }]}>
                      {relativeTime(item.createdAt)}
                    </Text>
                  </View>
                </View>
              );
            }}
            ListEmptyComponent={
              <EmptyState
                icon={<ChatCircleText size={28} color={colors.ink400} />}
                title="Say hello"
                message="Messages here are realtime and visible only to participants."
              />
            }
          />

          <View style={styles.attributionBar}>
            <Text style={styles.attributionText} numberOfLines={1}>
              {activeContext.type === "customer"
                ? `Replying as ${user.alias ? `@${user.alias}` : user.name || "Personal"}`
                : `Replying as ${activeContext.name || activeContext.type}`}
            </Text>
            <BadgePill
              label={activeContext.type === "customer" ? "Personal" : activeContext.type.toUpperCase()}
              tone={activeContext.type === "customer" ? "neutral" : "brand"}
            />
          </View>

          <View style={styles.composeBar}>
            <TouchableOpacity
              onPress={() => void pickAndSendImage(true)}
              disabled={uploadingPhoto}
              style={styles.attachBtn}
              accessibilityLabel="Take photo"
            >
              <Camera size={22} color={colors.ink700} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void pickAndSendImage(false)}
              disabled={uploadingPhoto}
              style={styles.attachBtn}
              accessibilityLabel="Attach from gallery"
            >
              {uploadingPhoto ? (
                <ActivityIndicator size="small" color={colors.brand600} />
              ) : (
                <ImageIcon size={22} color={colors.ink700} />
              )}
            </TouchableOpacity>
            <TextInput
              style={styles.composeInput}
              placeholder="Write a message…"
              placeholderTextColor={colors.ink400}
              value={draft}
              onChangeText={(txt) => {
                setDraft(txt);
                if (user.id) typingHandleRef.current?.send(user.id);
              }}
              multiline
              maxLength={2000}
            />
            <TouchableOpacity
              onPress={sendText}
              disabled={!draft.trim() || sending}
              style={[styles.sendBtn, (!draft.trim() || sending) && { opacity: 0.45 }]}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <PaperPlaneRight size={18} color="#fff" weight="fill" />
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * 3. NotificationsScreen
 * ────────────────────────────────────────────────────────────────────────── */

export function NotificationsScreen({ navigation }: { navigation: any }) {
  const { user, activeContext, setContext, attemptSwitchContext, refreshNotifBadges, showToast } = useApp();
  const [pendingNotifSwitch, setPendingNotifSwitch] = useState<{ notif: AppNotification; part: Part } | null>(null);

  const [scopeTab, setScopeTab] = useState<"ALL" | "CUSTOMER" | "BUSINESS" | "PROVIDER" | "DELIVERY">(
    activeContext.type === "business"
      ? "BUSINESS"
      : activeContext.type === "provider"
        ? "PROVIDER"
        : activeContext.type === "delivery"
          ? "DELIVERY"
          : "ALL",
  );
  const [items, setItems] = useState<AppNotification[]>([]);
  const [breakdown, setBreakdown] = useState<UnreadBreakdown | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedScope: NotifScope | undefined = useMemo(() => {
    if (scopeTab === "ALL") return undefined;
    if (scopeTab === "BUSINESS") return { scope: "BUSINESS", id: activeContext.id ?? undefined };
    if (scopeTab === "PROVIDER") return { scope: "PROVIDER", id: activeContext.id ?? undefined };
    return { scope: scopeTab };
  }, [scopeTab, activeContext.id]);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, counts] = await Promise.all([
        notificationService.list(resolvedScope),
        notificationService.getUnreadBreakdown(),
      ]);
      setItems(list);
      setHasMore(list.length >= NOTIFICATION_PAGE_SIZE);
      setBreakdown(counts);
    } catch (e: any) {
      setError(e?.message || "Failed to load notifications");
    } finally {
      setLoading(false);
    }
  }, [resolvedScope]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const loadOlder = async () => {
    if (loadingMore || items.length === 0) return;
    setLoadingMore(true);
    try {
      const tail = items[items.length - 1];
      const older = await notificationService.list(resolvedScope, {
        id: tail.id,
        createdAt: tail.createdAt,
      });
      setItems((prev) => {
        const seen = new Set(prev.map((n) => n.id));
        return [...prev, ...older.filter((n) => !seen.has(n.id))];
      });
      setHasMore(older.length >= NOTIFICATION_PAGE_SIZE);
    } catch (e: any) {
      showToast(e?.message || "Could not load older notifications");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllRead(resolvedScope);
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      refreshNotifBadges();
      loadNotifications();
      showToast("Marked all as read");
    } catch (e: any) {
      showToast(e?.message || "Could not mark all read");
    }
  };

  const handleOpen = async (n: AppNotification) => {
    if (!n.isRead) {
      setItems((prev) => prev.map((it) => (it.id === n.id ? { ...it, isRead: true } : it)));
      notificationService.markRead(n.id).then(refreshNotifBadges).catch(() => {});
    }
    if (n.deepLink) {
      const targetPart = switchTarget(activeContext, n.deepLink);
      if (targetPart) {
        setPendingNotifSwitch({ notif: n, part: targetPart });
        return;
      }
      navigateFromDeepLink(navigation, n.deepLink);
    }
  };

  const confirmPartSwitch = () => {
    if (!pendingNotifSwitch) return;
    const { notif, part } = pendingNotifSwitch;
    const dest = notif.deepLink || "/notifications";
    setPendingNotifSwitch(null);
    if (part.type === "customer") {
      setContext({ type: "customer", id: null, name: user.name || "Personal" });
      navigateFromDeepLink(navigation, dest);
      return;
    }
    const targetName =
      part.type === "delivery"
        ? "Delivery Duty"
        : notif.metadata?.actorName || (part.type === "business" ? "Business" : "Provider");
    const targetId = part.type === "business" || part.type === "provider" ? part.id : null;
    const immediate = attemptSwitchContext({ type: part.type, id: targetId, name: targetName }, dest);
    if (immediate) {
      navigateFromDeepLink(navigation, dest);
    }
  };

  const handleRemove = async (id: string) => {
    setItems((prev) => prev.filter((n) => n.id !== id));
    try {
      await notificationService.remove(id);
      refreshNotifBadges();
    } catch (e: any) {
      showToast(e?.message || "Failed to remove notification");
      loadNotifications();
    }
  };

  const scopeOptions: { value: typeof scopeTab; label: string }[] = [
    { value: "ALL", label: `All (${breakdown?.all ?? 0})` },
    { value: "CUSTOMER", label: `Personal (${breakdown?.personal ?? 0})` },
    ...(activeContext.type === "business" ? [{ value: "BUSINESS" as const, label: "Business" }] : []),
    ...(activeContext.type === "provider" ? [{ value: "PROVIDER" as const, label: "Provider" }] : []),
    { value: "DELIVERY", label: `Delivery (${breakdown?.delivery ?? 0})` },
  ];

  return (
    <AppScreen
      refreshing={loading}
      onRefresh={loadNotifications}
      contentStyle={{ paddingBottom: spacing.xxxl }}
    >
      <AppHeader
        title="Notifications"
        right={
          <TouchableOpacity onPress={handleMarkAllRead} style={styles.iconBtn} hitSlop={8}>
            <Checks size={20} color={colors.brand600} weight="bold" />
          </TouchableOpacity>
        }
      />

      <View style={styles.sectionPad}>
        <ChipRow
          options={scopeOptions}
          value={scopeTab}
          onChange={setScopeTab}
          style={{ marginBottom: spacing.md }}
        />

        {loading && items.length === 0 ? <LoadingView label="Loading notifications…" /> : null}
        {error ? <ErrorView message={error} onRetry={loadNotifications} /> : null}

        {!loading && !error && items.length === 0 ? (
          <EmptyState
            icon={<Bell size={32} color={colors.ink400} />}
            title="You're all caught up"
            message="Updates about bookings, queues, community replies, and deliveries land here."
          />
        ) : null}

        {items.map((n) => {
          const pill = distinctPill(n.title, n.metadata?.statusPill);
          const actorInitials = initialsOf(n.metadata?.actorName);
          const variant: IconBadgeVariant =
            String(n.type || "").includes("DELIVERY")
              ? "cyan"
              : String(n.type || "").includes("PAYMENT")
                ? "emerald"
                : String(n.type || "").includes("QUEUE") || String(n.type || "").includes("PROPOSAL")
                  ? "sunset"
                  : String(n.type || "").includes("LOCATION") || String(n.type || "").includes("SAFETY")
                    ? "amber"
                    : "violet";
          return (
            <Card key={n.id} style={[styles.notifCard, !n.isRead && styles.notifUnread]}>
              {n.metadata?.avatarUrl || actorInitials ? (
                <Avatar uri={n.metadata?.avatarUrl} name={n.metadata?.actorName || n.title} size={36} />
              ) : (
                <ActionIconBadge icon={Bell} variant={variant} size="sm" />
              )}
              <TouchableOpacity activeOpacity={0.85} onPress={() => handleOpen(n)} style={styles.flex}>
                <View style={styles.rowBetween}>
                  <Text style={[typography.h3, { flex: 1 }, !n.isRead && { fontWeight: "800" }]} numberOfLines={1}>
                    {n.title}
                  </Text>
                  <Text style={styles.timeText}>{n.time}</Text>
                </View>
                <Text style={styles.notifBody}>{n.body}</Text>
                {pill ? (
                  <View style={{ marginTop: spacing.xs, alignSelf: "flex-start" }}>
                    <BadgePill label={String(pill)} tone="brand" />
                  </View>
                ) : null}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleRemove(n.id)} style={styles.removeBtn} hitSlop={8}>
                <Trash size={16} color={colors.ink400} />
              </TouchableOpacity>
            </Card>
          );
        })}

        {hasMore ? (
          <Button
            title={loadingMore ? "Loading…" : "Load older notifications"}
            variant="secondary"
            loading={loadingMore}
            onPress={loadOlder}
            style={{ marginTop: spacing.md }}
          />
        ) : null}
      </View>
      <PartSwitchSheet
        visible={Boolean(pendingNotifSwitch)}
        targetPart={pendingNotifSwitch?.part ?? null}
        targetName={pendingNotifSwitch?.notif.metadata?.actorName}
        onConfirm={confirmPartSwitch}
        onCancel={() => setPendingNotifSwitch(null)}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  sectionPad: { padding: spacing.lg },
  iconBtn: { padding: 6, borderRadius: radii.full, backgroundColor: colors.bgMuted },
  rowStart: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  convCard: { marginBottom: spacing.sm, padding: spacing.md },
  convCardUnread: { borderColor: colors.brand500, backgroundColor: colors.brand50 },
  convMeta: { flex: 1, minWidth: 0 },
  timeText: { fontSize: 12, color: colors.ink400 },
  subjectTag: { fontSize: 12, color: colors.brand600, fontWeight: "600", marginTop: 1 },
  previewText: { fontSize: 13, color: colors.ink500, flex: 1 },
  unreadDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.brand500 },
  threadList: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.sm },
  loadOlderBtn: { alignSelf: "center", paddingVertical: spacing.xs, paddingHorizontal: spacing.md },
  loadOlderText: { color: colors.brand600, fontSize: 13, fontWeight: "600" },
  bubbleRow: { flexDirection: "row", marginVertical: 2 },
  bubbleRowMine: { justifyContent: "flex-end" },
  bubbleRowPeer: { justifyContent: "flex-start" },
  bubble: {
    maxWidth: "82%",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.lg,
  },
  bubbleMine: { backgroundColor: colors.brand600, borderBottomRightRadius: 4 },
  bubblePeer: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 4 },
  bubbleSenderLabel: { fontSize: 11, fontWeight: "700", color: colors.brand600, marginBottom: 2 },
  bubbleText: { fontSize: 14, color: colors.ink900, lineHeight: 20 },
  bubbleTime: { fontSize: 10, color: colors.ink400, marginTop: 4, alignSelf: "flex-end" },
  chatImage: { width: 210, height: 160, borderRadius: radii.md, marginBottom: spacing.xs },
  storyQuote: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: "rgba(0,0,0,0.08)",
    padding: spacing.xs,
    borderRadius: radii.sm,
    marginBottom: spacing.xs,
  },
  storyQuoteImg: { width: 32, height: 32, borderRadius: 4 },
  storyQuoteText: { fontSize: 11, color: colors.ink700, flex: 1 },
  liveCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: spacing.xs,
  },
  liveCardTitle: { fontSize: 13, fontWeight: "700", color: colors.ink900 },
  liveCardSub: { fontSize: 12, color: colors.ink600, marginTop: 2 },
  composeBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.xs,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  attachBtn: { padding: spacing.sm },
  composeInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 110,
    backgroundColor: colors.bgMuted,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    fontSize: 14,
    color: colors.ink900,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brand600,
    alignItems: "center",
    justifyContent: "center",
  },
  notifCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    marginBottom: spacing.sm,
    padding: spacing.md,
  },
  notifUnread: { borderColor: colors.brand500, backgroundColor: colors.brand50 },
  notifBody: { fontSize: 13, color: colors.ink600, marginTop: 4, lineHeight: 19 },
  removeBtn: { padding: 4 },
  attributionBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.brand50,
    borderTopWidth: 1,
    borderTopColor: colors.brand150,
  },
  attributionText: { fontSize: 11.5, fontWeight: "700", color: colors.brand700, flex: 1 },
});
