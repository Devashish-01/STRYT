import { useEffect, useState } from "react";
import { SELLER_FEATURES, type SellerKind } from "@/lib/sellerFeatures";
import { defaultPlans, groupKey, importPlans, optionsFor, sellerKinds, toggleOffer, tradeKeys, trades, validatePlans, type Offer, type Plans, type Trade } from "@/lib/sellerPlans";
import { planAdmin, planApiEnabled, type Member, type Snapshot } from "@/services/core/sellerPlanService";

const empty: Snapshot = { current: null, members: [], versions: [], promotion: false, days: 365 };
const message = (e: unknown) => e instanceof Error ? e.message : "Could not load plans.";
const rupees = (n: number) => "₹" + (n / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const date = (value: string) => new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST";
const validDays = (n: number, max: number) => Number.isInteger(n) && n >= 1 && n <= max;
type Submit = (action: Parameters<typeof planAdmin>[0], payload: Record<string, unknown>) => Promise<void>;

function terms(p: Offer, business: boolean) {
  const tools: string[] = p.features.map(f => SELLER_FEATURES[f]);
  if (p.assignments) tools.push("Shifts and appointment assignments");
  if (p.reminders) tools.push("Quote reminders");
  return [p.name + " · " + rupees(p.price) + "/month", p.archived && "Archived",
    tools.join(", ") || "No tools", (p.items ?? "Unlimited") + " items",
    business && (p.photos ?? "Unlimited") + " photos", business && p.staff + " staff"].filter(Boolean).join(" · ");
}

// JSONB and browser exports can return keys in different orders.
function signature(offers: Offer[]) {
  return JSON.stringify(offers.map(p => [p.id,p.name,p.price,p.archived,p.items,p.staff,p.photos,
    [...p.features].sort(),!!p.assignments,!!p.reminders]));
}

function Promotion({ data, submit }: { data: Snapshot; submit: Submit }) {
  const [enabled, setEnabled] = useState(data.promotion);
  const [days, setDays] = useState(data.days);
  return <div className="card col gap-8" style={{padding:16}}>
    <strong>Free period for businesses and providers</strong>
    <p className="small">Live offer · {data.promotion ? data.days + " days free" : "Paused for new claims"}. Each owner can claim once per seller type. Changing plans keeps the same end date. After expiry the listing moves to Free automatically. There is no automatic charge.</p>
    <label><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)}/> Allow new claims</label>
    <label className="field">Free days for new claims (1–3,650)
      <input type="number" min={1} max={3650} value={days || ""} onChange={e => setDays(Number(e.target.value))}/>
    </label>
    <button type="button" className="btn btn-outline" disabled={!validDays(days,3650) || (enabled === data.promotion && days === data.days)}
      onClick={() => {
        if (confirm((enabled ? "Offer " + days + " free days for new claims?" : "Pause new claims?") + " This takes effect immediately for both seller types. Existing end dates stay the same.")) {
          void submit("promotion",{enabled,days});
        }
      }}>Apply promotion settings</button>
  </div>;
}

function Enrollment({ member, submit }: { member: Member; submit: Submit }) {
  const [days, setDays] = useState(30);
  const { kind, id, expiry } = member;
  const end = expiry ? Date.parse(expiry) : 0;
  return <div className="card col gap-8" style={{padding:12}}>
    <b>{id} · {member.active ?? "Preview"}</b>
    <span className="small">Joined {date(member.start)} · {member.completed} jobs completed in the first four weeks</span>
    {member.claimed && expiry && <span>Free period · {date(member.claimed)} – {date(expiry)}</span>}
    {expiry && end > Date.now() && <details>
      <summary>Extend free period</summary>
      <label className="field">Extra days (1–365)<input type="number" min={1} max={365} value={days || ""} onChange={e => setDays(Number(e.target.value))}/></label>
      <button type="button" className="btn btn-outline" disabled={!validDays(days,365)} onClick={() => {
        const until = date(new Date(end + days * 86400000).toISOString());
        if (confirm("Extend " + kind + " " + id + " until " + until + "?")) void submit("extend",{kind,id,previous:expiry,days});
      }}>Extend by {days} days</button>
    </details>}
  </div>;
}

export function AdminPlans({ userId }: { userId: string }) {
  return <PlanEditor key={userId} userId={userId}/>;
}

function PlanEditor({ userId }: { userId: string }) {
  const [data, setData] = useState(empty);
  const storageKey = "stryt:plan-preview:v1:" + userId;
  const [plans, setPlans] = useState<Plans>(() => {
    try {
      const draft = !planApiEnabled && localStorage.getItem(storageKey);
      return draft ? importPlans(JSON.parse(draft)) : defaultPlans();
    } catch { return defaultPlans(); }
  });
  const [kind, setKind] = useState<SellerKind>("business");
  const [trade, setTrade] = useState<Trade>("salon");
  const [tier, setTier] = useState("free");
  const [review, setReview] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [base, setBase] = useState<string | null>(null);
  const [savedPreview] = useState(() => {
    try { return planApiEnabled && localStorage.getItem(storageKey); } catch { return null; }
  });
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [dirty, setDirty] = useState(false);
  const key = groupKey(kind, trade);
  const offers = plans[key], offer = offers.find(x => x.id === tier) ?? offers[0];
  const active = data.versions.find(v => v.id === data.current);
  const selected = data.versions.find(v => v.id === review);
  const changed = Object.keys(plans).filter(k => signature(active?.groups[k] ?? []) !== signature(plans[k]));
  const affected = data.members.filter(m => changed.includes(groupKey(m.kind, m.trade)));
  const members = data.members.filter(m => m.kind === kind && m.trade === trade);
  let issue = "";
  try { validatePlans(plans); } catch (e) { issue = message(e); }

  useEffect(() => {
    if (!planApiEnabled) return;
    let live = true;
    planAdmin("read").then(next => {
      if (!live) return;
      setData(next);
      setBase(next.current);
      setPlans(next.versions.find(v => v.id === next.current)?.groups ?? defaultPlans());
      setReady(true);
    }).catch(e => { if (live) setNote(message(e)); });
    return () => { live = false; };
  }, [attempt]);
  useEffect(() => {
    if (!planApiEnabled && dirty && !issue) {
      try { localStorage.setItem(storageKey, JSON.stringify({format:"stryt-plans-v1",groups:plans})); }
      catch { setNote("Local saving is unavailable. Download your draft before leaving."); }
    }
  }, [plans, storageKey, issue, dirty]);
  function edit(next: Plans) { setPlans(next); setDirty(true); setReview(""); setNote(""); }
  function change(patch: Partial<Offer>) {
    const updated = { ...offer, ...patch };
    if (!updated.features.includes("team") || !updated.features.includes("bookings")) updated.assignments = false;
    if (!updated.features.includes("leads")) updated.reminders = false;
    edit({ ...plans, [key]: offers.map(p => p === offer ? updated : p) });
  }
  function replace(next: Plans, source = "") {
    if (dirty && !window.confirm("Discard unsaved edits?")) return;
    setBase(data.current);
    setPlans(next); setTier("free"); setReview(source); setDirty(!source); setNote("");
  }
  async function submit(action: Parameters<typeof planAdmin>[0], payload: Record<string, unknown>) {
    if (!ready || busy) return;
    if (action === "publish" && !confirm("Publish changes to " + changed.length + " groups? Free listings and new selections use these terms immediately. Current promotional plans keep their terms until expiry or a switch.")) return;
    setBusy(true);
    try {
      const next = await planAdmin(action, payload);
      setData(next);
      if (action === "draft" || action === "publish") {
        setDirty(false);
        setBase(next.current);
        const saved = next.versions.find(v => action === "publish" ? v.id === next.current :
          !v.published && v.author === userId && v.base === next.current && Object.keys(plans).every(k => signature(v.groups[k]) === signature(plans[k])));
        setReview(saved?.id ?? "");
        if (saved) setPlans(saved.groups);
      }
      setNote(action === "draft" ? "Draft saved. Review the changes below before publishing." :
        action === "publish" ? "Published. The new plans are live." : "Changes saved.");
    } catch (e) { setNote(message(e)); } finally { setBusy(false); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ format: "stryt-plans-v1", groups: plans }, null, 2)], {type:"application/json"}));
    const a = document.createElement("a"); a.href = url; a.download = "stryt-plans.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return <div className="page-pad col gap-12">
    <h2>Product &amp; Plans</h2>
    <p role="status">{busy ? "Saving…" : note || (!planApiEnabled ? "Preview only. Valid drafts save in this browser. Live seller access and billing are unchanged." : !ready ? "Connecting to the plan service…" : dirty ? "Unsaved edits" : "Save a draft, review the differences, then publish.")}</p>
    {planApiEnabled && !ready && note && <button type="button" className="btn btn-outline" onClick={() => { setNote(""); setAttempt(n => n + 1); }}>Retry loading plans</button>}
    {ready && <p className="small muted">Changes require an admin password or authenticator sign-in in the last 15 minutes. Download unsaved edits before signing in again.</p>}
    <fieldset disabled={busy || (planApiEnabled && !ready)} className="col gap-12" style={{border:0, padding:0, minWidth:0}}>
      {ready && <Promotion key={String(data.promotion) + data.days} data={data} submit={submit}/>}
      <div className="row gap-8" style={{flexWrap:"wrap"}}>
        <label className="field">Seller<select value={kind} onChange={e => { setKind(e.target.value as SellerKind); setTier("free"); }}>
          {sellerKinds.map(k => <option value={k} key={k}>{k === "business" ? "Business" : "Provider"}</option>)}
        </select></label>
        <label className="field">Trade<select value={trade} onChange={e => { setTrade(e.target.value as Trade); setTier("free"); }}>
          {tradeKeys.map(k => <option value={k} key={k}>{trades[k]}</option>)}
        </select></label>
      </div>
      <div className="row gap-8" style={{flexWrap:"wrap"}}>
        {offers.map(p => <button key={p.id} type="button" className={offer === p ? "btn btn-primary" : "btn btn-outline"} aria-pressed={offer === p} onClick={() => setTier(p.id)}>
          {p.name || "Unnamed"} · {rupees(p.price)}{p.archived && " · archived"}
        </button>)}
        <button className="btn btn-outline" disabled={offers.length >= 12} onClick={() => {
          const id = "custom_" + Date.now();
          edit({...plans, [key]: [...offers,{...offer,id,price:offer.price || 10000,name:"New plan",archived:false}]});
          setTier(id);
        }}>+ Copy as new plan</button>
      </div>
      <div className="card col gap-12" style={{padding:16}}>
        <label className="field">Name<input maxLength={50} value={offer.name} onChange={e => change({name:e.target.value})}/></label>
        <label className="field">Monthly price in rupees<input type="number" step="0.01" min="0" disabled={offer.id === "free"} value={offer.price / 100} onChange={e => change({price:Math.round(Number(e.target.value)*100)})}/></label>
        <label><input type="checkbox" disabled={offer.id === "free"} checked={offer.archived} onChange={e => change({archived:e.target.checked})}/> Hide from new selections</label>
        <div className="row gap-8" style={{flexWrap:"wrap"}}>
          {(["items","photos","staff"] as const).filter(f => kind === "business" || f === "items").map(f => <label key={f} className="field">{f === "staff" ? "Staff seats" : f === "items" ? "Catalogue items" : "Gallery photos"}
            <input type="number" placeholder="No plan cap" min="0" value={offer[f] ?? ""} onChange={e => {
              if (f === "staff") {
                const staff = Number(e.target.value);
                change({staff,features:offer.features.includes("team") === (staff > 0) ? offer.features : toggleOffer(offer.features,"team")});
              } else change({[f]: e.target.value === "" ? null : Number(e.target.value)});
            }}/>
          </label>)}
        </div>
        <strong>Allowed tools</strong>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:12}}>
          {optionsFor(kind,trade).map(f => <label key={f}><input type="checkbox" checked={offer.features.includes(f)} onChange={() => {
            const features = toggleOffer(offer.features,f);
            change({features,staff:features.includes("team") ? offer.staff || 3 : 0});
          }}/> {SELLER_FEATURES[f]}</label>)}
          {kind === "business" ?
            <label><input type="checkbox" checked={!!offer.assignments}
              disabled={!offer.features.includes("bookings") || !offer.features.includes("team")}
              onChange={e => change({assignments:e.target.checked})}/> Shifts, leave and appointment assignments (requires staff and bookings)</label> :
            <label><input type="checkbox" checked={!!offer.reminders}
              disabled={!offer.features.includes("leads")} onChange={e => change({reminders:e.target.checked})}/> Private quote reminders (requires requests and quotes)</label>}
        </div>
      </div>
      <details open><summary>Compare plans for {trades[trade]}</summary>
        {offers.map(p => <p className="small" key={p.id}>{terms(p,kind === "business")}</p>)}
      </details>
      <p className="small muted">Only shipped tools can be offered. Owners still choose which ones to turn on. Delivery also requires a supported build.</p>
      {ready && savedPreview && <button type="button" className="btn btn-outline" onClick={() => {
        try {
          const next = importPlans(JSON.parse(savedPreview));
          if (confirm("Open the saved browser preview for all groups? Earlier previews may omit Premium, hide plans or have different limits. Review all changes before publishing.")) replace(next);
        } catch (e) { setNote(message(e)); }
      }}>Open saved browser preview</button>}
      <label className="field">Import plan or matrix JSON<input type="file" accept=".json" onChange={async e => {
        const file = e.target.files?.[0]; e.target.value = "";
        if (!file) return;
        try {
          if (file.size > 5000000) throw Error("File exceeds 5 MB.");
          const raw = JSON.parse(await file.text());
          const next = importPlans(raw);
          if (raw.format !== "stryt-plans-v1" && !confirm("Import supported switches and monthly prices for standard plans? Matrix notes, proposed features, custom tiers and free-text limits are skipped. Review the default limits before publishing.")) return;
          replace(next);
        } catch (error) { setNote(message(error)); }
      }}/></label>
      {issue && <p role="alert">{issue}</p>}
      <button className="btn btn-outline" onClick={download} disabled={!!issue}>Download plan JSON</button>
      <details open={!!selected && !selected.published}><summary>{changed.length} changed groups · {affected.length} enrolled listings in these groups</summary>
        {changed.map(k => {
          const before = active?.groups[k] ?? [], after = plans[k];
          const ids = new Set([...before,...after].map(p => p.id));
          return <div key={k} className="card col gap-8" style={{padding:12}}>
            <strong>{k}</strong>
            {[...ids].map(id => {
              const was = before.find(p => p.id === id), now = after.find(p => p.id === id);
              if (was && now && signature([was]) === signature([now])) return null;
              return <div key={id} className="small">
                <p><b>Live</b> · {was ? terms(was,k.startsWith("business:")) : "New plan"}</p>
                <p><b>Proposed</b> · {now ? terms(now,k.startsWith("business:")) : "Remove from new selections"}</p>
              </div>;
            })}
            {before.length > 0 && before.map(p => p.id).join() !== after.map(p => p.id).join() &&
              <p>New order · {after.map(p => p.name).join(" → ")}</p>}
          </div>;
        })}
      </details>
      {!ready && <button className="btn btn-outline" onClick={() => replace(defaultPlans())}>Restore proposal</button>}
      {ready && <>
      {base !== data.current && <p role="alert">The live version changed. Download your edits and open the current version before continuing.</p>}
      {selected && !selected.published && selected.base === data.current ?
        <button className="btn btn-primary" disabled={!!issue || !changed.length} onClick={() => void submit("publish",{id:review})}>Approve and publish reviewed version</button> :
        <button className="btn btn-primary" disabled={!!issue || !changed.length || base !== data.current} onClick={() => void submit("draft",{groups:plans,base})}>Save for review</button>}
      <details open><summary>History · review a version or restore its plans as a new draft</summary>
        {data.versions.map(v => <button key={v.id} className="btn btn-outline btn-block" aria-pressed={selected?.id === v.id} onClick={() => replace(v.groups,v.id)}>
          {v.id === data.current ? "Current" : v.published ? "Previous" : v.base === data.current ? "Draft" : "Older draft"} · {date(v.created)} · {v.author === userId ? "you" : "system"}
        </button>)}
      </details>
      <h3>Enrolments · {trades[trade]} / {kind}</h3>
      <p>{members.length} enrolled · {members.filter(m => m.claimed).length} claimed the offer · {members.filter(m => m.firstWeek).length} with first-week enquiries · {members.filter(m => m.week3 && m.week4).length} completed jobs in both weeks 3 and 4</p>
      <p>{members.filter(m => m.paid > 0).length} paid · {members.filter(m => m.paid > 1).length} renewed · {rupees(members.reduce((sum,m) => sum + m.revenue,0))} collected after refunds</p>
      <p className="small muted">Internal and test accounts are excluded. Only the owner can enrol a listing.</p>
      {members.map(m => <Enrollment key={kind + m.id + m.expiry} member={m} submit={submit}/>)}
      </>}
    </fieldset>
  </div>;
}
