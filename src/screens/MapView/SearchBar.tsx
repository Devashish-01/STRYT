import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronDown, MapPin, Search, X } from "@/components/Icons";
import { forwardGeocode, type GeoPlace } from "@/lib/geocode";
import { discoveryService } from "@/services";
import type { UnifiedSearchPage } from "@/services/marketplace/discoveryService";
import { distanceLabel } from "@/lib/format";
import { errorMessage } from "@/lib/errorMessage";
import { normalizeSearchText } from "@/lib/searchText";
import { hasValidCoordinates, partitionSearchListings } from "@/lib/searchResults";
import { useI18n } from "@/lib/i18n";

/** A shop or provider search hit, trimmed to what the dropdown and the map need. */
export interface ShopResult {
  kind: "business" | "provider";
  id: string;
  name: string;
  sub: string;
  lat: number;
  lng: number;
  distanceKm?: number;
}

export interface MapSearchState {
  query: string;
  submitted: boolean;
  loading: boolean;
  error: string | null;
  result: UnifiedSearchPage | null;
  fitSeq: number;
}

const DEBOUNCE_MS = 300;
const MIN_SUGGESTION_LEN = 2;

export function SearchBar({
  centerLat,
  centerLng,
  radiusKm,
  onPickArea,
  onPickShop,
  onSearchStateChange,
  onResultsVisibleChange,
  retrySeq = 0,
  areaLabel,
  onOpenAreaPicker,
}: {
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  onPickArea: (area: GeoPlace) => void;
  onPickShop: (item: ShopResult, activeResult: UnifiedSearchPage | null, activeQuery: string) => void;
  onSearchStateChange?: (state: MapSearchState) => void;
  onResultsVisibleChange?: (visible: boolean) => void;
  retrySeq?: number;
  areaLabel?: string;
  onOpenAreaPicker?: () => void;
}) {
  const nav = useNavigate();
  const { t, tf } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [areaResults, setAreaResults] = useState<GeoPlace[]>([]);
  const [shopResults, setShopResults] = useState<ShopResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [panelDismissed, setPanelDismissed] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<UnifiedSearchPage | null>(null);
  const [searchAttempt, setSearchAttempt] = useState(0);

  const debounceTimerRef = useRef<number | null>(null);
  const reqSeqRef = useRef(0);
  const fitSeqRef = useRef(0);
  const submittedRef = useRef(false);
  submittedRef.current = submitted;
  const onSearchStateChangeRef = useRef(onSearchStateChange);
  onSearchStateChangeRef.current = onSearchStateChange;
  const lastResultRef = useRef(lastResult);
  lastResultRef.current = lastResult;

  const cancelDebounce = useCallback(() => {
    if (debounceTimerRef.current != null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const runSearch = useCallback(
    async (rawTerm: string, opts: { isSubmit: boolean; keepSuggestionsOpen: boolean }) => {
      const normalized = normalizeSearchText(rawTerm);
      if (!normalized || (!opts.isSubmit && normalized.length < MIN_SUGGESTION_LEN)) {
        reqSeqRef.current += 1;
        setAreaResults([]);
        setShopResults([]);
        setSearching(false);
        setSearchError(null);
        setLastResult(null);
        onSearchStateChangeRef.current?.({
          query: "",
          submitted: false,
          loading: false,
          error: null,
          result: null,
          fitSeq: fitSeqRef.current,
        });
        return;
      }

      const seq = ++reqSeqRef.current;
      const nextFitSeq = opts.isSubmit ? ++fitSeqRef.current : fitSeqRef.current;
      setSearching(true);
      setSearchError(null);
      if (!opts.keepSuggestionsOpen) setPanelDismissed(true);

      onSearchStateChangeRef.current?.({
        query: normalized,
        submitted: submittedRef.current || opts.isSubmit,
        loading: true,
        error: null,
        result: lastResultRef.current?.hasOrigin != null ? lastResultRef.current : null,
        fitSeq: nextFitSeq,
      });

      const hasOrigin = hasValidCoordinates(centerLat, centerLng);
      const [geoSettled, discSettled] = await Promise.allSettled([
        opts.keepSuggestionsOpen && normalized.length >= MIN_SUGGESTION_LEN
          ? forwardGeocode(normalized)
          : Promise.resolve([] as GeoPlace[]),
        discoveryService.searchUnified(normalized, {
          lat: hasOrigin ? centerLat : undefined,
          lng: hasOrigin ? centerLng : undefined,
          radius: radiusKm,
        }),
      ]);

      // Drop stale response if user typed more, resubmitted, or cleared meanwhile
      if (seq !== reqSeqRef.current) return;

      if (geoSettled.status === "fulfilled") {
        setAreaResults(geoSettled.value.slice(0, 4));
      } else {
        setAreaResults([]);
      }

      if (discSettled.status === "fulfilled") {
        const page = discSettled.value;
        const partitioned = partitionSearchListings({
          businesses: page.businesses.data,
          providers: page.providers.data,
          query: normalized,
          radiusKm: page.radiusKm,
          origin: hasOrigin ? { lat: centerLat, lng: centerLng } : undefined,
          frontier: {
            bizHasMore: page.businesses.page?.has_more ?? false,
            provHasMore: page.providers.page?.has_more ?? false,
            lastRawBiz: page.lastRawBiz,
            lastRawProv: page.lastRawProv,
          },
        });

        const combined: ShopResult[] = [...partitioned.local, ...partitioned.farther]
          .filter((item) =>
            item.kind === "business"
              ? hasValidCoordinates(item.business.lat, item.business.lng)
              : hasValidCoordinates(item.provider.lat, item.provider.lng),
          )
          .slice(0, 6)
          .map((item): ShopResult =>
            item.kind === "business"
              ? {
                  kind: "business",
                  id: item.id,
                  name: item.name,
                  sub: item.business.subCategory || item.business.categoryName || t("nav_business"),
                  lat: item.business.lat,
                  lng: item.business.lng,
                  distanceKm: item.distanceKm,
                }
              : {
                  kind: "provider",
                  id: item.id,
                  name: item.name,
                  sub: item.provider.subCategory || item.provider.categoryName || "Provider",
                  lat: item.provider.lat,
                  lng: item.provider.lng,
                  distanceKm: item.distanceKm,
                },
          );

        setShopResults(combined);
        setLastResult(page);
        setSearching(false);
        setSearchError(null);
        onSearchStateChangeRef.current?.({
          query: normalized,
          submitted: submittedRef.current || opts.isSubmit,
          loading: false,
          error: null,
          result: page,
          fitSeq: nextFitSeq,
        });
        return;
      }

      const msg = errorMessage(discSettled.reason, "Could not load search results");
      setShopResults([]);
      setSearching(false);
      if (geoSettled.status !== "fulfilled" || geoSettled.value.length === 0) {
        setSearchError(msg);
      }
      onSearchStateChangeRef.current?.({
        query: normalized,
        submitted: submittedRef.current || opts.isSubmit,
        loading: false,
        error: msg,
        result: null,
        fitSeq: nextFitSeq,
      });
    },
    [centerLat, centerLng, radiusKm, t],
  );

  // Keep latest runSearch accessible to effect dependencies without triggering unwanted loops
  const runSearchRef = useRef(runSearch);
  runSearchRef.current = runSearch;

  function handleQueryInput(nextVal: string) {
    setQuery(nextVal);
    cancelDebounce();
    const normalized = normalizeSearchText(nextVal);
    if (!normalized) {
      clear();
      return;
    }
    setPanelDismissed(false);
    setSubmitted(false);
    debounceTimerRef.current = window.setTimeout(() => {
      setActiveQuery(normalized);
      void runSearchRef.current(normalized, { isSubmit: false, keepSuggestionsOpen: true });
    }, DEBOUNCE_MS);
  }

  // Re-run active query cleanly if search origin, radius, or external retry changes
  useEffect(() => {
    if (!activeQuery) return;
    if (!submitted && activeQuery.length < MIN_SUGGESTION_LEN) return;
    void runSearchRef.current(activeQuery, { isSubmit: false, keepSuggestionsOpen: !panelDismissed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerLat, centerLng, radiusKm, searchAttempt, retrySeq]);

  useEffect(() => () => cancelDebounce(), [cancelDebounce]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    cancelDebounce();
    inputRef.current?.blur();
    const normalized = normalizeSearchText(query);
    if (!normalized) {
      clear();
      return;
    }
    setPanelDismissed(true);
    setSubmitted(true);
    setActiveQuery(normalized);
    void runSearchRef.current(normalized, { isSubmit: true, keepSuggestionsOpen: false });
  }

  function clear() {
    cancelDebounce();
    reqSeqRef.current += 1;
    setQuery("");
    setActiveQuery("");
    setSubmitted(false);
    setAreaResults([]);
    setShopResults([]);
    setSearching(false);
    setPanelDismissed(false);
    setSearchError(null);
    setLastResult(null);
    onSearchStateChangeRef.current?.({
      query: "",
      submitted: false,
      loading: false,
      error: null,
      result: null,
      fitSeq: fitSeqRef.current,
    });
  }

  function dismissPanel() {
    setPanelDismissed(true);
    inputRef.current?.blur();
  }

  function pickArea(a: GeoPlace) {
    clear();
    inputRef.current?.blur();
    onPickArea(a);
  }

  function pickShop(s: ShopResult) {
    cancelDebounce();
    inputRef.current?.blur();
    setPanelDismissed(true);
    setSubmitted(true);
    const keepText = normalizeSearchText(query) || s.name;
    if (!query.trim()) setQuery(s.name);
    setActiveQuery(keepText);
    onPickShop(s, lastResult, keepText);
  }

  const trimmedQuery = normalizeSearchText(query);
  const hasResults = areaResults.length > 0 || shopResults.length > 0;
  const isSearchSettled = !searching && activeQuery.length >= MIN_SUGGESTION_LEN && activeQuery === trimmedQuery;
  const showZeroResults = isSearchSettled && !hasResults && !searchError;
  const showError = !searching && activeQuery.length >= 1 && !hasResults && searchError !== null;

  const showPanel =
    !panelDismissed &&
    !submitted &&
    trimmedQuery.length >= MIN_SUGGESTION_LEN &&
    (hasResults || searching || showZeroResults || showError);

  useEffect(() => {
    if (!showPanel) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        dismissPanel();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [showPanel]);

  useEffect(() => {
    onResultsVisibleChange?.(showPanel);
  }, [showPanel, onResultsVisibleChange]);

  return (
    <div className="map-screen__search">
      <button
        type="button"
        className="icon-btn map-glass-panel"
        style={{ flexShrink: 0 }}
        onClick={() => nav(-1)}
        aria-label={t("back_word")}
      >
        <ArrowLeft size={20} />
      </button>

      <div className="map-glass-panel map-search-unified">
        {onOpenAreaPicker && (
          <>
            <button
              type="button"
              className="map-search-unified__area"
              onClick={onOpenAreaPicker}
            >
              <MapPin size={13} />
              <span className="ellipsis">{areaLabel || t("map_set_area")}</span>
              <ChevronDown size={12} style={{ flexShrink: 0, opacity: 0.55 }} />
            </button>
            <span className="map-glass-divider" aria-hidden />
          </>
        )}

        <form role="search" className="map-search-unified__field" onSubmit={handleSubmit}>
          <Search size={16} color="var(--ink-400)" style={{ flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            className="map-search-unified__input"
            value={query}
            aria-label={t("map_search_location_remotely")}
            placeholder={t("map_search_location_remotely")}
            onChange={(e) => handleQueryInput(e.target.value)}
            onFocus={() => {
              if (submitted && trimmedQuery.length >= MIN_SUGGESTION_LEN) {
                setPanelDismissed(false);
              }
            }}
          />
          {trimmedQuery.length > 0 && (
            <button
              type="submit"
              aria-label={t("map_search_submit_aria")}
              className="btn btn-primary btn-xs map-search-submit-btn"
              style={{
                flexShrink: 0,
                minHeight: 34,
                padding: "0 10px",
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              {t("search_word") || "Search"}
            </button>
          )}
          {query && (
            <button
              type="button"
              onClick={clear}
              aria-label={t("search_clear_aria") || "Clear search"}
              className="icon-btn-sm"
              style={{ flexShrink: 0, minWidth: 32, minHeight: 32 }}
            >
              <X size={14} />
            </button>
          )}
        </form>

        {showPanel && (
          <>
            <div
              onClick={dismissPanel}
              data-back-close=""
              role="presentation"
              aria-hidden="true"
              style={{ position: "fixed", inset: 0, zIndex: 1009 }}
            />
            <div
              className="map-glass-panel map-search-suggestions"
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                marginTop: 8,
                borderRadius: 16,
                overflow: "hidden",
                zIndex: 1010,
                maxHeight: "min(48dvh, 340px)",
                overflowY: "auto",
              }}
            >
              {shopResults.length > 0 && (
                <div>
                  <div className="tiny semi muted" style={{ padding: "10px 16px 4px" }}>
                    {t("map_search_shops_people")}
                  </div>
                  {shopResults.map((s, idx) => (
                    <button
                      key={`${s.kind}:${s.id}`}
                      type="button"
                      onClick={() => pickShop(s)}
                      className="map-search-result-row"
                      style={{
                        borderBottom: idx < shopResults.length - 1 ? "1px solid rgba(226, 221, 240, 0.4)" : "none",
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: 13, color: "var(--ink-900)" }}>{s.name}</div>
                      <div style={{ fontSize: 11, color: "var(--ink-500)", marginTop: 2 }}>
                        {s.sub} · {distanceLabel(s.distanceKm, t)}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {areaResults.length > 0 && (
                <div>
                  <div className="tiny semi muted" style={{ padding: "10px 16px 4px" }}>
                    {t("map_search_areas")}
                  </div>
                  {areaResults.map((r, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => pickArea(r)}
                      className="map-search-result-row"
                      style={{
                        fontSize: 13,
                        color: "var(--ink-800)",
                        borderBottom: idx < areaResults.length - 1 ? "1px solid rgba(226, 221, 240, 0.4)" : "none",
                      }}
                    >
                      <div style={{ fontWeight: 600, color: "var(--ink-900)" }}>{r.area}</div>
                      <div style={{ fontSize: 11, color: "var(--ink-500)", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {r.full}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {searching && !hasResults && (
                <div className="tiny muted" style={{ padding: "12px 16px" }}>{t("map_searching")}</div>
              )}

              {showError && (
                <div style={{ padding: "16px", textAlign: "center" }}>
                  <div style={{ fontSize: 13, color: "var(--red-600)", marginBottom: 8 }}>{searchError}</div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setSearchAttempt((c) => c + 1)}
                    style={{ minHeight: 36, padding: "4px 14px" }}
                  >
                    {t("retry") || "Retry"}
                  </button>
                </div>
              )}

              {showZeroResults && (
                <div style={{ padding: "16px", textAlign: "center" }}>
                  <div style={{ fontSize: 13, color: "var(--ink-700)", fontWeight: 500 }}>
                    {tf("search_no_results", { query: activeQuery })}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--ink-500)", marginTop: 4 }}>
                    {t("search_no_results_hint")}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
