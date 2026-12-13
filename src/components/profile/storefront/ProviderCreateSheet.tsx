import { Link } from "react-router-dom";
import { canStartSellerWork, type SellerFeature } from "@/lib/sellerFeatures";
import { useNavigate } from "react-router-dom";
import { Briefcase, Camera, ChevronRight, ImageIcon, Users } from "@/components/Icons";
import { ActionIconBadge } from "@/components/ActionIconBadge";
import AccessibleSheet from "@/components/ui/AccessibleSheet";
import { useI18n } from "@/lib/i18n";

export interface ProviderCreateSheetProps {
  isOpen: boolean;
  seller?: import("@/types").Provider | null;
  onClose: () => void;
  providerId: string;
  providerName: string;
  providerAvatar?: string;
}

/** Quick-create sheet scoped cleanly to a Provider owner profile hub. */
export default function ProviderCreateSheet({
  isOpen,
  seller,
  onClose,
  providerId,
  providerName,
  providerAvatar,
}: ProviderCreateSheetProps) {
  const nav = useNavigate();
  const { t } = useI18n();
  const base = `/provider/${encodeURIComponent(providerId)}/manage`;
  const sellerState = {
    providerId,
    providerName,
    providerAvatar,
  };

  const actions = [
    {
      id: "service",
      feature: "catalog" as SellerFeature,
      variant: "emerald" as const,
      icon: Briefcase,
      title: t("prov_create_service"),
      sub: t("prov_create_service_sub"),
      to: `${base}/catalog`,
      state: undefined,
    },
    {
      id: "story",
      feature: "posts" as SellerFeature,
      variant: "sunset" as const,
      icon: Camera,
      title: t("create_story_title"),
      sub: t("prov_create_story_sub"),
      to: "/story/new",
      state: sellerState,
    },
    {
      id: "post",
      feature: "posts" as SellerFeature,
      variant: "indigo" as const,
      icon: Users,
      title: t("create_post_title"),
      sub: t("prov_create_post_sub"),
      to: "/community/new",
      state: sellerState,
    },
    {
      id: "portfolio",
      feature: "portfolio" as SellerFeature,
      variant: "violet" as const,
      icon: ImageIcon,
      title: t("prov_create_portfolio"),
      sub: t("prov_create_portfolio_sub"),
      to: `${base}/portfolio`,
      state: undefined,
    },
  ].filter(({ feature }) => canStartSellerWork(seller, feature));

  return (
    <AccessibleSheet isOpen={isOpen} onClose={onClose} title={t("prov_create_title")}>
      <div className="col gap-10" style={{ paddingBottom: 8 }}>
        {actions.length === 0 && <Link to={`${base}/features`} className="btn btn-primary" onClick={onClose}>Manage features</Link>}
        {actions.map((item) => (
          <button
            key={item.id}
            type="button"
            className="card action-hub-card row gap-14"
            style={{ padding: "12px 14px", textAlign: "left", alignItems: "center", minHeight: 52 }}
            onClick={() => {
              onClose();
              nav(item.to, item.state ? { state: item.state } : undefined);
            }}
          >
            <ActionIconBadge variant={item.variant} icon={item.icon} size="md" />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="semi small" style={{ color: "var(--ink-900)" }}>{item.title}</div>
              <div className="tiny muted">{item.sub}</div>
            </div>
            <ChevronRight size={18} color="var(--ink-300)" style={{ flexShrink: 0 }} />
          </button>
        ))}

        <button
          type="button"
          className="btn btn-outline btn-block"
          style={{ marginTop: 4 }}
          onClick={onClose}
        >
          {t("create_sheet_close")}
        </button>
      </div>
    </AccessibleSheet>
  );
}
