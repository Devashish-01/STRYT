import { SELLER_FEATURES, sellerFeatureOptions, toggleSellerFeature, type SellerFeature, type SellerKind } from "@/lib/sellerFeatures";

interface Props {
  kind: SellerKind;
  value: readonly SellerFeature[];
  onChange: (features: SellerFeature[]) => void;
  disabled?: boolean;
}

export default function SellerFeaturePicker({ kind, value, onChange, disabled }: Props) {
  return (
    <fieldset className="col gap-8" disabled={disabled} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <legend className="semi" style={{ marginBottom: 10 }}>Features</legend>
      {sellerFeatureOptions(kind).map((feature) => (
        <label className="card row gap-12 center-v" style={{ padding: 12 }} key={feature}>
          <input type="checkbox" checked={value.includes(feature)} onChange={() => onChange(toggleSellerFeature(value, feature))} />
          <span>{SELLER_FEATURES[feature]}</span>
        </label>
      ))}
    </fieldset>
  );
}
