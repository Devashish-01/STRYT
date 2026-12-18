import { Fragment, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSmartBack } from "@/hooks/useSmartBack";
import { ArrowLeft, Send, Phone, Image as ImageIcon, Check, DotsThree, Flag, Ban, Store, MapPin } from "@/components/Icons";
import PreSendAttributionBar, { type ChatReplyingPersona } from "@/components/chat/PreSendAttributionBar";
import { chatService, inboxScopeFor, MESSAGE_PAGE_SIZE } from "@/services/engagement/chatService";
import { uploadService, isTrustedStorageImageUrl } from "@/services/core/uploadService";
import { socialService } from "@/services/engagement/socialService";
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { SafeImg, EmptyState } from "@/components/common";
import { Skeleton } from "@/components/states";
import { useApp } from "@/store";
import LiveLocationCard from "@/features/live-share/LiveLocationCard";
import ShareLocationSheet from "@/components/chat/ShareLocationSheet";
import LocationMessageCard from "@/components/chat/LocationMessageCard";
import { LOCATION_KIND, readLocationMeta, type LocationMeta } from "@/components/chat/locationMessage";
import { businessService } from "@/services/marketplace/businessService";
import ReportSheet from "@/components/ReportSheet";
import PhotoViewer from "@/components/PhotoViewer";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { Message, Conversation } from "@/types";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/errorMessage";
import { aliasName } from "@/lib/publicName";

/** Messages from the same person within this window read as one group: one timestamp, tighter spacing. */
const GROUP_WINDOW_MS = 5 * 60 * 1000;
const dayKey = (iso: string) => new Date(iso).toDateString();
function dayLabel(iso: string, t: (k: string) => string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return t("chat_today");
  if (d.toDateString() === yesterday.toDateString()) return t("chat_yesterday");
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

const TYPING_THROTTLE_MS = 2000;
const TYPING_HIDE_MS = 3000;

export default function ChatThread() {
  const { id = "" } = useParams();
  const { user } = useApp();
  return <ChatThreadContent key={JSON.stringify([user.id, id])} id={id} />;
}

function ChatThreadContent({ id }: { id: string }) {
  const nav = useNavigate();
  const goBack = useSmartBack("/chats");
  const { t } = useI18n();
  const { user, setChatUnread, showToast, ownedBusinessIds, delegatedBusinessIds, ownedProviderId } = useApp();
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  // Realtime, not plain useQuery — otherwise the other side marking this
  // thread read while both of you have it open never updates your own
  // "Seen" checkmark until you leave and reopen the screen. Same table/hook
  // ConversationList.tsx already uses for its own unread badges.
  const { data: convs, refetch: refetchConvs } = useQueryWithRealtime(
    () => chatService.conversations(undefined, delegatedBusinessIds),
    "conversations",
    [user.id, delegatedBusinessIds.join(",")],
    undefined,
    `chat:conversations:${user.id}:`,
  );
  const conv: Conversation | undefined = (convs ?? []).find((c) => c.id === id);
  // The list may first come from cache, which can predate a thread created a moment ago. Only a fetched list
  // (a new array, or the first one when nothing was cached) can prove the thread doesn't exist.
  const firstConvs = useRef(convs);
  const convsFresh = convs !== undefined && (firstConvs.current === undefined || convs !== firstConvs.current);

  const isReplyingAsBusiness = Boolean(
    conv?.subjectType === "business" &&
      (conv.subjectOwnerId === user.id ||
        ownedBusinessIds.includes(conv.subjectId ?? "") ||
        delegatedBusinessIds.includes(conv.subjectId ?? "")),
  );
  const safeStaffLabel = aliasName(
    { alias: user.alias, name: user.name, showNamePublicly: user.showNamePublicly },
    "",
  ) || undefined;
  const isReplyingAsProvider = Boolean(conv?.subjectType === "provider" && (conv.subjectOwnerId === user.id || ownedProviderId === conv.subjectId));
  const [replyingPersona, setReplyingPersona] = useState<ChatReplyingPersona>("personal");

  useEffect(() => {
    if (isReplyingAsBusiness) {
      setReplyingPersona("business");
    } else if (isReplyingAsProvider) {
      setReplyingPersona("provider");
    } else {
      setReplyingPersona("personal");
    }
  }, [isReplyingAsBusiness, isReplyingAsProvider]);

  const { data: initial, loading } = useQuery(() => chatService.messages(id), [id, user.id], `chat:messages:${user.id}:${id}`);
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState("");
  // Auto-grow leaves an inline height behind; shrink back to one line once the draft is empty (after sending).
  useEffect(() => { if (!body && composerRef.current) composerRef.current.style.height = "44px"; }, [body]);
  const [sending, setSending] = useState(false);
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);
  const [activePhoto, setActivePhoto] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [reporting, setReporting] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  // A long thread loads its most recent page and walks backwards from there (C8).
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [noEarlier, setNoEarlier] = useState(false);

  async function loadEarlier() {
    const oldest = messages[0];
    if (!oldest || loadingEarlier) return;
    setLoadingEarlier(true);
    try {
      const page = await chatService.messages(id, oldest.createdAt);
      if (page.length < MESSAGE_PAGE_SIZE) setNoEarlier(true);
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...page.filter((m) => !seen.has(m.id)), ...prev];
      });
    } catch {
      showToast("Couldn't load earlier messages");
    } finally {
      setLoadingEarlier(false);
    }
  }

  const typingRef = useRef<{ send: (uid: string) => void; unsubscribe: () => void } | null>(null);
  const lastTypingSentRef = useRef(0);
  const typingHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const other = conv?.otherUser;

  // Seed messages from the query result.
  useEffect(() => {
    if (initial) setMessages((previous) => {
      const byId = new Map(previous.map((message) => [message.id, message]));
      for (const message of initial) byId.set(message.id, message);
      return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
  }, [initial]);

  // Check if other user is blocked
  useEffect(() => {
    if (!other?.id) return;
    socialService.hasBlocked(other.id).then(setIsBlocked).catch(() => {});
  }, [other?.id]);

  // The effect below must run once per open thread, not once per conversations refetch: it used to depend on the
  // `conv` object, which is new on every refetch — markRead → refetch → new conv → markRead… (~45 requests/second,
  // realtime re-subscribed each time; E2E-013). It reads the latest conversation through this ref instead.
  const convRef = useRef<Conversation | undefined>(conv);
  convRef.current = conv;
  const convReady = !!conv;

  // Mark as read + subscribe to realtime (messages + typing) when conv is available.
  useEffect(() => {
    const conv = convRef.current;
    if (!conv) return;
    chatService.markRead(id, conv).then(() => {
      const scope = inboxScopeFor(conv, user.id, delegatedBusinessIds);
      if (scope.scope === "CUSTOMER") {
        chatService.totalUnread({ scope: "CUSTOMER", teamEntityIds: delegatedBusinessIds }).then(setChatUnread);
      }
      refetchConvs();
    });

    const unsub = chatService.subscribe(id, (msg) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      // In-thread real-time message read auto-acknowledgment
      const latest = convRef.current;
      if (msg.senderId !== user.id && latest) {
        void chatService.markRead(id, latest).then(() => {
          const latestScope = inboxScopeFor(latest, user.id, delegatedBusinessIds);
          if (latestScope.scope === "CUSTOMER") {
            void chatService.totalUnread({ scope: "CUSTOMER", teamEntityIds: delegatedBusinessIds }).then(setChatUnread);
          }
        });
      }
    });

    const typing = chatService.connectTyping(id, (uid) => {
      if (uid === user.id) return;
      setOtherTyping(true);
      if (typingHideTimer.current) clearTimeout(typingHideTimer.current);
      typingHideTimer.current = setTimeout(() => setOtherTyping(false), TYPING_HIDE_MS);
    });
    typingRef.current = typing;

    return () => {
      unsub();
      typing.unsubscribe();
      if (typingHideTimer.current) clearTimeout(typingHideTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, convReady, user.id, setChatUnread]);

  // Auto-scroll to bottom on new message.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, otherTyping]);

  function notifyTyping() {
    const now = Date.now();
    if (now - lastTypingSentRef.current < TYPING_THROTTLE_MS) return;
    lastTypingSentRef.current = now;
    typingRef.current?.send(user.id);
  }

  async function pickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingImage(true);
    try {
      setPendingImage(await uploadService.upload(file, "chat"));
    } catch {
      showToast("Failed to upload photo");
    } finally {
      setUploadingImage(false);
    }
  }

  const [locationOpen, setLocationOpen] = useState(false);
  // Replying as the shop: its saved location can be sent as well as the phone's current one.
  const shopId = replyingPersona === "business" ? conv?.subjectId ?? undefined : undefined;
  const { data: shopRow } = useQuery(
    () => (shopId ? businessService.get(shopId) : Promise.resolve(undefined)),
    [shopId],
    shopId ? `chat:shop-location:${shopId}` : undefined,
  );
  const shopLocation = shopRow && Number.isFinite(shopRow.lat) && Number.isFinite(shopRow.lng) && !(shopRow.lat === 0 && shopRow.lng === 0)
    ? { name: shopRow.name, address: shopRow.addressLine1, lat: shopRow.lat, lng: shopRow.lng }
    : null;

  /** Sends one location card. The body is the plain-text fallback that notifications and older apps show. */
  async function sendLocation(meta: LocationMeta) {
    if (!conv || isBlocked) return;
    const extraAttribution = replyingPersona !== "personal" ? {
      senderRole: replyingPersona === "business" ? ("business_agent" as const) : ("provider" as const),
      entityId: conv.subjectId ?? undefined,
      entityName: conv.subjectName ?? undefined,
      staffAlias: safeStaffLabel,
    } : undefined;
    try {
      const msg = await chatService.send(id, t("chat_loc_preview"), conv, undefined, {
        ...(extraAttribution ?? {}),
        kind: LOCATION_KIND,
        meta: meta as unknown as Record<string, unknown>,
      });
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      setLocationOpen(false);
    } catch (e) {
      showToast(errorMessage(e, t("chat_loc_err_send")));
      throw e;
    }
  }

  async function send() {
    if ((!body.trim() && !pendingImage) || !conv || isBlocked) return;
    setSending(true);
    const text = body.trim();
    const image = pendingImage ?? undefined;
    setBody("");
    setPendingImage(null);

    const extraAttribution = replyingPersona !== "personal" ? {
      senderRole: replyingPersona === "business" ? ("business_agent" as const) : ("provider" as const),
      entityId: conv.subjectId ?? undefined,
      entityName: conv.subjectName ?? undefined,
      staffAlias: safeStaffLabel,
    } : undefined;

    const tempId = `optimistic-${Date.now()}`;
    const optimisticMsg: Message = {
      id: tempId,
      conversationId: id,
      senderId: user.id,
      body: text,
      imageUrl: image,
      createdAt: new Date().toISOString(),
      senderRole: extraAttribution?.senderRole,
      entityId: extraAttribution?.entityId,
      entityName: extraAttribution?.entityName,
      staffAlias: extraAttribution?.staffAlias,
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const msg = await chatService.send(id, text, conv, image, extraAttribution);
      setMessages((prev) => prev.some((m) => m.id === msg.id)
        ? prev.filter((m) => m.id !== tempId)
        : prev.map((m) => (m.id === tempId ? msg : m)));
    } catch (e) {
      setBody(text); // restore input on failure
      setPendingImage(image ?? null);
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      showToast(errorMessage(e, "Failed to send message — tap to retry"));
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        menuTriggerRef.current &&
        !menuTriggerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [menuOpen]);

  async function handleBlock() {
    if (!other?.id) return;
    try {
      await socialService.blockUser(other.id);
      setIsBlocked(true);
      showToast(`Blocked ${other.name}`);
    } catch (e) {
      showToast(errorMessage(e, "Failed to block user"));
    } finally {
      setBlockConfirmOpen(false);
    }
  }

  async function toggleBlock() {
    if (!other?.id) return;
    setMenuOpen(false);
    if (isBlocked) {
      try {
        await socialService.unblockUser(other.id);
        setIsBlocked(false);
        showToast(`Unblocked ${other.name}`);
      } catch (e) {
        showToast(errorMessage(e, "Failed to unblock user"));
      }
    } else {
      setBlockConfirmOpen(true);
    }
  }

  const isA = conv ? user.id === conv.participantA : false;
  const otherLastReadAt = conv ? (isA ? conv.lastReadAtB : conv.lastReadAtA) : null;
  const lastMineIdx = [...messages].map((m) => m.senderId === user.id).lastIndexOf(true);
  const seenByOther = otherLastReadAt && lastMineIdx >= 0
    ? new Date(otherLastReadAt).getTime() >= new Date(messages[lastMineIdx].createdAt).getTime()
    : false;

  // A deleted thread or a link to someone else's: say so instead of a composer that silently sends nothing.
  if (!conv && convsFresh) {
    return (
      <div className="screen">
        <header className="appbar">
          <button className="icon-btn" onClick={goBack} aria-label={t("go_back")}><ArrowLeft size={20} /></button>
        </header>
        <EmptyState emoji="💬" title={t("chat_not_found")} text={t("chat_not_found_desc")} />
      </div>
    );
  }

  return (
    <div className="screen" style={{ display: "flex", flexDirection: "column" }}>
      {/* Header */}
      <header className="appbar" style={{ borderBottom: "1px solid var(--line)", flexShrink: 0, position: "relative" }}>
        <button className="icon-btn" onClick={goBack} aria-label={t("go_back")}>
          <ArrowLeft size={20} />
        </button>
        <button
          className="row gap-8 grow"
          style={{ minWidth: 0, background: "none", border: "none", alignItems: "center", textAlign: "left", cursor: other ? "pointer" : "default" }}
          onClick={() => other && nav(other.profilePath)}
          disabled={!other}
        >
          <SafeImg
            src={other?.avatar}
            variant="avatar"
            className="avatar"
            style={{ width: 36, height: 36, marginRight: 2 }}
          />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="semi" style={{ fontSize: 15, lineHeight: 1.2 }}>{other?.name ?? "Chat"}</div>
            {other && <div className="tiny muted" style={{ lineHeight: 1.2 }}>{t("view_profile")}</div>}
          </div>
        </button>

        {other && (
          <div className="row gap-4 center-v" style={{ position: "relative" }}>
            <button
              ref={menuTriggerRef}
              className="icon-btn"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="More options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <DotsThree size={20} />
            </button>

            {menuOpen && (
              <div
                ref={menuRef}
                role="menu"
                aria-label="Conversation options"
                className="card col"
                style={{
                  position: "absolute",
                  top: "100%",
                  right: 0,
                  zIndex: 100,
                  minWidth: 180,
                  padding: "4px 0",
                  background: "var(--surface)",
                  boxShadow: "var(--shadow-md)",
                  border: "1px solid var(--line)",
                  borderRadius: 12,
                }}
              >
                <button
                  role="menuitem"
                  className="row gap-8 center-v small"
                  style={{ minHeight: 44, padding: "10px 14px", background: "none", border: "none", width: "100%", textAlign: "left", cursor: "pointer" }}
                  onClick={() => { setMenuOpen(false); nav(other.profilePath); }}
                >
                  <Phone size={15} /> {other.kind === "business" ? t("chat_view_business") : other.kind === "provider" ? t("chat_view_provider") : "View contact"}
                </button>
                <button
                  role="menuitem"
                  className="row gap-8 center-v small"
                  style={{ minHeight: 44, padding: "10px 14px", background: "none", border: "none", width: "100%", textAlign: "left", cursor: "pointer", color: "var(--red-600)" }}
                  onClick={() => { setMenuOpen(false); setReporting(true); }}
                >
                  <Flag size={15} /> Report chat
                </button>
                <button
                  role="menuitem"
                  className="row gap-8 center-v small"
                  style={{ minHeight: 44, padding: "10px 14px", background: "none", border: "none", width: "100%", textAlign: "left", cursor: "pointer", color: isBlocked ? "var(--green-600)" : "var(--red-600)" }}
                  onClick={toggleBlock}
                >
                  <Ban size={15} /> {isBlocked ? "Unblock user" : "Block user"}
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Messages */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "12px 16px",
          display: "flex",
          flexDirection: "column",
          gap: 2,
          paddingBottom: "calc(90px + var(--safe-area-bottom))",
        }}
      >
        {loading && <Skeleton h={40} />}

        {!loading && !noEarlier && messages.length >= MESSAGE_PAGE_SIZE && (
          <div className="row center" style={{ padding: "4px 0 10px" }}>
            <button className="btn btn-outline btn-sm" disabled={loadingEarlier} onClick={() => void loadEarlier()}>
              {loadingEarlier ? "Loading…" : "Load earlier messages"}
            </button>
          </div>
        )}

        {messages.map((msg, i) => {
          const isMe = msg.senderId === user.id;
          const isLastMine = isMe && i === lastMineIdx;
          const prev = messages[i - 1];
          const next = messages[i + 1];
          const sameGroup = (a?: Message, b?: Message) =>
            !!a && !!b && a.senderId === b.senderId && dayKey(a.createdAt) === dayKey(b.createdAt) &&
            Math.abs(new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) <= GROUP_WINDOW_MS;
          const groupStart = !sameGroup(prev, msg);
          const groupEnd = !sameGroup(msg, next);
          const newDay = !prev || dayKey(prev.createdAt) !== dayKey(msg.createdAt);
          const shareId = msg.kind === "LIVE_LOCATION"
            ? (msg.meta?.share_id ?? msg.meta?.shareId)
            : null;
          return (
            <Fragment key={msg.id}>
            {newDay && <div className="chat-day"><span>{dayLabel(msg.createdAt, t)}</span></div>}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: isMe ? "flex-end" : "flex-start",
                marginTop: groupStart && !newDay ? 10 : 0,
              }}
            >
              {!isMe && (msg.staffAlias || msg.entityName) && groupStart && (
                <div className="tiny semi muted row gap-4 center-v" style={{ marginBottom: 2, paddingLeft: 4 }}>
                  <Store size={11} color="var(--brand-600)" />
                  <span>{msg.entityName || "Store"}</span>
                  {msg.staffAlias && <span style={{ opacity: 0.75 }}>• {msg.staffAlias}</span>}
                </div>
              )}
              {isMe && msg.staffAlias && groupStart && (
                <div className="tiny semi muted row gap-4 center-v" style={{ marginBottom: 2, paddingRight: 4 }}>
                  <span>Sent as {msg.entityName || "Store"} ({msg.staffAlias})</span>
                </div>
              )}
              {shareId ? (
                <LiveLocationCard shareId={shareId} endedHint={(msg.meta?.status) === "ENDED"} />
              ) : readLocationMeta(msg.kind, msg.meta) ? (
                <LocationMessageCard loc={readLocationMeta(msg.kind, msg.meta)!} isMe={isMe} />
              ) : (
                <>
                  {msg.kind === "STORY_REPLY" && (
                    <div className={`chat-story-ref${isMe ? " me" : ""}`}>
                      {typeof msg.meta?.imageUrl === "string" && (isTrustedStorageImageUrl(msg.meta.imageUrl) || msg.meta.imageUrl.startsWith("/")) && (
                        <img src={msg.meta.imageUrl} alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                      )}
                      <span>{isMe ? t("chat_story_reply_you") : t("chat_story_reply_them")}</span>
                    </div>
                  )}
                  {isTrustedStorageImageUrl(msg.imageUrl) && (
                    <img
                      src={msg.imageUrl!}
                      alt=""
                      style={{ maxWidth: "60%", borderRadius: 14, marginBottom: msg.body ? 4 : 0, cursor: "pointer" }}
                      onClick={() => setActivePhoto(msg.imageUrl!)}
                    />
                  )}
                  {msg.body && (
                    <div
                      style={{
                        maxWidth: "75%",
                        padding: "10px 14px",
                        // Only the last bubble of a group carries the tail corner; the rest are fully rounded.
                        borderRadius: groupEnd ? (isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px") : 18,
                        background: isMe ? "var(--brand-600)" : "var(--surface)",
                        border: isMe ? "none" : "1px solid var(--ink-200)",
                        color: isMe ? "var(--white)" : "var(--ink-900)",
                        fontSize: 15,
                        lineHeight: 1.45,
                        wordBreak: "break-word",
                      }}
                    >
                      {msg.body}
                    </div>
                  )}
                </>
              )}
              {(groupEnd || isLastMine) && (
              <span className="tiny muted row gap-4" style={{ marginTop: 3, paddingInline: 4, alignItems: "center" }}>
                {new Date(msg.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                {isLastMine && seenByOther && (
                  <span className="row gap-2" style={{ color: "var(--brand-600)", alignItems: "center" }}>
                    <Check size={12} /> {t("seen")}
                  </span>
                )}
              </span>
              )}
            </div>
            </Fragment>
          );
        })}

        {otherTyping && (
          <div style={{ display: "flex", alignItems: "flex-start" }}>
            <div style={{ padding: "10px 14px", borderRadius: "18px 18px 18px 4px", background: "var(--ink-100)" }}>
              <span className="tiny muted">{t("is_typing").replace("{name}", other?.name ?? "Typing")}</span>
            </div>
          </div>
        )}

        {messages.length === 0 && !loading && (
          <div style={{ textAlign: "center", color: "var(--ink-400)", paddingTop: 40 }}>
            <span style={{ fontSize: 36 }}>👋</span>
            <p className="small muted" style={{ marginTop: 8 }}>{t("say_hello_to").replace("{name}", other?.name ?? "them")}</p>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input bar or blocked notification */}
      {isBlocked ? (
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            background: "var(--surface)",
            borderTop: "1px solid var(--line)",
            padding: "14px 16px calc(14px + var(--safe-area-bottom))",
            textAlign: "center",
          }}
        >
          <span className="small muted">
            You have blocked this user.{" "}
            <button
              type="button"
              className="inline-link semi"
              style={{ color: "var(--brand-600)", background: "none", border: "none", cursor: "pointer", padding: 0 }}
              onClick={toggleBlock}
            >
              Unblock
            </button>{" "}
            to resume messaging.
          </span>
        </div>
      ) : (
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            background: "var(--surface)",
            borderTop: "1px solid var(--line)",
            padding: "10px 12px calc(10px + var(--safe-area-bottom))",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {Boolean(conv?.subjectName && (isReplyingAsBusiness || isReplyingAsProvider)) && (
            <PreSendAttributionBar
              entityName={conv?.subjectName}
              staffAlias={safeStaffLabel}
              persona={replyingPersona}
              onTogglePersona={() =>
                setReplyingPersona((p) =>
                  p === "personal"
                    ? isReplyingAsBusiness
                      ? "business"
                      : "provider"
                    : "personal"
                )
              }
            />
          )}
          {pendingImage && (
            <div style={{ position: "relative", width: 64 }}>
              <img src={pendingImage} alt="" style={{ width: 64, height: 64, borderRadius: 10, objectFit: "cover" }} />
              <button
                onClick={() => setPendingImage(null)}
                aria-label="Remove photo"
                style={{
                  position: "absolute", top: -6, right: -6, width: 20, height: 20, borderRadius: "50%",
                  background: "var(--ink-700)", color: "var(--white)", display: "flex", alignItems: "center", justifyContent: "center",
                  border: "2px solid var(--surface)", fontSize: 12, lineHeight: 1,
                }}
              >
                ×
              </button>
            </div>
          )}
          <div className="row gap-10" style={{ alignItems: "flex-end" }}>
            <label
              className="icon-btn"
              style={{ flexShrink: 0, cursor: uploadingImage ? "default" : "pointer", opacity: uploadingImage ? 0.5 : 1 }}
              aria-label="Attach photo"
            >
              <input type="file" accept="image/*" style={{ display: "none" }} onChange={pickImage} disabled={uploadingImage || sending} />
              <ImageIcon size={20} color="var(--ink-500)" />
            </label>
            <button
              type="button"
              className="icon-btn"
              style={{ flexShrink: 0 }}
              aria-label={t("chat_loc_button")}
              title={t("chat_loc_button")}
              onClick={() => setLocationOpen(true)}
              disabled={sending || uploadingImage}
            >
              <MapPin size={20} color="var(--ink-500)" />
            </button>
            <textarea
              ref={composerRef}
              className="input"
              placeholder={t("type_message")}
              value={body}
              rows={1}
              style={{
                flex: 1,
                resize: "none",
                height: 44,
                minHeight: 44,
                maxHeight: 120,
                overflowY: "auto",
                padding: "10px 16px",
                borderRadius: 22,
                lineHeight: 1.4,
                fontSize: 16,
              }}
              onChange={(e) => {
                setBody(e.target.value);
                notifyTyping();
                // Auto-grow
                e.target.style.height = "auto";
                e.target.style.height = e.target.scrollHeight + "px";
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              disabled={sending}
            />
            <button
              onClick={send}
              disabled={(!body.trim() && !pendingImage) || sending || uploadingImage}
              style={{
                width: 44,
                height: 44,
                borderRadius: "50%",
                background: (body.trim() || pendingImage) ? "var(--brand-600)" : "var(--ink-200)",
                color: "var(--white)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                border: "none",
                cursor: (body.trim() || pendingImage) ? "pointer" : "default",
                transition: "background 0.15s",
              }}
            >
              <Send size={18} style={{ transform: "translateX(1px)" }} />
            </button>
          </div>
        </div>
      )}

      {/* Full-screen photo viewer */}
      {locationOpen && conv && (
        <ShareLocationSheet
          recipientName={other?.name ?? t("chat_loc_them")}
          shop={shopLocation}
          onSend={sendLocation}
          onClose={() => setLocationOpen(false)}
        />
      )}
      {activePhoto && (
        <PhotoViewer
          photos={[{ url: activePhoto }]}
          startIndex={0}
          onClose={() => setActivePhoto(null)}
        />
      )}

      {/* In-app user reporting sheet */}
      {reporting && other && (
        <ReportSheet
          targetType="USER"
          targetId={other.id}
          name={other.name}
          onClose={() => setReporting(false)}
        />
      )}

      {/* Block contact confirmation */}
      <ConfirmDialog
        isOpen={blockConfirmOpen}
        onClose={() => setBlockConfirmOpen(false)}
        onConfirm={handleBlock}
        title={`Block ${other?.name || "user"}?`}
        description="They will no longer be able to message you or see your activity."
        confirmLabel="Block"
        cancelLabel="Cancel"
        destructive
      />
    </div>
  );
}
