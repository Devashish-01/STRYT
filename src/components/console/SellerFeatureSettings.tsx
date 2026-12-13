import { useState, type ReactNode } from "react";
import { useParams } from "react-router-dom";
import { AppBar } from "@/components/common";
import { ErrorView, Skeleton } from "@/components/states";
import { invalidateQueryCache, useQuery } from "@/hooks/useApi";
import { errorMessage } from "@/lib/errorMessage";
import { hasSellerFeature, sellerFeatureOptions, type SellerFeature, type SellerKind } from "@/lib/sellerFeatures";
import { businessService, bustBusinessGetCache, providerService } from "@/services";
import { useApp } from "@/store";
import type { Business, Provider } from "@/types/marketplace";
import SellerFeaturePicker from "./SellerFeaturePicker";
import { getPlan, planApiEnabled } from "@/services/core/sellerPlanService";
import { useI18n } from "@/lib/i18n";

export default function SellerFeatureSettings({ kind, navigation }: { kind: SellerKind; navigation: ReactNode }) {
  const { id = "" } = useParams();
  const { showToast } = useApp();
  const { t } = useI18n();
  const plan = useQuery(() => getPlan(kind, id), [kind, id]);
  const access = plan.data;
  const cacheKey = `${kind}:${id}`;
  const { data: seller, loading, error, refetch } = useQuery<Business | Provider | undefined>(
    () => kind === "business" ? businessService.get(id) : providerService.get(id),
    [id, kind],
    cacheKey,
  );
  const [draft, setDraft] = useState<SellerFeature[] | null>(null);
  const [saving, setSaving] = useState(false);
  const selection = draft ?? seller?.enabledFeatures ?? sellerFeatureOptions(kind).filter((feature) =>
    (feature !== "residents" || seller?.packageKey === "stay") &&
    hasSellerFeature(seller, feature, feature === "bookings" ? seller?.bookingsEnabled !== false
      : feature === "delivery" ? Boolean(seller && "deliveryEnabled" in seller && seller.deliveryEnabled)
        : true),
  );

  async function save() {
    if (saving || !seller || !draft) return;
    setSaving(true);
    try {
      const patch = { enabledFeatures: draft, featuresConfigured: true };
      if (kind === "business") await businessService.update(id, patch);
      else await providerService.update(id, patch);
      if (kind === "business") bustBusinessGetCache(id);
      invalidateQueryCache(cacheKey);
      await refetch();
      setDraft(null);
      showToast("Features saved");
    } catch (error) {
      showToast(errorMessage(error, "Could not save features"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="screen with-nav">
      <AppBar title="Manage features" />
      <div className="screen-scroll">
        <div className="page-pad col gap-12">
          {loading && !seller && <Skeleton h={120} r={16} />}
          {!loading && !seller && <ErrorView error={error ?? { code: "NOT_FOUND", status: 404, name: "ApiError", message: "Listing unavailable" }} onRetry={refetch} />}
          {seller && (
            <>
              {planApiEnabled && plan.error && <ErrorView error={plan.error} onRetry={plan.refetch} />}
              {access && access.mode !== "preview" && <div className="card col gap-8" style={{padding:12}}>
                <strong>{t("seller_plan_label")} · {access.current.name}</strong>
                {access.expires && <time dateTime={access.expires}>{new Date(access.expires).toLocaleDateString()}</time>}
              </div>}
              <SellerFeaturePicker kind={kind} layout={seller.packageKey} value={selection} onChange={setDraft}
                allowed={access?.mode === "enforce" ? access.allowed : undefined} disabled={saving || (planApiEnabled && (plan.loading || !!plan.error))} />
              <p className="small muted">Finish active work before turning off a feature.</p>
              <button type="button" className="btn btn-primary" disabled={!draft || saving || (planApiEnabled && (plan.loading || !!plan.error))} onClick={() => void save()}>
                {saving ? "Saving…" : "Save features"}
              </button>
            </>
          )}
        </div>
      </div>
      {navigation}
    </div>
  );
}
