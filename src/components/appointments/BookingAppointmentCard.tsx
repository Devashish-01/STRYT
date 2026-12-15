import { SafeImg } from "@/components/common";
import { DayNumberBadge } from "@/components/DayNumberBadge";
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
  onPay: (apt: AppointmentRecord) => void;
  onCancel: (apt: AppointmentRecord) => void;
  onReschedule: (apt: AppointmentRecord) => void;
  onBookAgain: (apt: AppointmentRecord) => void;
  onReview: (apt: AppointmentRecord) => void;
  onDismiss: (apt: AppointmentRecord) => void;
  onPreviewPhoto: (url: string) => void;
  onNavigateProfile: (route: string) => void;
}) {
  const { t, tf, lang } = useI18n();
  const pres = getBookingTargetPresentation(apt);
  const due = amountDue(apt);
  const paymentBadge = getPaymentBadgeMeta(apt.paymentStatus);
  const reservedOrService = apt.packageName || (apt.items?.length ? summarizeLines(apt.items) : "");
  const displayAmount = apt.packagePrice && apt.packagePrice > 0 ? apt.packagePrice : due;

  return (
    <div
      className="card col gap-10 queue-row-enter"
      data-booking-target-type={apt.targetType}
      style={{
        padding: 14,
        borderLeft: pres.isProvider ? "3px dashed var(--brand-400)" : "3px solid var(--ink-300)",
      }}
    >
      {/* Top strip: target type pill + daily identifier/code on left, consistent status + payment + amount on right */}
      <div className="row between wrap gap-8" style={{ alignItems: "flex-start" }}>
        <div className="col gap-6" style={{ minWidth: 0 }}>
          <div className="row wrap gap-6 center-v">
            <span
              className="row gap-4 center-v tiny bold"
              style={{
                padding: "3px 8px",
                borderRadius: pres.isProvider ? 999 : 6,
                background: pres.isProvider ? "var(--brand-50)" : "var(--ink-100)",
                color: pres.isProvider ? "var(--brand-800)" : "var(--ink-800)",
                border: pres.isProvider ? "1px solid var(--brand-200)" : "1px solid var(--line)",
              }}
            >
              {pres.isProvider ? <User size={11} /> : <Store size={11} />}
              <span>{t(pres.typeLabelKey)}</span>
            </span>
            <DayNumberBadge
              dayNo={apt.businessDate === todayBusinessDate ? apt.dayNo : undefined}
              daySeq={apt.businessDate === todayBusinessDate ? apt.daySeq : undefined}
              orderCode={apt.orderCode}
              size="sm"
            />
          </div>
        </div>
        <div className="col gap-4" style={{ alignItems: "flex-end", flexShrink: 0 }}>
          <span
            className={`badge ${apt.status === "PENDING" && apt.isOutOfRange ? "badge-amber" : APPOINTMENT_STATUS_BADGE[apt.status].cls}`}
            style={{ fontSize: 10, padding: "3px 9px" }}
          >
            {apt.status === "PENDING" && apt.isOutOfRange
              ? "Out of radius · Pending"
              : APPOINTMENT_STATUS_BADGE[apt.status].label}
          </span>
          <div className="row gap-6 center-v">
            {displayAmount > 0 && (
              <span className="tiny bold tabular-nums" style={{ color: "var(--ink-900)" }}>
                {inr(displayAmount)}
              </span>
            )}
            {payable && (
              <span className={`badge ${paymentBadge.cls}`} style={{ fontSize: 9.5, padding: "2px 7px" }}>
                {t(paymentBadge.labelKey)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Distinct identity hierarchy: circular avatar/person for providers vs rounded-square venue for businesses */}
      <div className="row gap-10" style={{ alignItems: "flex-start" }}>
        <div style={{ position: "relative", flexShrink: 0 }}>
          {apt.targetAvatar ? (
            <SafeImg
              src={apt.targetAvatar}
              alt={apt.targetName}
              variant="avatar"
              style={{
                width: 42,
                height: 42,
                borderRadius: pres.avatarRadius,
                border: pres.isProvider ? "1.5px solid var(--brand-300)" : "1px solid var(--line)",
                objectFit: "cover",
              }}
            />
          ) : (
            <div
              style={{
                width: 42,
                height: 42,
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
              {pres.isProvider ? <User size={19} /> : <Store size={19} />}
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

        <div className="grow" style={{ minWidth: 0 }}>
          <div
            className="bold small"
            style={{ color: "var(--ink-900)", overflowWrap: "anywhere", lineHeight: 1.3 }}
          >
            {apt.targetName}
          </div>
          <div className="tiny muted row gap-4 center-v" style={{ marginTop: 3 }}>
            <Calendar size={12} color="var(--brand-600)" style={{ flexShrink: 0 }} />
            <span>
              {apt.isAsap
                ? `${t("dlv_asap_tag")} · ${formatOrderDateTime(apt.createdAtISO || apt.scheduledForISO, lang, t)}`
                : `${dateDisplay} at ${apt.timeLabel}`}
            </span>
          </div>
          {apt.isAsap && apt.status === "PENDING" && Date.now() - new Date(apt.createdAtISO).getTime() >= 15 * 60_000 && (
            <div className="tiny semi" style={{ marginTop: 3, color: "var(--amber-700)", lineHeight: 1.4 }}>
              {t("dlv_asap_still_waiting")}
            </div>
          )}
        </div>
      </div>

      {apt.isOutOfRange && apt.status === "PENDING" && (
        <div className="row gap-6 center-v" style={{ background: "var(--amber-50)", padding: "6px 10px", borderRadius: 8 }}>
          <MapPin size={13} color="var(--amber-800)" />
          <span className="tiny" style={{ color: "var(--amber-800)" }}>
            Out-of-radius request — awaiting confirmation from {apt.targetName}.
          </span>
        </div>
      )}

      {(reservedOrService || apt.notes || apt.photoUrl) && (
        <div className="col gap-6" style={{ background: "var(--ink-50)", padding: 10, borderRadius: 10 }}>
          {reservedOrService && (
            <div className="row gap-6 center-v tiny semi" style={{ color: "var(--ink-900)", flexWrap: "wrap" }}>
              <span className="row gap-4 center-v muted" style={{ fontWeight: 600 }}>
                {pres.isProvider ? <User size={12} /> : <Store size={12} />}
                <span>{t(pres.itemLabelKey)}:</span>
              </span>
              <span style={{ color: "var(--brand-700)", overflowWrap: "anywhere" }}>{reservedOrService}</span>
              {displayAmount > 0 && <span className="tabular-nums">• {inr(displayAmount)}</span>}
              {(apt.partySize ?? 1) > 1 && <span>• 👥 {apt.partySize} spots</span>}
            </div>
          )}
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
              style={{ background: "none", border: "none", color: "var(--brand-700)", cursor: "pointer", fontSize: 12, fontWeight: 600, padding: 0 }}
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
            paymentStatus={apt.paymentStatus}
            paymentMethod={apt.paymentMethod}
            paymentAmount={apt.paymentAmount}
            paymentReference={apt.paymentReference}
            claimantName="You"
            viewerIsPayer
          />
        </div>
      )}
      {payable && (!apt.paymentStatus || apt.paymentStatus === "UNPAID" || apt.paymentStatus === "REJECTED") && (
        <button
          type="button"
          className="btn btn-primary btn-sm row gap-6 center"
          style={{ fontSize: 12, padding: "6px 14px", alignSelf: "flex-start" }}
          disabled={loadingPay}
          onClick={() => onPay(apt)}
        >
          <CreditCard size={13} />
          {loadingPay ? t("loading_ellipsis") : apt.paymentStatus === "REJECTED" ? t("retry_payment") : due > 0 ? tf("pay_amount", { amount: due }) : t("pay_now")}
        </button>
      )}

      {isDismissible && (
        <button
          type="button"
          className="tiny semi"
          style={{ alignSelf: "flex-start", color: "var(--ink-400)", background: "none", border: "none", cursor: "pointer", padding: "2px 0", textDecoration: "underline" }}
          onClick={() => onDismiss(apt)}
        >
          {t("dismiss_word")}
        </button>
      )}

      {apt.status === "ACCEPTED" && apt.responseNote && (
        <div className="card row gap-10 center-v" style={{ padding: 10, background: "var(--green-100)", border: "1px solid var(--green-500)", borderRadius: 10 }}>
          <CheckCircle2 size={18} color="var(--green-500)" style={{ flexShrink: 0 }} />
          <div>
            <div className="bold tiny" style={{ color: "var(--green-700)" }}>{t("confirmed_word")}</div>
            <div className="tiny" style={{ color: "var(--green-600)", marginTop: 1, fontStyle: "italic" }}>{tf("message_quoted", { note: apt.responseNote })}</div>
          </div>
        </div>
      )}

      <div className="row wrap gap-8" style={{ borderTop: "1px solid var(--line)", paddingTop: 10, marginTop: 2 }}>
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
            className="btn btn-outline btn-sm row gap-4 center"
            style={{ color: "var(--amber-600)", borderColor: "var(--amber-300)" }}
            onClick={() => onReview(apt)}
          >
            <Star size={14} color="var(--amber-500)" weight="fill" /> Rate & Review
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-sm row gap-4 center"
          style={{ fontSize: 12 }}
          onClick={() => onNavigateProfile(pres.profileRoute)}
        >
          {pres.isProvider ? <User size={13} /> : <Store size={13} />}
          <span>{t(pres.viewActionKey)}</span>
        </button>
      </div>
    </div>
  );
}
