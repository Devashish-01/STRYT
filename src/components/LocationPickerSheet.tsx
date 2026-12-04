import { useEffect, useId, useRef, useState } from "react";
import { X, MapPin, Navigation, Loader } from "@/components/Icons";
import { useApp } from "@/store";
import { userService } from "@/services";
import { reverseGeocode, nearbyAreas, forwardGeocode, type GeoPlace } from "@/lib/geocode";
import { locateWithCalibration } from "@/lib/mapLocate";
import { noteManualLocationChoice } from "@/lib/startupLocation";
import { useI18n } from "@/lib/i18n";
import PreciseLocationSheet, { type PreciseIssueMode } from "@/components/PreciseLocationSheet";

interface Props {
  onClose: () => void;
  /** Fired right before onClose with the picked coordinates — lets a caller
   *  that has its own live query (the map) re-run it in the same action,
   *  instead of relying on the profile write above alone. Optional so
   *  existing callers (Home.tsx) are unaffected. */
  onLocationChanged?: (lat: number, lng: number) => void;
  /** Opens manual pin-drop mode on the map so the user can adjust the pin visually. */
  onPickOnMap?: () => void;
  /**
   * One-off pick: hand the place back and write NOTHING to the profile.
   *
   * The composer needs "where this post is about", which is not the same
   * question as "where do you live" — an alert about a burst main two streets
   * over must not move your home location. Without this the sheet always calls
   * userService.setLocation, so reusing it for a post would have quietly
   * relocated the author.
   */
  onPick?: (place: { lat: number; lng: number; area: string }) => void;
  /** Overrides the sheet's heading and its "current selection" line, so a
   *  one-off pick can say what it's actually choosing. */
  title?: string;
  currentLabel?: string;
}

export default function LocationPickerSheet({ onClose, onLocationChanged, onPickOnMap, onPick, title, currentLabel }: Props) {
  const { user, area, refreshUser, showToast, setArea, isGuest, setGuestLocation } = useApp();
  const { t } = useI18n();
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const mounted = useRef(false);
  const [preciseIssue, setPreciseIssue] = useState<PreciseIssueMode | null>(null);
  const [nearby, setNearby] = useState<GeoPlace[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GeoPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const searchId = useId();
  const titleId = useId();
  const term = query.trim();
  const hasSearch = term.length >= 2;
  const { lat, lng } = user;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Real nearby neighbourhoods around wherever the user already is — not a
  // fixed list, so this is useful (and correct) no matter which city someone's
  // actually in.
  useEffect(() => {
    if (lat == null || lng == null || (lat === 0 && lng === 0)) return;
    let active = true;
    setNearbyLoading(true);
    void nearbyAreas(lat, lng)
      .then((places) => { if (active) setNearby(places); })
      .catch(() => { if (active) setNearby([]); })
      .finally(() => { if (active) setNearbyLoading(false); });
    return () => { active = false; };
  }, [lat, lng]);

  useEffect(() => {
    if (!hasSearch) return;
    let active = true;
    const timer = setTimeout(() => {
      void forwardGeocode(term)
        .then((places) => { if (active) setSearchResults(places); })
        .catch(() => { if (active) setSearchResults([]); })
        .finally(() => { if (active) setSearching(false); });
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [hasSearch, term]);

  async function handleSelect(p: GeoPlace) {
    if (locating || saving) return;
    if (!onPick) noteManualLocationChoice();
    if (onPick) {
      onPick({ lat: p.lat, lng: p.lng, area: p.area });
      onClose();
      return;
    }
    // G3 — a guest has no account, so userService.setLocation() throws 401 and
    // the sheet showed "Couldn't set location". That left a visitor whose GPS
    // was denied permanently pinned to the discoveryService default (Pune) with
    // no control anywhere that could move them (G2). Guest locations live in
    // sessionStorage for the tab, exactly like the GPS fix does.
    if (isGuest) {
      setGuestLocation({ lat: p.lat, lng: p.lng });
      setArea(p.area);
      showToast(`Showing places near ${p.area}`);
      onLocationChanged?.(p.lat, p.lng);
      onClose();
      return;
    }
    setSaving(true);
    try {
      await userService.setLocation(p.lat, p.lng, p.area, user.id);
      await refreshUser();
      setArea(p.area);
      showToast(`Location set — ${p.area} ✓`);
      onLocationChanged?.(p.lat, p.lng);
      onClose();
    } catch {
      showToast("Couldn't set location");
    } finally {
      setSaving(false);
    }
  }

  async function handleGPS() {
    if (locating || saving) return;
    if (!onPick) noteManualLocationChoice();
    setLocating(true);
    try {
      const res = await locateWithCalibration();
      if (!mounted.current) return;
      if (res.status === "calibrated" && res.fix) {
        const { lat, lng, accuracy } = res.fix;
        const areaName = await reverseGeocode(lat, lng);
        if (!mounted.current) return;
        const accSuffix = typeof accuracy === "number" ? ` (±${Math.max(1, Math.round(accuracy))}m)` : "";
        if (onPick) {
          onPick({ lat, lng, area: areaName ?? "" });
          onClose();
          return;
        }
        if (isGuest) {
          setGuestLocation({ lat, lng });
          if (areaName) setArea(areaName);
          showToast(`Showing places near ${areaName || "you"}${accSuffix}`);
          onLocationChanged?.(lat, lng);
          onClose();
          return;
        }
        try {
          await userService.setLocation(lat, lng, areaName ?? undefined, user.id);
          await refreshUser();
          if (areaName) setArea(areaName);
          showToast(`Location set — ${areaName || "current position"}${accSuffix} ✓`);
          onLocationChanged?.(lat, lng);
          onClose();
        } catch {
          showToast("Got GPS fix, but couldn't save it — check connection & retry");
        }
        return;
      }

      if (res.status === "approximate_locked" || res.status === "denied" || res.status === "gps_off") {
        setPreciseIssue(res.status);
        return;
      }
      showToast("Couldn't get a GPS fix — try near a window or outdoors");
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="overlay" style={{ zIndex: 1100 }} onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--surface)",
          maxHeight: "95vh",
          display: "flex",
          flexDirection: "column",
          borderRadius: "24px 24px 0 0",
          padding: "20px 16px calc(32px + var(--safe-area-bottom))",
        }}
      >
        <div className="sheet-grab" style={{ background: "var(--ink-200)" }} />

        {/* Header */}
        <div className="row between" style={{ marginBottom: 18 }}>
          <div className="row gap-8">
            <MapPin size={20} color="var(--brand-700)" />
            <h3 id={titleId} className="bold h2" style={{ color: "var(--ink-900)" }}>{title ?? "Select Area"}</h3>
          </div>
          <button
            type="button"
            aria-label={t("search_cancel")}
            onClick={onClose}
            style={{
              background: "var(--ink-100)",
              border: "none",
              borderRadius: "50%",
              width: 32,
              height: 32,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "var(--ink-700)",
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Current Location Info */}
        <div style={{ background: "var(--brand-50)", borderRadius: 14, padding: "12px 14px", marginBottom: 16 }}>
          <span className="tiny semi muted" style={{ display: "block" }}>CURRENT SELECTION</span>
          <span className="semi" style={{ fontSize: 15, color: "var(--brand-800)", marginTop: 2, display: "block" }}>
            📍 {currentLabel ?? area ?? "Not set"}
          </span>
        </div>

        {/* Exact Calibrated GPS Button */}
        <button
          type="button"
          onClick={handleGPS}
          disabled={locating || saving}
          className="btn btn-primary btn-block row center gap-8"
          style={{ padding: "12px", borderRadius: 14, marginBottom: onPickOnMap ? 8 : 16 }}
        >
          {locating ? <Loader size={16} className="spin" /> : <Navigation size={16} />}
          <span className="semi" style={{ fontSize: 14 }}>
            {locating ? t("map_calibrating_short") : t("map_use_current_gps")}
          </span>
        </button>

        {onPickOnMap && (
          <button
            type="button"
            onClick={() => {
              noteManualLocationChoice();
              onClose();
              onPickOnMap();
            }}
            className="btn btn-outline btn-block row center gap-8"
            style={{ padding: "11px 12px", borderRadius: 14, marginBottom: 16 }}
          >
            <MapPin size={16} color="var(--brand-700)" />
            <span className="semi" style={{ fontSize: 14 }}>{t("map_pick_on_map_cta")}</span>
          </button>
        )}

        <label className="tiny semi muted" htmlFor={searchId}>{t("ob_beat3_search")}</label>
        <input
          id={searchId}
          className="input"
          type="search"
          value={query}
          placeholder={t("neighborhood_placeholder")}
          onChange={(event) => {
            const next = event.target.value;
            if (next.trim() !== term) {
              setSearchResults([]);
              setSearching(next.trim().length >= 2);
            }
            setQuery(next);
          }}
          style={{ margin: "6px 0 12px" }}
        />
        {/* Nearby areas — real neighbourhoods around wherever the user already
            is, not a fixed list. GPS is still the primary path; this is a
            faster tap for "somewhere close by, not exactly here." */}
        <div className="col gap-10" style={{ overflowY: "auto", flexGrow: 1, maxHeight: 280 }}>
          {!hasSearch && <div className="tiny semi muted" style={{ letterSpacing: 0.5 }}>NEARBY AREAS</div>}
          {(hasSearch ? searching : nearbyLoading) ? (
            <div className="tiny muted" style={{ padding: "12px 14px" }}>Finding nearby areas…</div>
          ) : (hasSearch ? searchResults : nearby).length === 0 ? (
            <div className="tiny muted" style={{ padding: "12px 14px" }}>
              {hasSearch ? t("ob_beat3_no_results") : "Try GPS or search above to find an area."}
            </div>
          ) : (
            (hasSearch ? searchResults : nearby).map((p) => (
              <button
                key={`${p.area}:${p.lat}:${p.lng}`}
                type="button"
                disabled={locating || saving}
                onClick={() => handleSelect(p)}
                className="row gap-10"
                style={{
                  width: "100%", padding: "12px 14px", border: "none", background: "var(--ink-50)",
                  borderRadius: 14, textAlign: "left", cursor: "pointer"
                }}
              >
                <MapPin size={18} color="var(--ink-500)" />
                <div className="grow">
                  <div className="semi small" style={{ color: "var(--ink-900)" }}>{p.area}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
      {preciseIssue && (
        <PreciseLocationSheet
          mode={preciseIssue}
          onRetry={() => void handleGPS()}
          onPickOnMap={onPickOnMap ? () => { onClose(); onPickOnMap(); } : undefined}
          onClose={() => setPreciseIssue(null)}
        />
      )}
    </div>
  );
}
