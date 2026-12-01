import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight } from "@/components/Icons";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";
import { invalidateQueryCache } from "@/hooks/useApi";
import { BUSINESS_PACKAGES, type BusinessPackageKey } from "@/lib/businessPackages";
import { errorMessage } from "@/lib/errorMessage";
import { useI18n } from "@/lib/i18n";
import { businessService, bustBusinessGetCache } from "@/services";
import { useApp } from "@/store";

export interface PackageSwitchConfirmSheetProps {
  isOpen: boolean;
  businessId: string;
  currentKey: BusinessPackageKey;
  targetKey: BusinessPackageKey;
  reason?: string;
  onClose: () => void;
  onSwitched: () => void;
}

/**
 * Safe package-type switch preview sheet: checks active open orders/bookings
 * and surfaces behavioral changes before calling `business_switch_package`.
 */
export function PackageSwitchConfirmSheet({
  isOpen,
  businessId,
  currentKey,
  targetKey,
  reason,
  onClose,
  onSwitched,
}: PackageSwitchConfirmSheetProps) {
  const { t, tf } = useI18n();
  const { showToast } = useApp();
  const [openCount, setOpenCount] = useState<number>(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !businessId) return;
    let cancelled = false;
    businessService
      .countOpenWork(businessId)
      .then((n) => {
        if (!cancelled) setOpenCount(n);
      })
      .catch(() => {
        if (!cancelled) setOpenCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, businessId]);

  const currentPkg = BUSINESS_PACKAGES[currentKey];
  const targetPkg = BUSINESS_PACKAGES[targetKey];

  async function confirmSwitch() {
    setSaving(true);
    try {
      await businessService.switchPackage(businessId, targetKey, reason);
      invalidateQueryCache(`business:${businessId}`, () => bustBusinessGetCache(businessId));
      showToast(t("pkg_switch_saved"));
      onSwitched();
    } catch (e) {
      showToast(errorMessage(e, t("cpd_save_failed")));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AccessibleSheet
      isOpen={isOpen}
      onClose={() => !saving && onClose()}
      title={t("pkg_switch_title")}
      variant="bottom-sheet"
    >
      <div className="col gap-12">
        {openCount > 0 && (
          <div
            className="card row gap-10"
            style={{
              padding: 12,
              background: "var(--amber-50)",
              border: "1px solid var(--amber-200)",
              color: "var(--amber-900)",
              alignItems: "flex-start",
            }}
          >
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div className="tiny semi" style={{ lineHeight: 1.45 }}>
              {tf("pkg_switch_warning_open", { count: openCount })}
            </div>
          </div>
        )}

        <div className="card col gap-10" style={{ padding: 12 }}>
          <div className="col gap-4">
            <span className="tiny muted">{t("pkg_switch_diff_tab")}</span>
            <div className="row gap-8 center-v small semi">
              <span>{currentPkg.catalogNoun}</span>
              <ArrowRight size={14} color="var(--ink-400)" />
              <span style={{ color: "var(--brand-700)" }}>{targetPkg.catalogNoun}</span>
            </div>
          </div>

          <div className="col gap-4">
            <span className="tiny muted">{t("pkg_switch_diff_cta")}</span>
            <div className="row gap-8 center-v small semi">
              <span>{currentPkg.primaryCtaLabel}</span>
              <ArrowRight size={14} color="var(--ink-400)" />
              <span style={{ color: "var(--brand-700)" }}>{targetPkg.primaryCtaLabel}</span>
            </div>
          </div>

          <div className="col gap-4">
            <span className="tiny muted">{t("pkg_switch_diff_bookings")}</span>
            <span className="small semi" style={{ color: "var(--ink-800)" }}>
              {t(targetPkg.bookingsDefault ? "pkg_switch_bookings_on" : "pkg_switch_bookings_off")}
            </span>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-block"
          disabled={saving}
          onClick={confirmSwitch}
        >
          {saving ? t("saving_ellipsis") : tf("pkg_switch_confirm", { label: targetPkg.label })}
        </button>
        <button
          type="button"
          className="btn btn-outline btn-block"
          disabled={saving}
          onClick={onClose}
        >
          {t("cancel")}
        </button>
      </div>
    </AccessibleSheet>
  );
}
