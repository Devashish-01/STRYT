import { useEffect, useRef, useState } from "react";
import { MapPin, Navigation, Loader, Check } from "@/components/Icons";
import { useI18n } from "@/lib/i18n";
import PreciseLocationSheet, { type PreciseIssueMode } from "@/components/PreciseLocationSheet";
import { locateWithCalibration } from "@/lib/mapLocate";
import { claimStartupLocation } from "@/lib/startupLocation";
import { reverseGeocode, forwardGeocode, type GeoPlace } from "@/lib/geocode";
import { discoveryService } from "@/services";
import { BeatFrame } from "./BeatFrame";

export interface PickedPlace {
  lat: number;
  lng: number;
  area: string;
}

/**
 * Beat 3 — "Where's your street?"
 *
 * This absorbs the old standalone LocationPermission screen. Before, location
 * was an optional field here AND a whole screen immediately afterwards, so a
 * user who filled it in was asked again and one who skipped was nagged.
 *
 * The permission ask is also where the flow has to earn the rest of itself, so
 * a granted fix does not just tick a box: it reverse-geocodes to a real area
 * name and counts what's actually nearby ("37 places near Marathahalli"). That
 * number is the whole argument for finishing — and unlike a marketing claim,
 * it's read from the same discovery query Home will run a moment later.
 */
export function BeatLocation({
  initial,
  busy,
  onDone,
  onSkip,
}: {
  initial?: PickedPlace | null;
  busy?: boolean;
  onDone: (place: PickedPlace) => void;
  onSkip: () => void;
}) {
  const { t, tf } = useI18n();
  const [locating, setLocating] = useState(false);
  const [denied, setDenied] = useState(false);
  const [precisionIssue, setPrecisionIssue] = useState<PreciseIssueMode | null>(null);
  const [place, setPlace] = useState<PickedPlace | null>(initial ?? null);
  const [nearby, setNearby] = useState<{ count: number; more: boolean } | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  // Bumped by whichever of GPS or search-select the user acts on most
  // recently, so a slow GPS fix can't land after a manual pick and silently
  // overwrite it — settle() only applies if its token is still current when
  // the async work finishes.
  const settleToken = useRef(0);

  /** The payoff line. Best-effort: a failed count still lets them continue.
   *  The feed is paginated, so a full first page means "at least this many" —
   *  shown as "20+" rather than a flat 20, which would undersell a busy area.
   *  Guarded by `token`: if a newer settle() has started since this count was
   *  kicked off, its result is stale and must not land on top of the newer one. */
  async function countNearby(lat: number, lng: number, token: number) {
    try {
      const page = await discoveryService.businesses({ lat, lng, sort: "nearby" });
      if (token !== settleToken.current) return;
      setNearby({ count: page.data.length, more: page.page.has_more });
    } catch {
      if (token !== settleToken.current) return;
      setNearby(null);
    }
  }

  /** Commits a resolved place — but only if `token` is still the most recent
   *  request. GPS and a manual search pick both resolve asynchronously and
   *  either can be slower than the other; without this a leisurely GPS fix
   *  could land after the user had already picked a place from search and
   *  silently overwrite their deliberate choice. Whichever the user acts on
   *  LAST wins, regardless of which one RESOLVES last. */
  async function settle(lat: number, lng: number, area: string, token: number) {
    if (token !== settleToken.current) return;
    setPlace({ lat, lng, area });
    await countNearby(lat, lng, token);
  }

  // Not `useGps` — the `use` prefix makes eslint's rules-of-hooks treat a
  // plain function as a hook, and it is called from an onClick.
  async function requestGps() {
    claimStartupLocation();
    setLocating(true);
    setDenied(false);
    const token = ++settleToken.current;
    try {
      const result = await locateWithCalibration();
      if (token !== settleToken.current) return;
      if (result.fix) {
        const { lat, lng } = result.fix;
        const area = await reverseGeocode(lat, lng).catch(() => null);
        await settle(lat, lng, area ?? "", token);
      } else {
        setDenied(true);
        if (result.status === "approximate_locked" || result.status === "denied" || result.status === "gps_off") {
          setPrecisionIssue(result.status);
        }
      }
    } finally {
      setLocating(false);
    }
  }

  // #2 — every keystroke used to fire its own forwardGeocode. Nominatim's
  // published policy is one request per second and it answers a burst with
  // HTTP 429, so typing a neighbourhood name at any normal speed got the whole
  // search rate-limited and the results list simply went blank — the failure
  // mode looked exactly like "no such place". Debounced, and the in-flight
  // request is token-guarded so a slow early response can't overwrite a later
  // one's results.
  const searchToken = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  function search(q: string) {
    setQuery(q);
    const token = ++searchToken.current;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const found = await forwardGeocode(trimmed);
        if (token !== searchToken.current) return;
        setResults(found);
      } catch {
        if (token !== searchToken.current) return;
        setResults([]);
      } finally {
        if (token === searchToken.current) setSearching(false);
      }
    }, 400);
  }

  const found = place !== null;

  return (
    <BeatFrame
      title={t("ob_beat3_title")}
      sub={t("ob_beat3_sub")}
      // #4 — once permission is denied, "Allow location" is a button that
      // cannot work: the browser/OS will not re-prompt, so tapping it just
      // replayed the same error. After a denial the primary action becomes
      // "search instead", which focuses the field that DOES still work.
      ctaLabel={found
        ? t("ob_continue")
        : locating
          ? t("ob_beat3_locating")
          : denied
            ? t("ob_beat3_search_instead")
            : t("ob_beat3_allow")}
      ctaDisabled={locating}
      ctaBusy={busy}
      onCta={() => {
        if (found) { onDone(place); return; }
        if (denied) { searchRef.current?.focus(); return; }
        void requestGps();
      }}
      // Hidden once a place is found — skipping a question you've already
      // answered doesn't mean anything, and sits right under Continue where
      // it could be tapped by habit instead.
      onSkip={found ? undefined : () => { claimStartupLocation(); onSkip(); }}
    >
      {found ? (
        <div className="onb-found">
          <span className="onb-found-tick"><Check size={18} /></span>
          <div>
            <div className="onb-found-area">{place.area || t("ob_beat3_title")}</div>
            <div className="onb-found-count">
              {nearby === null
                ? ""
                : nearby.count > 0
                ? tf("ob_beat3_nearby", {
                    count: nearby.more ? `${nearby.count}+` : nearby.count,
                    area: place.area || "you",
                  })
                : t("ob_beat3_nearby_none")}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="onb-orb" aria-hidden="true">
            {locating ? <Loader className="spin" size={34} /> : <Navigation size={34} />}
          </div>
          {denied && <div className="onb-hint bad">{t("ob_beat3_denied")}</div>}

          <div className="onb-field">
            <label className="onb-label" htmlFor="onboard-place">{t("ob_beat3_search")}</label>
            <div className="onb-search">
              <MapPin size={17} className="onb-search-icon" />
              <input
                id="onboard-place"
                ref={searchRef}
                className="onb-input"
                value={query}
                onChange={(e) => search(e.target.value)}
                placeholder={t("neighborhood_placeholder")}
              />
              {searching && <Loader className="spin onb-search-busy" size={15} />}
            </div>
            {results.length === 0 && query.trim().length >= 2 && !searching && (
              <div className="onb-hint">{t("ob_beat3_no_results")}</div>
            )}
            {results.length > 0 && (
              <div className="onb-results">
                {results.map((p, i) => (
                  <button
                    key={`${p.lat},${p.lng},${i}`}
                    type="button"
                    className="onb-result"
                    onClick={() => { claimStartupLocation(); setResults([]); setQuery(""); void settle(p.lat, p.lng, p.area, ++settleToken.current); }}
                  >
                    <MapPin size={15} /> <span>{p.area}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
      {precisionIssue && (
        <PreciseLocationSheet
          mode={precisionIssue}
          onRetry={() => void requestGps()}
          onClose={() => { setPrecisionIssue(null); searchRef.current?.focus(); }}
        />
      )}
    </BeatFrame>
  );
}
