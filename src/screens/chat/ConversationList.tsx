import { lazy, Suspense, useState, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { MessageCircle, Search, QrCode, X, ArrowLeft } from "@/components/Icons";
import { chatService, relativeTime, type ChatScope } from "@/services/engagement/chatService";
import { useQueryWithRealtime } from "@/hooks/useApi";
import { ListSkeleton } from "@/components/states";
import { EmptyState, SafeImg } from "@/components/common";
import { NoMessagesIllustration, NoResultsIllustration } from "@/components/illustrations";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { useAccountOptions } from "@/hooks/useAccountOptions";
import { useSmartBack } from "@/hooks/useSmartBack";

// Wraps the html5-qrcode camera library (~340kB) — deferred so it's only
// fetched when the user actually opens the scanner, not on every visit.
const QrScannerSheet = lazy(() => import("@/components/QrScannerSheet"));

export default function ConversationList() {
  const nav = useNavigate();
  const goBack = useSmartBack();
  const { user, activeContext, delegatedBusinessIds } = useApp();
  const { options } = useAccountOptions();
  const { t, tf } = useI18n();
  const SCOPE_LABEL: Record<string, string> = {
    BUSINESS: t("business_inbox") || "Business Inbox",
    PROVIDER: t("provider_inbox") || "Provider Inbox",
    CUSTOMER: t("personal_inbox") || "Personal Chats",
  };
  const [params, setParams] = useSearchParams();
  const rawScope = params.get("scope");
  const scopeId = params.get("id") ?? undefined;

  // Strict scope defaulting: Never dump all hats together.
  // When no query param is given, default to the user's active context.
  const scope: ChatScope = useMemo(() => {
    if (rawScope === "BUSINESS" || rawScope === "PROVIDER" || rawScope === "CUSTOMER") {
      return { scope: rawScope, id: scopeId };
    }
    if (activeContext.type === "business" && activeContext.id) {
      return { scope: "BUSINESS", id: activeContext.id };
    }
    if (activeContext.type === "provider" && activeContext.id) {
      return { scope: "PROVIDER", id: activeContext.id };
    }
    return { scope: "CUSTOMER" };
  }, [rawScope, scopeId, activeContext]);

  const chips = useMemo(() => {
    if (options.length < 2) return [];
    const list: { scope: "CUSTOMER" | "BUSINESS" | "PROVIDER"; id?: string; label: string; active: boolean }[] = [
      {
        scope: "CUSTOMER",
        label: "👤 " + (t("personal_inbox") || "Personal"),
        active: scope.scope === "CUSTOMER",
      },
    ];
    for (const o of options) {
      if (o.type === "business" && o.id) {
        list.push({
          scope: "BUSINESS",
          id: o.id,
          label: "🏪 " + o.name,
          active: scope.scope === "BUSINESS" && scope.id === o.id,
        });
      } else if (o.type === "provider" && o.id) {
        list.push({
          scope: "PROVIDER",
          id: o.id,
          label: "🎨 " + o.name,
          active: scope.scope === "PROVIDER" && scope.id === o.id,
        });
      }
    }
    return list;
  }, [options, scope, t]);

  const scopeKey = `${scope.scope}:${scope.id ?? ""}`;
  const { data: convs, loading } = useQueryWithRealtime(
    () => chatService.conversations({ ...scope, teamEntityIds: delegatedBusinessIds }, delegatedBusinessIds),
    "conversations",
    [scopeKey, delegatedBusinessIds.join(",")],
    undefined,
    `chat:conversations:${user.id}:${scopeKey}`
  );
  const [scanner, setScanner] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const filtered = q
    ? (convs ?? []).filter((c) =>
        (c.otherUser?.name ?? "").toLowerCase().includes(q) ||
        (c.lastMessagePreview ?? "").toLowerCase().includes(q)
      )
    : (convs ?? []);

  return (
    <div className="screen with-nav">
      <header className="appbar">
        {!searching && (
          <button
            className="icon-btn"
            onClick={goBack}
            style={{ marginRight: 4 }}
            aria-label={t("go_back")}
          >
            <ArrowLeft size={20} />
          </button>
        )}
        {searching ? (
          <input
            autoFocus
            className="input grow"
            placeholder={t("search_conversations_placeholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ marginRight: 8, height: 38, borderRadius: 10 }}
          />
        ) : (
          <div className="grow" style={{ minWidth: 0 }}>
            <span className="bold" style={{ fontSize: 20, display: "block", lineHeight: 1.1 }}>{t("messages_header")}</span>
            {scope && (
              <span className="tiny muted" style={{ display: "block" }}>{SCOPE_LABEL[scope.scope]}</span>
            )}
          </div>
        )}
        <button
          className="icon-btn"
          onClick={() => setScanner(true)}
          style={{ marginRight: 8 }}
          aria-label={t("scan_qr_code")}
        >
          <QrCode size={20} />
        </button>
        <button
          className="icon-btn"
          onClick={() => { setSearching((s) => !s); setQuery(""); }}
          aria-label={searching ? t("close_search") : t("search_conversations")}
        >
          {searching ? <X size={20} /> : <Search size={20} />}
        </button>
      </header>

      <div className="screen-scroll">
        {chips.length > 1 && (
          <div
            className="row gap-8"
            style={{
              padding: "10px 16px",
              overflowX: "auto",
              scrollbarWidth: "none",
              borderBottom: "1px solid var(--line)",
              background: "var(--surface)",
            }}
          >
            {chips.map((chip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (chip.scope === "CUSTOMER") {
                    setParams({ scope: "CUSTOMER" }, { replace: true });
                  } else {
                    setParams({ scope: chip.scope, id: chip.id ?? "" }, { replace: true });
                  }
                }}
                style={{
                  padding: "6px 14px",
                  borderRadius: 999,
                  fontSize: 12.5,
                  fontWeight: chip.active ? 700 : 500,
                  background: chip.active ? "var(--brand-700)" : "var(--ink-50)",
                  color: chip.active ? "#fff" : "var(--ink-700)",
                  border: chip.active ? "none" : "1px solid var(--line)",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                  boxShadow: chip.active ? "0 2px 8px rgba(160, 32, 224, 0.25)" : "none",
                  transition: "all 0.15s ease",
                }}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <ListSkeleton count={4} />
        ) : (convs ?? []).length === 0 ? (
          <EmptyState
            illustration={<NoMessagesIllustration />}
            emoji="💬"
            title={t("no_messages_yet")}
            text={t("no_messages_desc")}
            // A personal inbox with nothing in it has an obvious next step; a shop's or provider's inbox does not (customers write to them).
            action={!scope || scope.scope === "CUSTOMER" ? <button className="btn btn-primary" onClick={() => nav("/explore")}>{t("explore_now")}</button> : undefined}
          />
        ) : filtered.length === 0 ? (
          <EmptyState illustration={<NoResultsIllustration />} emoji="🔍" title={t("no_matches")} text={tf("no_conversations_match", { query })} />
        ) : (
          <div>
            {filtered.map((c) => {
              const other = c.otherUser;
              // Unread is per-participant — reading hasUnreadA||hasUnreadB shows
              // the OTHER side's flag too, so a conversation you just sent into
              // (which sets their flag) stayed highlighted as unread forever and
              // opening it could never clear it. Use only your own slot's flag.
              const unread = user.id === c.participantA ? c.hasUnreadA : c.hasUnreadB;
              return (
                <button
                  key={c.id}
                  onClick={() => nav(`/chat/${c.id}`)}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    padding: "14px 16px",
                    borderBottom: "1px solid var(--line)",
                    background: unread ? "var(--brand-50)" : "var(--surface)",
                    textAlign: "left",
                  }}
                >
                  {/* Avatar */}
                  <div style={{ position: "relative", flexShrink: 0 }}>
                    <SafeImg
                      src={other?.avatar}
                      variant="avatar"
                      className="avatar"
                      style={{ width: 50, height: 50 }}
                    />
                    {unread && (
                      <span style={{
                        position: "absolute",
                        top: 1,
                        right: 1,
                        width: 12,
                        height: 12,
                        borderRadius: "50%",
                        background: "var(--brand-600)",
                        border: "2px solid var(--surface)",
                      }} />
                    )}
                  </div>

                  {/* Info */}
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row between">
                      <span className={`semi ${unread ? "" : ""}`} style={{ fontSize: 15, fontWeight: unread ? 700 : 600 }}>
                        {other?.name ?? t("unknown_word")}
                      </span>
                      <span className="tiny muted">{relativeTime(c.lastMessageAt)}</span>
                    </div>
                    <p
                      className="small"
                      style={{
                        marginTop: 2,
                        color: unread ? "var(--ink-700)" : "var(--ink-600)",
                        fontWeight: unread ? 600 : 400,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {c.lastMessagePreview || t("start_a_conversation")}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        <div style={{ height: 20 }} />
      </div>
      {scanner && (
        <Suspense fallback={null}>
          <QrScannerSheet showMyQr onClose={() => setScanner(false)} />
        </Suspense>
      )}
    </div>
  );
}
