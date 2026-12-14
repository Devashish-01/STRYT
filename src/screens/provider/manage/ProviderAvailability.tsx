import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { AppBar } from "@/components/common";
import { Zap, Clock } from "@/components/Icons";
import { providerService, bustProviderGetCache } from "@/services";
import { useApp } from "@/store";
import { useQuery, invalidateQueryCache } from "@/hooks/useApi";
import { ErrorView } from "@/components/states";
import LivePulseDot from "@/components/LivePulseDot";
import ProviderManageNav from "./ProviderManageNav";
import WeeklyHoursEditor from "@/components/WeeklyHoursEditor";
import { evaluateProviderAvailability, calculateNextTurnoffTime, findScheduleProblem } from "@/utils/availability";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/errorMessage";

export default function ProviderAvailability() {
  const { id = "" } = useParams();
  const { showToast } = useApp();
  const { t } = useI18n();
  const { data: provider, loading: providerLoading, refetch: refetchProvider } = useQuery(() => providerService.get(id), [id], `provider:${id}`);

  // Keep all form state as null until real data arrives — prevents default-value flash
  const [now, setNow] = useState<boolean | null>(null);
  const [hours, setHours] = useState(3);
  const [noteRaw, setNoteRaw] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  // Populate state exactly once when provider data arrives
  useEffect(() => {
    if (!provider) return;
    setNow(provider.isAvailableNow ?? false);
    setNoteRaw(provider.availabilityNote ?? "");
  }, [provider]);

  if (!id) {
    return (
      <div className="screen">
        <AppBar title="Availability" />
        <ErrorView error={{ code: "BAD_REQUEST", message: "Missing target ID parameter." } as any} />
      </div>
    );
  }

  // Effective values — fall back to defaults only for computed display (never shown before data loads)
  const effectiveNow = now ?? false;

  // Don't render the form at all until real data is ready — no flash of defaults
  const formReady = !providerLoading && now !== null && noteRaw !== undefined;

  async function toggleNow() {
    const prev = now;
    const next = !effectiveNow;
    setNow(next);
    try {
      const scheduleEval = evaluateProviderAvailability(provider?.availabilityNote, undefined, provider?.availableUntil);
      if (next && !scheduleEval.isOpenNow) {
        // Turning ON during off-hours: set availableUntil to next day's turnoff time.
        // Uses the SAVED schedule (provider.availabilityNote), matching what
        // scheduleEval above just checked — not noteRaw, which is the live
        // WeeklyHoursEditor draft and can differ from what's actually saved
        // if the provider edited hours but hasn't hit Save yet. Using the
        // draft here would compute a turnoff time against a schedule that
        // isn't the one currently in effect.
        const turnoff = calculateNextTurnoffTime(provider?.availabilityNote);
        const diffHrs = Math.max(1, Math.round((turnoff.getTime() - Date.now()) / (3600 * 1000)));
        await providerService.setAvailability(id, true, diffHrs);
        const isTomorrow = turnoff.getDate() !== new Date().getDate();
        showToast(`Available until ${turnoff.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${isTomorrow ? " tomorrow" : ""} ⚡`);
      } else {
        await providerService.setAvailability(id, next, hours);
        showToast(next ? `Available right now ⚡` : "Marked offline");
      }
      invalidateQueryCache(`provider:${id}`, () => bustProviderGetCache(id));
    } catch (e) {
      setNow(prev);
      showToast(errorMessage(e, "Couldn't update availability"));
    }
  }

  async function handleSaveHours() {
    if (noteRaw === undefined) return;
    const problem = findScheduleProblem(noteRaw);
    if (problem) {
      showToast(t("whe_schedule_invalid"));
      return;
    }
    setSaving(true);
    try {
      await providerService.update(id, { availabilityNote: noteRaw });
      bustProviderGetCache(id);
      invalidateQueryCache(`provider:${id}`);
      void refetchProvider();
      showToast("Saved availability");
    } catch {
      showToast("Couldn't update availability note");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="screen with-nav">
      <AppBar title="Hours & Availability" />
      <div className="screen-scroll page-pad col gap-16" style={{ paddingBottom: 90 }}>

        {/* Show skeleton until real data is ready — prevents default-value flash */}
        {!formReady ? (
          <div className="col gap-16">
            {[120, 200, 80].map((h, i) => (
              <div key={i} style={{ height: h, borderRadius: 16, background: "var(--ink-100)", animation: "pulse-bg 1.4s ease-in-out infinite" }} />
            ))}
          </div>
        ) : (
          <>
            {/* Live Availability Switch */}
            <div
              className="card col gap-10"
              style={{
                padding: 16,
                background: effectiveNow ? "var(--green-100)" : "var(--surface)",
                border: effectiveNow ? "1.5px solid var(--green-500)" : "1px solid var(--line)",
                transition: "background 0.2s ease, border-color 0.2s ease",
              }}
            >
              <div className="row between center-v">
                <div className="row gap-8 center-v">
                  <Zap size={20} color={effectiveNow ? "var(--green-500)" : "var(--ink-400)"} />
                  <div>
                    <div className="bold small" style={{ color: effectiveNow ? "var(--green-500)" : "var(--ink-900)" }}>
                      {effectiveNow ? "Available right now ⚡" : "Currently offline"}
                    </div>
                    <div className="tiny muted">
                      {effectiveNow
                        ? "Active and accepting immediate bookings"
                        : "Toggle on to receive on-demand requests"}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={toggleNow}
                  style={{
                    width: 52,
                    height: 28,
                    borderRadius: 14,
                    background: effectiveNow ? "var(--green-500)" : "var(--ink-200)",
                    border: "none",
                    position: "relative",
                    cursor: "pointer",
                    transition: "background 0.2s ease",
                    padding: 0,
                    flexShrink: 0,
                  }}
                  aria-label="Toggle availability"
                >
                  <span
                    style={{
                      position: "absolute",
                      top: 3,
                      left: effectiveNow ? 27 : 3,
                      width: 22,
                      height: 22,
                      borderRadius: "50%",
                      background: "var(--white)",
                      transition: "left 0.2s ease",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                    }}
                  />
                </button>
              </div>
              {effectiveNow && (
                <div style={{ marginTop: 12 }}>
                  <div className="row between tiny semi">
                    <span className="row gap-4 center-v"><Clock size={13} /> Active duration</span>
                    <span style={{ color: "var(--green-500)" }}>{hours} hours</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    value={hours}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setHours(val);
                      if (effectiveNow) {
                        void providerService.setAvailability(id, true, val);
                        invalidateQueryCache(`provider:${id}`, () => bustProviderGetCache(id));
                      }
                    }}
                    style={{ width: "100%", accentColor: "var(--green-500)", marginTop: 6 }}
                  />
                </div>
              )}
            </div>

            {/* Regular Working Hours */}
            <div className="card col gap-14" style={{ padding: 16 }}>
              <div className="bold small row gap-6 center-v" style={{ color: "var(--ink-900)" }}>
                <Clock size={18} color="var(--brand-700)" /> Working Hours (Availability Timing)
              </div>

              {noteRaw !== undefined && (
                <WeeklyHoursEditor key={id} initialRaw={noteRaw} onChange={setNoteRaw} />
              )}

              <button
                type="button"
                className="btn btn-green btn-block"
                disabled={saving}
                onClick={handleSaveHours}
                style={{ marginTop: 6 }}
              >
                {saving ? "Saving..." : "Save Working Timing"}
              </button>
            </div>
          </>
        )}
      </div>
      <ProviderManageNav pid={id} />
    </div>
  );
}
