import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Search, Map, ArrowLeft } from "@/components/Icons";
import { catalogService, discoveryService, userService } from "@/services";
import { useQuery } from "@/hooks/useApi";
import { ListSkeleton, ErrorView } from "@/components/states";
import { BusinessCardWide, ProviderCard } from "@/components/cards";
import { AppBar, EmptyState } from "@/components/common";
import RadiusDropdown from "@/components/RadiusDropdown";
import SortMenu, { type SortOption } from "@/components/SortMenu";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { haptics } from "@/lib/haptics";
import type { Category, Business, Provider } from "@/types";
import { track, EVENTS } from "@/lib/analytics";
import { findCategoryNode, descendantCategoryIds } from "@/lib/categoryTree";
import { clampRadiusForViewer } from "@/lib/guestMode";
import { useRequireAuth } from "@/hooks/useRequireAuth";

// catalogService.get(id) is a flat single-row fetch — it never populates
// .children. The category tree (with children) only comes from getCategories(),
// which is cached under "categories" (Explore/AllCategories already warm it),
// so this looks the node up there instead of a second, tree-less fetch.

export default function CategoryListing() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const { user, showToast, isGuest } = useApp();
  const requireAuth = useRequireAuth();
  const { t, tf } = useI18n();
  const { data: tree, loading: catLoading, error: catError, refetch: refetchCat } = useQuery(
    () => catalogService.getCategories(),
    [],
    "categories"
  );
  const cat = tree ? findCategoryNode(tree, id) : undefined;
  const [sub, setSub] = useState<string | null>(null);
  useEffect(() => {
    setSub(null);
  }, [id]);
  const [sort, setSort] = useState<SortOption>("nearby");
  const [radius, setRadius] = useState(() => {
    const saved = localStorage.getItem("settings_radius");
    const initial = saved ? parseFloat(saved) : (user.notificationRadiusKm || 5);
    return clampRadiusForViewer(initial) ?? initial;
  });

  // Browse radius only. This used to also write notificationRadiusKm to the
  // profile, so widening the view to find a specialist silently widened which
  // alerts you receive — a settings decision made as a side effect of
  // browsing. localStorage keeps the choice for the next visit; the
  // notification radius stays where the user actually set it, in Settings.
  useEffect(() => {
    if (!isGuest) {
      localStorage.setItem("settings_radius", String(radius));
    }
  }, [radius, isGuest]);

  const effectiveRadius = clampRadiusForViewer(radius) ?? radius;

  // Every level below this category, not just its direct children — a listing filed under a sub-sub-category used
  // to be missing from its parent's page (C3).
  const childIds = descendantCategoryIds(cat);
  const matchIds = sub ? [sub, ...descendantCategoryIds(cat?.children?.find((c) => c.id === sub))] : [id, ...childIds];

  const catListingGeoKey = `${(user.lat ?? 0).toFixed(2)}:${(user.lng ?? 0).toFixed(2)}`;
  const { data: bizPage, loading: bizLoading, error: bizError, refetch: refetchBiz } = useQuery(
    () => discoveryService.businesses({ lat: user.lat || undefined, lng: user.lng || undefined, radius: effectiveRadius, sort, categoryIds: matchIds }),
    [user.lat, user.lng, effectiveRadius, sort, matchIds.join(",")],
    `catlist:biz:${matchIds.join(",")}:${effectiveRadius}:${sort}:${catListingGeoKey}`
  );
  const { data: provPage, loading: provLoading, error: provError, refetch: refetchProv } = useQuery(
    () => discoveryService.providers({ lat: user.lat || undefined, lng: user.lng || undefined, radius: effectiveRadius, sort, categoryIds: matchIds }),
    [user.lat, user.lng, effectiveRadius, sort, matchIds.join(",")],
    `catlist:prov:${matchIds.join(",")}:${effectiveRadius}:${sort}:${catListingGeoKey}`
  );

  // Load-more pagination — same extra/cursor/hasMore idiom as Requests.tsx,
  // doubled since this screen shows two independent entity feeds.
  const [extraBiz, setExtraBiz] = useState<Business[]>([]);
  const [bizCursor, setBizCursor] = useState<string | null>(null);
  const [bizHasMore, setBizHasMore] = useState(false);
  const [loadingMoreBiz, setLoadingMoreBiz] = useState(false);
  const [extraProv, setExtraProv] = useState<Provider[]>([]);
  const [provCursor, setProvCursor] = useState<string | null>(null);
  const [provHasMore, setProvHasMore] = useState(false);
  const [loadingMoreProv, setLoadingMoreProv] = useState(false);

  // One search_performed per category listing (category + sub-filter + radius + sort), once both feeds have loaded.
  // Keyed, because a cached page and its revalidation arrive as two result sets for the same listing.
  const listingKey = `${matchIds.join(",")}:${radius}:${sort}`;
  const trackedListingRef = useRef("");
  useEffect(() => {
    if (!bizPage || !provPage || bizLoading || provLoading || trackedListingRef.current === listingKey) return;
    trackedListingRef.current = listingKey;
    track(EVENTS.SEARCH_PERFORMED, {
      surface: "category",
      has_query: false,
      category_id: sub ?? id,
      result_count: bizPage.data.length + provPage.data.length,
      is_guest: isGuest,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bizPage, provPage, bizLoading, provLoading]);

  useEffect(() => {
    setExtraBiz([]);
    setBizCursor(bizPage?.page?.next_cursor ?? null);
    setBizHasMore(bizPage?.page?.has_more ?? false);
  }, [bizPage]);
  useEffect(() => {
    setExtraProv([]);
    setProvCursor(provPage?.page?.next_cursor ?? null);
    setProvHasMore(provPage?.page?.has_more ?? false);
  }, [provPage]);

  async function loadMoreBiz() {
    if (!bizCursor || loadingMoreBiz) return;
    setLoadingMoreBiz(true);
    try {
      const next = await discoveryService.businesses({ lat: user.lat || undefined, lng: user.lng || undefined, radius: effectiveRadius, sort, categoryIds: matchIds, cursor: bizCursor });
      setExtraBiz((prev) => {
        const existingIds = new Set([...(bizPage?.data ?? []).map((b) => b.id), ...prev.map((b) => b.id)]);
        const newItems = next.data.filter((b) => !existingIds.has(b.id));
        return [...prev, ...newItems];
      });
      setBizCursor(next.page?.next_cursor ?? null);
      setBizHasMore(next.page?.has_more ?? false);
    } catch {
      showToast(t("catlist_load_more_failed"));
    } finally {
      setLoadingMoreBiz(false);
    }
  }
  async function loadMoreProv() {
    if (!provCursor || loadingMoreProv) return;
    setLoadingMoreProv(true);
    try {
      const next = await discoveryService.providers({ lat: user.lat || undefined, lng: user.lng || undefined, radius: effectiveRadius, sort, categoryIds: matchIds, cursor: provCursor });
      setExtraProv((prev) => {
        const existingIds = new Set([...(provPage?.data ?? []).map((p) => p.id), ...prev.map((p) => p.id)]);
        const newItems = next.data.filter((p) => !existingIds.has(p.id));
        return [...prev, ...newItems];
      });
      setProvCursor(next.page?.next_cursor ?? null);
      setProvHasMore(next.page?.has_more ?? false);
    } catch {
      showToast(t("catlist_load_more_failed"));
    } finally {
      setLoadingMoreProv(false);
    }
  }

  const biz = [...(bizPage?.data ?? []), ...extraBiz];
  const prov = [...(provPage?.data ?? []), ...extraProv];
  const loading = catLoading || bizLoading || provLoading;
  const error = catError || bizError || provError;
  const extraBizIds = new Set(extraBiz.map((b) => b.id));
  const extraProvIds = new Set(extraProv.map((p) => p.id));

  if (catLoading) {
    return (
      <div className="screen">
        <AppBar title={t("catlist_title")} />
        <ListSkeleton count={4} />
      </div>
    );
  }

  if (error && !cat) {
    return (
      <div className="screen">
        <AppBar title={t("catlist_title")} />
        <ErrorView error={error} onRetry={refetchCat} />
      </div>
    );
  }

  if (!cat) {
    return (
      <div className="screen">
        <AppBar title={t("catlist_title")} />
        <EmptyState emoji="🗂️" title={t("catlist_not_found")} text={t("catlist_moved")} />
      </div>
    );
  }

  return (
    <div className="screen">
      <header className="appbar" style={{ flexDirection: "column", alignItems: "stretch", gap: "var(--space-sm)", paddingBottom: 0 }}>
        <div className="row gap-12">
          <button className="icon-btn" onClick={() => nav(-1)} aria-label={t("back_word")}><ArrowLeft size={20} /></button>
          <div className="row gap-8 grow">
            <span style={{ fontSize: 26 }}>{cat.icon}</span>
            <div className="col" style={{ gap: 0 }}>
              <span className="bold" style={{ fontSize: 18 }}>{cat.name}</span>
              <span className="tiny muted">{tf("catlist_near_you", { count: biz.length + prov.length })}</span>
            </div>
          </div>
          <button className="icon-btn" onClick={() => nav("/search")}><Search size={18} /></button>
          <button className="icon-btn" onClick={() => nav("/map")}><Map size={18} /></button>
        </div>
      </header>

      <div className="screen-scroll">
        <div className="hscroll chip-fade" style={{ paddingTop: 12 }}>
          <div style={{ flexShrink: 0 }}>
            <RadiusDropdown
              value={effectiveRadius}
              onChange={setRadius}
              accentColor="var(--brand-600)"
              label={t("explore_search_radius")}
              isGuest={isGuest}
              onSignIn={requireAuth(() => undefined, "Sign in to search further away")}
            />
          </div>
          {cat.children && cat.children.length > 0 && (
            <>
              <button className={`chip ${!sub ? "active" : ""}`} onClick={() => { haptics.selection(); setSub(null); }}>{t("explore_tab_all")}</button>
              {cat.children.map((c) => (
                <button key={c.id} className={`chip ${sub === c.id ? "active" : ""}`} onClick={() => { haptics.selection(); setSub(sub === c.id ? null : c.id); }}>
                  {c.icon} {c.name}
                </button>
              ))}
            </>
          )}
        </div>

        <div className="page-pad" style={{ paddingTop: 4, paddingBottom: 2 }}>
          <div className="explore-sort-row">
            <span className="explore-sort-label">{t("sort_label")}</span>
            <SortMenu value={sort} onChange={setSort} />
          </div>
        </div>

        <div className="col gap-14 page-pad listings-cards-grid">
          {loading ? (
            <ListSkeleton count={3} />
          ) : (bizError || provError) ? (
            <ErrorView error={(bizError || provError)!} onRetry={() => { refetchBiz(); refetchProv(); }} />
          ) : biz.length + prov.length === 0 ? (
            <EmptyState
              emoji="🏷️"
              title={t("catlist_empty_title")}
              text={t("catlist_empty_text")}
              action={
                sub ? (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      haptics.selection();
                      setSub(null);
                    }}
                  >
                    {tf("catlist_view_all_in", { name: cat.name })}
                  </button>
                ) : undefined
              }
            />
          ) : (
            <>
              {prov.map((p) => <ProviderCard key={p.id} p={p} entranceClass={extraProvIds.has(p.id) ? "queue-row-enter" : "fade-up"} />)}
              {biz.map((b) => <BusinessCardWide key={b.id} b={b} entranceClass={extraBizIds.has(b.id) ? "queue-row-enter" : "fade-up"} />)}
              {(bizHasMore || provHasMore) && (
                <button
                  className="btn btn-outline btn-block"
                  disabled={loadingMoreBiz || loadingMoreProv}
                  onClick={() => {
                    if (bizHasMore && !loadingMoreBiz) loadMoreBiz();
                    if (provHasMore && !loadingMoreProv) loadMoreProv();
                  }}
                >
                  {loadingMoreBiz || loadingMoreProv ? t("catlist_loading_more") : t("catlist_load_more")}
                </button>
              )}
            </>
          )}
        </div>
        <div style={{ height: 24 }} />
      </div>
    </div>
  );
}
