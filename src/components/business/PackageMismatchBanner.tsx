import { useState } from "react";
import { AlertTriangle } from "@/components/Icons";
import {
  BUSINESS_PACKAGES,
  detectPackageMismatch,
  dismissPackageMismatchLocal,
  type PackageMismatchInfo,
} from "@/lib/businessPackages";
import { useI18n } from "@/lib/i18n";
import { businessService } from "@/services";

export interface PackageMismatchBannerProps {
  business: {
    id?: string;
    categoryId?: string | null;
    categorySlug?: string | null;
    categoryName?: string | null;
    subCategory?: string | null;
    packageKey?: string | null;
    packageMismatchDismissedCategory?: string | null;
  };
  onReviewSwitch: (mismatch: PackageMismatchInfo) => void;
  onDismissed: () => void;
}

/**
 * Surfaces category-vs-package drift calmly to owners without auto-mutating
 * stored behavior and persists "Keep current type" until category changes.
 */
export function PackageMismatchBanner({
  business,
  onReviewSwitch,
  onDismissed,
}: PackageMismatchBannerProps) {
  const { t, tf } = useI18n();
  const [dismissedSig, setDismissedSig] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const mismatch = detectPackageMismatch(business);
  if (!mismatch || dismissedSig === mismatch.signature) return null;

  const catDisplay = business.subCategory || business.categoryName || "";

  async function handleKeepCurrent() {
    if (!mismatch || !business.id) return;
    setBusy(true);
    dismissPackageMismatchLocal(business.id, mismatch.signature);
    setDismissedSig(mismatch.signature);
    try {
      await businessService.dismissPackageMismatch(business.id, mismatch.signature);
    } catch {
      /* localStorage already persisted for offline / un-migrated dev DB */
    } finally {
      setBusy(false);
      onDismissed();
    }
  }

  return (
    <div
      className="card col gap-10"
      style={{
        padding: 12,
        background: "var(--amber-50)",
        border: "1px solid var(--amber-200)",
        color: "var(--amber-900)",
      }}
    >
      <div className="row gap-8" style={{ alignItems: "flex-start" }}>
        <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div className="col gap-4 grow" style={{ minWidth: 0 }}>
          <div className="semi small">
            {tf("pkg_mismatch_title", { category: catDisplay })}
          </div>
          <div className="tiny" style={{ lineHeight: 1.45 }}>
            {tf("pkg_mismatch_desc", {
              category: catDisplay,
              suggested: BUSINESS_PACKAGES[mismatch.suggested].label,
              current: BUSINESS_PACKAGES[mismatch.current].label,
            })}
          </div>
        </div>
      </div>
      <div className="row gap-8 wrap">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={busy}
          onClick={() => onReviewSwitch(mismatch)}
        >
          {t("pkg_mismatch_review")}
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={busy}
          onClick={handleKeepCurrent}
        >
          {t("pkg_mismatch_keep")}
        </button>
      </div>
    </div>
  );
}
