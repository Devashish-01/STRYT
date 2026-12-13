import { useEffect, useState, type ReactNode } from "react";
import { useParams } from "react-router-dom";
import { AppBar } from "@/components/common";
import { ErrorView, Skeleton } from "@/components/states";
import { invalidateQueryCache, useQuery } from "@/hooks/useApi";
import { errorMessage } from "@/lib/errorMessage";
import { hasSellerFeature, sellerFeatureOptions, type SellerFeature, type SellerKind } from "@/lib/sellerFeatures";
import { businessService, bustBusinessGetCache, bustProviderGetCache, providerService } from "@/services";
import { useApp } from "@/store";
import type { Business, Provider } from "@/types/marketplace";
import SellerFeaturePicker from "./SellerFeaturePicker";
import SellerPlans from "./SellerPlans";
import SellerWorkflow from "./SellerWorkflow";
import { getPlan, planApiEnabled } from "@/services/core/sellerPlanService";
import { useI18n } from "@/lib/i18n";

export default function SellerFeatureSettings({ kind, navigation }: { kind: SellerKind; navigation: ReactNode }) {
  const { id = "" } = useParams();
  return <Settings key={kind + id} id={id} kind={kind} navigation={navigation} />;
}

function Settings({ id, kind, navigation }: { id: string; kind: SellerKind; navigation: ReactNode }) {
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
  const [switching, setSwitching] = useState(false);
  const locked = saving || switching || (planApiEnabled && (plan.loading || !!plan.error));
  const workflowAvailable = access?.mode === "enforce" && (kind === "business" ? access.current.assignments : access.current.reminders);
  const workflowEnabled = kind === "business"
    ? hasSellerFeature(seller, "team") && hasSellerFeature(seller, "bookings")
    : hasSellerFeature(seller, "leads");
  const reloadPlan = plan.refetch;
  useEffect(() => {
    if (!access?.expires || !access.eligible) return;
    const ms = Date.parse(access.expires) - Date.now();
    if (ms > 0 && ms < 2147480000) {
      const timer = window.setTimeout(reloadPlan, ms + 1000);
      return () => window.clearTimeout(timer);
    }
  }, [access, reloadPlan]);
  const selection = draft ?? seller?.enabledFeatures ?? sellerFeatureOptions(kind).filter((feature) =>
    (feature !== "residents" || seller?.packageKey === "stay") &&
    hasSellerFeature(seller, feature, feature === "bookings" ? seller?.bookingsEnabled !== false
      : feature === "delivery" ? Boolean(seller && "deliveryEnabled" in seller && seller.deliveryEnabled)
        : true),
  );

  function refreshSeller() {
    invalidateQueryCache(cacheKey, () => kind === "business" ? bustBusinessGetCache(id) : bustProviderGetCache(id));
    refetch();
  }

  async function save() {
    if (locked || !seller || !draft) return;
    setSaving(true);
    try {
      const patch = { enabledFeatures: draft, featuresConfigured: true };
      if (kind === "business") await businessService.update(id, patch);
      else await providerService.update(id, patch);
      refreshSeller();
      setDraft(null);
      showToast(t("plan_features_saved"));
    } catch (error) {
      showToast(errorMessage(error, t("plan_feature_error")));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="screen with-nav">
      <AppBar title={t("plan_settings")} />
      <div className="screen-scroll">
        <div className="page-pad col gap-12">
          {loading && !seller && <Skeleton h={120} r={16} />}
          {!loading && !seller && <ErrorView error={error ?? { code: "NOT_FOUND", status: 404, name: "ApiError", message: "Listing unavailable" }} onRetry={refetch} />}
          {seller && (
            <>
              {planApiEnabled && plan.error && <ErrorView error={plan.error} onRetry={plan.refetch} />}
              {planApiEnabled && plan.loading && <Skeleton h={100} />}
              {access && <SellerPlans kind={kind} id={id} access={access} selected={selection}
                disabled={saving || !!draft} setSwitching={setSwitching}
                refresh={() => { refreshSeller(); reloadPlan(); }} />}
              {access && draft && <p className="small muted">{t("plan_save_first")}</p>}
              {workflowAvailable && <SellerWorkflow kind={kind} id={id} enabled={workflowEnabled} />}
              <SellerFeaturePicker kind={kind} layout={seller.packageKey} value={selection} onChange={setDraft}
                allowed={access?.mode === "enforce" ? access.allowed : undefined} disabled={locked} />
              <p className="small muted">{t("plan_finish_work")}</p>
              <button type="button" className="btn btn-primary" disabled={!draft || locked} onClick={() => void save()}>
                {t(saving ? "plan_saving" : "plan_save_tools")}
              </button>
              {draft && <button className="btn btn-outline" disabled={locked} onClick={() => setDraft(null)}>{t("cancel")}</button>}
            </>
          )}
        </div>
      </div>
      {navigation}
    </div>
  );
}
