import { eligibleFeature, SELLER_FEATURES, sellerFeatureOptions, toggleSellerFeature, type SellerFeature, type SellerKind } from "@/lib/sellerFeatures";
import { useI18n } from "@/lib/i18n";

interface Props {
  kind: SellerKind;
  value: readonly SellerFeature[];
  onChange: (features: SellerFeature[]) => void;
  disabled?: boolean;
  layout?: string | null;
  allowed?: readonly SellerFeature[];
}

export default function SellerFeaturePicker({ kind, value, onChange, disabled, layout, allowed }: Props) {
  const { t } = useI18n();
  const options = sellerFeatureOptions(kind).filter(f => value.includes(f) || eligibleFeature(kind, f, layout));
  function toggle(feature: SellerFeature) {
    const next = toggleSellerFeature(value, feature);
    const removed = value.filter(x => x !== feature && !next.includes(x));
    if (removed.length && !window.confirm(t("seller_disable_related") + " " + removed.map(f => SELLER_FEATURES[f]).join(", "))) return;
    onChange(next);
  }
  return (
    <fieldset className="col gap-8" disabled={disabled} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <legend className="semi" style={{ marginBottom: 10 }}>Features</legend>
      <p className="small muted" aria-live="polite">{t("seller_selected_tools")} {value.map(f => SELLER_FEATURES[f]).join(" · ") || "—"}</p>
      {options.map((feature) => (
        <label className="card row gap-12 center-v" style={{ padding: 12 }} key={feature}>
          <input type="checkbox" checked={value.includes(feature)} disabled={!!allowed && !allowed.includes(feature) && !value.includes(feature)} onChange={() => toggle(feature)} />
          <span>{SELLER_FEATURES[feature]}</span>
          {allowed && !allowed.includes(feature) && <small className="muted">{t("seller_plan_restricted")}</small>}
        </label>
      ))}
    </fieldset>
  );
}
