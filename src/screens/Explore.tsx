import { DELIVERY_AGENT_ENABLED } from "@/lib/features";
import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Search, Map, MessageSquare, ChevronDown, ArrowLeft, X } from "@/components/Icons";
import { catalogService, discoveryService, userService } from "@/services";
import { useQuery } from "@/hooks/useApi";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { ErrorView, ExploreSkeleton } from "@/components/states";
import { BusinessCardWide, ProviderCard } from "@/components/cards";
import RequestsFeedPanel from "@/components/RequestsFeedPanel";
import { EmptyState, PullToRefreshIndicator, ButtonSpinner } from "@/components/common";
import { NoResultsIllustration } from "@/components/illustrations";
import { useApp } from "@/store";
import { forwardGeocode, type GeoPlace } from "@/lib/geocode";
import RadiusDropdown from "@/components/RadiusDropdown";
import SortMenu from "@/components/SortMenu";
import { useI18n } from "@/lib/i18n";
import { useSmartBack } from "@/hooks/useSmartBack";
import { haptics } from "@/lib/haptics";
import { categoryMatchIds, findCategoryNode } from "@/lib/categoryTree";
import { nextWidenRadius } from "@/lib/widenRadius";
import { clampRadiusForViewer } from "@/lib/guestMode";
import {
  countActiveExploreFilters,
  filterBusinesses,
  filterProviders,
  mergeExploreItems,
  type ExploreSort as Sort,
  type ExploreTab as Tab,
} from "@/lib/exploreFilter";
import type { Business, Provider } from "@/types";

const EXPLORE_MAX_RADIUS_KM = 50;

function tabFromParam(v: string | null): Tab {
  return v === "business" || v === "provider" || v === "requests" ? v : "all";
}

function sortFromParam(v: string | null): Sort {
  return v === "rating" || v === "new" ? v : "nearby";
}

// The address search input + results dropdown was duplicated near-verbatim
// between the desktop sidebar and the mobile inline block — one shared
// component instead, with a consistent look for both (fixes the desktop
// version's raw #fff background too, now a token like everywhere else here).
function LocationSearchBox({
  value, onChange, onClear, results, onPick, searching, placeholder,
}: {
  value: string;
  onChange: (q: string) => void;
  onClear: () => void;
  results: GeoPlace[];
  onPick: (p: GeoPlace) => void;
  searching: boolean;
  placeholder: string;
}) {
  const { t } = useI18n();
  const showDropdown = value.trim().length >= 2 && !searching;
  return (
    <div style={{ position: "relative" }}>
      <Search size={14} color="var(--ink-400)" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
      <input
        type="text"
        className="input"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        style={{ width: "100%", paddingLeft: 32, paddingRight: value ? 32 : 12, fontSize: 13, borderRadius: "var(--radius-sm)", background: "var(--ink-50)", border: "1.5px solid var(--ink-200)" }}
      />
      {searching ? (
        <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ink-400)" }}>
          <ButtonSpinner />
        </span>
      ) : value && (
        <button
          onClick={onClear}
          style={{
            position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)",
            border: "none", background: "transparent", color: "var(--ink-400)", cursor: "pointer",
            fontSize: 16, fontWeight: 700
          }}
        >
          &times;
        </button>
      )}
      {showDropdown && (
        <div style={{
          position: "absolute", top: "100%", left: 0, right: 0, marginTop: "var(--space-xxs)",
          background: "var(--surface)", borderRadius: "var(--radius-sm)", boxShadow: "var(--shadow-lg)",
          border: "1px solid var(--line)", overflow: "hidden", zIndex: 1010, maxHeight: 240, overflowY: "auto",
        }}>
          {results.length > 0 ? (
            results.map((r, idx) => (
              <button
                key={idx}
                onClick={() => onPick(r)}
                style={{
                  width: "100%", padding: "10px 12px", border: "none", background: "none",
                  textAlign: "left", cursor: "pointer", display: "block",
                  borderBottom: idx < results.length - 1 ? "1px solid var(--line)" : "none",
                }}
              >
                <div className="bold" style={{ fontSize: 12, color: "var(--ink-900)" }}>{r.area}</div>
                <div className="tiny muted ellipsis" style={{ marginTop: 2 }}>{r.full}</div>
              </button>
            ))
          ) : (
            <div style={{ padding: "10px 12px" }}>
              <span className="tiny muted">{t("explore_location_no_matches")}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function Explore() {
  const nav = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { area, user, refreshUser, showToast, chatUnread, isGuest, setArea, setGuestLocation } = useApp();
  const { t, tf } = useI18n();
  const goBack = useSmartBack("/home");

  const [tab, setTab] = useState<Tab>(() => tabFromParam(searchParams.get("tab")));
  const [cat, setCat] = useState<string | null>(() => searchParams.get("cat"));
  const [sub, setSub] = useState<string | null>(() => searchParams.get("sub"));
  const [sort, setSort] = useState<Sort>(() => sortFromParam(searchParams.get("sort")));
  const [openNow, setOpenNow] = useState<boolean>(() => searchParams.get("open") === "1");
  const [deliveryOnly, setDeliveryOnly] = useState<boolean>(() => DELIVERY_AGENT_ENABLED && searchParams.get("del") === "1");
  const [verifiedOnly, setVerifiedOnly] = useState<boolean>(() => searchParams.get("ver") === "1");

  // Re-sync when URL search params change externally (e.g. deep-link navigation
  // to /explore?cat=Y while already mounted).
  useEffect(() => {
    const nextTab = tabFromParam(searchParams.get("tab"));
    const nextCat = searchParams.get("cat");
    const nextSub = searchParams.get("sub");
    const nextSort = sortFromParam(searchParams.get("sort"));
    const nextOpen = searchParams.get("open") === "1";
    const nextDel = DELIVERY_AGENT_ENABLED && searchParams.get("del") === "1";
    const nextVer = searchParams.get("ver") === "1";
    if (nextTab !== tab) setTab(nextTab);
    if (nextCat !== cat) setCat(nextCat);
    if (nextSub !== sub) setSub(nextSub);
    if (nextSort !== sort) setSort(nextSort);
    if (nextOpen !== openNow) setOpenNow(nextOpen);
    if (nextDel !== deliveryOnly) setDeliveryOnly(nextDel);
    if (nextVer !== verifiedOnly) setVerifiedOnly(nextVer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Persist local filter state into URL search params (replace: true) so
  // navigating into a listing and returning preserves filters cleanly.
  useEffect(() => {
    const next = new URLSearchParams();
    if (tab !== "all") next.set("tab", tab);
    if (cat) next.set("cat", cat);
    if (cat && sub) next.set("sub", sub);
    if (sort !== "nearby") next.set("sort", sort);
    if (openNow) next.set("open", "1");
    if (deliveryOnly && tab !== "provider" && tab !== "requests") next.set("del", "1");
    if (verifiedOnly) next.set("ver", "1");
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
  }, [tab, cat, sub, sort, openNow, deliveryOnly, verifiedOnly, searchParams, setSearchParams]);

  const [radius, setRadius] = useState(() => {
    const saved = localStorage.getItem("settings_radius");
    const initial = saved ? parseFloat(saved) : (user.notificationRadiusKm || 5);
    const bounded = Number.isFinite(initial) && initial > 0 ? Math.min(initial, EXPLORE_MAX_RADIUS_KM) : 5;
    return clampRadiusForViewer(bounded) ?? bounded;
  });

  // Browse radius only — keep in localStorage so widening Explore does not
  // silently mutate the user's notificationRadiusKm setting.
  useEffect(() => {
    if (!isGuest) {
      localStorage.setItem("settings_radius", String(radius));
    }
  }, [radius, isGuest]);

  const effectiveRadius = clampRadiusForViewer(radius) ?? radius;
  const radiusLabel = effectiveRadius === 0.5 ? "500m" : `${effectiveRadius} km`;

  const [locQuery, setLocQuery] = useState("");
  // The address box is one tap away from the "Near …" line instead of always taking a row of the header.
  const [editArea, setEditArea] = useState(false);
  const [locResults, setLocResults] = useState<GeoPlace[]>([]);
  const [searching, setSearching] = useState(false);


  // Geocode after typing pauses (the free geocoder allows ~1 request a second), and only keep the
  // answer for the latest text so a slow early reply can't overwrite a later one.
  const geocodeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const geocodeSeq = useRef(0);
  useEffect(() => () => { if (geocodeTimer.current) clearTimeout(geocodeTimer.current); }, []);
  function searchPlaces(q: string) {
    setLocQuery(q);
    if (geocodeTimer.current) clearTimeout(geocodeTimer.current);
    const seq = ++geocodeSeq.current;
    if (q.trim().length < 2) { setLocResults([]); setSearching(false); return; }
    setSearching(true);
    geocodeTimer.current = setTimeout(async () => {
      try {
        const results = await forwardGeocode(q);
        if (seq === geocodeSeq.current) setLocResults(results);
      } catch {
        if (seq === geocodeSeq.current) showToast(t("explore_location_search_failed"));
      } finally {
        if (seq === geocodeSeq.current) setSearching(false);
      }
    }, 400);
  }

  async function pickPlace(p: GeoPlace) {
    haptics.selection();
    try {
      // A guest has no account to save to: browse from the picked place for this session, as the map does.
      if (isGuest) {
        setGuestLocation({ lat: p.lat, lng: p.lng });
        setArea(p.area);
      } else {
        await userService.setLocation(p.lat, p.lng, p.area);
        await refreshUser();
      }
      setLocQuery("");
      setLocResults([]);
      showToast(tf("explore_location_set", { area: p.area }));
    } catch {
      showToast(t("explore_location_failed"));
    }
  }

  // Categories are a single universal filter shown once, above the tabs —
  // one merged tree rather than swapping between a BUSINESS-only and
  // SERVICE-only list depending on which tab happens to be active, since
  // picking a category should mean the same thing no matter which tab you
  // then view it through; the tabs just lens the results, same as radius
  // already does. Own cache key (not the plain "categories" key
  // AllCategories/CategoryListing use) — those expect the exact same
  // unfiltered tree, but the cache is a bare string->value map, so sharing
  // the key would let either screen's fetch silently overwrite the other's
  // cache entry.
  const { data: categories } = useQuery(() => catalogService.getCategories(), [], "cat_tree:explore");
  const catTree = useMemo(() => categories ?? [], [categories]);
  const selectedParentNode = useMemo(() => (cat ? findCategoryNode(catTree, cat) : undefined), [catTree, cat]);
  const activeCatId = sub ?? cat;
  const matchIds = useMemo(() => categoryMatchIds(catTree, activeCatId), [catTree, activeCatId]);
  const matchKey = matchIds?.join(",") ?? "all";

  const exploreGeoKey = `${(user.lat ?? 0).toFixed(2)}:${(user.lng ?? 0).toFixed(2)}`;
  const { data: bizPage, loading: bizLoading, error: bizError, refetch: refetchBiz } = useQuery(
    () => discoveryService.businesses({
      categoryIds: matchIds,
      sort,
      radius: effectiveRadius,
      lat: user.lat || undefined,
      lng: user.lng || undefined,
    }),
    [matchKey, sort, effectiveRadius, user.lat, user.lng],
    `explore:biz:${matchKey}:${sort}:${effectiveRadius}:${exploreGeoKey}`
  );
  const { data: provPage, loading: provLoading, error: provError, refetch: refetchProv } = useQuery(
    () => discoveryService.providers({
      categoryIds: matchIds,
      sort,
      radius: effectiveRadius,
      lat: user.lat || undefined,
      lng: user.lng || undefined,
    }),
    [matchKey, sort, effectiveRadius, user.lat, user.lng],
    `explore:prov:${matchKey}:${sort}:${effectiveRadius}:${exploreGeoKey}`
  );

  const { containerRef, pullDistance, refreshing, threshold } = usePullToRefresh<HTMLDivElement>(async () => {
    refetchBiz();
    refetchProv();
  });

  // Load-more pagination — same extra/cursor/hasMore idiom as Requests.tsx,
  // doubled since the All tab blends two independent entity feeds.
  const [extraBiz, setExtraBiz] = useState<Business[]>([]);
  const [bizCursor, setBizCursor] = useState<string | null>(null);
  const [bizHasMore, setBizHasMore] = useState(false);
  const [loadingMoreBiz, setLoadingMoreBiz] = useState(false);
  const [extraProv, setExtraProv] = useState<Provider[]>([]);
  const [provCursor, setProvCursor] = useState<string | null>(null);
  const [provHasMore, setProvHasMore] = useState(false);
  const [loadingMoreProv, setLoadingMoreProv] = useState(false);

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
      const next = await discoveryService.businesses({ categoryIds: matchIds, sort, radius: effectiveRadius, lat: user.lat || undefined, lng: user.lng || undefined, cursor: bizCursor });
      setExtraBiz((prev) => [...prev, ...next.data]);
      setBizCursor(next.page?.next_cursor ?? null);
      setBizHasMore(next.page?.has_more ?? false);
    } catch {
      showToast(t("explore_load_more_failed"));
    } finally {
      setLoadingMoreBiz(false);
    }
  }
  async function loadMoreProv() {
    if (!provCursor || loadingMoreProv) return;
    setLoadingMoreProv(true);
    try {
      const next = await discoveryService.providers({ categoryIds: matchIds, sort, radius: effectiveRadius, lat: user.lat || undefined, lng: user.lng || undefined, cursor: provCursor });
      setExtraProv((prev) => [...prev, ...next.data]);
      setProvCursor(next.page?.next_cursor ?? null);
      setProvHasMore(next.page?.has_more ?? false);
    } catch {
      showToast(t("explore_load_more_failed"));
    } finally {
      setLoadingMoreProv(false);
    }
  }

  const rawBiz = [...(bizPage?.data ?? []), ...extraBiz];
  const rawProv = [...(provPage?.data ?? []), ...extraProv];
  const quickFilters = {
    openNow,
    deliveryOnly: deliveryOnly && tab !== "provider" && tab !== "requests",
    verifiedOnly,
  };
  const biz = filterBusinesses(rawBiz, quickFilters);
  const prov = filterProviders(rawProv, quickFilters);
  const selectedCategoryName = activeCatId ? findCategoryNode(catTree, activeCatId)?.name ?? null : null;
  const loading = bizLoading || provLoading;
  const initialLoading = loading && !bizPage && !provPage;

  const showBiz = tab === "all" || tab === "business";
  const showProv = tab === "all" || tab === "provider";
  const totalVisibleCount = (showBiz ? biz.length : 0) + (showProv ? prov.length : 0);
  const empty = !loading && totalVisibleCount === 0;
  const canLoadMoreBiz = showBiz && bizHasMore;
  const canLoadMoreProv = showProv && provHasMore;
  const loadingMore = loadingMoreBiz || loadingMoreProv;
  const activeFiltersCount = countActiveExploreFilters(cat, sub, quickFilters);
  const rawWiden = !isGuest ? nextWidenRadius(effectiveRadius) : null;
  const widenKm = rawWiden && rawWiden <= EXPLORE_MAX_RADIUS_KM ? rawWiden : null;

  function resetAllFilters() {
    haptics.selection();
    setCat(null);
    setSub(null);
    setOpenNow(false);
    setDeliveryOnly(false);
    setVerifiedOnly(false);
  }

  function selectCategory(nextCat: string | null) {
    haptics.selection();
    if (nextCat === null || cat === nextCat) {
      setCat(null);
      setSub(null);
    } else {
      setCat(nextCat);
      setSub(null);
    }
  }

  // Only load-more-appended cards get the row-enter animation — the initial
  // page already animates in via each card's own unconditional fade-up, so
  // re-wrapping those too would double-animate them on every re-render.
  const extraBizIds = new Set(extraBiz.map((b) => b.id));
  const extraProvIds = new Set(extraProv.map((p) => p.id));

  return (
    <div className="screen screen-boxed with-nav explore-screen-wrapper">
      <div className="explore-main-layout">
        
        {/* Left Side: Desktop Filter Panel (Visible only on desktop) */}
        <div className="explore-desktop-filters desktop-only">
          <div className="filters-header">
            <h3>{t("explore_filters")}</h3>
            <span className="tiny muted">{tf("explore_near", { area })}</span>
          </div>

          {/* Location search input */}
          <div className="filter-section">
            <label className="filter-label">{t("explore_change_location")}</label>
            <LocationSearchBox
              value={locQuery}
              onChange={searchPlaces}
              onClear={() => { setLocQuery(""); setLocResults([]); }}
              results={locResults}
              onPick={pickPlace}
              searching={searching}
              placeholder={t("explore_search_address")}
            />
          </div>

          {/* Category + radius come first, above the tab selector — they're
              universal filters (the same choice regardless of which tab
              you're then looking at results through), so choosing one here
              shouldn't reset or vary by tab. The tabs below just lens
              whatever's already selected — Requests included, it's passed
              this same selection as a prop (see selectedCategoryName below). */}
          <div className="filter-section">
            <div className="row between center-v" style={{ marginBottom: 6 }}>
              <label className="filter-label" style={{ marginBottom: 0 }}>{t("explore_categories")}</label>
              {activeFiltersCount > 0 && (
                <button type="button" className="tiny semi" style={{ border: "none", background: "none", color: "var(--brand-700)", cursor: "pointer", padding: 0 }} onClick={resetAllFilters}>
                  {t("explore_clear_filters")}
                </button>
              )}
            </div>
            <div className="desktop-categories-list">
              <button className={`category-item-btn ${!cat ? "active" : ""}`} onClick={() => selectCategory(null)}>
                <span>{t("explore_show_all")}</span>
              </button>
              {catTree.map((c) => (
                <div key={c.id} className="col" style={{ gap: 4 }}>
                  <button
                    className={`category-item-btn ${cat === c.id ? "active" : ""}`}
                    onClick={() => selectCategory(c.id)}
                  >
                    <span style={{ marginRight: 6 }}>{c.icon}</span>
                    <span>{c.name}</span>
                  </button>
                  {cat === c.id && (c.children?.length ?? 0) > 0 && (
                    <div className="row wrap gap-6" style={{ paddingLeft: 12, paddingBottom: 4 }}>
                      {c.children!.map((child) => (
                        <button
                          key={child.id}
                          type="button"
                          className={`chip ${sub === child.id ? "active" : ""}`}
                          style={{ fontSize: 11.5, padding: "4px 10px", minHeight: 28 }}
                          onClick={() => { haptics.selection(); setSub(sub === child.id ? null : child.id); }}
                        >
                          {child.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {/* The full category browser (/categories) is a real, working
                  screen that had ZERO links pointing at it anywhere in the app
                  — reachable only by typing the URL. This is its way in. */}
              <button className="category-item-btn" onClick={() => nav("/categories")}>
                <span>Browse all categories →</span>
              </button>
            </div>
          </div>

          {/* Radius selector — shared across all four tabs. requestService.feed()
              already reads the same settings_radius key this control writes, so
              it governs the Requests tab's results too with no extra wiring. */}
          <div className="filter-section">
            <label className="filter-label">{t("explore_search_radius")}</label>
            <RadiusDropdown
              value={effectiveRadius}
              onChange={setRadius}
              accentColor="var(--brand-600)"
              label={t("explore_search_radius")}
              align="left"
              maxKm={EXPLORE_MAX_RADIUS_KM}
              isGuest={isGuest}
              onSignIn={() => nav("/auth/phone")}
            />
          </div>

          {/* View Tab Selector — a lens over the category+radius already
              chosen above, not a reset of it. */}
          <div className="filter-section">
            <label className="filter-label">{t("explore_browse_type")}</label>
            <div className="desktop-tabs">
              {([["all", t("explore_tab_all")], ["business", t("explore_tab_shops")], ["provider", t("explore_tab_helpers")], ["requests", t("explore_tab_requests")]] as [Tab, string][]).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  onClick={() => { haptics.selection(); setTab(tabKey); }}
                  className={`tab-btn ${tab === tabKey ? "active" : ""}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {tab !== "requests" && (
            <div className="filter-section">
              <label className="filter-label">{t("explore_filters")}</label>
              <div className="row wrap gap-6">
                <button type="button" className={`chip ${openNow ? "active" : ""}`} onClick={() => { haptics.selection(); setOpenNow((v) => !v); }}>
                  {t("open_now")}
                </button>
                {DELIVERY_AGENT_ENABLED && tab !== "provider" && (
                  <button type="button" className={`chip ${deliveryOnly ? "active" : ""}`} onClick={() => { haptics.selection(); setDeliveryOnly((v) => !v); }}>
                    {t("explore_filter_delivery")}
                  </button>
                )}
                <button type="button" className={`chip ${verifiedOnly ? "active" : ""}`} onClick={() => { haptics.selection(); setVerifiedOnly((v) => !v); }}>
                  {t("explore_filter_verified")}
                </button>
              </div>
            </div>
          )}

          {/* Sort applies to businesses/providers only — Requests has no
              sort concept of its own, rendered inline by RequestsFeedPanel. */}
          {tab !== "requests" && (
            <div className="filter-section">
              <SortMenu value={sort} onChange={setSort} label={t("sort_label")} />
            </div>
          )}
        </div>

        {/* Right Side: Main explore listings */}
        <div className="explore-listings-feed">
          {/* Mobile header — safe-area aware, single scroll region below */}
          <header className="explore-mobile-header mobile-only">
            <div className="row gap-8 center-v" style={{ marginBottom: 10 }}>
              <button className="icon-btn" onClick={goBack} aria-label="Go back">
                <ArrowLeft size={20} />
              </button>
              <div className="grow col" style={{ gap: 2, minWidth: 0 }}>
                <span className="bold" style={{ fontSize: 20, lineHeight: 1.15 }}>{t("explore")}</span>
                <button type="button" className="explore-area-btn" onClick={() => setEditArea((v) => !v)} aria-expanded={editArea}>
                  <span className="ellipsis">{tf("explore_near", { area })}</span>
                  <ChevronDown size={14} style={{ transform: editArea ? "rotate(180deg)" : undefined, transition: "transform .15s ease" }} />
                </button>
              </div>
              <div className="row gap-6" style={{ flexShrink: 0 }}>
                <button className="icon-btn" onClick={() => nav("/search")} aria-label={t("search_input_placeholder")}><Search size={20} /></button>
                <button className="icon-btn" onClick={() => nav("/map")} aria-label={t("map")}><Map size={20} /></button>
                <button className="icon-btn" style={{ position: "relative" }} onClick={() => nav("/chats?scope=CUSTOMER")} aria-label={t("explore_chats_aria")}>
                  <MessageSquare size={20} />
                  {chatUnread > 0 && (
                    <span style={{
                      position: "absolute", top: 6, right: 6,
                      width: 8, height: 8, background: "var(--red-500)",
                      borderRadius: "50%", border: "2px solid var(--surface)",
                    }} />
                  )}
                </button>
              </div>
            </div>

            {(editArea || locQuery) && (
              <div style={{ marginBottom: 10 }}>
                <LocationSearchBox
                  value={locQuery}
                  onChange={searchPlaces}
                  onClear={() => { setLocQuery(""); setLocResults([]); }}
                  results={locResults}
                  onPick={(place) => { pickPlace(place); setEditArea(false); }}
                  searching={searching}
                  placeholder={t("explore_search_address_area")}
                />
              </div>
            )}

            {/* Primary filter strip: Radius + quick filters + categories */}
            <div className="explore-chip-row" style={{ margin: "0 -16px 4px", padding: "0 16px" }}>
              <div className="hscroll" style={{ padding: "2px 28px 4px 0", margin: 0, scrollPaddingInline: 0 }}>
                <div style={{ flexShrink: 0 }}>
                  <RadiusDropdown
                    value={effectiveRadius}
                    onChange={setRadius}
                    accentColor="var(--brand-600)"
                    label={t("explore_radius_label")}
                    align="left"
                    maxKm={EXPLORE_MAX_RADIUS_KM}
                    isGuest={isGuest}
                    onSignIn={() => nav("/auth/phone")}
                  />
                </div>
                {tab !== "requests" && (
                  <>
                    <button type="button" className={`chip ${openNow ? "active" : ""}`} onClick={() => { haptics.selection(); setOpenNow((v) => !v); }}>
                      {t("open_now")}
                    </button>
                    {DELIVERY_AGENT_ENABLED && tab !== "provider" && (
                      <button type="button" className={`chip ${deliveryOnly ? "active" : ""}`} onClick={() => { haptics.selection(); setDeliveryOnly((v) => !v); }}>
                        {t("explore_filter_delivery")}
                      </button>
                    )}
                    <button type="button" className={`chip ${verifiedOnly ? "active" : ""}`} onClick={() => { haptics.selection(); setVerifiedOnly((v) => !v); }}>
                      {t("explore_filter_verified")}
                    </button>
                  </>
                )}
                <button type="button" className={`chip ${!cat ? "active" : ""}`} onClick={() => selectCategory(null)}>
                  {t("all_categories")}
                </button>
                {catTree.map((c) => (
                  <button key={c.id} type="button" className={`chip ${cat === c.id ? "active" : ""}`} onClick={() => selectCategory(c.id)}>
                    {c.icon} {c.name.split(" ")[0]}
                  </button>
                ))}
              </div>
            </div>

            {selectedParentNode && (selectedParentNode.children?.length ?? 0) > 0 && tab !== "requests" && (
              <div className="explore-chip-row" style={{ margin: "0 -16px 4px", padding: "0 16px" }}>
                <div className="hscroll" style={{ padding: "2px 28px 4px 0", margin: 0, scrollPaddingInline: 0 }}>
                  <button
                    type="button"
                    className={`chip ${!sub ? "active" : ""}`}
                    style={{ fontSize: 12, padding: "5px 11px", minHeight: 30 }}
                    onClick={() => { haptics.selection(); setSub(null); }}
                  >
                    {tf("explore_subcat_all", { name: selectedParentNode.name.split(" ")[0] })}
                  </button>
                  {selectedParentNode.children!.map((child) => (
                    <button
                      key={child.id}
                      type="button"
                      className={`chip ${sub === child.id ? "active" : ""}`}
                      style={{ fontSize: 12, padding: "5px 11px", minHeight: 30 }}
                      onClick={() => { haptics.selection(); setSub(sub === child.id ? null : child.id); }}
                    >
                      {child.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="row" style={{ borderBottom: "1px solid var(--line)", margin: "0 -16px", padding: "0 16px" }}>
              {([["all", t("explore_tab_all")], ["business", t("explore_tab_businesses")], ["provider", t("explore_tab_providers")], ["requests", t("explore_tab_requests")]] as [Tab, string][]).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  onClick={() => { haptics.selection(); setTab(tabKey); }}
                  className="semi"
                  style={{
                    flex: 1,
                    padding: "12px 0",
                    fontSize: 14,
                    color: tab === tabKey ? "var(--brand-700)" : "var(--ink-600)",
                    borderBottom: tab === tabKey ? "2.5px solid var(--brand-700)" : "2.5px solid transparent",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </header>

          <div ref={containerRef} className="explore-listings-scroll">
            <PullToRefreshIndicator pullDistance={pullDistance} refreshing={refreshing} threshold={threshold} />
            {tab !== "requests" && (
              <div className="mobile-only page-pad" style={{ paddingTop: 2, paddingBottom: 2 }}>
                <div className="explore-sort-row">
                  <span className="explore-sort-label">{t("sort_label")}</span>
                  <SortMenu value={sort} onChange={setSort} />
                </div>
                <div className="row between center-v" style={{ paddingBottom: 8 }}>
                  <span className="tiny muted">
                    {loading ? t("explore_searching") : tf("explore_results_within", { count: totalVisibleCount, radius: radiusLabel })}
                  </span>
                  {activeFiltersCount > 0 && (
                    <button
                      type="button"
                      className="row gap-4 center-v tiny semi"
                      style={{ border: "none", background: "none", color: "var(--brand-700)", cursor: "pointer", padding: 0 }}
                      onClick={resetAllFilters}
                    >
                      <X size={12} />
                      <span>{t("explore_clear_filters")}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {tab === "requests" ? (
              <RequestsFeedPanel categoryName={selectedCategoryName} radius={effectiveRadius} />
            ) : (
              <>
                {/* Results Grid Title & Count */}
                <div className="listings-grid-header desktop-only">
                  <h2>{tab === "all" ? t("explore_title_all") : tab === "business" ? t("explore_title_business") : t("explore_title_provider")}</h2>
                  <span className="results-count muted small">
                    {loading ? t("explore_searching") : tf("explore_matches_found", { count: totalVisibleCount })}
                  </span>
                </div>

                {loading && !initialLoading && (
                  <div className="explore-refresh-bar" aria-hidden="true" />
                )}

                {/* Results */}
                {initialLoading ? (
                  <ExploreSkeleton tab={tab} />
                ) : (bizError || provError) ? (
                  <ErrorView error={(bizError || provError)!} onRetry={() => { refetchBiz(); refetchProv(); }} />
                ) : (
                  <div
                    className="col gap-14 listings-cards-grid"
                    style={loading ? { opacity: 0.62, transition: "opacity 0.15s ease" } : undefined}
                  >
                    {empty && (
                      <EmptyState
                        illustration={<NoResultsIllustration />}
                        emoji="🔍"
                        title={t("explore_empty_title")}
                        text={t("explore_empty_text")}
                        action={
                          <div className="row wrap gap-8" style={{ justifyContent: "center" }}>
                            {widenKm && (
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={() => { haptics.selection(); setRadius(widenKm); }}
                              >
                                {tf("widen_to_n_km", { n: widenKm })}
                              </button>
                            )}
                            {activeFiltersCount > 0 && (
                              <button className="btn btn-ghost btn-sm" onClick={resetAllFilters}>
                                {t("explore_reset_filters")}
                              </button>
                            )}
                          </div>
                        }
                      />
                    )}
                    {showBiz && showProv ? (
                      mergeExploreItems(biz, prov, sort).map((item, idx) =>
                        item.kind === "business" ? (
                          <BusinessCardWide key={`b:${item.data.id}`} b={item.data} style={{ animationDelay: `${idx * 35}ms` }} entranceClass={extraBizIds.has(item.data.id) ? "queue-row-enter" : "fade-up"} />
                        ) : (
                          <ProviderCard key={`p:${item.data.id}`} p={item.data} style={{ animationDelay: `${idx * 35}ms` }} entranceClass={extraProvIds.has(item.data.id) ? "queue-row-enter" : "fade-up"} />
                        )
                      )
                    ) : (
                      <>
                        {showProv && prov.map((p, idx) => <ProviderCard key={p.id} p={p} style={{ animationDelay: `${idx * 35}ms` }} entranceClass={extraProvIds.has(p.id) ? "queue-row-enter" : "fade-up"} />)}
                        {showBiz && biz.map((b, idx) => <BusinessCardWide key={b.id} b={b} style={{ animationDelay: `${idx * 35}ms` }} entranceClass={extraBizIds.has(b.id) ? "queue-row-enter" : "fade-up"} />)}
                      </>
                    )}
                    {(canLoadMoreBiz || canLoadMoreProv) && (
                      <button
                        className="btn btn-outline btn-block"
                        disabled={loadingMore}
                        onClick={() => { if (canLoadMoreBiz) loadMoreBiz(); if (canLoadMoreProv) loadMoreProv(); }}
                      >
                        {loadingMore ? t("explore_loading_more") : t("explore_load_more")}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
            <div style={{ height: 24 }} />
          </div>
        </div>
      </div>
    </div>
  );
}
