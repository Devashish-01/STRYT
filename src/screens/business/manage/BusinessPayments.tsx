import { useState } from "react";
import { useParams } from "react-router-dom";
import { AppBar, SafeImg, PullToRefreshIndicator } from "@/components/common";
import { inr } from "@/lib/format";
import { appointmentService, bulkService, businessService, customPaymentService, pgService } from "@/services";
import { ownerVisibleCustomerName } from "@/services/engagement/appointmentService";
import { invalidateQueryCacheByPrefix, useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { Skeleton, ErrorView } from "@/components/states";
import { PaymentStatusCard } from "@/components/PaymentStatusCard";
import { CustomerKhataSection } from "@/components/appointments/CustomerKhataSection";
import { hasSellerFeature } from "@/lib/sellerFeatures";
import type { AppointmentRecord, QueueOwnerToken, CustomPayment, PgRentDue } from "@/types";
import ManageNav from "./ManageNav";
import { useApp } from "@/store";
import { errorMessage } from "@/lib/errorMessage";

/**
 * The business console's single payments home — appointment claims and queue
 * claims side by side, with confirm/reject and a request-payment nudge for
 * outstanding balances. Replaces the old "Payments" dashboard tile that
 * landed on BusinessHub (a generic link-hub, not an actions screen); mirrors
 * ProviderMoney.tsx's already-correct pattern for the provider console.
 */
export default function BusinessPayments() {
  const { id = "" } = useParams();
  const { showToast } = useApp();
  const { data: b } = useQuery(() => businessService.get(id), [id], `business:${id}`);

  const { data: aptsData, loading: aptsLoading, error: aptsError, refetch: refetchApts } = useQueryWithRealtime<AppointmentRecord[]>(
    () => appointmentService.listForTarget(id),
    "appointments",
    [id],
    `target_id=eq.${id}`
  );
  const { data: queueData, loading: queueLoading, error: queueError, refetch: refetchQueue } = useQueryWithRealtime(
    () => businessService.queueOwnerState(id),
    "queue_tokens",
    [id],
    `business_id=eq.${id}`,
    `queue:${id}`
  );
  const { data: customData, loading: customLoading, error: customError, refetch: refetchCustom } = useQueryWithRealtime<CustomPayment[]>(
    () => customPaymentService.listForTarget("BUSINESS", id),
    "custom_payments",
    [id],
    `target_id=eq.${id}`,
    `custom-payments:${id}`
  );
  const { data: bulkDepositData, loading: bulkLoading, error: bulkError, refetch: refetchBulkDeposits } = useQueryWithRealtime(
    () => bulkService.pendingDepositsForBusiness(id),
    "bulk_deal_pledges",
    [id],
    undefined,
    `bulk-deposits:${id}`
  );
  const pgResidentsEnabled = hasSellerFeature(b, "residents", false);
  const { data: pgDuesData, refetch: refetchPgDues } = useQueryWithRealtime<PgRentDue[]>(
    () => (pgResidentsEnabled ? pgService.listRentDues(id) : Promise.resolve([])),
    "pg_rent_dues",
    [id, pgResidentsEnabled],
    pgResidentsEnabled ? `business_id=eq.${id}` : undefined,
    pgResidentsEnabled ? `pg:${id}:dues:payments` : undefined,
  );

  const { containerRef, pullDistance, refreshing, threshold } = usePullToRefresh<HTMLDivElement>(async () => {
    refetchApts();
    refetchQueue();
    refetchCustom();
    refetchBulkDeposits();
    if (pgResidentsEnabled) refetchPgDues();
  });

  const [processingApt, setProcessingApt] = useState<string | null>(null);
  const [processingQueue, setProcessingQueue] = useState<string | null>(null);
  const [processingCustom, setProcessingCustom] = useState<string | null>(null);
  const [processingBulk, setProcessingBulk] = useState<string | null>(null);
  const [processingPgDue, setProcessingPgDue] = useState<string | null>(null);
  const [nudging, setNudging] = useState<string | null>(null);

  if (!id) {
    return (
      <div className="screen">
        <AppBar title="Payments" />
      </div>
    );
  }

  const appointments = aptsData ?? [];
  const queueTokens: QueueOwnerToken[] = [
    ...(queueData?.waiting ?? []),
    ...(queueData?.called ?? []),
    ...(queueData?.served ?? []),
  ];
  const customPayments = customData ?? [];

  const aptClaims = appointments.filter((a) => a.paymentStatus === "PENDING_CONFIRM");
  const queueClaims = queueTokens.filter((t) => t.paymentStatus === "PENDING_CONFIRM");
  // No "outstanding" bucket for these — unlike an appointment/queue token, a
  // custom payment has no un-nudged pre-state; it either exists as a claim
  // (PENDING_CONFIRM) or it doesn't exist yet at all.
  const customClaims = customPayments.filter((p) => p.status === "PENDING_CONFIRM");
  const bulkDepositClaims = bulkDepositData ?? [];
  const pgRentClaims = (pgDuesData ?? []).filter((d) => d.status === "PENDING_CONFIRM");
  const pgRentRecentlyPaid = (pgDuesData ?? []).filter((d) => d.status === "PAID").slice(0, 15);
  const customRecentlyPaid = customPayments.filter((p) => p.status === "PAID").slice(0, 15);

  const aptOutstanding = appointments.filter(
    (a) => (a.status === "ACCEPTED" || a.status === "COMPLETED") &&
      (a.paymentStatus ?? "UNPAID") === "UNPAID" && (a.packagePrice ?? 0) > 0
  );
  // Queue outstanding only makes sense once served — mirrors QueueManager's
  // own nudge-eligible set (WAITING/CALLED haven't been charged anything yet).
  const queueOutstanding = (queueData?.served ?? []).filter(
    (t) => (t.paymentStatus ?? "UNPAID") === "UNPAID" || t.paymentStatus === "REJECTED"
  );

  const aptRecentlyPaid = appointments
    .filter((a) => a.paymentStatus === "PAID")
    .sort((a, c) => new Date(c.scheduledForISO).getTime() - new Date(a.scheduledForISO).getTime())
    .slice(0, 15);
  const queueRecentlyPaid = (queueData?.served ?? []).filter((t) => t.paymentStatus === "PAID");

  async function handleApt(apt: AppointmentRecord, action: "CONFIRM" | "REJECT") {
    setProcessingApt(apt.id);
    try {
      if (action === "CONFIRM") {
        await appointmentService.confirmPayment(apt.id);
        showToast("Payment confirmed ✓");
      } else {
        await appointmentService.rejectPaymentClaim(apt.id);
        showToast("Payment claim rejected — customer notified.");
      }
      refetchApts();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't update payment status. Try again."));
    } finally {
      setProcessingApt(null);
    }
  }

  async function handleQueue(token: QueueOwnerToken, action: "CONFIRM" | "REJECT") {
    setProcessingQueue(token.id);
    try {
      if (action === "CONFIRM") {
        await businessService.confirmQueuePayment(token.id);
        showToast(`✓ Payment confirmed — ${token.name}`);
      } else {
        await businessService.rejectQueuePaymentClaim(token.id);
        showToast(`Payment claim rejected — ${token.name}`);
      }
      refetchQueue();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't update — try again"));
    } finally {
      setProcessingQueue(null);
    }
  }

  async function handleCustom(payment: CustomPayment, action: "CONFIRM" | "REJECT") {
    setProcessingCustom(payment.id);
    try {
      if (action === "CONFIRM") {
        await customPaymentService.confirm(payment.id);
        showToast("Payment confirmed ✓");
      } else {
        await customPaymentService.reject(payment.id);
        showToast("Payment claim rejected — customer notified.");
      }
      refetchCustom();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't update payment status. Try again."));
    } finally {
      setProcessingCustom(null);
    }
  }

  async function handleBulkDeposit(item: { dealId: string; userId: string; pledgerName?: string | null }, action: "CONFIRM" | "REJECT") {
    setProcessingBulk(item.userId);
    try {
      if (action === "CONFIRM") {
        await bulkService.confirmDeposit(item.dealId, item.userId);
        showToast("Deposit confirmed ✓");
      } else {
        await bulkService.rejectDeposit(item.dealId, item.userId);
        showToast("Deposit claim rejected — pledger notified.");
      }
      refetchBulkDeposits();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't update payment status. Try again."));
    } finally {
      setProcessingBulk(null);
    }
  }

  async function handleNudgeApt(apt: AppointmentRecord) {
    setNudging(apt.id);
    try {
      await appointmentService.nudgePayment(apt.id);
      showToast("Payment request nudge sent 🔔");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't send payment nudge."));
    } finally {
      setNudging(null);
    }
  }

  async function handleNudgeQueue(token: QueueOwnerToken) {
    setNudging(token.id);
    try {
      await businessService.nudgeQueuePayment(token.id);
      showToast(`🔔 Payment request sent — ${token.name}`);
    } catch (e) {
      showToast(errorMessage(e, "Couldn't send payment nudge."));
    } finally {
      setNudging(null);
    }
  }

  async function handlePgRent(due: PgRentDue, action: "CONFIRM" | "REJECT") {
    setProcessingPgDue(due.id);
    try {
      await pgService.decideRentPayment(due.id, action);
      showToast(action === "CONFIRM" ? "Rent payment confirmed ✓" : "Payment claim rejected — resident notified.");
      invalidateQueryCacheByPrefix(`pg:${id}:`);
      refetchPgDues();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't update rent payment. Try again."));
    } finally {
      setProcessingPgDue(null);
    }
  }

  const claimsCount = aptClaims.length + queueClaims.length + customClaims.length + bulkDepositClaims.length + pgRentClaims.length;
  const outstandingCount = aptOutstanding.length + queueOutstanding.length;

  const isInitialLoading = (aptsLoading && !aptsData) || (queueLoading && !queueData) || (customLoading && !customData) || (bulkLoading && !bulkDepositData);
  const anySourceFailed = !!(aptsError || queueError || customError || bulkError);
  const allSourcesFailed = anySourceFailed && !aptsData && !queueData && !customData && !bulkDepositData;

  const refetchAll = () => {
    refetchApts();
    refetchQueue();
    refetchCustom();
    refetchBulkDeposits();
    if (pgResidentsEnabled) refetchPgDues();
  };

  return (
    <div className="screen with-nav">
      <AppBar title="Payments" subtitle={b?.name ? `For ${b.name}` : "Booking & queue payments"} />
      <div className="screen-scroll page-pad col gap-16" style={{ paddingBottom: 24 }} ref={containerRef}>
        <PullToRefreshIndicator pullDistance={pullDistance} refreshing={refreshing} threshold={threshold} />

        {isInitialLoading && (
          <div className="col gap-12" aria-busy="true" aria-label="Loading payments">
            <Skeleton h={84} r={16} mb={0} />
            <Skeleton h={110} r={16} mb={0} />
            <Skeleton h={110} r={16} mb={0} />
          </div>
        )}

        {allSourcesFailed && !isInitialLoading && (
          <ErrorView
            error={aptsError || queueError || customError || bulkError || ({ code: "UNKNOWN", message: "Couldn't load payment records." } as any)}
            onRetry={refetchAll}
          />
        )}

        {anySourceFailed && !allSourcesFailed && (
          <div className="card row between center-v" style={{ padding: "10px 14px", background: "var(--red-50)", border: "1px solid var(--red-200)", borderRadius: 12 }}>
            <span className="tiny semi" style={{ color: "var(--red-700)" }}>Some payment updates couldn't be loaded.</span>
            <button className="btn btn-outline btn-xs" style={{ minHeight: 32 }} onClick={refetchAll}>Retry</button>
          </div>
        )}

        {!isInitialLoading && !anySourceFailed && claimsCount === 0 && outstandingCount === 0 && aptRecentlyPaid.length === 0 && queueRecentlyPaid.length === 0 && customRecentlyPaid.length === 0 && pgRentRecentlyPaid.length === 0 && (
          <div className="card col center" style={{ padding: 28, gap: 6 }}>
            <span style={{ fontSize: 28 }}>💳</span>
            <span className="tiny muted">Payment claims and history will show up here.</span>
          </div>
        )}

        {claimsCount > 0 && (
          <div>
            <div className="small semi muted" style={{ marginBottom: 8 }}>To confirm ({claimsCount})</div>
            <div className="col gap-10">
              {aptClaims.map((apt) => (
                <div key={apt.id} className="card col gap-10" style={{ padding: 14 }}>
                  <div className="row gap-10 center-v">
                    <SafeImg src={apt.customerAvatar} variant="avatar" style={{ width: 38, height: 38 }} />
                    <div className="grow">
                      <div className="bold small">{ownerVisibleCustomerName(apt)}</div>
                      <div className="tiny muted">{apt.dateLabel} at {apt.timeLabel}{apt.packageName ? ` · ${apt.packageName}` : ""}</div>
                    </div>
                  </div>
                  <PaymentStatusCard
                    paymentStatus={apt.paymentStatus}
                    paymentMethod={apt.paymentMethod}
                    paymentAmount={apt.paymentAmount}
                    paymentReference={apt.paymentReference}
                    claimantName={apt.customerName}
                    viewerIsPayer={false}
                    busy={processingApt === apt.id}
                    onConfirm={() => handleApt(apt, "CONFIRM")}
                    onReject={() => handleApt(apt, "REJECT")}
                  />
                </div>
              ))}
              {queueClaims.map((t) => (
                <div key={t.id} className="card col gap-10" style={{ padding: 14 }}>
                  <div className="row gap-10 center-v">
                    <span className="badge badge-gray" style={{ fontSize: 9, padding: "1px 6px" }}>Queue</span>
                    <div className="grow">
                      <div className="bold small">{t.name}</div>
                      <div className="tiny muted">{t.partySize}</div>
                    </div>
                  </div>
                  <PaymentStatusCard
                    paymentStatus={t.paymentStatus}
                    paymentMethod={t.paymentMethod}
                    paymentAmount={t.paymentAmount}
                    paymentReference={t.paymentReference}
                    claimantName={t.name}
                    viewerIsPayer={false}
                    busy={processingQueue === t.id}
                    onConfirm={() => handleQueue(t, "CONFIRM")}
                    onReject={() => handleQueue(t, "REJECT")}
                  />
                </div>
              ))}
              {customClaims.map((p) => (
                <div key={p.id} className="card col gap-10" style={{ padding: 14 }}>
                  <div className="row gap-10 center-v">
                    <SafeImg src={p.payerAvatar ?? undefined} variant="avatar" style={{ width: 38, height: 38 }} />
                    <div className="grow">
                      <div className="bold small">{p.payerName || "Customer"}</div>
                      <div className="tiny muted">{p.note || "Custom payment"}</div>
                    </div>
                  </div>
                  <PaymentStatusCard
                    paymentStatus={p.status}
                    paymentMethod={p.method}
                    paymentAmount={p.amount}
                    paymentReference={p.reference}
                    claimantName={p.payerName || "Customer"}
                    viewerIsPayer={false}
                    busy={processingCustom === p.id}
                    onConfirm={() => handleCustom(p, "CONFIRM")}
                    onReject={() => handleCustom(p, "REJECT")}
                  />
                </div>
              ))}
              {/* Bulk-deal deposit claims — previously invisible anywhere on
                  this screen (flow-completeness audit, workflow 16). */}
              {bulkDepositClaims.map((pl) => (
                <div key={pl.id} className="card col gap-10" style={{ padding: 14 }}>
                  <div className="row gap-10 center-v">
                    <span className="badge badge-gray" style={{ fontSize: 9, padding: "1px 6px" }}>Bulk deal</span>
                    <div className="grow">
                      <div className="bold small">{pl.pledgerName || "A pledger"}</div>
                      <div className="tiny muted">{pl.dealTitle}</div>
                    </div>
                  </div>
                  <PaymentStatusCard
                    paymentStatus={pl.depositStatus}
                    paymentMethod={pl.depositMethod}
                    paymentAmount={pl.depositAmount}
                    paymentReference={pl.depositReference}
                    claimantName={pl.pledgerName || "Pledger"}
                    viewerIsPayer={false}
                    busy={processingBulk === pl.userId}
                    onConfirm={() => handleBulkDeposit({ dealId: pl.dealId, userId: pl.userId, pledgerName: pl.pledgerName }, "CONFIRM")}
                    onReject={() => handleBulkDeposit({ dealId: pl.dealId, userId: pl.userId, pledgerName: pl.pledgerName }, "REJECT")}
                  />
                </div>
              ))}
              {pgRentClaims.map((d) => (
                <div key={d.id} className="card col gap-10" style={{ padding: 14 }}>
                  <div className="row gap-10 center-v">
                    <span className="badge badge-blue" style={{ fontSize: 9, padding: "1px 6px" }}>PG Rent</span>
                    <div className="grow">
                      <div className="bold small">{d.residentName || "Resident"}</div>
                      <div className="tiny muted">Room {d.roomLabel ?? "-"} · {d.title} ({d.billingMonth})</div>
                    </div>
                  </div>
                  <PaymentStatusCard
                    paymentStatus={d.status}
                    paymentMethod={d.paymentMethod}
                    paymentAmount={d.amount}
                    paymentReference={d.reference}
                    claimantName={d.residentName || "Resident"}
                    viewerIsPayer={false}
                    busy={processingPgDue === d.id}
                    onConfirm={() => void handlePgRent(d, "CONFIRM")}
                    onReject={() => void handlePgRent(d, "REJECT")}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <CustomerKhataSection appointments={appointments} onRefresh={refetchApts} />

        {outstandingCount > 0 && (
          <div>
            <div className="small semi muted" style={{ marginBottom: 8 }}>Queue & Single Outstanding ({outstandingCount})</div>
            <div className="col gap-8">
              {aptOutstanding.map((apt) => (
                <div key={apt.id} className="card row between center-v" style={{ padding: 12 }}>
                  <div className="row gap-10 center-v">
                    <SafeImg src={apt.customerAvatar} variant="avatar" style={{ width: 34, height: 34 }} />
                    <div>
                      <div className="semi small">{ownerVisibleCustomerName(apt)}</div>
                      <div className="tiny muted">{apt.dateLabel}{apt.packageName ? ` · ${apt.packageName}` : ""}</div>
                    </div>
                  </div>
                  <div className="row gap-8 center-v">
                    <span className="badge badge-amber" style={{ fontSize: 11 }}>{inr(apt.packagePrice ?? 0)}</span>
                    <button className="btn btn-outline btn-sm" style={{ fontSize: 11, padding: "4px 8px", color: "var(--amber-700)", borderColor: "var(--amber-200)" }} disabled={nudging === apt.id} onClick={() => handleNudgeApt(apt)}>
                      🔔 {nudging === apt.id ? "…" : "Nudge"}
                    </button>
                  </div>
                </div>
              ))}
              {queueOutstanding.map((t) => (
                <div key={t.id} className="card row between center-v" style={{ padding: 12 }}>
                  <div>
                    <div className="row gap-6 center-v">
                      <span className="badge badge-gray" style={{ fontSize: 9, padding: "1px 6px" }}>Queue</span>
                      <div className="semi small">{t.name}</div>
                    </div>
                    <div className="tiny muted" style={{ marginTop: 2 }}>{t.partySize}</div>
                  </div>
                  <div className="row gap-8 center-v">
                    {t.paymentAmount != null && <span className="badge badge-amber" style={{ fontSize: 11 }}>{inr(t.paymentAmount)}</span>}
                    <button className="btn btn-outline btn-sm" style={{ fontSize: 11, padding: "4px 8px", color: "var(--amber-700)", borderColor: "var(--amber-200)" }} disabled={nudging === t.id} onClick={() => handleNudgeQueue(t)}>
                      🔔 {nudging === t.id ? "…" : "Nudge"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {(aptRecentlyPaid.length > 0 || queueRecentlyPaid.length > 0 || customRecentlyPaid.length > 0 || pgRentRecentlyPaid.length > 0) && (
          <div>
            <div className="small semi muted" style={{ marginBottom: 8 }}>Recently paid</div>
            <div className="card" style={{ overflow: "hidden", padding: 0 }}>
              {aptRecentlyPaid.map((apt, i) => (
                <div key={apt.id} className="row between center-v" style={{ padding: "12px 14px", borderTop: i > 0 ? "1px solid var(--line)" : "none" }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="semi small">{ownerVisibleCustomerName(apt)}</div>
                    <div className="tiny muted ellipsis">{apt.dateLabel}{apt.packageName ? ` · ${apt.packageName}` : ""}</div>
                  </div>
                  <span className="semi small">{inr(apt.paymentAmount ?? apt.packagePrice ?? 0)}</span>
                </div>
              ))}
              {queueRecentlyPaid.map((t, i) => (
                <div key={t.id} className="row between center-v" style={{ padding: "12px 14px", borderTop: (aptRecentlyPaid.length + i) > 0 ? "1px solid var(--line)" : "none" }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="row gap-6 center-v">
                      <span className="badge badge-gray" style={{ fontSize: 9, padding: "1px 6px" }}>Queue</span>
                      <div className="semi small">{t.name}</div>
                    </div>
                  </div>
                  <span className="semi small">{t.paymentAmount != null ? inr(t.paymentAmount) : "—"}</span>
                </div>
              ))}
              {customRecentlyPaid.map((p, i) => (
                <div key={p.id} className="row between center-v" style={{ padding: "12px 14px", borderTop: (aptRecentlyPaid.length + queueRecentlyPaid.length + i) > 0 ? "1px solid var(--line)" : "none" }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="semi small ellipsis">{p.payerName || "Customer"}</div>
                    <div className="tiny muted ellipsis">{p.note || "Custom payment"}</div>
                  </div>
                  <span className="semi small">{inr(p.amount)}</span>
                </div>
              ))}
              {pgRentRecentlyPaid.map((d, i) => (
                <div key={d.id} className="row between center-v" style={{ padding: "12px 14px", borderTop: (aptRecentlyPaid.length + queueRecentlyPaid.length + customRecentlyPaid.length + i) > 0 ? "1px solid var(--line)" : "none" }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="row gap-6 center-v">
                      <span className="badge badge-blue" style={{ fontSize: 9, padding: "1px 6px" }}>PG Rent</span>
                      <div className="semi small ellipsis">{d.residentName || "Resident"}</div>
                    </div>
                    <div className="tiny muted ellipsis">Room {d.roomLabel ?? "-"} · {d.billingMonth}</div>
                  </div>
                  <span className="semi small">{inr(d.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <ManageNav bizId={id} />
    </div>
  );
}
