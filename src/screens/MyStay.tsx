import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Home,
  Megaphone,
  MessageCircle,
  Plus,
  Store,
  Wallet,
  Wrench,
} from "@/components/Icons";
import { AppBar, EmptyState, PullToRefreshIndicator, SafeImg } from "@/components/common";
import { Skeleton } from "@/components/states";
import { PaymentStatusCard } from "@/components/PaymentStatusCard";
import { PaymentMethodPanel } from "@/components/PaymentMethodPanel";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";
import { invalidateQueryCache, invalidateQueryCacheByPrefix, useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useMessageUser } from "@/hooks/useMessageUser";
import { businessService, communityService, pgService } from "@/services";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { inr } from "@/lib/format";
import { errorMessage } from "@/lib/errorMessage";
import { haptics } from "@/lib/haptics";
import type { MyPgStay, PaymentMethod, PgRentDue, PgTicketCategory } from "@/types";

export default function MyStay() {
  const nav = useNavigate();
  const { user, showToast } = useApp();
  const { t, tf } = useI18n();
  const messageUser = useMessageUser();

  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [selectedStayId, setSelectedStayId] = useState<string>("");
  const [payingDue, setPayingDue] = useState<PgRentDue | null>(null);
  const [claiming, setClaiming] = useState(false);

  const [issueOpen, setIssueOpen] = useState(false);
  const [issueCategory, setIssueCategory] = useState<PgTicketCategory>("MAINTENANCE");
  const [issueTitle, setIssueTitle] = useState("");
  const [issueDesc, setIssueDesc] = useState("");
  const [sendingIssue, setSendingIssue] = useState(false);

  const {
    data: staysData,
    loading: staysLoading,
    refetch: refetchStays,
  } = useQuery(
    () => pgService.myStays(),
    [user.id],
    user.id ? `pg:my-stays:${user.id}` : undefined,
  );

  const {
    data: invitesData,
    refetch: refetchInvites,
  } = useQuery(
    () => pgService.myPendingInvites(),
    [user.id],
    user.id ? `pg:my-invites:${user.id}` : undefined,
  );

  const stays = useMemo(() => staysData ?? [], [staysData]);
  const invites = useMemo(() => invitesData ?? [], [invitesData]);

  useEffect(() => {
    if (stays.length > 0 && !stays.some((s) => s.residentId === selectedStayId)) {
      setSelectedStayId(stays[0].residentId);
    }
  }, [stays, selectedStayId]);

  const activeStay: MyPgStay | undefined = stays.find((s) => s.residentId === selectedStayId) ?? stays[0];

  const {
    data: duesData,
    refetch: refetchDues,
  } = useQueryWithRealtime(
    () => activeStay ? pgService.myDues(activeStay.residentId) : Promise.resolve([]),
    "pg_rent_dues",
    [activeStay?.residentId],
    activeStay ? `resident_id=eq.${activeStay.residentId}` : undefined,
    activeStay ? `pg:my-dues:${activeStay.residentId}` : undefined,
  );

  const {
    data: ticketsData,
    refetch: refetchTickets,
  } = useQueryWithRealtime(
    () => activeStay ? pgService.myTickets(activeStay.residentId) : Promise.resolve([]),
    "pg_tickets",
    [activeStay?.residentId],
    activeStay ? `resident_id=eq.${activeStay.residentId}` : undefined,
    activeStay ? `pg:my-tickets:${activeStay.residentId}` : undefined,
  );

  const {
    data: noticesData,
    refetch: refetchNotices,
  } = useQuery(
    () => activeStay ? communityService.byAuthorRef("business", activeStay.businessId) : Promise.resolve([]),
    [activeStay?.businessId],
    activeStay ? `pg:notices:${activeStay.businessId}` : undefined,
  );

  const { containerRef, pullDistance, refreshing, threshold } = usePullToRefresh<HTMLDivElement>(async () => {
    refetchStays();
    refetchInvites();
    if (activeStay) {
      refetchDues();
      refetchTickets();
      refetchNotices();
    }
  });

  const dues = duesData ?? [];
  const tickets = ticketsData ?? [];
  const notices = (noticesData ?? []).slice(0, 5);
  const openDues = dues.filter((d) => d.status === "UNPAID" || d.status === "PENDING_CONFIRM");
  const settledDues = dues.filter((d) => d.status === "PAID" || d.status === "WAIVED");

  async function acceptInvite(residentId?: string, code?: string) {
    if (joining) return;
    setJoining(true);
    try {
      await pgService.acceptInvite({ residentId, inviteCode: code });
      haptics.success();
      showToast(t("stay_joined_toast"));
      setJoinCode("");
      if (user.id) {
        invalidateQueryCache(`home:pg-stays:${user.id}`);
        invalidateQueryCache(`home:pg-invites:${user.id}`);
      }
      refetchStays();
      refetchInvites();
    } catch (err) {
      showToast(errorMessage(err, "Couldn't link to PG stay"));
    } finally {
      setJoining(false);
    }
  }

  async function declineInvite(residentId: string) {
    try {
      await pgService.declineInvite(residentId);
      showToast(t("stay_invite_declined"));
      if (user.id) invalidateQueryCache(`home:pg-invites:${user.id}`);
      refetchInvites();
    } catch (err) {
      showToast(errorMessage(err, "Couldn't update invite"));
    }
  }

  async function submitRentPayment(method: PaymentMethod, reference: string | null) {
    if (!payingDue || claiming) return;
    setClaiming(true);
    try {
      await pgService.claimRentPayment(payingDue.id, method, reference);
      haptics.success();
      showToast(t("stay_rent_claimed"));
      setPayingDue(null);
      if (activeStay) invalidateQueryCacheByPrefix(`pg:my-dues:${activeStay.residentId}`);
      refetchDues();
    } catch (err) {
      showToast(errorMessage(err, "Couldn't submit payment claim"));
    } finally {
      setClaiming(false);
    }
  }

  async function submitIssue(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStay || sendingIssue || !issueTitle.trim()) return;
    setSendingIssue(true);
    try {
      await pgService.createTicket(activeStay.residentId, issueCategory, issueTitle.trim(), issueDesc.trim() || undefined);
      haptics.success();
      showToast(t("stay_issue_sent"));
      setIssueOpen(false);
      setIssueTitle("");
      setIssueDesc("");
      refetchTickets();
    } catch (err) {
      showToast(errorMessage(err, "Couldn't submit issue"));
    } finally {
      setSendingIssue(false);
    }
  }

  async function openPgChat() {
    if (!activeStay) return;
    const biz = await businessService.get(activeStay.businessId);
    if (!biz) return;
    await messageUser(biz.ownerUserId, {
      type: "business",
      id: biz.id,
      name: biz.name,
      avatar: biz.coverImage || "",
      ownerUserId: biz.ownerUserId,
    });
  }

  return (
    <div className="screen">
      <AppBar title={t("stay_title")} subtitle={t("stay_subtitle")} onBack={() => nav("/home")} />

      <div className="screen-scroll" ref={containerRef}>
        <PullToRefreshIndicator pullDistance={pullDistance} refreshing={refreshing} threshold={threshold} />

        <div className="page-pad col gap-14" style={{ paddingTop: 12 }}>
          {/* Pending stay invites (matched by verified phone or @username) */}
          {invites.map((inv) => (
            <div key={inv.residentId} className="card col gap-10" style={{ padding: 14, background: "var(--blue-50)", borderColor: "var(--blue-200)" }}>
              <div className="row gap-12 center-v">
                <SafeImg src={inv.businessAvatar ?? undefined} className="thumb" style={{ width: 44, height: 44, borderRadius: 12 }} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="tiny semi" style={{ color: "var(--blue-700)" }}>{t("stay_home_invite_kicker")}</div>
                  <div className="bold ellipsis">{inv.businessName}</div>
                  <div className="tiny muted">
                    {tf("pg_room_label", { room: inv.roomLabel })}
                    {inv.bedLabel ? ` · ${inv.bedLabel}` : ""} · {inr(inv.monthlyRent)}/mo
                  </div>
                </div>
              </div>
              <div className="row gap-8">
                <button
                  type="button"
                  className="btn btn-primary btn-sm grow"
                  disabled={joining}
                  onClick={() => void acceptInvite(inv.residentId)}
                >
                  {t("stay_invite_accept")}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={joining}
                  onClick={() => void declineInvite(inv.residentId)}
                >
                  {t("stay_invite_decline")}
                </button>
              </div>
            </div>
          ))}

          {staysLoading && !staysData ? (
            <div className="col gap-12">
              <Skeleton h={120} r={18} mb={0} />
              <Skeleton h={96} r={16} mb={0} />
            </div>
          ) : !activeStay ? (
            <div className="col gap-14">
              <EmptyState
                emoji=""
                illustration={(
                  <div style={{ width: 56, height: 56, borderRadius: 18, background: "var(--blue-100)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Home size={28} color="var(--blue-500)" />
                  </div>
                )}
                title={t("stay_empty_title")}
                text={t("stay_empty_sub")}
                compact
              />
              <div className="card col gap-10" style={{ padding: 16 }}>
                <div className="semi small">{t("stay_join_title")}</div>
                <div className="tiny muted">{t("stay_join_sub")}</div>
                <div className="row gap-8">
                  <input
                    className="input grow"
                    aria-label={t("stay_join_title")}
                    placeholder={t("stay_join_ph")}
                    value={joinCode}
                    maxLength={10}
                    autoCapitalize="characters"
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={joining || joinCode.trim().length < 4}
                    onClick={() => void acceptInvite(undefined, joinCode)}
                  >
                    {t("stay_join_btn")}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              {stays.length > 1 && (
                <div className="row gap-6" style={{ flexWrap: "wrap" }}>
                  {stays.map((s) => (
                    <button
                      key={s.residentId}
                      type="button"
                      className={`chip ${s.residentId === activeStay.residentId ? "active" : ""}`}
                      onClick={() => setSelectedStayId(s.residentId)}
                    >
                      {s.businessName}
                    </button>
                  ))}
                </div>
              )}

              {/* Stay Summary Card */}
              <div className="card col gap-12" style={{ padding: 16 }}>
                <div className="row gap-12 center-v">
                  <SafeImg src={activeStay.businessAvatar ?? undefined} className="thumb" style={{ width: 52, height: 52, borderRadius: 14 }} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row gap-6 center-v" style={{ flexWrap: "wrap" }}>
                      <span className="bold">{activeStay.businessName}</span>
                      <span className="badge badge-blue">{tf("pg_room_label", { room: activeStay.roomLabel })}</span>
                      {activeStay.status === "NOTICE" && <span className="badge badge-amber">{t("pg_status_notice")}</span>}
                    </div>
                    <div className="tiny muted" style={{ marginTop: 2 }}>
                      {activeStay.bedLabel ? `${activeStay.bedLabel} · ` : ""}{inr(activeStay.monthlyRent)}/mo · Due {activeStay.dueDay}th
                      {activeStay.depositAmount > 0 ? ` · ${tf("stay_deposit_label", { amount: inr(activeStay.depositAmount) })}` : ""}
                    </div>
                  </div>
                </div>
                <div className="row gap-8">
                  <button type="button" className="btn btn-outline btn-sm grow row gap-6 center" onClick={() => void openPgChat()}>
                    <MessageCircle size={15} /> {t("stay_message_pg")}
                  </button>
                  <button type="button" className="btn btn-outline btn-sm grow row gap-6 center" onClick={() => nav(`/business/${activeStay.businessId}`)}>
                    <Store size={15} /> {t("stay_view_pg")}
                  </button>
                </div>
              </div>

              {/* Rent & Dues */}
              <section className="col gap-8">
                <div className="row between center-v">
                  <div className="small semi muted">{t("stay_receipts_title")}</div>
                  <Wallet size={16} color="var(--blue-500)" />
                </div>
                <div className="tiny muted">{t("pg_ledger_note")}</div>
                {openDues.length === 0 && settledDues.length === 0 ? (
                  <div className="card tiny muted" style={{ padding: 14 }}>{t("stay_home_settled")}</div>
                ) : (
                  <div className="col gap-8">
                    {openDues.map((d) => (
                      <div key={d.id} className="card col gap-10" style={{ padding: 14 }}>
                        <div className="row between center-v gap-10">
                          <div className="col" style={{ gap: 2 }}>
                            <span className="bold">{d.title} · {d.billingMonth}</span>
                            <span className="tiny muted">{tf("stay_due_label", { date: d.dueDate })}</span>
                          </div>
                          <span className="bold tabular-nums" style={{ fontSize: 16 }}>{inr(d.amount)}</span>
                        </div>
                        {d.rejectionReason && (
                          <div className="tiny" style={{ color: "var(--red-600)" }}>{d.rejectionReason}</div>
                        )}
                        {d.status === "PENDING_CONFIRM" ? (
                          <PaymentStatusCard
                            paymentStatus={d.status}
                            paymentMethod={d.paymentMethod}
                            paymentAmount={d.amount}
                            paymentReference={d.reference}
                            claimantName={user.name || "You"}
                            viewerIsPayer={true}
                            variant="inline"
                          />
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm btn-block"
                            onClick={() => setPayingDue(d)}
                          >
                            {d.rejectionReason ? t("stay_retry_pay") : t("stay_pay_rent")}
                          </button>
                        )}
                      </div>
                    ))}
                    {settledDues.slice(0, 6).map((d) => (
                      <div key={d.id} className="card row between center-v gap-10" style={{ padding: 12 }}>
                        <div className="row gap-8 center-v">
                          <CheckCircle2 size={16} color="var(--green-600)" />
                          <div className="col">
                            <span className="semi small">{d.title} · {d.billingMonth}</span>
                            <span className="tiny muted">{d.status === "WAIVED" ? "Waived" : d.paymentMethod ?? "Paid"}</span>
                          </div>
                        </div>
                        <span className="bold small tabular-nums" style={{ color: "var(--green-700)" }}>{inr(d.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* PG Notices */}
              <section className="col gap-8">
                <div className="row between center-v">
                  <div className="small semi muted">{t("stay_notices_title")}</div>
                  <Megaphone size={16} color="var(--brand-600)" />
                </div>
                {notices.length === 0 ? (
                  <div className="card tiny muted" style={{ padding: 14 }}>{t("stay_notices_empty")}</div>
                ) : (
                  notices.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="card col gap-4"
                      style={{ padding: 14, textAlign: "left" }}
                      onClick={() => nav(`/community/${p.id}`)}
                    >
                      <span className="semi small">{p.title || p.type}</span>
                      <span className="tiny muted ellipsis">{p.body}</span>
                    </button>
                  ))
                )}
              </section>

              {/* Maintenance & Tickets */}
              <section className="col gap-8">
                <div className="row between center-v">
                  <div className="small semi muted">{t("stay_issues_title")}</div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm row gap-4 center-v"
                    onClick={() => setIssueOpen(true)}
                  >
                    <Plus size={14} /> {t("stay_raise_issue")}
                  </button>
                </div>
                {tickets.map((tk) => (
                  <div key={tk.id} className="card col gap-4" style={{ padding: 12 }}>
                    <div className="row between center-v gap-8">
                      <span className="semi small">{tk.title}</span>
                      <span className={`badge ${tk.status === "RESOLVED" ? "badge-green" : tk.status === "IN_PROGRESS" ? "badge-blue" : "badge-amber"}`}>
                        {tk.status.replace("_", " ")}
                      </span>
                    </div>
                    {tk.resolutionNote && <span className="tiny muted">{tk.resolutionNote}</span>}
                  </div>
                ))}
                {tickets.length === 0 && (
                  <div className="card row gap-8 center-v tiny muted" style={{ padding: 14 }}>
                    <Wrench size={15} /> {t("pg_empty_issues")}
                  </div>
                )}
              </section>

              {/* Compact join another stay with code */}
              <div className="card col gap-8" style={{ padding: 14 }}>
                <div className="tiny semi muted">{t("stay_join_title")}</div>
                <div className="row gap-8">
                  <input
                    className="input grow"
                    aria-label={t("stay_join_title")}
                    placeholder={t("stay_join_ph")}
                    value={joinCode}
                    maxLength={10}
                    autoCapitalize="characters"
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  />
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={joining || joinCode.trim().length < 4}
                    onClick={() => void acceptInvite(undefined, joinCode)}
                  >
                    {t("stay_join_btn")}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
        <div style={{ height: 28 }} />
      </div>

      {/* Rent Payment Sheet */}
      <AccessibleSheet
        isOpen={Boolean(payingDue)}
        onClose={() => setPayingDue(null)}
        title={payingDue ? `${payingDue.title} · ${payingDue.billingMonth}` : t("stay_pay_rent")}
      >
        {payingDue && activeStay && (
          <div className="col gap-14">
            <div className="card row between center-v" style={{ padding: 12, background: "var(--brand-50)" }}>
              <span className="small semi">{activeStay.businessName}</span>
              <span className="bold tabular-nums">{inr(payingDue.amount)}</span>
            </div>
            <PaymentMethodPanel
              businessUpiId={activeStay.businessUpiId}
              businessName={activeStay.businessName}
              amount={payingDue.amount}
              txnNote={`PG Rent ${payingDue.billingMonth}`}
              claiming={claiming}
              onSubmit={(method, ref) => void submitRentPayment(method, ref)}
            />
          </div>
        )}
      </AccessibleSheet>

      {/* Report Issue Sheet */}
      <AccessibleSheet isOpen={issueOpen} onClose={() => setIssueOpen(false)} title={t("stay_raise_issue")}>
        <form className="col gap-12" onSubmit={(e) => void submitIssue(e)}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="stay-issue-cat">{t("stay_issue_cat")}</label>
            <select
              id="stay-issue-cat"
              className="input"
              value={issueCategory}
              onChange={(e) => setIssueCategory(e.target.value as PgTicketCategory)}
            >
              <option value="MAINTENANCE">Maintenance</option>
              <option value="CLEANING">Cleaning</option>
              <option value="WIFI">Wi-Fi</option>
              <option value="FOOD">Food / Mess</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="stay-issue-title">{t("stay_issue_title_label")}</label>
            <input
              id="stay-issue-title"
              className="input"
              placeholder={t("stay_issue_title_ph")}
              value={issueTitle}
              onChange={(e) => setIssueTitle(e.target.value)}
              required
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="stay-issue-desc">{t("stay_issue_desc_label")}</label>
            <textarea
              id="stay-issue-desc"
              className="input"
              rows={3}
              placeholder={t("stay_issue_desc_ph")}
              value={issueDesc}
              onChange={(e) => setIssueDesc(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={sendingIssue || !issueTitle.trim()}>
            {sendingIssue ? t("pg_saving") : t("stay_issue_submit")}
          </button>
        </form>
      </AccessibleSheet>
    </div>
  );
}
