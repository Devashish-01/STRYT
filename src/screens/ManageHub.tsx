import { useNavigate } from "react-router-dom";
import { AppBar, SafeImg } from "@/components/common";
import { Store, Briefcase, Plus, ChevronRight, Eye, Phone, Star, TrendingUp } from "@/components/Icons";
import { useApp } from "@/store";
import { businessService, providerService, businessAccessService } from "@/services";
import { useQuery } from "@/hooks/useApi";
import { ListSkeleton } from "@/components/states";

export default function ManageHub() {
  const nav = useNavigate();
  const { ownedBusinessIds, ownedProviderId, roles, attemptSwitchContext } = useApp();
  const { data: myBiz, loading: bizLoading, error: bizError, refetch: refetchBiz } = useQuery(() => businessService.mine(), [ownedBusinessIds.join(",")], `my-businesses:${ownedBusinessIds.join(",")}`);
  const { data: myProviders, loading: provLoading, error: provError, refetch: refetchProv } = useQuery(() => providerService.mine(), [ownedProviderId], `my-providers:${ownedProviderId}`);
  const { data: mySessions, error: sessError, refetch: refetchSessions } = useQuery(() => businessAccessService.mySessions(), [ownedBusinessIds.join(",")], "manage-hub:my-sessions");

  const businesses = myBiz ?? [];
  // Businesses someone else owns but this user manages. Without these, a team member opening "Manage all spaces"
  // landed on an empty screen offering to create a business (ROLE-4).
  const ownedIds = new Set(businesses.map((b) => b.id));
  const delegated = (mySessions ?? []).filter((s) => s.status === "ACTIVE" && (!s.expiresAt || Date.parse(s.expiresAt) > Date.now()) && !ownedIds.has(s.businessId));
  const provider = (myProviders ?? []).find((p) => p.id === ownedProviderId) ?? (myProviders ?? [])[0];

  return (
    <div className="screen">
      <AppBar title="Manage" subtitle="Your businesses & provider profile" />
      <div className="screen-scroll page-pad col gap-16 scroll-pad-end">
        {/* Businesses */}
        <div>
          <div className="small semi muted" style={{ marginBottom: 8 }}>Businesses</div>
          <div className="col gap-12">
            {bizLoading && <ListSkeleton count={1} />}
            {bizError && !myBiz && (
              <div className="card col center gap-8" style={{ padding: 18 }}>
                <span className="small muted">Couldn't load your businesses</span>
                <button className="btn btn-outline btn-sm" onClick={() => refetchBiz()}>Retry</button>
              </div>
            )}
            {businesses.map((b) => {
              const bid = b.id;
              return (
                <div key={bid} className="card">
                  <div className="row gap-12">
                    <SafeImg src={b.coverImage} className="thumb" style={{ width: 56, height: 56, borderRadius: 12 }} />
                    <div className="grow">
                      <div className="row gap-6"><span className="semi">{b.name}</span></div>
                      {b.status === "PENDING" ? (
                        <span className="badge badge-gray" style={{ marginTop: 3 }}>Under review</span>
                      ) : b.status === "REJECTED" ? (
                        <span className="badge badge-red" style={{ marginTop: 3 }}>Needs changes</span>
                      ) : b.status === "SUSPENDED" ? (
                        <span className="badge badge-red" style={{ marginTop: 3 }}>Suspended</span>
                      ) : (
                        <span className="badge badge-green" style={{ marginTop: 3 }}>● Live</span>
                      )}
                    </div>
                    <Store size={20} color="var(--orange-500)" />
                  </div>
                  <div className="row gap-12 tiny muted" style={{ marginTop: 12 }}>
                    <span className="row gap-4"><Eye size={12} /> {b.viewCount.toLocaleString()}</span>
                    {/* Was a hard-coded "142" on every business (E2E-034). */}
                    <span className="row gap-4"><Phone size={12} /> {(b.callCount ?? 0).toLocaleString()}</span>
                    <span className="row gap-4"><Star size={12} fill="var(--amber-500)" strokeWidth={0} /> {b.ratingAvg}</span>
                  </div>
                  <button
                    className="btn btn-primary btn-sm btn-block"
                    style={{ marginTop: 12 }}
                    onClick={() => {
                      const dest = `/business/${bid}/manage`;
                      if (attemptSwitchContext({ type: "business", id: bid, name: b.name }, dest)) nav(dest, { replace: true });
                    }}
                  >
                    Manage <ChevronRight size={15} />
                  </button>
                </div>
              );
            })}
            {/* Up to 5 businesses per owner (trg_enforce_business_owner_limit,
                a DB trigger) — hide "Add a business" once at the cap or on error. */}
            {!bizLoading && !bizError && businesses.length < 5 && (
              <button className="card row gap-12 center" style={{ padding: 16, border: "1.5px dashed var(--ink-300)" }} onClick={() => nav("/onboard/business")}>
                <Plus size={20} color="var(--orange-500)" /> <span className="semi small">Add a business</span>
              </button>
            )}
          </div>
        </div>

        {delegated.length > 0 && (
          <div>
            <div className="small semi muted" style={{ marginBottom: 8 }}>Managed for others</div>
            <div className="col gap-12">
              {delegated.map((s) => (
                <div key={s.id} className="card">
                  <div className="row gap-12 center-v">
                    <Store size={20} color="var(--brand-600)" />
                    <div className="grow" style={{ minWidth: 0 }}>
                      <span className="semi">{s.businessName || "Business"}</span>
                      <div className="tiny muted">
                        {s.accessLevel === "FULL" ? "Full access" : `Team member · ${(s.scopes ?? []).length} area${(s.scopes ?? []).length === 1 ? "" : "s"}`}
                      </div>
                    </div>
                  </div>
                  <button
                    className="btn btn-outline btn-sm btn-block"
                    style={{ marginTop: 12 }}
                    onClick={() => {
                      const dest = `/business/${s.businessId}/manage`;
                      if (attemptSwitchContext({ type: "business", id: s.businessId, name: s.businessName || "Business" }, dest)) nav(dest, { replace: true });
                    }}
                  >
                    Open <ChevronRight size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Provider */}
        <div>
          <div className="small semi muted" style={{ marginBottom: 8 }}>Provider profile</div>
          {provLoading ? (
            <ListSkeleton count={1} />
          ) : provError && !myProviders ? (
            <div className="card col center gap-8" style={{ padding: 18 }}>
              <span className="small muted">Couldn't load your provider profile</span>
              <button className="btn btn-outline btn-sm" onClick={() => refetchProv()}>Retry</button>
            </div>
          ) : ownedProviderId && roles.includes("provider") && provider ? (
            <div className="card">
              <div className="row gap-12">
                <SafeImg src={provider.avatar} variant="avatar" className="avatar" style={{ width: 56, height: 56 }} />
                <div className="grow">
                  <span className="semi">{provider.displayName}</span>
                  <div className="tiny muted">{provider.categoryName}</div>
                </div>
                <Briefcase size={20} color="var(--green-500)" />
              </div>
              <div className="row gap-12 tiny muted" style={{ marginTop: 12 }}>
                <span className="row gap-4"><TrendingUp size={12} /> {provider.jobsDone} jobs</span>
                <span className="row gap-4"><Star size={12} fill="var(--amber-500)" strokeWidth={0} /> {provider.ratingAvg}</span>
              </div>
              <button
                className="btn btn-green btn-sm btn-block"
                style={{ marginTop: 12 }}
                onClick={() => {
                  const dest = `/provider/${provider.id}/manage`;
                  if (attemptSwitchContext({ type: "provider", id: provider.id, name: provider.displayName }, dest)) nav(dest, { replace: true });
                }}
              >
                Manage <ChevronRight size={15} />
              </button>
            </div>
          ) : roles.includes("provider") ? (
            // Already a provider but store hasn't refreshed yet — show a loading state
            <div className="card row gap-12 center" style={{ padding: 16 }}>
              <span className="small muted">Loading your provider profile…</span>
            </div>
          ) : (
            <button className="card row gap-12 center" style={{ padding: 16, border: "1.5px dashed var(--ink-300)" }} onClick={() => nav("/onboard/provider")}>
              <Plus size={20} color="var(--green-500)" /> <span className="semi small">Become a provider</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
