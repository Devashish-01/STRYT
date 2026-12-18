import { useState } from "react";
import { Repeat } from "@/components/Icons";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import {
  visitPlanService,
  visitPlanErrorText,
  type VisitPlan,
  type VisitTargetType,
} from "@/services/engagement/visitPlanService";
import { istTodayISO, addDaysISO } from "./visitPlanFormat";

// Monday first, the way the rest of the app lists a week.
const WEEK = [1, 2, 3, 4, 5, 6, 0];

type Props = {
  targetType: VisitTargetType;
  targetId: string;
  targetName: string;
  /** The seller's services, to name what each visit is for (price is taken from the server). */
  services?: { id: string; name: string }[];
  /** When set, the sheet changes this plan instead of asking for a new one. */
  plan?: VisitPlan;
  sellerNote?: string;
  onDone: (plan: VisitPlan) => void;
  onClose: () => void;
};

export default function RegularVisitSheet({ targetType, targetId, targetName, services = [], plan, sellerNote, onDone, onClose }: Props) {
  const { showToast } = useApp();
  const { t, tf } = useI18n();
  const today = istTodayISO();
  const [days, setDays] = useState<number[]>(plan?.weekdays ?? [1, 2, 3, 4, 5, 6, 0]);
  const [time, setTime] = useState(plan?.visitTime ?? "08:00");
  const [start, setStart] = useState(plan ? plan.startDate : addDaysISO(today, 1));
  const [end, setEnd] = useState(plan?.endDate ?? "");
  const [serviceId, setServiceId] = useState(plan?.serviceId ?? "");
  const [notes, setNotes] = useState(plan?.notes ?? "");
  const [busy, setBusy] = useState(false);

  const toggleDay = (d: number) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  const preset = (list: number[]) => setDays(list);
  const valid = days.length > 0 && /^\d{2}:\d{2}$/.test(time) && (Boolean(plan) || start >= today);

  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    try {
      const result = plan
        ? await visitPlanService.update(plan.id, { weekdays: days, visitTime: time, endDate: end || undefined, notes })
        : await visitPlanService.request({
            targetType,
            targetId,
            weekdays: days,
            visitTime: time,
            startDate: start,
            endDate: end || undefined,
            serviceId: serviceId || undefined,
            notes,
          });
      showToast(plan ? t("rv_updated_toast") : t("rv_sent"));
      onDone(result);
    } catch (e) {
      showToast(visitPlanErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="rv-sheet-title">
        <div className="sheet-grab" />
        <div className="row gap-8 center-v" style={{ marginBottom: 6 }}>
          <Repeat size={20} color="var(--brand-700)" />
          <h3 id="rv-sheet-title" className="bold h2">{plan ? t("rv_change_title") : t("rv_sheet_title")}</h3>
        </div>
        <p className="small muted" style={{ marginBottom: 12, lineHeight: 1.5 }}>
          {plan ? t("rv_change_hint") : tf("rv_sheet_hint", { name: targetName })}
        </p>
        {sellerNote && !plan && (
          <div className="card small" style={{ padding: "8px 12px", marginBottom: 12, background: "var(--brand-50)" }}>{sellerNote}</div>
        )}

        <div className="col gap-12">
          <fieldset className="col gap-8" style={{ border: "none", padding: 0, margin: 0 }}>
            <legend className="semi small" style={{ marginBottom: 6 }}>{t("rv_days")}</legend>
            <div className="row gap-6" style={{ flexWrap: "wrap" }}>
              <button type="button" className={`chip ${days.length === 7 ? "active" : ""}`} onClick={() => preset([0, 1, 2, 3, 4, 5, 6])}>{t("rv_every_day")}</button>
              <button type="button" className={`chip ${days.length === 6 && !days.includes(0) ? "active" : ""}`} onClick={() => preset([1, 2, 3, 4, 5, 6])}>{t("rv_mon_sat")}</button>
              <button type="button" className={`chip ${days.length === 5 && !days.includes(0) && !days.includes(6) ? "active" : ""}`} onClick={() => preset([1, 2, 3, 4, 5])}>{t("rv_mon_fri")}</button>
            </div>
            <div className="row gap-6" style={{ flexWrap: "wrap" }}>
              {WEEK.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`chip ${days.includes(d) ? "active" : ""}`}
                  aria-pressed={days.includes(d)}
                  onClick={() => toggleDay(d)}
                >
                  {t(`rv_d${d}`)}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="field small">
            {t("rv_time")}
            <input className="input" type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
          </label>

          <div className="row gap-10">
            {!plan && (
              <label className="field small grow">
                {t("rv_start")}
                <input className="input" type="date" required min={today} max={addDaysISO(today, 60)} value={start} onChange={(e) => setStart(e.target.value)} />
              </label>
            )}
            <label className="field small grow">
              {t("rv_end")}
              <input className="input" type="date" min={plan ? today : start} value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>

          {!plan && services.length > 0 && (
            <label className="field small">
              {t("rv_service")}
              <select className="input" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
                <option value="">{t("rv_any_service")}</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </label>
          )}

          <label className="field small">
            {t("rv_notes")}
            <textarea className="input" rows={2} maxLength={1000} placeholder={t("rv_notes_placeholder")} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>

          <p className="tiny muted">{t("rv_pay_direct")}</p>

          <button type="button" className="btn btn-green btn-block" disabled={!valid || busy} onClick={submit}>
            {busy ? t("rv_sending") : plan ? t("rv_save_change") : t("rv_send")}
          </button>
        </div>
      </div>
    </div>
  );
}
