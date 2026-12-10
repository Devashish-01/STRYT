import { useI18n } from "@/lib/i18n";

/** The "Load more" row under a paged list; says so when a page fails instead of silently doing nothing. */
export function LoadMoreButton({ hasMore, loading, failed, onClick }: { hasMore: boolean; loading: boolean; failed: boolean; onClick: () => void }) {
  const { t } = useI18n();
  if (!hasMore) return null;
  return (
    <div className="col center" style={{ padding: "8px 0 16px", gap: 6 }}>
      {failed && <span className="tiny muted" role="alert">{t("couldnt_load_more")}</span>}
      <button type="button" className="btn btn-outline btn-sm" disabled={loading} onClick={onClick}>
        {loading ? "…" : t("load_more")}
      </button>
    </div>
  );
}
