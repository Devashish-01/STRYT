import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useI18n } from "@/lib/i18n";
import { sellerFeatureOptions, type SellerFeature, type SellerKind } from "@/lib/sellerFeatures";
import type { Offer } from "@/lib/sellerPlans";
import { selectPlan, type Access } from "@/services/core/sellerPlanService";
import { useApp } from "@/store";

interface Props {
  kind: SellerKind;
  id: string;
  access: Access;
  selected: SellerFeature[];
  disabled: boolean;
  setSwitching: (busy: boolean) => void;
  refresh: () => void;
}

function OfferDetails({ offer, kind }: { offer: Offer; kind: SellerKind }) {
  const { t, tf } = useI18n();
  const tools = sellerFeatureOptions(kind).filter(f => offer.features.includes(f));
  return <>
    <div className="small semi" style={{ overflowWrap: "anywhere" }}>
      {offer.features.includes("catalog") && tf("plan_items", { n: offer.items ?? "∞" })}
      {kind === "business" && <>
        {offer.features.includes("catalog") && " · "}{tf("plan_photos", { n: offer.photos ?? "∞" })}
        {" · "}{tf("plan_seats", { n: offer.staff })}
      </>}
    </div>
    {offer.assignments && <strong className="small">{t("plan_assignments")}</strong>}
    {offer.reminders && <strong className="small">{t("plan_reminders")}</strong>}
    {tools.length > 0 && <details className="small">
      <summary>{tf("plan_included", { n: tools.length })}</summary>
      <p className="muted" style={{ marginTop: 6 }}>{tools.map(f => t(`plan_tool_${f}`)).join(" · ")}</p>
    </details>}
  </>;
}

export default function SellerPlans({ kind, id, access, selected, disabled, setSwitching, refresh }: Props) {
  const { hash } = useLocation();
  const [expanded, setExpanded] = useState(hash === "#plans");
  const [choice, setChoice] = useState<Offer>();
  const [busy, setBusy] = useState(false);
  const review = useRef<HTMLDivElement>(null);
  const { t, tf, lang } = useI18n();
  const { showToast } = useApp();
  const { enrolled, current, eligible, days, expires } = access;
  const end = expires ? new Date(expires) : null;
  const endText = end?.toLocaleString(lang + "-IN", { dateStyle: "medium", timeStyle: "short" });
  const active = !!end && eligible;
  const promo = active ? tf("plan_keep_end", { date: endText ?? "" }) : days === 365 ? t("plan_year") : tf("plan_days", { days });
  const rate = (offer: Offer) => tf("plan_rate", { price: (offer.price / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 }) });
  const affected = choice && selected.filter(f => !choice.features.includes(f));
  useEffect(() => { if (choice) review.current?.focus(); }, [choice]);

  async function activate(offer: Offer) {
    if (busy || disabled) return;
    setBusy(true);
    setSwitching(true);
    try {
      const updated = await selectPlan(kind, id, offer.id, access);
      if (!updated.enrolled || updated.tier !== offer.id) throw Error();
      showToast(tf("plan_activated", { name: updated.current.name }));
    } catch {
      // A request can fail after commit. Reload authoritative access before allowing a retry.
      showToast(t("plan_check_again"));
    } finally {
      setChoice(undefined);
      setBusy(false);
      setSwitching(false);
      refresh();
    }
  }

  return <section id="plans" className="col gap-12" style={{ overflowWrap: "anywhere" }}>
    <div className="card col gap-8">
      <h2 className="h2">{enrolled ? t("seller_plan_label") + " · " + current.name : t("plan_existing")}</h2>
      {enrolled && <OfferDetails offer={current} kind={kind} />}
      {active && <p className="small">{promo}</p>}
      {active && access.tier !== "free" && <p className="small">{t("plan_after")}</p>}
      {endText && !eligible && <p className="small">{tf("plan_ended", { date: endText })}</p>}
      {!enrolled && <p className="small">{t("plan_legacy")}</p>}
      <button className="btn btn-outline btn-sm" type="button" disabled={busy}
        aria-expanded={expanded} onClick={() => { setExpanded(!expanded); setChoice(undefined); }}>
        {t(expanded ? "plan_hide" : "plan_compare")}
      </button>
    </div>
    {expanded && !choice && <>
      {!eligible && <p className="small muted">{t("plan_no_offer")}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(220px,100%),1fr))", gap: 12 }}>
        {access.offers.map(offer => {
          const isCurrent = enrolled && offer.id === access.tier;
          const unavailable = offer.id !== "free" && !eligible;
          return <article key={offer.id} className="card col gap-8" style={{ minWidth: 0 }}>
            <h3>{offer.name}</h3>
            <strong>{rate(offer)}</strong>
            {!isCurrent && !unavailable && offer.id !== "free" && <span className="small semi" style={{ color: "var(--green-600)" }}>{promo}</span>}
            <OfferDetails offer={offer} kind={kind} />
            <div className="grow" />
            <button className={isCurrent || unavailable ? "btn btn-outline" : "btn btn-primary"} type="button"
              disabled={disabled || unavailable || isCurrent} onClick={() => setChoice(offer)}>
              {isCurrent ? t("seller_plan_label") : unavailable ? t("plan_unavailable") : tf("plan_select", { name: offer.name })}
            </button>
          </article>;
        })}
      </div>
    </>}
    {expanded && choice && <div className="card col gap-12" tabIndex={-1} ref={review}>
      <h3>{choice.name} · {rate(choice)}</h3>
      {choice.id !== "free" && <>
        <strong>{promo}</strong>
        {!active && <p className="small">{tf(kind === "business" ? "plan_business_once" : "plan_provider_once", { days })}</p>}
        <p className="small">{t("plan_after")}</p>
      </>}
      {choice.id === "free" && active && <p className="small">{t("plan_switch_free")}</p>}
      <OfferDetails kind={kind} offer={choice} />
      {!!affected?.length && <p className="small">{t("plan_paused")} {affected.map(f => t(`plan_tool_${f}`)).join(", ")}</p>}
      <p className="small">{t("plan_switches")}</p>
      <strong className="h2">{t("plan_zero")}</strong>
      <p>{t("plan_no_payment")}</p>
      <button className="btn btn-primary" type="button" disabled={busy || disabled} onClick={() => void activate(choice)}>
        {busy ? t("plan_saving") : tf("plan_activate", { name: choice.name })}
      </button>
      <button className="btn btn-outline" type="button" disabled={busy} onClick={() => setChoice(undefined)}>{t("cancel")}</button>
    </div>}
  </section>;
}
