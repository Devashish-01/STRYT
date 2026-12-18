import { useState } from "react";
import { SafeImg } from "@/components/common";
import { DayNumberBadge } from "@/components/DayNumberBadge";
import { OrderLines } from "@/components/OrderLines";
import { PaymentStatusCard } from "@/components/PaymentStatusCard";
import { CancelAttributionNote } from "@/components/appointments/CancelAttributionNote";
import {
  getBookingTargetPresentation,
  getPaymentBadgeMeta,
} from "@/components/appointments/bookingPresentation";
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Image as ImageIcon,
  MapPin,
  RotateCcw,
  Star,
  Store,
  User,
  X as XIcon,
} from "@/components/Icons";
import { formatOrderDateTime, inr } from "@/lib/format";
import { haptics } from "@/lib/haptics";
import { useI18n } from "@/lib/i18n";
import { amountDue, isAutoOrderNote, summarizeLines } from "@/lib/orderLines";
import { APPOINTMENT_STATUS_BADGE } from "@/lib/statusBadges";
import type { AppointmentRecord } from "@/types";

export function BookingAppointmentCard({
  apt,
  dateDisplay,
  todayBusinessDate,
  tab,
  payable,
  canModify,
  isDismissible,
  busy,
  cancelling,
  openingTarget,
  loadingPay,
  defaultExpanded = false,
  onPay,
  onCancel,
  onReschedule,
  onBookAgain,
  onReview,
  onDismiss,
  onPreviewPhoto,
  onNavigateProfile,
}: {
  apt: AppointmentRecord;
  dateDisplay: string;
  todayBusinessDate: string;
  tab: "UPCOMING" | "PAST";
  payable: boolean;
  canModify: boolean;
  isDismissible: boolean;
  busy: boolean;
  cancelling: boolean;
  openingTarget: boolean;
  loadingPay: boolean;
  defaultExpanded?: boolean;
  onPay: (apt: AppointmentRecord) => void;
  onCancel: (apt: AppointmentRecord) => void;
  onReschedule: (apt: AppointmentRecord) => void;
  onBookAgain: (apt: AppointmentRecord) => void;
  onReview: (apt: AppointmentRecord) => void;
  onDismiss: (apt: AppointmentRecord) => void;
  onPreviewPhoto: (url: string) => void;
  onNavigateProfile: (route: string) => void;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const { t, tf, lang } = useI18n();
  const pres = getBookingTargetPresentation(apt);
  const due = amountDue(apt);
  const paymentBadge = getPaymentBadgeMeta(apt.paymentStatus);
  const reservedOrService = apt.packageName || (apt.items?.length ? summarizeLines(apt.items) : "");
  const displayAmount = apt.packagePrice && apt.packagePrice > 0 ? apt.packagePrice : due;
  const hasLineItems = Boolean(apt.items && apt.items.length > 0);
  const whenSummary = apt.isAsap
    ? `${t("dlv_asap_tag")} · ${formatOrderDateTime(apt.createdAtISO || apt.scheduledForISO, lang, t)}`
    : `${dateDisplay} at ${apt.timeLabel}`;
  const isUnpaidActionable = payable && (!apt.paymentStatus || apt.paymentStatus === "UNPAID" || apt.paymentStatus === "REJECTED");

  function toggleExpand() {
    haptics.selection();
    setExpanded((prev) => !prev);
  }

  return (
    <div
      className="card col queue-row-enter"
      data-booking-target-type={apt.targetType}
      style={{
        padding: 0,
        overflow: "hidden",
        border: expanded ? "1px solid var(--brand-200)" : "1px solid var(--line)",
        borderLeft: pres.isProvider ? "3px dashed var(--brand-400)" : "3px solid var(--ink-400)",
        transition: "border-color 0.2s ease",
      }}
    >
      {/* Compact normal card header — tap anywhere on the row to open/close full product & booking dropdown */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-label={`${apt.targetName} — ${expanded ? t("booking_hide_details") : t("booking_view_details")}`}
        onClick={toggleExpand}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggleExpand();
          }
        }}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "12px 14px",
          cursor: "pointer",
          background: expanded ? "var(--brand-50)" : "var(--surface)",
          transition: "background 0.2s ease",
        }}
      >
        {/* Left: Distinct Business square vs Provider circle avatar + corner emblem */}
        <div style={{ position: "relative", flexShrink: 0 }}>
          {apt.targetAvatar ? (
            <SafeImg
              src={apt.targetAvatar}
              alt={apt.targetName}
              variant="avatar"
              style={{
                width: 44,
                height: 44,
                borderRadius: pres.avatarRadius,
                border: pres.isProvider ? "1.5px solid var(--brand-300)" : "1px solid var(--line)",
                objectFit: "cover",
              }}
            />
          ) : (
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: pres.avatarRadius,
                background: pres.isProvider ? "var(--brand-50)" : "var(--ink-100)",
                border: pres.isProvider ? "1.5px solid var(--brand-300)" : "1px solid var(--line)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: pres.isProvider ? "var(--brand-700)" : "var(--ink-700)",
              }}
              aria-hidden="true"
            >
              {pres.isProvider ? <User size={20} /> : <Store size={20} />}
            </div>
          )}
          <span
            aria-hidden="true"
            style={{
              position: "absolute",
              bottom: -3,
              right: -3,
              width: 18,
              height: 18,
              borderRadius: pres.isProvider ? "50%" : 5,
              background: "var(--surface)",
              border: "1px solid var(--line)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: pres.isProvider ? "var(--brand-700)" : "var(--ink-700)",
              boxShadow: "0 1px 2px rgba(0,0,0,0.08)",
            }}
          >
            {pres.isProvider ? <User size={10} /> : <Store size={10} />}
          </span>
        </div>

        {/* Center: Target type label + name + compact summary */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            className="row gap-4 center-v"
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              color: pres.isProvider ? "var(--brand-700)" : "var(--ink-600)",
              marginBottom: 2,
            }}
          >
            {pres.isProvider ? <User size={10} /> : <Store size={10} />}
            <span>{t(pres.typeLabelKey)}</span>
          </div>

          <div
            className="bold small"
            style={{
              color: "var(--ink-900)",
              lineHeight: 1.3,
              overflow: "hidden",
              textOverflow: "ellipsis",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflowWrap: "anywhere",
            }}
          >
            {apt.targetName}
          </div>

          <div className="tiny muted ellipsis" style={{ marginTop: 2 }}>
            {reservedOrService ? `${reservedOrService} · ${whenSummary}` : whenSummary}
          </div>

          {apt.visitPlanId && (
            <div className="tiny semi" style={{ color: "var(--brand-700)", marginTop: 2 }}>
              🔁 {t("rv_visit_tag")}
            </div>
          )}

          {apt.paymentStatus === "PENDING_CONFIRM" && (
            <div style={{ fontSize: 10.5, fontWeight: 600, color: "var(--amber-700)", marginTop: 3 }}>
              ⏳ {t("awaiting_confirmation")}
            </div>
          )}
          {apt.isOutOfRange && apt.status === "PENDING" && (
            <div style={{ fontSize: 10.5, fontWeight: 600, color: "var(--amber-700)", marginTop: 3 }}>
              📍 Out of radius · Pending confirmation
            </div>
          )}
        </div>

        {/* Right: Amount + Single Status Pill + Dropdown Chevron */}
        <div className="row gap-8 center-v" style={{ flexShrink: 0 }}>
          <div style={{ textAlign: "right" }}>
            {displayAmount > 0 && (
              <div className="bold small tabular-nums" style={{ color: "var(--ink-900)", fontSize: 13.5 }}>
                {inr(displayAmount)}
              </div>
            )}
            <span
              className={`badge ${apt.status === "PENDING" && apt.isOutOfRange ? "badge-amber" : APPOINTMENT_STATUS_BADGE[apt.status].cls}`}
              style={{ fontSize: 9.5, padding: "2px 7px", marginTop: displayAmount > 0 ? 2 : 0 }}
            >
              {apt.status === "PENDING" && apt.isOutOfRange
                ? "Out of radius"
                : APPOINTMENT_STATUS_BADGE[apt.status].label}
            </span>
          </div>

          <div
            aria-hidden="true"
            style={{
              color: "var(--ink-400)",
              display: "flex",
              alignItems: "center",
              transform: expanded ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 0.2s ease",
            }}
          >
            <ChevronDown size={18} />
          </div>
        </div>
      </div>

      {/* Concise unpaid prompt bar when collapsed so customer can pay in 1 tap without visual clutter */}
      {!expanded && isUnpaidActionable && (
        <div
          className="row between center-v gap-8"
          style={{
            padding: "8px 14px 10px",
            borderTop: "1px solid var(--ink-100)",
            background: "var(--surface)",
          }}
        >
          <span className="tiny semi" style={{ color: apt.paymentStatus === "REJECTED" ? "var(--red-700)" : "var(--amber-700)" }}>
            {apt.paymentStatus === "REJECTED" ? t("payment_rejected_short") : t("ord_payment_due")}
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm row gap-6 center"
            style={{ fontSize: 12, padding: "6px 12px", whiteSpace: "nowrap" }}
            disabled={loadingPay}
            onClick={(e) => {
              e.stopPropagation();
              onPay(apt);
            }}
          >
            <CreditCard size={13} />
            {loadingPay ? t("loading_ellipsis") : apt.paymentStatus === "REJECTED" ? t("retry_payment") : due > 0 ? tf("pay_amount", { amount: due }) : t("pay_now")}
          </button>
        </div>
      )}

      {/* Expanded Dropdown — full product/service breakdown, booking code, notes, payment & actions */}
      {expanded && (
        <div
          className="col gap-10"
          style={{
            padding: "12px 14px 14px",
            borderTop: "1px solid var(--line)",
            background: "var(--surface)",
          }}
        >
          {/* Reference & payment state bar */}
          <div className="row between center-v wrap gap-8">
            <DayNumberBadge
              dayNo={apt.businessDate === todayBusinessDate ? apt.dayNo : undefined}
              daySeq={apt.businessDate === todayBusinessDate ? apt.daySeq : undefined}
              orderCode={apt.orderCode}
              size="sm"
            />
            {payable && (
              <span className={`badge ${paymentBadge.cls}`} style={{ fontSize: 10, padding: "2px 8px" }}>
                {t(paymentBadge.labelKey)}
              </span>
            )}
          </div>

          {/* Schedule timing */}
          <div className="tiny muted row gap-6 center-v">
            <Calendar size={13} color="var(--brand-600)" style={{ flexShrink: 0 }} />
            <span>{whenSummary}</span>
          </div>

          {apt.isAsap && apt.status === "PENDING" && Date.now() - new Date(apt.createdAtISO).getTime() >= 15 * 60_000 && (
            <div className="tiny semi" style={{ color: "var(--amber-700)", lineHeight: 1.4 }}>
              {t("dlv_asap_still_waiting")}
            </div>
          )}

          {apt.isOutOfRange && apt.status === "PENDING" && (
            <div className="row gap-6 center-v" style={{ background: "var(--amber-50)", padding: "8px 10px", borderRadius: 10 }}>
              <MapPin size={13} color="var(--amber-800)" style={{ flexShrink: 0 }} />
              <span className="tiny" style={{ color: "var(--amber-800)" }}>
                Out-of-radius request — awaiting confirmation from {apt.targetName}.
              </span>
            </div>
          )}

          {/* Full product / service details */}
          {(hasLineItems || reservedOrService || apt.notes || apt.photoUrl) && (
            <div className="col gap-8" style={{ background: "var(--ink-50)", padding: 10, borderRadius: 10 }}>
              {hasLineItems ? (
                <div className="col gap-6">
                  <div className="row gap-6 center-v tiny semi muted">
                    {pres.isProvider ? <User size={12} /> : <Store size={12} />}
                    <span>{t(pres.itemLabelKey)}</span>
                  </div>
                  <OrderLines lines={apt.items!} fee={apt.deliveryFee} />
                </div>
              ) : reservedOrService ? (
                <div className="row between gap-10" style={{ alignItems: "flex-start" }}>
                  <div className="col gap-2" style={{ minWidth: 0 }}>
                    <span className="row gap-4 center-v tiny muted" style={{ fontWeight: 600 }}>
                      {pres.isProvider ? <User size={11} /> : <Store size={11} />}
                      <span>{t(pres.itemLabelKey)}</span>
                    </span>
                    <span className="small semi" style={{ color: "var(--ink-900)", overflowWrap: "anywhere" }}>
                      {reservedOrService}
                    </span>
                    {(apt.partySize ?? 1) > 1 && (
                      <span className="tiny muted">👥 {apt.partySize} spots</span>
                    )}
                  </div>
                  {displayAmount > 0 && (
                    <span className="small bold tabular-nums" style={{ color: "var(--brand-700)", flexShrink: 0 }}>
                      {inr(displayAmount)}
                    </span>
                  )}
                </div>
              ) : null}

              {apt.notes && !isAutoOrderNote(apt.notes, false) && (
                <div className="tiny" style={{ color: "var(--ink-700)", overflowWrap: "anywhere" }}>
                  📝 <strong>{t("your_note_label")}</strong> {apt.notes}
                </div>
              )}

              {apt.photoUrl && (
                <button
                  type="button"
                  onClick={() => onPreviewPhoto(apt.photoUrl!)}
                  className="row gap-6 center-v"
                  style={{ background: "none", border: "none", color: "var(--brand-700)", cursor: "pointer", fontSize: 12, fontWeight: 600, padding: 0, alignSelf: "flex-start" }}
                >
                  <ImageIcon size={14} /> {t("view_reference_photo")}
                </button>
              )}
            </div>
          )}

          <CancelAttributionNote apt={apt} viewpoint="CUSTOMER" />

          {payable && apt.paymentStatus && apt.paymentStatus !== "UNPAID" && (
            <div style={{ background: "var(--ink-50)", border: "1px solid var(--line)", borderRadius: 10, padding: "8px 10px" }}>
              <PaymentStatusCard
                variant="inline"
                hideAmount={hasLineItems}
                paymentStatus={apt.paymentStatus}
                paymentMethod={apt.paymentMethod}
                paymentAmount={apt.paymentAmount}
                paymentReference={apt.paymentReference}
                claimantName="You"
                viewerIsPayer
              />
            </div>
          )}

          {isUnpaidActionable && (
            <button
              type="button"
              className="btn btn-primary btn-sm row gap-6 center"
              style={{ fontSize: 12.5, padding: "8px 14px", width: "100%" }}
              disabled={loadingPay}
              onClick={() => onPay(apt)}
            >
              <CreditCard size={14} />
              {loadingPay ? t("loading_ellipsis") : apt.paymentStatus === "REJECTED" ? t("retry_payment") : due > 0 ? tf("pay_amount", { amount: due }) : t("pay_now")}
            </button>
          )}

          {apt.status === "ACCEPTED" && apt.responseNote && (
            <div className="row gap-10 center-v" style={{ padding: 10, background: "var(--green-100)", border: "1px solid var(--green-500)", borderRadius: 10 }}>
              <CheckCircle2 size={18} color="var(--green-500)" style={{ flexShrink: 0 }} />
              <div>
                <div className="bold tiny" style={{ color: "var(--green-700)" }}>{t("confirmed_word")}</div>
                <div className="tiny" style={{ color: "var(--green-600)", marginTop: 1, fontStyle: "italic" }}>{tf("message_quoted", { note: apt.responseNote })}</div>
              </div>
            </div>
          )}

          {/* Balanced bottom actions inside expanded dropdown */}
          <div className="col gap-8" style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            <div className="row gap-8">
              {tab === "UPCOMING" ? (
                canModify ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline grow btn-sm row gap-4 center"
                      style={{ color: "var(--red-600)", borderColor: "var(--red-100)" }}
                      disabled={busy}
                      onClick={() => onCancel(apt)}
                    >
                      <XIcon size={14} /> {cancelling ? t("cancelling_ellipsis") : t("cancel_action")}
                    </button>
                    {!apt.isAsap && (
                      <button
                        type="button"
                        className="btn grow btn-sm row gap-4 center"
                        style={{ background: "var(--brand-50)", color: "var(--brand-700)", border: "1px solid var(--brand-200)", boxShadow: "none" }}
                        disabled={busy}
                        onClick={() => onReschedule(apt)}
                      >
                        <CalendarClock size={14} /> {openingTarget ? t("opening_ellipsis") : t("reschedule_word")}
                      </button>
                    )}
                  </>
                ) : null
              ) : (
                <button
                  type="button"
                  className="btn btn-primary grow btn-sm row gap-4 center"
                  disabled={busy}
                  onClick={() => onBookAgain(apt)}
                >
                  <RotateCcw size={14} /> {openingTarget ? t("opening_ellipsis") : t("book_again")}
                </button>
              )}

              {apt.status === "COMPLETED" && (
                <button
                  type="button"
                  className="btn btn-outline grow btn-sm row gap-4 center"
                  style={{ color: "var(--amber-600)", borderColor: "var(--amber-300)" }}
                  onClick={() => onReview(apt)}
                >
                  <Star size={14} color="var(--amber-500)" weight="fill" /> {t("ord_rate_review")}
                </button>
              )}
            </div>

            <div className="row between center-v gap-8">
              <button
                type="button"
                className="btn btn-outline btn-sm row gap-6 center grow"
                style={{ fontSize: 12 }}
                onClick={() => onNavigateProfile(pres.profileRoute)}
              >
                {pres.isProvider ? <User size={13} /> : <Store size={13} />}
                <span>{t(pres.viewActionKey)}</span>
              </button>
              {isDismissible && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm tiny semi"
                  style={{ color: "var(--ink-500)" }}
                  onClick={() => onDismiss(apt)}
                >
                  {t("dismiss_word")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
