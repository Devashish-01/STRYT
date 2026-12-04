import { hasSellerFeature } from "@/lib/sellerFeatures";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeftRight, BadgeCheck, Globe, LogOut, Plus, Settings, Star, Users, Wallet } from "@/components/Icons";
import AccountSwitcher from "@/components/AccountSwitcher";
import BusinessCreateSheet from "@/components/profile/storefront/BusinessCreateSheet";
import { SettingsRow, SettingsSection } from "@/components/settings";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";
import { useBusinessConsoleData } from "@/features/business-home/businessConsoleData";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/store";
import BusinessDetail from "../BusinessDetail";
import ManageNav from "./ManageNav";

export default function BusinessProfileHub({ preview = false }: { preview?: boolean }) {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { signOut } = useApp();
  const { shop: { data: business } } = useBusinessConsoleData();
  const [sheet, setSheet] = useState<"settings" | "accounts" | "create" | null>(null);
  const settingsOpen = sheet === "settings";
  const createOpen = sheet === "create";
  const base = `/business/${encodeURIComponent(id)}/manage`;
  const settingsLabel = t("business_profile_settings");

  if (preview) return <BusinessDetail view="preview" />;

  function openSetting(path: string) {
    setSheet(null);
    navigate(path);
  }

  return (
    <>
      <BusinessDetail
        view="owner"
        toolbarActions={
          <>
            <button
              type="button"
              className="icon-btn pf-top-icon-btn"
              aria-label={t("biz_create_title")}
              aria-haspopup="dialog"
              aria-expanded={createOpen}
              onClick={() => setSheet("create")}
            >
              <Plus size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn pf-top-icon-btn"
              aria-label={settingsLabel}
              aria-haspopup="dialog"
              aria-expanded={settingsOpen}
              onClick={() => setSheet("settings")}
            >
              <Settings size={18} aria-hidden="true" />
            </button>
          </>
        }
        footer={<ManageNav bizId={id} />}
      />
      <BusinessCreateSheet
        isOpen={createOpen}
        seller={business}
        onClose={() => setSheet(null)}
        businessId={id}
        businessName={business?.name ?? t("nav_business")}
        businessAvatar={business?.coverImage}
      />
      <AccessibleSheet isOpen={settingsOpen} onClose={() => setSheet(null)} title={settingsLabel}>
        <div className="col gap-16">
          <SettingsSection title={t("business_profile_identity")}>
            {hasSellerFeature(business, "posts") && (
            <SettingsRow
              icon={<Globe size={19} />}
              label={t("bset_service_radius")}
              hint={t("bset_service_radius_hint")}
              onClick={() => openSetting(`${base}/broadcast`)}
            />
            )}
            <SettingsRow
              icon={<Star size={19} />}
              label={t("bset_customer_reviews")}
              hint={t("bset_customer_reviews_hint")}
              onClick={() => openSetting(`${base}/reviews`)}
            />
            <SettingsRow
              icon={<BadgeCheck size={19} />}
              label={t("bset_verification")}
              hint={t("bset_verification_hint")}
              value={business?.isVerified ? t("verified_badge") : undefined}
              onClick={() => openSetting(`${base}/verify`)}
            />
          </SettingsSection>
          <SettingsSection title={t("bset_account")}>
            {hasSellerFeature(business, "team") && (
            <SettingsRow
              icon={<Users size={19} />}
              label={t("bset_team_access")}
              hint={t("bset_team_access_hint")}
              onClick={() => openSetting("/account/business-access")}
            />
            )}
            {hasSellerFeature(business, "payments") && (
            <SettingsRow
              icon={<Wallet size={19} />}
              label={t("bdial_payments")}
              onClick={() => openSetting(`${base}/payments`)}
            />
            )}
            <SettingsRow
              icon={<Settings size={19} />}
              label={t("bset_business_settings")}
              onClick={() => openSetting(`${base}/settings`)}
            />
            <SettingsRow
              icon={<ArrowLeftRight size={19} />}
              label={t("console_switch_account")}
              onClick={() => setSheet("accounts")}
            />
          </SettingsSection>
          <button
            type="button"
            className="btn btn-outline"
            style={{ color: "var(--red-600)" }}
            onClick={async () => {
              if (await signOut()) navigate("/", { replace: true });
            }}
          >
            <LogOut size={18} aria-hidden="true" />
            {t("console_log_out")}
          </button>
          <button type="button" className="btn" onClick={() => setSheet(null)}>
            {t("create_sheet_close")}
          </button>
        </div>
      </AccessibleSheet>
      {sheet === "accounts" && <AccountSwitcher onClose={() => setSheet(null)} />}
    </>
  );
}
