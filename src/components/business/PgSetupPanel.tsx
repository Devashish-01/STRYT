import { useEffect, useState } from "react";
import { Camera, CheckCircle2, ImageIcon, ShieldCheck, Tag, Trash2, Wallet } from "@/components/Icons";
import { SafeImg } from "@/components/common";
import { SelectableChip } from "@/components/ui/SelectableChip";
import { invalidateQueryCache } from "@/hooks/useApi";
import { businessService, bustBusinessGetCache } from "@/services/marketplace/businessService";
import { uploadService } from "@/services/core/uploadService";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/errorMessage";
import type { Business, StayAudienceType, StayGenderType, StayMealPlan, StayProfile } from "@/types";

export const PG_AMENITY_KEYS = [
  "wifi",
  "ac",
  "laundry",
  "cctv",
  "power",
  "housekeeping",
  "parking",
  "ro",
  "geyser",
  "fridge",
] as const;

export type PgAmenityKey = (typeof PG_AMENITY_KEYS)[number];

const PG_TYPE_OPTIONS: Array<{ value: StayGenderType; key: string }> = [
  { value: "boys", key: "pg_setup_type_boys" },
  { value: "girls", key: "pg_setup_type_girls" },
  { value: "coed", key: "pg_setup_type_coed" },
  { value: "family_hostel", key: "pg_setup_type_hostel" },
];

const AUDIENCE_OPTIONS: Array<{ value: StayAudienceType; key: string }> = [
  { value: "both", key: "pg_setup_aud_any" },
  { value: "students", key: "pg_setup_aud_students" },
  { value: "professionals", key: "pg_setup_aud_working" },
];

const MEAL_OPTIONS: Array<{ value: StayMealPlan; key: string }> = [
  { value: "none", key: "pg_setup_meals_none" },
  { value: "breakfast_dinner", key: "pg_setup_meals_two" },
  { value: "all_meals", key: "pg_setup_meals_all" },
];

export default function PgSetupPanel({
  business,
  roomTiersCount,
  photosCount,
  onSaved,
  onManagePhotos,
  onManageRooms,
}: {
  business: Business;
  roomTiersCount: number;
  photosCount: number;
  onSaved: () => void;
  onManagePhotos: () => void;
  onManageRooms: () => void;
}) {
  const { showToast } = useApp();
  const { t, tf } = useI18n();
  const initial: StayProfile = business.stayProfile ?? {};

  const [pgType, setPgType] = useState<StayGenderType>(initial.pgType ?? "coed");
  const [audience, setAudience] = useState<StayAudienceType>(initial.audience ?? "both");
  const [mealPlan, setMealPlan] = useState<StayMealPlan>(initial.mealPlan ?? "breakfast_dinner");
  const [amenities, setAmenities] = useState<string[]>(initial.amenities ?? ["wifi", "ro", "cctv"]);
  const [defaultDueDay, setDefaultDueDay] = useState(String(initial.defaultDueDay ?? 5));
  const [noticeDays, setNoticeDays] = useState(initial.noticePeriodDays != null ? String(initial.noticePeriodDays) : "30");
  const [defaultDeposit, setDefaultDeposit] = useState(
    initial.defaultDepositAmount != null ? String(initial.defaultDepositAmount) : "",
  );
  const [houseRules, setHouseRules] = useState(initial.houseRules ?? "");
  const [upiId, setUpiId] = useState(business.upiId ?? "");
  const [saving, setSaving] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);

  useEffect(() => {
    const sp: StayProfile = business.stayProfile ?? {};
    setPgType(sp.pgType ?? "coed");
    setAudience(sp.audience ?? "both");
    setMealPlan(sp.mealPlan ?? "breakfast_dinner");
    setAmenities(sp.amenities ?? ["wifi", "ro", "cctv"]);
    setDefaultDueDay(String(sp.defaultDueDay ?? 5));
    setNoticeDays(sp.noticePeriodDays != null ? String(sp.noticePeriodDays) : "30");
    setDefaultDeposit(sp.defaultDepositAmount != null ? String(sp.defaultDepositAmount) : "");
    setHouseRules(sp.houseRules ?? "");
    setUpiId(business.upiId ?? "");
  }, [business.id, business.stayProfile, business.upiId]);

  const customQrUrl = uploadService.publicUrl(business.upiQrPath);

  function toggleAmenity(key: string) {
    setAmenities((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  }

  async function saveSetup(e: React.FormEvent) {
    e.preventDefault();
    const cleanedUpi = upiId.trim();
    if (cleanedUpi && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(cleanedUpi)) {
      showToast(t("pmon_invalid_upi"));
      return;
    }

    setSaving(true);
    try {
      const due = Math.min(28, Math.max(1, Math.round(Number(defaultDueDay) || 5)));
      const noticeNum = noticeDays.trim() ? Math.max(0, Math.round(Number(noticeDays) || 0)) : null;
      const depositNum = defaultDeposit.trim() ? Math.max(0, Math.round(Number(defaultDeposit) || 0)) : null;

      const stayProfile: StayProfile = {
        pgType,
        audience,
        mealPlan,
        amenities,
        defaultDueDay: due,
        noticePeriodDays: noticeNum,
        defaultDepositAmount: depositNum,
        houseRules: houseRules.trim() || null,
      };

      await businessService.update(business.id, {
        stayProfile,
        upiId: (cleanedUpi || null) as string | undefined,
      } as Partial<Business>);
      bustBusinessGetCache(business.id);
      invalidateQueryCache(`business:${business.id}`);
      showToast(t("pg_setup_saved"));
      onSaved();
    } catch (err) {
      showToast(errorMessage(err, t("cat_save_failed")));
    } finally {
      setSaving(false);
    }
  }

  async function handleQrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    try {
      const url = await uploadService.upload(file, "business-payment-qr");
      const path = uploadService.publicPath(url);
      if (!path) throw new Error(t("bset_qr_upload_failed"));
      await businessService.update(business.id, { upiQrPath: path });
      bustBusinessGetCache(business.id);
      invalidateQueryCache(`business:${business.id}`);
      if (customQrUrl) void uploadService.remove(customQrUrl);
      showToast(t("bset_qr_uploaded"));
      onSaved();
    } catch (err) {
      showToast(errorMessage(err, t("bset_qr_upload_failed")));
    } finally {
      setUploadingQr(false);
      e.target.value = "";
    }
  }

  async function removeCustomQr() {
    if (!business.upiQrPath) return;
    setUploadingQr(true);
    try {
      await businessService.update(business.id, { upiQrPath: null });
      bustBusinessGetCache(business.id);
      invalidateQueryCache(`business:${business.id}`);
      if (customQrUrl) void uploadService.remove(customQrUrl);
      showToast(t("bset_qr_reverted"));
      onSaved();
    } catch (err) {
      showToast(errorMessage(err, t("bset_qr_upload_failed")));
    } finally {
      setUploadingQr(false);
    }
  }

  return (
    <div className="col gap-12">
      {/* Quick Shortcuts for Photos & Room Tiers */}
      <div className="card col gap-10" style={{ padding: 14 }}>
        <div className="semi small">{t("pg_setup_quick_links")}</div>
        <div className="row gap-8" style={{ flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-outline btn-sm row gap-6 grow"
            onClick={onManagePhotos}
          >
            <ImageIcon size={15} /> {tf("pg_setup_photos_btn", { count: photosCount })}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm row gap-6 grow"
            onClick={onManageRooms}
          >
            <Tag size={15} /> {tf("pg_setup_rooms_btn", { count: roomTiersCount })}
          </button>
        </div>
      </div>

      <form className="card col gap-14" style={{ padding: 14 }} onSubmit={(e) => void saveSetup(e)}>
        <div>
          <div className="bold">{t("pg_setup_title")}</div>
          <div className="tiny muted" style={{ marginTop: 2 }}>{t("pg_setup_sub")}</div>
        </div>

        {/* Occupancy Type */}
        <div className="field" style={{ marginBottom: 0 }}>
          <label id="pg-setup-type-label">{t("pg_setup_pg_type")}</label>
          <div className="row gap-6" role="radiogroup" aria-labelledby="pg-setup-type-label" style={{ flexWrap: "wrap" }}>
            {PG_TYPE_OPTIONS.map((opt) => (
              <SelectableChip
                key={opt.value}
                role="radio"
                selected={pgType === opt.value}
                onClick={() => setPgType(opt.value)}
              >
                {t(opt.key)}
              </SelectableChip>
            ))}
          </div>
        </div>

        {/* Best suited for */}
        <div className="field" style={{ marginBottom: 0 }}>
          <label id="pg-setup-aud-label">{t("pg_setup_audience")}</label>
          <div className="row gap-6" role="radiogroup" aria-labelledby="pg-setup-aud-label" style={{ flexWrap: "wrap" }}>
            {AUDIENCE_OPTIONS.map((opt) => (
              <SelectableChip
                key={opt.value}
                role="radio"
                selected={audience === opt.value}
                onClick={() => setAudience(opt.value)}
              >
                {t(opt.key)}
              </SelectableChip>
            ))}
          </div>
        </div>

        {/* Meals / Mess */}
        <div className="field" style={{ marginBottom: 0 }}>
          <label id="pg-setup-meals-label">{t("pg_setup_meals")}</label>
          <div className="row gap-6" role="radiogroup" aria-labelledby="pg-setup-meals-label" style={{ flexWrap: "wrap" }}>
            {MEAL_OPTIONS.map((opt) => (
              <SelectableChip
                key={opt.value}
                role="radio"
                selected={mealPlan === opt.value}
                onClick={() => setMealPlan(opt.value)}
              >
                {t(opt.key)}
              </SelectableChip>
            ))}
          </div>
        </div>

        {/* Amenities */}
        <div className="field" style={{ marginBottom: 0 }}>
          <label id="pg-setup-amenities-label">{t("pg_setup_amenities")}</label>
          <div className="row gap-6" role="group" aria-labelledby="pg-setup-amenities-label" style={{ flexWrap: "wrap" }}>
            {PG_AMENITY_KEYS.map((key) => {
              const selected = amenities.includes(key);
              return (
                <SelectableChip
                  key={key}
                  selected={selected}
                  onClick={() => toggleAmenity(key)}
                >
                  {t(`pg_amenity_${key}`)}
                </SelectableChip>
              );
            })}
          </div>
        </div>

        {/* Defaults: Due Day, Notice Period, Typical Deposit */}
        <div className="row gap-10" style={{ flexWrap: "wrap" }}>
          <div className="field grow" style={{ marginBottom: 0, minWidth: 120 }}>
            <label htmlFor="pg-setup-due-day">{t("pg_setup_due_day")}</label>
            <input
              id="pg-setup-due-day"
              className="input"
              type="number"
              min={1}
              max={28}
              value={defaultDueDay}
              onChange={(e) => setDefaultDueDay(e.target.value)}
            />
          </div>
          <div className="field grow" style={{ marginBottom: 0, minWidth: 120 }}>
            <label htmlFor="pg-setup-notice">{t("pg_setup_notice_days")}</label>
            <input
              id="pg-setup-notice"
              className="input"
              type="number"
              min={0}
              value={noticeDays}
              onChange={(e) => setNoticeDays(e.target.value)}
            />
          </div>
          <div className="field grow" style={{ marginBottom: 0, minWidth: 130 }}>
            <label htmlFor="pg-setup-deposit">{t("pg_setup_deposit")}</label>
            <input
              id="pg-setup-deposit"
              className="input"
              inputMode="numeric"
              value={defaultDeposit}
              onChange={(e) => setDefaultDeposit(e.target.value.replace(/\D/g, ""))}
              placeholder="5000"
            />
          </div>
        </div>

        {/* House rules */}
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="pg-setup-rules">{t("pg_setup_rules")}</label>
          <textarea
            id="pg-setup-rules"
            className="input"
            rows={3}
            value={houseRules}
            onChange={(e) => setHouseRules(e.target.value)}
            placeholder={t("pg_setup_rules_ph")}
          />
        </div>

        {/* UPI & QR collection */}
        <div
          className="col gap-8"
          style={{
            padding: 12,
            borderRadius: 12,
            background: "var(--ink-50)",
            border: "1px solid var(--line)",
          }}
        >
          <div className="row between center-v gap-8">
            <div className="row gap-6 center-v">
              <Wallet size={15} color="var(--brand-600)" />
              <span className="semi small">{t("pg_setup_upi_title")}</span>
            </div>
            {(upiId.trim() || customQrUrl) ? (
              <span className="badge badge-green row gap-4">
                <CheckCircle2 size={12} />
                {upiId.trim() ? tf("pg_setup_upi_ready", { upi: upiId.trim() }) : t("pg_setup_qr_ready")}
              </span>
            ) : (
              <span className="badge badge-amber row gap-4">
                <ShieldCheck size={12} />
                {t("pg_setup_upi_missing")}
              </span>
            )}
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>{t("pg_setup_upi_hint")}</p>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="pg-setup-upi-id">{t("bset_upi_id")}</label>
            <input
              id="pg-setup-upi-id"
              className="input"
              autoCapitalize="none"
              autoCorrect="off"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder={t("bset_upi_placeholder")}
            />
          </div>

          <div className="row gap-10 center-v" style={{ flexWrap: "wrap" }}>
            {customQrUrl && (
              <SafeImg
                src={customQrUrl}
                alt={t("bset_custom_qr_alt")}
                style={{ width: 52, height: 52, borderRadius: 8, objectFit: "cover", border: "1px solid var(--line)" }}
              />
            )}
            <label className="btn btn-outline btn-sm row gap-6" style={{ cursor: uploadingQr ? "wait" : "pointer" }}>
              <Camera size={14} />
              <span>{uploadingQr ? t("pg_saving") : t("bset_custom_qr_alt")}</span>
              <input
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                disabled={uploadingQr}
                onChange={(e) => void handleQrUpload(e)}
              />
            </label>
            {customQrUrl && (
              <button
                type="button"
                className="btn btn-ghost btn-sm row gap-4"
                style={{ color: "var(--red-600)" }}
                disabled={uploadingQr}
                onClick={() => void removeCustomQr()}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
          {saving ? t("pg_saving") : t("pg_setup_save_btn")}
        </button>
      </form>
    </div>
  );
}
