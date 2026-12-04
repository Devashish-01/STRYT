import { hasSellerFeature } from "@/lib/sellerFeatures";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeftRight,
  BadgeCheck,
  Clock,
  FileText,
  LogOut,
  Plus,
  Settings,
  Star,
  Wallet,
} from "@/components/Icons";
import AccountSwitcher from "@/components/AccountSwitcher";
import ProviderCreateSheet from "@/components/profile/storefront/ProviderCreateSheet";
import { SettingsRow, SettingsSection } from "@/components/settings";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";
import { useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { providerService } from "@/services";
import { useApp } from "@/store";
import ProviderDetail from "../ProviderDetail";
import ProviderManageNav from "./ProviderManageNav";

export default function ProviderProfileHub({ preview = false }: { preview?: boolean }) {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { signOut } = useApp();
  const { data: provider } = useQuery(
    () => (id ? providerService.get(id) : Promise.resolve(null)),
    [id],
    `provider:${id}`
  );
  const [sheet, setSheet] = useState<"settings" | "accounts" | "create" | null>(null);
  const settingsOpen = sheet === "settings";
  const createOpen = sheet === "create";
  const base = `/provider/${encodeURIComponent(id)}/manage`;
  const settingsLabel = t("business_profile_settings");

  if (preview) return <ProviderDetail view="preview" />;

  function openSetting(path: string) {
    setSheet(null);
    navigate(path);
  }

  return (
    <>
      <ProviderDetail
        view="owner"
        toolbarActions={
          <>
            <button
              type="button"
              className="icon-btn pf-top-icon-btn"
              aria-label={t("prov_create_title")}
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
        footer={<ProviderManageNav pid={id} />}
      />

      <ProviderCreateSheet
        isOpen={createOpen}
        seller={provider}
        onClose={() => setSheet(null)}
        providerId={id}
        providerName={provider?.displayName ?? t("local_provider_fallback")}
        providerAvatar={provider?.avatar}
      />

      <AccessibleSheet isOpen={settingsOpen} onClose={() => setSheet(null)} title={settingsLabel}>
        <div className="col gap-16">
          <SettingsSection title={t("pphub_profile_services")}>
            <SettingsRow
              icon={<Clock size={19} />}
              label={t("pphub_hours")}
              hint={t("pphub_hours_hint")}
              onClick={() => openSetting(`${base}/availability`)}
            />
            {hasSellerFeature(provider, "catalog") && (
            <SettingsRow
              icon={<FileText size={19} />}
              label={t("pphub_services")}
              onClick={() => openSetting(`${base}/catalog`)}
            />
            )}
            {hasSellerFeature(provider, "inventory") && (
            <SettingsRow
              icon={<AlertTriangle size={19} />}
              label={t("pphub_inventory")}
              onClick={() => openSetting(`${base}/inventory`)}
            />
            )}
            <SettingsRow
              icon={<Star size={19} />}
              label={t("provider_customer_reviews")}
              onClick={() => openSetting(`${base}/reviews`)}
            />
            <SettingsRow
              icon={<BadgeCheck size={19} />}
              label={t("bset_verification")}
              value={provider?.isVerified ? t("verified_badge") : undefined}
              onClick={() => openSetting(`${base}/verify`)}
            />
          </SettingsSection>

          <SettingsSection title={t("bset_account")}>
            <SettingsRow icon={<Settings size={19} />} label={t("bdial_features")} onClick={() => openSetting(`${base}/features`)} />
            {hasSellerFeature(provider, "payments") && (
            <SettingsRow
              icon={<Wallet size={19} />}
              label={t("pmon_title")}
              hint={t("pphub_money_hint")}
              onClick={() => openSetting(`${base}/money`)}
            />
            )}
            <SettingsRow
              icon={<Settings size={19} />}
              label={t("pset_title")}
              hint={t("pphub_settings_hint")}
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
