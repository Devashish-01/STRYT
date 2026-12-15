import { AlertCircle, CheckCircle2, Clock } from "@/components/Icons";
import { inr } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { ClaimControllerPhase, ClaimSaveResult } from "@/hooks/usePaymentClaimController";
import type { PaymentMethod } from "@/types";

interface PaymentClaimStatusBannerProps {
  phase: ClaimControllerPhase;
  errorKey: string | null;
  savedRecord: ClaimSaveResult | null;
  amount: number | null;
  method: PaymentMethod | null;
  retainedReference?: string;
  onCheckStatus: () => void;
  onContactSupport: () => void;
  onRetrySavedDraft?: () => void;
  onViewAppointments?: () => void;
  onDone?: () => void;
}

export function PaymentClaimStatusBanner({
  phase,
  errorKey,
  savedRecord,
  amount,
  method,
  retainedReference,
  onCheckStatus,
  onContactSupport,
  onRetrySavedDraft,
  onViewAppointments,
  onDone,
}: PaymentClaimStatusBannerProps) {
  const { t, tf } = useI18n();

  if (phase === "IDLE" || phase === "SUBMITTING") return null;

  if (phase === "CHECKING") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="card row gap-10 center-v"
        style={{ padding: 12, background: "var(--brand-50)", border: "1px solid var(--brand-200)", marginBottom: 12 }}
      >
        <Clock size={16} color="var(--brand-700)" style={{ flexShrink: 0 }} />
        <span className="tiny semi" style={{ color: "var(--brand-800)" }}>
          {t("pay_status_checking")}
        </span>
      </div>
    );
  }

  if (phase === "SAVED_PENDING") {
    const shownAmount = savedRecord?.paymentAmount ?? amount;
    const shownMethod = savedRecord?.paymentMethod ?? method;
    const confirmedAlready = savedRecord?.paymentStatus === "PAID";
    return (
      <div
        role="status"
        aria-live="polite"
        className="card col gap-10"
        style={{
          padding: 14,
          background: "var(--green-100)",
          border: "1px solid var(--green-500)",
          marginBottom: 12,
        }}
      >
        <div className="row gap-10 center-v">
          <CheckCircle2 size={18} color="var(--green-600)" style={{ flexShrink: 0 }} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="semi small" style={{ color: "var(--green-700)" }}>
              {confirmedAlready ? t("pay_status_confirmed") : t("pay_status_awaiting_verification")}
            </div>
            <div className="tiny" style={{ color: "var(--ink-700)", marginTop: 2 }}>
              {shownMethod && shownAmount
                ? tf("pay_status_saved_detail", { method: shownMethod, amount: inr(shownAmount) })
                : t("pay_status_saved_generic")}
            </div>
          </div>
        </div>
        <div className="row gap-8">
          {onViewAppointments && (
            <button type="button" className="btn btn-outline btn-sm grow" onClick={onViewAppointments}>
              {t("pay_action_view_status")}
            </button>
          )}
          {onDone && (
            <button type="button" className="btn btn-green btn-sm grow" onClick={onDone}>
              {t("done_word")}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (phase === "UNKNOWN") {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="card col gap-10"
        style={{
          padding: 14,
          background: "var(--amber-50)",
          border: "1px solid var(--amber-300)",
          marginBottom: 12,
        }}
      >
        <div className="row gap-10 center-v">
          <AlertCircle size={18} color="var(--amber-700)" style={{ flexShrink: 0 }} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="semi small" style={{ color: "var(--amber-900)" }}>
              {t("pay_err_unknown_outcome")}
            </div>
            {retainedReference && (
              <div className="tiny muted" style={{ marginTop: 4 }}>
                {t("pay_ref_retained_note")}
              </div>
            )}
          </div>
        </div>
        <div className="row gap-8" style={{ flexWrap: "wrap" }}>
          <button type="button" className="btn btn-primary btn-sm grow" onClick={onCheckStatus}>
            {t("pay_action_check_status")}
          </button>
          <button type="button" className="btn btn-outline btn-sm grow" onClick={onContactSupport}>
            {t("pay_action_contact_support")}
          </button>
        </div>
      </div>
    );
  }

  if (phase === "NOT_RECORDED") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="card col gap-10"
        style={{
          padding: 14,
          background: "var(--amber-50)",
          border: "1px solid var(--amber-200)",
          marginBottom: 12,
        }}
      >
        <div className="row gap-10 center-v">
          <AlertCircle size={17} color="var(--amber-700)" style={{ flexShrink: 0 }} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="semi small" style={{ color: "var(--amber-900)" }}>
              {t("pay_status_not_recorded")}
            </div>
          </div>
        </div>
        <div className="row gap-8" style={{ flexWrap: "wrap" }}>
          {onRetrySavedDraft && (
            <button type="button" className="btn btn-green btn-sm grow" onClick={onRetrySavedDraft}>
              {t("pay_action_send_report")}
            </button>
          )}
          <button type="button" className="btn btn-outline btn-sm grow" onClick={onContactSupport}>
            {t("pay_action_contact_support")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="card row gap-10 center-v"
      style={{
        padding: 12,
        background: "var(--red-50)",
        border: "1px solid var(--red-200)",
        marginBottom: 12,
      }}
    >
      <AlertCircle size={16} color="var(--red-600)" style={{ flexShrink: 0 }} />
      <div className="tiny semi" style={{ color: "var(--red-700)", minWidth: 0 }}>
        {t(errorKey || "pay_err_generic_rejected")}
      </div>
    </div>
  );
}
