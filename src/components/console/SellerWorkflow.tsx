import { useState } from "react";
import { ErrorView, Skeleton } from "@/components/states";
import { useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import type { SellerKind } from "@/lib/sellerFeatures";
import { workflow } from "@/services/core/sellerPlanService";

interface Staff { id: string; name: string }
interface Shift { staff: string; work_day: string; starts: string; finishes: string; on_leave: boolean }
interface Visit { id: string; starts: string; customer: string; title: string; staff: string | null; minutes: number | null }
interface Quote { id: string; title: string; due: string | null; done: boolean | null }
interface Schedule { staff: Staff[]; shifts: Shift[]; visits: Visit[] }
interface Followups { quotes: Quote[] }
type Change = (action: string, data: Record<string, unknown>) => void;

const zone = "Asia/Kolkata";
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(new Date());

function StaffField({ options, initial, onChange }: { options: Staff[]; initial?: string; onChange?: (value: string) => void }) {
  const { t } = useI18n();
  return <label className="field small">{t("plan_staff")}
    <select className="input" name="staff" required defaultValue={initial ?? ""} onChange={e => onChange?.(e.target.value)}>
      <option value="" disabled>{t("plan_choose_staff")}</option>
      {options.map(person => <option key={person.id} value={person.id}>{person.name || person.id}</option>)}
    </select>
  </label>;
}

function Assignments({ data, change }: { data: Schedule; change: Change }) {
  const { t, tf, lang } = useI18n();
  const [person, setPerson] = useState(data.staff[0]?.id);
  const [day, setDay] = useState(today);
  const shift = data.shifts.find(s => s.staff === person && s.work_day === day);
  const staffName = (id: string) => data.staff.find(s => s.id === id)?.name ?? t("plan_inactive_staff");
  return <>
    <p className="small muted">{t("plan_shift_hint")}</p>
    {!data.staff.length ? <p>{t("plan_no_staff")}</p> : <>
      <form className="card col gap-8" onSubmit={e => {
        e.preventDefault();
        const values = new FormData(e.currentTarget);
        change("shift", { staff: person, day, start: values.get("start"), finish: values.get("finish"), leave: values.has("leave") });
      }}>
        <h3>{t("plan_shift")}</h3>
        <StaffField options={data.staff} initial={person} onChange={setPerson} />
        <label className="field small">{t("plan_day")}<input className="input" type="date" required min={today()} value={day} onChange={e => setDay(e.target.value)} /></label>
        <div key={JSON.stringify([person, day, shift])} className="col gap-8">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8 }}>
            <label className="field small">{t("plan_start")}<input className="input" name="start" type="time" required defaultValue={shift?.starts.slice(0, 5) ?? "09:00"} /></label>
            <label className="field small">{t("plan_finish")}<input className="input" name="finish" type="time" required defaultValue={shift?.finishes.slice(0, 5) ?? "18:00"} /></label>
          </div>
          <label><input type="checkbox" name="leave" defaultChecked={shift?.on_leave} /> {t("plan_leave")}</label>
        </div>
        <button type="submit" className="btn btn-primary">{t("plan_save_shift")}</button>
      </form>
      {data.shifts.map(s => <p className="small" key={s.staff + s.work_day}>
        {s.work_day} · {staffName(s.staff)} · {s.on_leave ? t("plan_leave") : s.starts.slice(0, 5) + " – " + s.finishes.slice(0, 5)}
      </p>)}
    </>}
    <h3>{t("plan_upcoming")}</h3>
    {!data.visits.length && <p className="small muted">{t("plan_no_visits")}</p>}
    {data.visits.map(visit => <form key={JSON.stringify(visit)} className="card col gap-8" onSubmit={e => {
      e.preventDefault();
      const values = new FormData(e.currentTarget);
      change("assign", { item: visit.id, staff: values.get("staff"), minutes: Number(values.get("minutes")) });
    }}>
      <strong>{visit.title} · {visit.customer}</strong>
      <time dateTime={visit.starts}>{new Date(visit.starts).toLocaleString(lang + "-IN", { timeZone: zone, dateStyle: "medium", timeStyle: "short" })}</time>
      {visit.staff && <p>{tf("plan_assigned", { name: staffName(visit.staff), n: visit.minutes ?? 0 })}</p>}
      {!!data.staff.length && <>
        <StaffField options={data.staff} initial={data.staff.some(s => s.id === visit.staff) ? visit.staff ?? "" : ""} />
        <label className="field small">{t("plan_minutes")}<input className="input" name="minutes" type="number" min={5} max={480} required defaultValue={visit.minutes ?? 30} /></label>
        <button className="btn btn-primary" type="submit">{t("plan_assign")}</button>
      </>}
      {visit.staff && <button type="button" className="btn btn-outline" onClick={() => change("unassign", { item: visit.id })}>{t("plan_unassign")}</button>}
    </form>)}
  </>;
}

function FollowupList({ quotes, change }: { quotes: Quote[]; change: Change }) {
  const { t, lang } = useI18n();
  return <>
    <p className="small muted">{t("plan_follow_hint")}</p>
    {!quotes.length && <p>{t("plan_no_quotes")}</p>}
    {quotes.map(q => <form className="card col gap-8" key={JSON.stringify(q)} onSubmit={e => {
      e.preventDefault();
      const due = new Date(String(new FormData(e.currentTarget).get("due")));
      if (Number.isFinite(due.getTime())) change("remind", { item: q.id, due: due.toISOString() });
    }}>
      <strong>{q.title || q.id}</strong>
      {q.due && <time dateTime={q.due}>{q.done && t("done") + " · "}{new Date(q.due).toLocaleString(lang + "-IN")}</time>}
      <label className="field small">{t("plan_when")}<input type="datetime-local" className="input" name="due" required /></label>
      <button type="submit" className="btn btn-primary">{t("plan_remind")}</button>
      {q.due && !q.done && <button type="button" className="btn btn-outline" onClick={() => change("complete", { item: q.id })}>{t("done")}</button>}
      {q.due && <button type="button" className="btn btn-outline" onClick={() => change("dismiss", { item: q.id })}>{t("plan_dismiss")}</button>}
    </form>)}
  </>;
}

function WorkflowEditor({ kind, id }: { kind: SellerKind; id: string }) {
  const { t } = useI18n();
  type Result = Schedule | Followups;
  const query = useQuery(() => workflow<Result>(kind, id, "read"), [kind, id]);
  const [updated, setUpdated] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const result = updated ?? query.data;
  async function change(action: string, data: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      setUpdated(await workflow<Result>(kind, id, action, data));
      setMessage(t("plan_saved"));
    } catch {
      setMessage(t(action === "shift" ? "plan_shift_error" : kind === "business" ? "plan_assign_error" : "plan_remind_error"));
    } finally {
      setBusy(false);
    }
  }
  if (query.error) return <ErrorView error={query.error} onRetry={query.refetch} />;
  if (!result) return <Skeleton h={100} />;
  return <>
    <fieldset disabled={busy} className="col gap-12" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      {"quotes" in result ? <FollowupList quotes={result.quotes} change={change} /> : <Assignments data={result} change={change} />}
    </fieldset>
    {message && <p className="card small" role="status" style={{ position: "sticky", bottom: 8 }}>{message}</p>}
  </>;
}

export default function SellerWorkflow({ kind, id, enabled }: { kind: SellerKind; id: string; enabled: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return <section className="col gap-8">
    <button type="button" className="btn btn-outline" aria-expanded={enabled && open} disabled={!enabled} onClick={() => setOpen(!open)}>
      {t(kind === "business" ? "plan_assignments" : "plan_reminders")}
    </button>
    {!enabled && <p className="small muted">{t(kind === "business" ? "plan_enable_staff" : "plan_enable_quotes")}</p>}
    {enabled && open && <WorkflowEditor kind={kind} id={id} />}
  </section>;
}
