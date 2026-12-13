import { Link } from "react-router-dom";
import { canStartSellerWork, type SellerFeature } from "@/lib/sellerFeatures";
import { BUSINESS_PACKAGES, resolvePackage } from "@/lib/businessPackages";
import { useNavigate } from "react-router-dom";
import { Camera, ChevronRight, ImageIcon, Package, Tag, Users } from "@/components/Icons";
import { ActionIconBadge } from "@/components/ActionIconBadge";
import AccessibleSheet from "@/components/ui/AccessibleSheet";
import { useI18n } from "@/lib/i18n";

export interface BusinessCreateSheetProps {
  isOpen: boolean;
  seller?: import("@/types").Business | null;
  onClose: () => void;
  businessId: string;
  businessName: string;
  businessAvatar?: string;
}

/** Quick-create sheet scoped cleanly to a Business storefront owner view. */
export default function BusinessCreateSheet({
  isOpen,
  seller,
  onClose,
  businessId,
  businessName,
  businessAvatar,
}: BusinessCreateSheetProps) {
  const nav = useNavigate();
  const { t } = useI18n();
  const base = `/business/${encodeURIComponent(businessId)}/manage`;
  const pkg = BUSINESS_PACKAGES[resolvePackage(seller ?? {})];
  const photoRoute = pkg.photoManagerTarget === "gallery" ? `${base}/edit-profile#photos` : `${base}/portfolio`;
  const sellerState = {
    businessId,
    businessName,
    businessAvatar,
  };

  const actions = [
    {
      id: "catalog",
      feature: "catalog" as SellerFeature,
      variant: "emerald" as const,
      icon: Package,
      title: t("biz_create_catalog"),
      sub: t("biz_create_catalog_sub"),
      to: `${base}/catalog`,
      state: undefined,
    },
    {
      id: "story",
      feature: "posts" as SellerFeature,
      variant: "sunset" as const,
      icon: Camera,
      title: t("create_story_title"),
      sub: t("biz_create_story_sub"),
      to: "/story/new",
      state: sellerState,
    },
    {
      id: "post",
      feature: "posts" as SellerFeature,
      variant: "indigo" as const,
      icon: Users,
      title: t("create_post_title"),
      sub: t("biz_create_post_sub"),
      to: "/community/new",
      state: sellerState,
    },
    {
      id: "photos",
      feature: "portfolio" as SellerFeature,
      variant: "violet" as const,
      icon: ImageIcon,
      title: pkg.photoManagerTarget === "gallery" ? t("pedit_gallery_title") : t("biz_create_photos"),
      sub: pkg.photoManagerTarget === "gallery" ? t("pedit_gallery_sub") : t("biz_create_photos_sub"),
      to: photoRoute,
      state: undefined,
    },
    {
      id: "deal",
      feature: "bulk_deals" as SellerFeature,
      variant: "amber" as const,
      icon: Tag,
      title: t("biz_create_bulk_deal"),
      sub: t("biz_create_bulk_deal_sub"),
      to: `${base}/bulk-deals`,
      state: undefined,
    },
  ].filter(({ feature }) => canStartSellerWork(seller, feature));

  return (
    <AccessibleSheet isOpen={isOpen} onClose={onClose} title={t("biz_create_title")}>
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
      </div>
    </AccessibleSheet>
  );
}
