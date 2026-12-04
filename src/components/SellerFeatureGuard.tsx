import { Link, Outlet, useLocation, useParams } from "react-router-dom";
import { AppBar } from "@/components/common";
import { ErrorView, Skeleton } from "@/components/states";
import { useQuery } from "@/hooks/useApi";
import { hasSellerFeature, sellerToolFeature, type SellerKind } from "@/lib/sellerFeatures";
import { businessService, providerService } from "@/services";
import { useApp } from "@/store";
import type { Business, Provider } from "@/types/marketplace";

export default function SellerFeatureGuard({ kind }: { kind: SellerKind }) {
  const { id = "" } = useParams();
  const { pathname, search } = useLocation();
  const { user } = useApp();
  const base = `/${kind}/${encodeURIComponent(id)}/manage`;
  const segment = pathname.split("/manage/")[1]?.split("/")[0] ?? "";
  const deliveryTab = segment === "appointments" && new URLSearchParams(search).get("tab") === "deliveries";
  const mixedAppointments = kind === "business" && segment === "appointments" && !deliveryTab;
  const feature = deliveryTab ? "delivery" : sellerToolFeature(segment, kind);
  const gated = Boolean(feature || mixedAppointments);
  const { data: seller, loading, error, refetch } = useQuery<Business | Provider | undefined>(
    () => gated ? (kind === "business" ? businessService.get(id) : providerService.get(id)) : Promise.resolve(undefined),
    [id, kind, gated],
    id && gated ? `${kind}:${id}` : undefined,
  );

  if (!gated) return <Outlet />;
  if (loading && !seller) return <div className="screen page-pad"><Skeleton h={96} r={16} /></div>;
  if (!seller) return <div className="screen page-pad"><ErrorView error={error ?? { code: "NOT_FOUND", status: 404, name: "ApiError", message: "Listing unavailable" }} onRetry={refetch} /></div>;

  const enabled = mixedAppointments
    ? hasSellerFeature(seller, "bookings") || hasSellerFeature(seller, "catalog") || hasSellerFeature(seller, "delivery")
    : feature && hasSellerFeature(seller, feature);
  if (enabled) return <Outlet />;

  const isOwner = "ownerUserId" in seller ? seller.ownerUserId === user.id : seller.userId === user.id;
  return (
    <div className="screen">
      <AppBar title="Feature turned off" />
      <section className="page-pad col gap-12">
        <Link className="btn btn-outline" to={base}>Console home</Link>
        {isOwner && <Link className="btn btn-primary" to={`${base}/features`}>Manage features</Link>}
      </section>
    </div>
  );
}
