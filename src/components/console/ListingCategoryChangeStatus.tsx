import { useI18n } from "@/lib/i18n";
import type { ListingCategoryChange } from "@/services/marketplace/listingCategoryReviewService";

export default function ListingCategoryChangeStatus({ change, selectionChanged }: {
  change?: ListingCategoryChange | null;
  selectionChanged: boolean;
}) {
  const { t, tf } = useI18n();
  const statusText = change?.status === "PENDING"
    ? tf("category_change_pending", { category: change.requested_category_name })
    : change?.status === "REJECTED"
      ? tf("category_change_rejected", { category: change.requested_category_name })
      : null;

  return (
    <>
      {statusText && <p className="small muted" role="status">{statusText}</p>}
      {selectionChanged && <p className="small muted">{t("category_change_requires_review")}</p>}
    </>
  );
}
