import { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { useMessageUser } from "@/hooks/useMessageUser";
import { AppBar } from "@/components/common";
import { Skeleton, ErrorView } from "@/components/states";
import LivePulseDot from "@/components/LivePulseDot";
import Toggle from "@/components/Toggle";
import { haptics } from "@/lib/haptics";
import { Users, Play, Check, RefreshCw, Bell, Clock, X, AlertCircle, MapPin, CheckCircle, UserPlus, MessageCircle } from "@/components/Icons";
import { useApp } from "@/store";
import { businessService } from "@/services";
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { parsePartySize, weightedWaitMin, MAX_QUEUE_PARTY_SIZE } from "@/lib/queueMath";
import { getSupabase } from "@/lib/supabaseClient";
import type { QueueOwnerToken as Token } from "@/types";
import ManageNav from "./ManageNav";
import { resolvePackage, BUSINESS_PACKAGES } from "@/lib/businessPackages";
import { consoleFor } from "@/lib/consoleSteps";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/errorMessage";
import { formatDayNo } from "@/lib/dayNumber";
import { inr } from "@/lib/format";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";

// "12m ago" style label for how long a token has been waiting.
function waitedLabel(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just joined";
  if (m < 60) return `waiting ${m}m`;
  const h = Math.floor(m / 60);
  return `waiting ${h}h ${m % 60}m`;
}

// "served 12m ago" style label — served tokens are joined-at timestamps too
// (queue_tokens has no separate served_at column).
function servedAgoLabel(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m ago`;
}

// "arrived 3m ago" style label — distinct from waitedLabel so a called
// customer who's physically here reads differently from one still en route.
function arrivedAgoLabel(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "arrived just now";
  if (m < 60) return `arrived ${m}m ago`;
  const h = Math.floor(m / 60);
  return `arrived ${h}h ${m % 60}m ago`;
}

// Clock time `min` minutes from now, e.g. "≈ 4:35 PM".
function etaClock(min: number): string {
  const d = new Date(Date.now() + min * 60000);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function QueueManager() {
  const { id: businessId = "" } = useParams<{ id: string }>();
  const { showToast } = useApp();
  // `t` is a queue token throughout this file, so the translator keeps its own names here.
  const { t: qt, tf: qtf } = useI18n();
  const messageUser = useMessageUser();
  const [live, setLive] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [avgTime, setAvgTime] = useState(8);
  const [inputValue, setInputValue] = useState("8");
  const [waiting, setWaiting] = useState<Token[]>([]);
  const [called, setCalled] = useState<Token[]>([]);
  const [served, setServed] = useState<Token[]>([]);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [nudging, setNudging] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);
  const [exitingIds, setExitingIds] = useState<Set<string>>(new Set());
  // Rows whose "Arrived" write is still in flight: "Done" takes that button's place immediately, so it stays
  // disabled until the write lands, or the second tap races the first.
  const [arrivingIds, setArrivingIds] = useState<Set<string>>(new Set());
  const [view, setView] = useState<"LIVE" | "HISTORY">("LIVE");
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInName, setWalkInName] = useState("");
  const [walkInParty, setWalkInParty] = useState("1");
  const [addingWalkIn, setAddingWalkIn] = useState(false);
  const isInputFocused = useRef(false);

  const { data, loading, refetch } = useQueryWithRealtime(
    () => businessService.queueOwnerState(businessId),
    "queue_tokens",
    [businessId],
    `business_id=eq.${businessId}`,
    `queue:${businessId}`
  );
  // ManageDashboard's own tile for this destination is package-themed
  // ("Waitlist" for dining, "Pickup queue" for takeaway) via the same
  // consoleFor() lookup — this screen was the one place still hardcoding
  // "Queue" regardless of what the dashboard just called it.
  const { data: business } = useQuery(() => businessService.get(businessId), [businessId], `business:${businessId}`);
  const queueLabel = consoleFor(BUSINESS_PACKAGES[resolvePackage(business ?? {})], "business")
    .actions.find((a) => a.id === "queue")?.label ?? "Queue";

  // Full past-queue history for the History tab (SERVED/LEFT/EXPIRED, newest
  // first). Separate from the live board so switching tabs is instant.
  const { data: historyData, loading: historyLoading, refetch: refetchHistory } = useQuery(
    () => businessService.queueHistory(businessId),
    [businessId],
    `queue-history:${businessId}`
  );

  useEffect(() => {
    if (data) {
      setLive(data.isOpen);
      setAvgTime(data.avgServiceMin);
      if (!isInputFocused.current) setInputValue(data.avgServiceMin.toString());
      setWaiting(data.waiting);
      setCalled(data.called);
      setServed(data.served);
    }
  }, [data]);

  // Listen for realtime queue_settings updates (e.g. toggles or avg time changes from another terminal)
  useEffect(() => {
    if (!businessId) return;
    const sb = getSupabase();
    const sub = sb
      .channel(`queue_settings_${businessId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "queue_settings", filter: `business_id=eq.${businessId}` },
        () => {
          refetch();
        }
      )
      .subscribe();
    return () => {
      sb.removeChannel(sub);
    };
  }, [businessId, refetch]);

  async function confirmPayment(token: Token) {
    setVerifying(token.id);
    try {
      await businessService.confirmQueuePayment(token.id);
      showToast(qtf("qm_payment_confirmed", { name: token.name }));
      refetch();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't confirm — try again"));
    } finally {
      setVerifying(null);
    }
  }

  async function rejectPayment(token: Token) {
    setVerifying(token.id);
    try {
      await businessService.rejectQueuePaymentClaim(token.id);
      showToast(qtf("qm_payment_rejected", { name: token.name }));
      refetch();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't reject — try again"));
    } finally {
      setVerifying(null);
    }
  }

  async function nudgePayment(token: Token) {
    setNudging(token.id);
    try {
      await businessService.nudgeQueuePayment(token.id);
      showToast(qtf("qm_payment_requested", { name: token.name }));
    } catch (e) {
      showToast(errorMessage(e, "Couldn't send payment nudge."));
    } finally {
      setNudging(null);
    }
  }

  async function addWalkIn() {
    if (!walkInName.trim()) { showToast(qt("qm_enter_name")); return; }
    setAddingWalkIn(true);
    try {
      await businessService.createWalkInQueueToken(businessId, walkInName.trim(), `${parsePartySize(walkInParty) || 1} person${parsePartySize(walkInParty) === 1 ? "" : "s"}`);
      showToast(qt("qm_walkin_added"));
      setWalkInOpen(false);
      setWalkInName("");
      setWalkInParty("1");
      refetch();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't add walk-in"));
    } finally {
      setAddingWalkIn(false);
    }
  }

  // Closing the queue expires everyone still waiting and every called customer who hasn't arrived, unless a
  // payment is in progress (expire_tokens_on_queue_close) — so ask first when that would remove anyone (M1).
  const removedOnClose = [...waiting, ...called.filter((t) => !t.arrivedAt)].filter(
    (t) => t.paymentStatus !== "PENDING_CONFIRM" && t.paymentStatus !== "PAID",
  ).length;

  async function toggleLive() {
    if (live && removedOnClose > 0 && !confirmClose) {
      setConfirmClose(true);
      return;
    }
    setConfirmClose(false);
    const next = !live;
    setLive(next);
    try {
      await businessService.setQueueSettings(businessId, { isOpen: next });
      showToast(next ? "Queue is now open" : "Queue closed");
    } catch {
      setLive(!next);
      showToast(qt("qm_update_failed"));
    }
  }

  async function saveAvgTime(val: number) {
    setAvgTime(val);
    try {
      await businessService.setQueueSettings(businessId, { avgServiceMin: val });
    } catch {
      showToast(qt("qm_avg_save_failed"));
    }
  }

  async function callNext() {
    if (waiting.length === 0 || calling) return;
    const first = waiting[0];
    setCalling(true);
    haptics.medium();
    // Optimistic: move to "now serving" immediately.
    setWaiting((t) => t.slice(1));
    setCalled((c) => [...c, first]);
    try {
      const result = await businessService.callNextToken(businessId);
      if (!result.ok) throw new Error(result.message);
      haptics.success();
      showToast(qtf("qm_called", { name: result.name }));
      if (result.tokenId !== first.id) refetch();
    } catch (e) {
      setWaiting((t) => [first, ...t]);
      setCalled((c) => c.filter((x) => x.id !== first.id));
      showToast(errorMessage(e, "Couldn't call next — try again"));
      refetch();
    } finally {
      setCalling(false);
    }
  }

  async function callToken(token: Token) {
    if (calling) return;
    setCalling(true);
    haptics.medium();
    // Optimistic: move to called immediately
    setWaiting((t) => t.filter((x) => x.id !== token.id));
    setCalled((c) => [...c, token]);
    try {
      await businessService.callSpecificToken(token.id);
      haptics.success();
      showToast(qtf("qm_called", { name: token.name }));
    } catch (e) {
      setWaiting((t) => [...t, token]);
      setCalled((c) => c.filter((x) => x.id !== token.id));
      showToast(errorMessage(e, "Couldn't call token — try again"));
      refetch();
    } finally {
      setCalling(false);
    }
  }

  async function markArrived(token: Token) {
    const now = new Date().toISOString();
    setCalled((c) => c.map((x) => (x.id === token.id ? { ...x, arrivedAt: now } : x)));
    setArrivingIds((s) => new Set(s).add(token.id));
    try {
      await businessService.markArrived(token.id);
    } catch (e) {
      setCalled((c) => c.map((x) => (x.id === token.id ? { ...x, arrivedAt: null } : x)));
      showToast(errorMessage(e, "Couldn't mark arrived — try again"));
    } finally {
      setArrivingIds((s) => {
        const next = new Set(s);
        next.delete(token.id);
        return next;
      });
    }
  }

  // Plays the .queue-row-exit shrink/fade before the row actually leaves
  // local state, instead of an instant flat removal. Safe to use anywhere
  // that doesn't need to roll a removal back (serve/remove already resync
  // via refetch() on failure rather than restoring the row in place).
  function animateOut(tokenId: string, thenRemove: () => void) {
    setExitingIds((s) => new Set(s).add(tokenId));
    setTimeout(() => {
      thenRemove();
      setExitingIds((s) => {
        const next = new Set(s);
        next.delete(tokenId);
        return next;
      });
    }, 280);
  }

  async function serveToken(token: Token, from: "waiting" | "called") {
    animateOut(token.id, () => {
      if (from === "waiting") setWaiting((t) => t.filter((x) => x.id !== token.id));
      else setCalled((c) => c.filter((x) => x.id !== token.id));
    });
    try {
      await businessService.serveToken(token.id);
      showToast(qtf("qm_served", { name: token.name }));
    } catch (e) {
      showToast(errorMessage(e, "Couldn't mark as served — try again"));
      refetch();
    }
  }

  async function removeToken(token: Token) {
    animateOut(token.id, () => setCalled((c) => c.filter((x) => x.id !== token.id)));
    try {
      await businessService.removeNoShowToken(token.id);
      showToast(qtf("qm_removed_no_show", { name: token.name }));
    } catch (e) {
      showToast(errorMessage(e, "Couldn't remove — try again"));
      refetch();
    }
  }

  if (!businessId) {
    return (
      <div className="screen">
        <AppBar title={queueLabel} />
        <ErrorView error={{ code: "BAD_REQUEST", message: "Missing target ID parameter." } as any} />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="screen">
        <AppBar title={queueLabel} />
        <div className="screen-scroll page-pad col gap-14" style={{ paddingBottom: 30 }}>
          <Skeleton h={64} r={16} mb={0} />
          <Skeleton h={90} r={16} mb={0} />
          <Skeleton h={90} r={16} mb={0} />
          <Skeleton h={90} r={16} mb={0} />
        </div>
      </div>
    );
  }

  const totalWait = waiting.length * avgTime;
  const historyRows = historyData ?? [];

  function paymentRow(t: Token) {
    if (t.paymentStatus === "PAID") {
      return (
        <span className="badge badge-green" style={{ fontSize: 11, padding: "3px 8px" }}>
          {t.paymentMethod === "UPI" ? "UPI paid" : "Cash paid"}{t.paymentAmount ? ` · ${inr(t.paymentAmount)}` : ""}
        </span>
      );
    }
    if (t.paymentStatus === "PENDING_CONFIRM") {
      return (
        <div className="row gap-6 center-v" style={{ marginTop: 6, padding: "6px 8px", borderRadius: 8, background: "var(--amber-50)", border: "1px solid var(--amber-100)" }}>
          <AlertCircle size={15} color="var(--amber-700)" style={{ flexShrink: 0 }} />
          <span className="tiny semi" style={{ color: "var(--amber-700)", flex: 1 }}>
            Claims {t.paymentMethod ?? ""} payment{t.paymentAmount ? ` · ${inr(t.paymentAmount)}` : ""}
          </span>
          <button className="btn btn-sm" style={{ minHeight: 44, padding: "8px 14px", background: "var(--green-500)", color: "var(--white)", borderRadius: 8 }} disabled={verifying === t.id} onClick={() => confirmPayment(t)}>
            Confirm
          </button>
          <button className="btn btn-sm" style={{ minHeight: 44, padding: "8px 14px", background: "var(--red-600)", color: "var(--white)", borderRadius: 8 }} disabled={verifying === t.id} onClick={() => rejectPayment(t)}>
            Reject
          </button>
        </div>
      );
    }
    return null;
  }

  return (
    <div className="screen with-nav">
      <AppBar title={queueLabel} right={
        <button className="icon-btn" onClick={() => { refetch(); refetchHistory(); }} title={qt("qm_refresh")}>
          <RefreshCw size={17} />
        </button>
      } />
      <div className="screen-scroll page-pad col gap-16" style={{ paddingBottom: 30 }}>
        {/* Live board vs. past queue history */}
        <div className="hscroll" style={{ paddingBottom: 2 }}>
          <button className={`chip ${view === "LIVE" ? "active" : ""}`} onClick={() => setView("LIVE")}>{qt("qm_live_board")}</button>
          <button className={`chip ${view === "HISTORY" ? "active" : ""}`} onClick={() => setView("HISTORY")}>{qt("agreements_history_tab")}</button>
        </div>

        {view === "LIVE" && (
          <>
        <button aria-pressed={live}
          className="card row between"
          style={{ padding: 14, border: live ? "2px solid var(--green-500)" : "1px solid var(--line)" }}
          onClick={toggleLive}
        >
          <div>
            <div className="row gap-6" style={{ alignItems: "center" }}>
              <span className="semi small">Queue is {live ? "ON" : "OFF"}</span>
              {live && <LivePulseDot />}
            </div>
            <div className="tiny muted">{qt("qm_customers_can_join")}</div>
          </div>
          <Toggle on={live} />
        </button>

        {/* Appointments already had this — the queue console never did
            (flow-completeness audit, workflow 15). Available regardless of
            whether the queue is open to customers; a walk-in is the owner
            adding someone in person. */}
        <button className="btn btn-outline btn-block row gap-8 center" onClick={() => setWalkInOpen(true)}>
          <UserPlus size={16} /> Add walk-in
        </button>

        {!live && (
          <div className="row gap-8 center-v" style={{ padding: "10px 12px", background: "var(--ink-50)", borderRadius: "var(--radius-sm)" }}>
            <Clock size={15} color="var(--ink-600)" style={{ flexShrink: 0 }} />
            <span className="tiny muted">{qt("qm_joins_paused")}</span>
          </div>
        )}

        <div className="card">
          <div className="row between small semi" style={{ alignItems: "center" }}>
            <label id="qm-avg-time-label" htmlFor="qm-avg-time-num">{qt("qm_avg_service_time")}</label>
            <div className="row gap-4" style={{ alignItems: "center" }}>
              <input
                id="qm-avg-time-num"
                type="number"
                min={1}
                aria-labelledby="qm-avg-time-label"
                aria-describedby="qm-avg-time-hint"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  const parsed = parseInt(e.target.value, 10);
                  if (!isNaN(parsed) && parsed >= 1) setAvgTime(parsed);
                }}
                onFocus={() => { isInputFocused.current = true; }}
                onBlur={() => {
                  isInputFocused.current = false;
                  let val = parseInt(inputValue, 10);
                  if (isNaN(val) || val < 1) val = 8;
                  setInputValue(val.toString());
                  setAvgTime(val);
                  saveAvgTime(val);
                }}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                style={{ width: 72, textAlign: "right", border: "1.5px solid var(--line)", borderRadius: "8px", padding: "6px 8px", fontSize: "14px", fontWeight: "700", background: "var(--bg)", color: "var(--brand-700)", outline: "none" }}
              />
              <span className="muted" style={{ fontSize: "14px" }}>min</span>
            </div>
          </div>
          <input
            id="qm-avg-time-range"
            type="range"
            min={2}
            max={Math.max(120, avgTime)}
            value={avgTime}
            aria-labelledby="qm-avg-time-label"
            aria-describedby="qm-avg-time-hint"
            aria-label={`${qt("qm_avg_service_time")} range`}
            onChange={(e) => {
              const val = Number(e.target.value);
              setInputValue(val.toString());
              setAvgTime(val);
            }}
            onMouseUp={(e) => saveAvgTime(Number((e.target as HTMLInputElement).value))}
            onTouchEnd={(e) => saveAvgTime(Number((e.target as HTMLInputElement).value))}
            onKeyUp={(e) => saveAvgTime(Number((e.target as HTMLInputElement).value))}
            style={{ width: "100%", accentColor: "var(--brand-500)", marginTop: 12 }}
          />
          <div id="qm-avg-time-hint" className="tiny muted" style={{ marginTop: 4 }}>{qt("qm_avg_hint")}</div>
        </div>

            {/* Summary strip */}
            <div className="row gap-10">
              <div className="card grow col center" style={{ padding: 14, gap: 2, background: "var(--brand-50)", border: "none" }}>
                <Users size={22} color="var(--brand-700)" />
                <span className="bold" style={{ fontSize: 22 }}>{waiting.length}</span>
                <span className="tiny muted">waiting</span>
              </div>
              <div className="card grow col center" style={{ padding: 14, gap: 2, background: "var(--ink-50)", border: "none" }}>
                <Clock size={22} color="var(--ink-600)" />
                <span className="bold" style={{ fontSize: 22 }}>~{totalWait}</span>
                <span className="tiny muted">{qt("qm_min_to_clear")}</span>
              </div>
            </div>

            {/* Now serving (CALLED) */}
            {called.length > 0 && (
              <div className="col gap-8">
                <span className="tiny bold muted" style={{ textTransform: "uppercase", letterSpacing: 0.8 }}>{qt("qm_now_serving")}</span>
                {called.map((t) => {
                  const arrived = !!t.arrivedAt;
                  return (
                  <div key={t.id} className={`card col gap-6${exitingIds.has(t.id) ? " queue-row-exit" : " queue-row-enter"}`} style={{ padding: 12, border: arrived ? "2px solid var(--green-500)" : "2px solid var(--brand-500)", background: arrived ? "var(--green-100)" : "var(--brand-50)" }}>
                    <div className="row gap-12">
                      <span style={{ width: 34, height: 34, borderRadius: "50%", background: arrived ? "var(--green-500)" : "var(--brand-500)", color: "var(--white)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        {arrived ? <CheckCircle size={16} /> : <Bell size={16} />}
                      </span>
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="row gap-6 center-v">
                          <div className="semi small">{t.dayNo ? <span className="bold" style={{ color: "var(--brand-700)", marginRight: 6 }}>{formatDayNo(t.dayNo)}</span> : null}{t.name}</div>
                          {t.paymentStatus === "PAID" && paymentRow(t)}
                        </div>
                        <div className="tiny muted row gap-4 center-v"><Users size={11} /> {t.partySize} · {arrived ? arrivedAgoLabel(t.arrivedAt as string) : "called"}</div>
                      </div>
                      {arrived ? (
                        <button className="btn btn-green btn-sm" style={{ minHeight: 44, padding: "8px 14px" }} disabled={arrivingIds.has(t.id)} onClick={() => serveToken(t, "called")}>
                          <Check size={15} /> Done
                        </button>
                      ) : (
                        <button className="btn btn-primary btn-sm" style={{ minHeight: 44, padding: "8px 14px" }} onClick={() => markArrived(t)}>
                          <MapPin size={15} /> Arrived
                        </button>
                      )}
                      {t.customerUserId && (
                        <button className="icon-btn" style={{ width: 44, height: 44, minWidth: 44, minHeight: 44, color: "var(--brand-600)" }} aria-label={qtf("qm_message_person", { name: t.name })} title={qt("bapt_message_customer")} onClick={() => messageUser(
                          t.customerUserId!,
                          business ? { type: "business", id: business.id, name: business.name, avatar: business.coverImage, ownerUserId: business.ownerUserId } : undefined,
                          { fromSeller: true },
                        )}>
                          <MessageCircle size={16} />
                        </button>
                      )}
                      <button className="icon-btn" style={{ width: 44, height: 44, minWidth: 44, minHeight: 44, color: "var(--red-600)" }} title={qt("qm_remove_no_show")} aria-label={qtf("qm_remove_person_no_show", { name: t.name })} onClick={() => removeToken(t)}>
                        <X size={16} />
                      </button>
                    </div>
                    {t.paymentStatus === "PENDING_CONFIRM" && paymentRow(t)}
                  </div>
                  );
                })}
              </div>
            )}

            <button className="btn btn-primary btn-block" disabled={waiting.length === 0 || calling} onClick={callNext}>
              {calling ? <RefreshCw size={17} className="spin" /> : <Play size={17} />} {calling ? "Calling…" : `Call next ${waiting.length > 0 ? `— ${waiting[0].name}` : ""}`}
            </button>

            {/* Waiting line */}
            <div className="col gap-8">
              {waiting.length > 0 && (
                <span className="tiny bold muted" style={{ textTransform: "uppercase", letterSpacing: 0.8 }}>{qt("qm_up_next")}</span>
              )}
              {waiting.map((t, i) => (
                <div key={t.id} className={`card row gap-12${exitingIds.has(t.id) ? " queue-row-exit" : " queue-row-enter"}`} style={{ padding: 12 }}>
                  <span className="bold" style={{ width: 24, textAlign: "center", color: i === 0 ? "var(--brand-700)" : "var(--ink-400)" }}>{i + 1}</span>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="semi small">{t.dayNo ? <span className="bold" style={{ color: "var(--brand-700)", marginRight: 6 }}>{formatDayNo(t.dayNo)}</span> : null}{t.name}</div>
                    <div className="tiny muted row gap-4 center-v"><Users size={11} /> {t.partySize} · {waitedLabel(t.joinedAtISO)}</div>
                    {(() => {
                      // Weighted by the party sizes of the groups ahead — matches the
                      // customer's My Queues ETA exactly. Deliberately a size/weight
                      // step up from the "waited so far" line above — the ETA is the
                      // actionable number, elapsed time is just context.
                      const eta = weightedWaitMin(waiting.slice(0, i).map((w) => parsePartySize(w.partySize)), avgTime);
                      return (
                        <div className="small semi" style={{ color: "var(--brand-700)", marginTop: 3 }}>
                          ~{eta} min · turn {etaClock(eta)}
                        </div>
                      );
                    })()}
                  </div>
                  <div className="row gap-6 center-v">
                    <button
                      className="icon-btn"
                      style={{ width: 44, height: 44, minWidth: 44, minHeight: 44, color: "var(--brand-600)" }}
                      title={qt("qm_call_customer")}
                      aria-label={qt("qm_call_customer")}
                      disabled={calling}
                      onClick={() => callToken(t)}
                    >
                      <Play size={16} />
                    </button>
                    <button
                      className="icon-btn"
                      style={{ width: 44, height: 44, minWidth: 44, minHeight: 44, color: "var(--green-500)" }}
                      title={qt("qm_mark_served")}
                      aria-label={qt("qm_mark_served")}
                      onClick={() => serveToken(t, "waiting")}
                    >
                      <Check size={16} />
                    </button>
                  </div>
                </div>
              ))}
              {waiting.length === 0 && called.length === 0 && (
                <p className="muted small center" style={{ padding: "28px 20px", textAlign: "center" }}>{qt("qm_queue_empty")}</p>
              )}
            </div>

            {/* Recently served — payment verification has nowhere else to
                surface once a token leaves the waiting/called board. */}
            {served.length > 0 && (
              <div className="col gap-8">
                <span className="tiny bold muted" style={{ textTransform: "uppercase", letterSpacing: 0.8 }}>{qt("qm_recently_served")}</span>
                {served.map((t) => (
                  <div key={t.id} className="card col gap-6" style={{ padding: 12 }}>
                    <div className="row gap-12 center-v">
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="semi small">{t.dayNo ? <span className="bold" style={{ color: "var(--brand-700)", marginRight: 6 }}>{formatDayNo(t.dayNo)}</span> : null}{t.name}</div>
                        <div className="tiny muted row gap-4 center-v"><Users size={11} /> {t.partySize} · served {servedAgoLabel(t.joinedAtISO)}</div>
                      </div>
                      {t.paymentStatus === "PAID" && paymentRow(t)}
                      {(!t.paymentStatus || t.paymentStatus === "UNPAID" || t.paymentStatus === "REJECTED") && (
                        <button className="btn btn-outline btn-sm" style={{ fontSize: 12, padding: "8px 12px", minHeight: 44, color: "var(--amber-700)", borderColor: "var(--amber-200)" }} disabled={nudging === t.id} onClick={() => nudgePayment(t)}>
                          🔔 {nudging === t.id ? "Sending…" : "Request payment"}
                        </button>
                      )}
                    </div>
                    {t.paymentStatus === "PENDING_CONFIRM" && paymentRow(t)}
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {view === "HISTORY" && (
          <div className="col gap-8">
            <span className="tiny bold muted" style={{ textTransform: "uppercase", letterSpacing: 0.8 }}>{qt("qm_past_queue")}</span>
            {historyLoading && (
              <div className="col gap-8">
                <Skeleton h={56} r={14} mb={0} />
                <Skeleton h={56} r={14} mb={0} />
              </div>
            )}
            {!historyLoading && historyRows.length === 0 && (
              <p className="muted small center" style={{ padding: 20 }}>{qt("qm_no_past")}</p>
            )}
            {historyRows.map((t) => (
              <div key={t.id} className="card col gap-6" style={{ padding: 12 }}>
                <div className="row gap-12 center-v">
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="semi small">{t.dayNo ? <span className="bold" style={{ color: "var(--brand-700)", marginRight: 6 }}>{formatDayNo(t.dayNo)}</span> : null}{t.name}</div>
                    <div className="tiny muted row gap-4 center-v"><Users size={11} /> {t.partySize} · {servedAgoLabel(t.joinedAtISO)}</div>
                  </div>
                  <span
                    className={`badge ${t.status === "SERVED" ? "badge-green" : "badge-gray"}`}
                    style={{ fontSize: 9, padding: "2px 7px", flexShrink: 0 }}
                  >
                    {t.status === "SERVED" ? "Served" : t.status === "LEFT" ? (t.closedReason === "NO_SHOW" ? "No-show" : "Left") : "Closed"}
                  </span>
                </div>
                {t.paymentStatus === "PAID" && (
                  <span className="badge badge-green" style={{ fontSize: 11, padding: "2px 7px", alignSelf: "flex-start" }}>
                    {t.paymentMethod === "UPI" ? "UPI paid" : "Paid"}{t.paymentAmount ? ` · ${inr(t.paymentAmount)}` : ""}
                  </span>
                )}
                {t.paymentStatus === "PENDING_CONFIRM" && (
                  <span className="badge badge-amber" style={{ fontSize: 11, padding: "2px 7px", alignSelf: "flex-start" }}>
                    Payment pending{t.paymentAmount ? ` · ${inr(t.paymentAmount)}` : ""}
                  </span>
                )}
                {t.paymentStatus === "REJECTED" && (
                  <span className="badge badge-red" style={{ fontSize: 11, padding: "2px 7px", alignSelf: "flex-start" }}>
                    Payment declined
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      <AccessibleSheet
        isOpen={confirmClose}
        onClose={() => setConfirmClose(false)}
        title={qt("qm_close_queue_q")}
        variant="bottom-sheet"
      >
        <p className="small muted" style={{ marginBottom: 16 }}>
          {removedOnClose === 1 ? "1 customer" : `${removedOnClose} customers`} still in line will be removed and notified.
          Customers who have arrived or have a payment in progress stay on your board.
        </p>
        <button className="btn btn-block" style={{ height: 48, background: "var(--red-600)", color: "var(--white)" }} onClick={toggleLive}>
          Close queue and remove {removedOnClose}
        </button>
        <button className="btn btn-block" style={{ marginTop: 8, background: "transparent" }} onClick={() => setConfirmClose(false)}>
          Keep queue open
        </button>
      </AccessibleSheet>

      <AccessibleSheet
        isOpen={walkInOpen}
        onClose={() => !addingWalkIn && setWalkInOpen(false)}
        title={qt("qm_add_walkin")}
        variant="bottom-sheet"
      >
        <div className="col gap-10">
          <div>
            <label htmlFor="queuemanager-name" className="tiny semi muted" style={{ display: "block", marginBottom: 6 }}>{qt("qm_name")}</label>
            <input id="queuemanager-name" className="input" placeholder={qt("qm_name_placeholder")} value={walkInName} autoFocus onChange={(e) => setWalkInName(e.target.value)} maxLength={100} />
          </div>
          <div>
            <label htmlFor="queuemanager-party-size" className="tiny semi muted" style={{ display: "block", marginBottom: 6 }}>{qt("qm_party_size")}</label>
            <input id="queuemanager-party-size" className="input" type="number" min={1} max={MAX_QUEUE_PARTY_SIZE} value={walkInParty} onChange={(e) => setWalkInParty(e.target.value)} />
          </div>
        </div>
        <button className="btn btn-primary btn-block" style={{ marginTop: 16, height: 48 }} disabled={addingWalkIn || !walkInName.trim()} onClick={addWalkIn}>
          {addingWalkIn ? "Adding…" : "Add to queue"}
        </button>
        <button className="btn btn-block" style={{ marginTop: 8, background: "transparent" }} onClick={() => setWalkInOpen(false)}>
          Cancel
        </button>
      </AccessibleSheet>
      <ManageNav bizId={businessId} waitingCount={waiting.length} />
    </div>
  );
}
