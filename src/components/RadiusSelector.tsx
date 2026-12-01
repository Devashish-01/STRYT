import { Pencil } from "@/components/Icons";
import { useRadiusPresets } from "@/hooks/useRadiusPresets";
import { haptics } from "@/lib/haptics";
import { GUEST_RADIUS_KM } from "@/lib/guestMode";
import { useI18n } from "@/lib/i18n";

interface RadiusSelectorProps {
  value: number;
  onChange: (val: number) => void;
  accentColor?: string; // Default: "var(--brand-600)"
  label?: string; // Optional custom label
  description?: string; // Optional helper text
  maxKm?: number;
  isGuest?: boolean;
  onSignIn?: () => void;
}

export default function RadiusSelector({
  value,
  onChange,
  accentColor = "var(--brand-600)",
  label,
  description,
  maxKm,
  isGuest = false,
  onSignIn,
}: RadiusSelectorProps) {
  const { t } = useI18n();
  const displayLabel = label ?? t("explore_radius_label");
  const {
    presets, showCustom, customVal, setCustomVal, customInputRef,
    isCustomActive, isActive, selectPreset, openCustom, applyCustom, cancelCustom, snapPreview,
  } = useRadiusPresets(value, onChange, maxKm);

  return (
    <div className="card" style={{ boxShadow: "var(--shadow-lg)", border: "1px solid var(--line)" }}>
      <div className="row between small semi" style={{ marginBottom: "var(--space-sm)" }}>
        <span>{displayLabel}</span>
        <span style={{ color: accentColor, fontWeight: 700 }}>
          {value >= 5000 ? t("radius_world_label") : value === 0.5 ? "500m" : `${value} km`}
        </span>
      </div>

      {showCustom ? (
        <div className="col gap-6">
          <div className="row gap-8">
            <input
              ref={customInputRef}
              type="number"
              step="0.5"
              min="0.5"
              max={maxKm}
              className="input grow"
              style={{
                padding: "8px 12px",
                fontSize: 13,
                height: 36,
                border: "1.5px solid var(--ink-200)",
                borderRadius: "var(--radius-sm)",
                outline: "none"
              }}
              placeholder={t("radius_custom_placeholder")}
              value={customVal}
              onChange={(e) => setCustomVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applyCustom();
                if (e.key === "Escape") cancelCustom();
              }}
              autoFocus
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ height: 36, padding: "0 12px", background: accentColor, borderColor: accentColor }}
              onClick={() => { haptics.selection(); applyCustom(); }}
            >
              {t("apply")}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ height: 36, padding: "0 12px" }}
              onClick={cancelCustom}
            >
              {t("cancel")}
            </button>
          </div>
          {snapPreview !== null && (
            <div style={{ fontSize: 11, color: "var(--ink-500)" }}>
              {t("map_snaps_to")} <strong style={{ color: accentColor }}>{snapPreview} km</strong>
            </div>
          )}
        </div>
      ) : (
        <div
          style={{
            // Wraps instead of scrolling sideways: a clipped "25 km" chip at the edge hid that more options existed.
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            padding: "2px 0",
            width: "100%",
          }}
        >
          {presets.map((opt) => {
            const active = isActive(opt.km);
            const locked = isGuest && opt.km > GUEST_RADIUS_KM;
            return (
              <button
                key={opt.km}
                type="button"
                disabled={locked}
                onClick={() => { if (!locked) { haptics.selection(); selectPreset(opt.km); } }}
                style={{
                  padding: "8px 14px",
                  minHeight: 36,
                  borderRadius: 999,
                  border: "none",
                  background: active ? accentColor : "var(--ink-100)",
                  color: active ? "#fff" : "var(--ink-700)",
                  opacity: locked ? 0.45 : 1,
                  fontWeight: active ? 700 : 500,
                  fontSize: 12.5,
                  cursor: locked ? "not-allowed" : "pointer",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                  transition: "background 0.15s, color 0.15s",
                }}
              >
                {opt.label}
              </button>
            );
          })}
          {!isGuest && (
            <button
              type="button"
              onClick={() => { haptics.selection(); openCustom(); }}
              style={{
                padding: "8px 14px",
                minHeight: 36,
                borderRadius: 999,
                border: "none",
                background: isCustomActive ? accentColor : "var(--ink-100)",
                color: isCustomActive ? "#fff" : "var(--ink-700)",
                fontWeight: isCustomActive ? 700 : 500,
                fontSize: 12.5,
                cursor: "pointer",
                whiteSpace: "nowrap",
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                gap: "var(--space-xxs)",
                transition: "background 0.15s, color 0.15s",
              }}
            >
              <Pencil size={11} strokeWidth={2.5} />
              {isCustomActive ? `${value} km` : t("custom")}
            </button>
          )}
        </div>
      )}
      {isGuest && (
        <div
          className="row between center-v gap-8"
          style={{
            marginTop: "var(--space-sm)",
            paddingTop: "var(--space-xs)",
            borderTop: "1px solid var(--line)",
          }}
        >
          <span className="tiny muted">{t("radius_guest_limit_hint")}</span>
          {onSignIn && (
            <button type="button" className="btn btn-primary btn-sm" style={{ flexShrink: 0 }} onClick={onSignIn}>
              {t("sign_in")}
            </button>
          )}
        </div>
      )}
      {description && (
        <div className="tiny muted" style={{ marginTop: "var(--space-xs)" }}>
          {description}
        </div>
      )}
    </div>
  );
}
