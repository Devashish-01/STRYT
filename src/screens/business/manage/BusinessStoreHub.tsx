import { hasSellerFeature, sellerToolFeature } from "@/lib/sellerFeatures";
import { useNavigate, useParams } from "react-router-dom";
import { AppBar, SafeImg } from "@/components/common";
import { businessService } from "@/services";
import { useQuery } from "@/hooks/useApi";
import { ErrorView, Skeleton } from "@/components/states";
import { AlertTriangle, ChevronRight, Clock, ExternalLink, FileText, Image, Store, Package } from "@/components/Icons";
import ManageNav from "./ManageNav";
import { resolvePackage, resolveTradeCopy, BUSINESS_PACKAGES } from "@/lib/businessPackages";
import { useBusinessAccess } from "@/lib/businessAccess";
import { useI18n } from "@/lib/i18n";

const LOW_STOCK_THRESHOLD = 5;

export default function BusinessStoreHub() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const { t } = useI18n();
  const { isOwner } = useBusinessAccess();
  const { data: business, loading } = useQuery(() => businessService.get(id), [id], `business:${id}`);
  const base = `/business/${id}/manage`;

  if (!id) return <div className="screen"><AppBar title="Store" /><ErrorView error={{ code: "BAD_REQUEST", message: "Missing target ID parameter." } as any} /></div>;

  const flaggedCount = (business?.catalog ?? []).filter(
    (item) => item.stockStatus === "OUT_OF_STOCK" || (item.inventoryType === "FINITE" && (item.quantity ?? 0) <= LOW_STOCK_THRESHOLD)
  ).length;

  // showCartStepper is already the exact signal this needs — "a consultation
  // isn't something you buy 3 of" (its own doc comment). Bulk deals are
  // wholesale UNITS of a countable product; clinic/salon/homeservice/etc.
  // sell encounters, not units, so the tile offered a feature with nothing
  // sensible to configure for 8 of 13 packages.
  const pkg = BUSINESS_PACKAGES[resolvePackage(business ?? {})];
  const showBulkDeals = hasSellerFeature(business, "bulk_deals", business ? pkg.showCartStepper : true);
  const tradeCopy = resolveTradeCopy(business ?? {});
  const isGalleryPhotos = pkg.photoManagerTarget === "gallery";

  const sections = [
    { icon: <FileText size={20} color="var(--brand-600)" />, title: t(tradeCopy.catalogTitle), text: t(tradeCopy.storeRowHint), to: `${base}/catalog` },
    { icon: <AlertTriangle size={20} color="var(--red-600)" />, title: "Inventory management", text: flaggedCount > 0 ? `${flaggedCount} item${flaggedCount === 1 ? "" : "s"} need restocking` : "Out-of-stock and low items", to: `${base}/inventory` },
    ...(showBulkDeals ? [{ icon: <Package size={20} color="var(--amber-700)" />, title: "Bulk-buying campaigns", text: "Pooled pledges, deposits & claim passes", to: `${base}/bulk-deals` }] : []),
    isGalleryPhotos
      ? { icon: <Image size={20} color="var(--pink-500)" />, title: t("pedit_gallery_title"), text: t("pedit_gallery_sub"), to: `${base}/edit-profile#photos` }
      : { icon: <Image size={20} color="var(--pink-500)" />, title: "Portfolio", text: "Show customers your best work", to: `${base}/portfolio` },
    { icon: <Clock size={20} color="var(--blue-500)" />, title: t("bdial_hours"), text: t(tradeCopy.hoursHint), to: `${base}/hours` },
    ...(isOwner ? [{ icon: <Store size={20} color="var(--orange-500)" />, title: t("pdash_edit_profile"), text: "Name, cover, contact and location", to: `${base}/edit-profile` }] : []),
  ].filter(({ to }) => {
    const feature = sellerToolFeature(to.split("/").pop() ?? "", "business");
    return !feature || hasSellerFeature(business, feature);
  });

  return (
    <div className="screen with-nav">
      <AppBar title="Store" subtitle="Keep your customer-facing storefront current" />
      <div className="screen-scroll">
        <div className="page-pad col gap-14">
          {loading ? <Skeleton h={170} /> : (
            <button className="card" style={{ padding: 0, overflow: "hidden", textAlign: "left" }} onClick={() => nav(`/business/${id}`)}>
              <SafeImg src={business?.coverImage} variant="photo" style={{ width: "100%", height: 120, objectFit: "cover" }} />
              <div className="row gap-12 center-v" style={{ padding: 14 }}>
                <div className="grow"><div className="tiny semi" style={{ color: "var(--brand-700)", textTransform: "uppercase" }}>Public preview</div><div className="bold" style={{ marginTop: 2 }}>{business?.name ?? "Your business"}</div><div className="tiny muted">See exactly what customers see</div></div>
                <ExternalLink size={19} color="var(--brand-600)" />
              </div>
            </button>
          )}
          <div>
            <div className="small semi muted" style={{ marginBottom: 8 }}>Storefront</div>
            <div className="card" style={{ padding: 0, overflow: "hidden" }}>
              {sections.map((section, index) => (
                <button key={section.title} className="row gap-12 center-v" style={{ width: "100%", padding: "14px 16px", textAlign: "left", borderTop: index ? "1px solid var(--line)" : "none" }} onClick={() => nav(section.to)}>
                  <span style={{ width: 38, height: 38, borderRadius: 10, background: "var(--ink-50)", display: "grid", placeItems: "center" }}>{section.icon}</span>
                  <div className="grow"><div className="semi small">{section.title}</div><div className="tiny muted">{section.text}</div></div>
                  <ChevronRight size={17} color="var(--ink-300)" />
                </button>
              ))}
            </div>
          </div>
        </div>
        <div style={{ height: 20 }} />
      </div>
      <ManageNav bizId={id} />
    </div>
  );
}
