import { useState } from "react";
import { ErrorView, ListSkeleton } from "@/components/states";
import { useQuery } from "@/hooks/useApi";
import { errorMessage } from "@/lib/errorMessage";
import { useI18n } from "@/lib/i18n";
import { listingCategoryReviewService } from "@/services/marketplace/listingCategoryReviewService";
import { useApp } from "@/store";

export default function CategoryChangeQueue() {
  const { showToast } = useApp();
  const { t } = useI18n();
  const { data, loading, error, refetch } = useQuery(() => listingCategoryReviewService.pending());
  const [busy, setBusy] = useState<string | null>(null);

  async function decide(id: string, approve: boolean) {
    if (busy) return;
    setBusy(id);
    try {
      await listingCategoryReviewService.decide(id, approve);
      showToast(t(approve ? "category_change_approved_admin" : "category_change_rejected_admin"));
    } catch (err) {
      showToast(errorMessage(err, t("category_change_review_error")));
    } finally {
      await refetch();
      setBusy(null);
    }
  }

  if (loading && !data) return <ListSkeleton count={3} />;
  if (error) return <div className="page-pad"><ErrorView error={error} onRetry={refetch} /></div>;
  if (!data?.length) return <p className="page-pad small muted" role="status">{t("category_change_queue_clear")}</p>;

  return (
    <div className="page-pad col gap-12">
      {data.map((request) => (
        <section className="card col gap-8" key={request.id}>
          <div>
            <h3 className="semi small">{request.listing_name}</h3>
            <p className="tiny muted">{t(request.business_id ? "category_change_shop" : "category_change_provider")}</p>
          </div>
          <div className="row gap-8 center-v">
            <div className="grow">
              <div className="tiny muted">{t("category_change_current")}</div>
              <div className="small">{request.current_category_name || "—"}</div>
            </div>
            <div className="grow">
              <div className="tiny muted">{t("category_change_requested")}</div>
              <div className="small">{request.requested_category_name}</div>
            </div>
          </div>
          <div className="row gap-8">
            <button type="button" className="btn btn-outline grow btn-sm" disabled={busy !== null} onClick={() => void decide(request.id, false)}>
              {t("category_change_reject")}
            </button>
            <button type="button" className="btn btn-green grow btn-sm" disabled={busy !== null} onClick={() => void decide(request.id, true)}>
              {t("category_change_approve")}
            </button>
          </div>
        </section>
      ))}
    </div>
  );
}
