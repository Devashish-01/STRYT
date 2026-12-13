import { useEffect, useState } from "react";
import { SELLER_FEATURES, type SellerKind } from "@/lib/sellerFeatures";
import { defaultPlans, groupKey, importPlans, optionsFor, sellerKinds, toggleOffer, tradeKeys, trades, validatePlans, type Offer, type Plans, type Trade } from "@/lib/sellerPlans";
import { planAdmin, planApiEnabled, type Snapshot } from "@/services/core/sellerPlanService";

const empty: Snapshot = { current: null, members: [], versions: [] };
const message = (e: unknown) => e instanceof Error ? e.message : "Could not load plans.";
const rupees = (n: number) => "₹" + (n / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function AdminPlans({ userId }: { userId: string }) {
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
  const [listing, setListing] = useState("");
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const key = groupKey(kind, trade);
  const offers = plans[key], offer = offers.find(x => x.id === tier) ?? offers[0];
  const active = data.versions.find(v => v.id === data.current);
  const selected = data.versions.find(v => v.id === review);
  const changed = Object.keys(plans).filter(k => JSON.stringify(active?.groups[k] ?? []) !== JSON.stringify(plans[k]));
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
      setPlans(next.versions.find(v => v.id === next.current)?.groups ?? defaultPlans());
      setReady(true);
    }).catch(e => { if (live) setNote(message(e)); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (!planApiEnabled && dirty && !issue) {
      try { localStorage.setItem(storageKey, JSON.stringify({format:"stryt-plans-v1",groups:plans})); }
      catch { setNote("Local saving is unavailable. Download your draft before leaving."); }
    }
  }, [plans, storageKey, issue, dirty]);
  function edit(next: Plans) { setPlans(next); setDirty(true); setReview(""); setNote(""); }
  function change(patch: Partial<Offer>) {
    edit({ ...plans, [key]: offers.map(p => p === offer ? { ...offer, ...patch } : p) });
  }
  function replace(next: Plans, source = "") {
    if (dirty && !window.confirm("Discard unsaved edits?")) return;
    setPlans(next); setTier("free"); setReview(source); setDirty(!source); setNote("");
  }
  async function submit(action: Parameters<typeof planAdmin>[0], payload: Record<string, unknown>) {
    if (!ready || busy) return;
    if (action === "publish" && !confirm("Publish this version for " + affected.length + " enrolled listings? Existing paid terms stay fixed until expiry.")) return;
    if (action === "enrol" && !confirm("Confirm the seller agreed to join this 28-day trial. No payment is collected.")) return;
    setBusy(true);
    try {
      const next = await planAdmin(action, payload);
      setData(next);
      if (action === "draft" || action === "publish") { setDirty(false); setReview(""); }
      if (action === "enrol") setListing("");
      setNote(action === "draft" ? "Draft saved. A second founder must review and publish." : "Saved.");
    } catch (e) { setNote(message(e)); } finally { setBusy(false); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ format: "stryt-plans-v1", groups: plans }, null, 2)], {type:"application/json"}));
    const a = document.createElement("a"); a.href = url; a.download = "stryt-plans.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return <div className="page-pad col gap-12">
    <h2>Product &amp; Plans</h2>
    <p role="status">{note || (!planApiEnabled ? "Preview only. Valid drafts save in this browser. Live seller access and billing are unchanged." : !ready ? "Connecting to the plan service…" : dirty ? "Unsaved edits" : "Changes require approval by a different founder.")}</p>
    <fieldset disabled={busy || (planApiEnabled && !ready)} className="col gap-12" style={{border:0, padding:0, minWidth:0}}>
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
        <label><input type="checkbox" disabled={offer.id === "free"} checked={offer.archived} onChange={e => change({archived:e.target.checked})}/> Archive for new purchases</label>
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
        </div>
      </div>
      <details open><summary>Compare plans for {trades[trade]}</summary>
        {offers.map(p => <p className="small" key={p.id}><b>{p.name} · {rupees(p.price)}/month</b> — {p.features.map(f => SELLER_FEATURES[f]).join(", ") || "No tools"} · {p.items ?? "Unlimited"} items · {p.staff} staff</p>)}
      </details>
      <p className="small muted">Only shipped tools can be offered. Owners still choose which ones to turn on. Delivery also requires a supported build.</p>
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
      <details><summary>{changed.length} changed groups · {affected.length} enrolled listings affected</summary>
        {changed.map(k => <p key={k}>{k} · {plans[k].map(p => p.name + " " + rupees(p.price)).join(", ")}</p>)}
      </details>
      {!ready && <button className="btn btn-outline" onClick={() => replace(defaultPlans())}>Restore proposal</button>}
      {ready && <button className="btn btn-primary" disabled={!!issue || !changed.length} onClick={() => void submit("draft",{groups:plans,base:data.current})}>Save for review</button>}
      {ready && <>
      {selected && !selected.published && <button className="btn btn-primary" disabled={!ready || !!issue || selected.author === userId || selected.base !== data.current} onClick={() => void submit("publish",{id:review})}>Approve and publish reviewed version</button>}
      <details open><summary>History · open a version to review or restore as a new draft</summary>
        {data.versions.map(v => <button key={v.id} className="btn btn-outline btn-block" onClick={() => replace(v.groups,v.id)}>
          {v.id === data.current ? "Current" : v.published ? "Previous" : "Draft"} · {new Date(v.created).toLocaleString()} · {v.author === userId ? "you" : "other founder"}
        </button>)}
      </details>
      <h3>Trial · {trades[trade]} / {kind}</h3>
      <p>{members.length} enrolled · {members.filter(m => m.firstWeek).length} first-week enquiries · {members.filter(m => m.week3 && m.week4).length} active in both final weeks · {members.filter(m => m.interested).length} willing to pay</p>
      <p>{members.filter(m => m.paid > 0).length} paid · {members.filter(m => m.paid > 1).length} renewed · {rupees(members.reduce((sum,m) => sum + m.revenue,0))} collected after refunds</p>
      <label className="field">Consenting listing ID<input value={listing} onChange={e => setListing(e.target.value)}/></label>
      <button className="btn btn-outline" disabled={!data.current || !listing.trim()} onClick={() => void submit("enrol",{kind,trade,id:listing.trim()})}>Start 28-day trial</button>
      {members.map(m => <div key={m.id} className="card col gap-8" style={{padding:12}}>
        <b>{m.id} · {m.mode}</b><span>{m.start.slice(0,10)} · {m.completed} completed · {m.active ?? "No paid plan"} {m.expiry?.slice(0,10)}</span>
        <label><input type="checkbox" checked={m.interested} onChange={() => void submit("interest",{kind,id:m.id,value:!m.interested})}/> Would pay</label>
        {m.mode !== "preview" && <button className="btn btn-outline" onClick={() => void submit("pause",{kind,id:m.id})}>Pause restrictions and checkout</button>}
      </div>)}
      </>}
    </fieldset>
  </div>;
}
