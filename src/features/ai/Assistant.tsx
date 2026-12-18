import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useI18n } from "@/lib/i18n";
import { useApp } from "@/store";
import { getSupabase } from "@/lib/supabaseClient";
import CatalogReview from "./CatalogReview";
import { useViewerRadius } from "@/hooks/useViewerRadius";
import { hasValidCoordinates } from "@/lib/searchResults";
import { matchingRows, paidTotal, privateTranscript } from "./operations";
import { copyText } from "@/lib/clipboard";
import {
  appointmentService,
  businessService,
  discoveryService,
  providerService,
  visitPlanService,
} from "@/services";

import { isOrderActivity } from "@/lib/orderLists";
import {
  destination,
  type Draft,
  encodePhoto,
  type Mode,
  readDraft,
} from "./assistantTools";
import "./assistant.css";

type Props = {
  mode?: Mode;
  id?: string;
  categories?: { name: string; id: string }[];
  apply?: (d: Draft, categoryId?: string) => void;
};
type Card = { name: string; path: string; km?: number };
type Turn = {
  prompt: string;
  draft: Draft;
  records?: string[];
  cards?: Card[];
};

export default function Assistant(props: Props) {
  const { user } = useApp();
  return import.meta.env.VITE_STRYT_AI === "true" && user.id
    ? <Panel key={[user.id, props.mode, props.id].join("/")} {...props} />
    : null;
}

function Panel({ mode = "customer", id, categories = [], apply }: Props) {
  const { t, lang } = useI18n();
  const { user, showToast } = useApp();
  const nav = useNavigate();
  const { radiusKm } = useViewerRadius();
  const scope = id ? mode + ":" + id : mode;
  const [remember, setRemember] = useState(false);
  const [notice, setNotice] = useState("");
  const [generation, setGeneration] = useState(0);
  const inflight = useRef(false);
  const bottom = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const seller = mode === "business" || mode === "provider";
  const role = mode === "business"
    ? "BUSINESS"
    : mode === "provider"
    ? "PROVIDER"
    : "CUSTOMER";
  const last = turns[turns.length - 1]?.draft;
  const link = last && destination(last, mode, id);

  async function history(
    operation: "load" | "delete" | "save",
    source: Turn[] = turns,
  ) {
    setNotice("");
    try {
      const { data, error: problem } = await getSupabase().rpc(
        "ai_history_sync",
        {
          p_scope: scope,
          ...(operation === "load" ? {} : {
            p_turns: operation === "delete" ? [] : privateTranscript(source),
          }),
        },
      );
      if (problem) throw problem;
      if (operation === "load") {
        if (!Array.isArray(data) || !data.length) {
          setNotice(t("ai_empty"));
          return;
        }
        setTurns(data.map((row) => {
          if (
            !row || typeof row !== "object" || Array.isArray(row) ||
            typeof row.prompt !== "string"
          ) throw Error("HISTORY");
          return { prompt: row.prompt, draft: readDraft(row.draft) };
        }));
        setGeneration((g) => g + 1);
      }
      if (operation === "delete") {
        setTurns([]);
        setRemember(false);
        setImages([]);
        setPrompt("");
        setError("");
        setNotice(t("ai_deleted"));
      }
    } catch {
      setNotice(t("ai_history_error"));
    }
  }
  async function cards(d: Draft) {
    if (d.action !== "search" || !d.query.trim()) return;
    const origin = hasValidCoordinates(user.lat, user.lng)
      ? { lat: user.lat!, lng: user.lng! }
      : {};
    const result = await discoveryService.searchUnified(d.query.slice(0, 80), {
      ...origin,
      radius: radiusKm,
      limit: 5,
    });
    return [
      ...result.businesses.data.map((b) => ({
        name: b.name,
        path: "/business/" + encodeURIComponent(b.id),
        km: b.distanceKm,
      })),
      ...result.providers.data.map((p) => ({
        name: p.displayName,
        path: "/provider/" + encodeURIComponent(p.id),
        km: p.distanceKm,
      })),
    ].sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity)).slice(0, 5);
  }
  async function records(d: Draft) {
    const action = d.action;
    if (
      seller && id &&
      (action === "inventory" || action === "reviews" || action === "dashboard")
    ) {
      const listing = mode === "provider"
        ? await providerService.get(id)
        : await businessService.get(id);
      if (!listing) return [];
      if (action === "inventory") {
        return listing.catalog.filter((item) =>
          item.stockStatus !== "IN_STOCK" ||
          (item.inventoryType === "FINITE" && (item.quantity ?? 0) <= 5)
        ).slice(0, 8).map((item) =>
          item.name + " · " + (item.quantity ?? item.stockStatus)
        );
      }
      return [
        "★ " + listing.ratingAvg + " · " + listing.ratingCount + " " +
        t("tab_reviews"),
        t("ai_catalog") + " · " + listing.catalog.length,
      ];
    }
    if (seller && id && action === "earnings") {
      const rows = matchingRows(await appointmentService.listForTarget(id), d);
      return [
        t("ai_paid") + " · ₹" + paidTotal(rows),
        t("ai_count") + " · " + rows.length,
        t("ai_waiting") + " · " +
        rows.filter((a) => a.status === "PENDING").length,
      ];
    }
    if (seller && !id) return;
    if (action === "visits") {
      const plans = seller && id && role !== "CUSTOMER"
        ? await visitPlanService.listForTarget(role, id)
        : await visitPlanService.listForCustomer();
      return plans.slice(0, 5).map((p) =>
        [p.serviceName, p.visitTime, p.status].filter(Boolean).join(" · ")
      );
    }
    if (action === "orders" || action === "appointments") {
      const rows = seller && id
        ? await appointmentService.listForTarget(id)
        : await appointmentService.listForCustomer(user.id);
      return matchingRows(rows, d).filter((a) =>
        isOrderActivity(a) === (action === "orders")
      )
        .slice(0, 5).map((a) =>
          [a.packageName, a.dateLabel, a.timeLabel, a.status].filter(Boolean)
            .join(" · ")
        );
    }
  }
  async function send() {
    if (
      inflight.current || busy || !consent || (!prompt.trim() && !images.length)
    ) return;
    inflight.current = true;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const context = turns.slice(-3).map(
        (x) => [
          x.prompt,
          x.draft.answer,
          ...(apply
            ? [x.draft.name, x.draft.description, x.draft.category]
            : []),
        ],
      ).flat().join("\n").slice(-1800);
      const { data, error: failure } = await getSupabase().functions.invoke(
        "stryt-ai",
        {
          body: {
            mode,
            target: id,
            lang,
            consent,
            images,
            categories: categories.map((c) => c.name).slice(0, 150),
            prompt: [context, prompt.trim()].join("\n"),
          },
        },
      );
      if (failure) {
        const status = failure.context?.status;
        setError(
          status === 429
            ? t("ai_limit")
            : status === 422
            ? t("ai_unsafe")
            : t("ai_error"),
        );
        return;
      }
      const draft = readDraft(data);
      const rows = apply ? undefined : await records(draft);
      const links = apply ? undefined : await cards(draft);
      const next = [...turns.slice(-9), {
        prompt,
        draft,
        records: rows,
        cards: links,
      }];
      setTurns(next);
      setGeneration((g) => g + 1);
      if (remember) await history("save", next);
      requestAnimationFrame(() =>
        bottom.current?.scrollIntoView({ block: "nearest" })
      );
      setPrompt("");
    } catch {
      setError(t("ai_error"));
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  }
  async function report(d: Draft) {
    setBusy(true);
    try {
      const { error: problem } = await getSupabase().from("bug_reports").insert(
        {
          user_id: user.id,
          reporter_role: role,
          description: "STRYT AI report\n" +
            [d.answer, d.name, d.description, d.items].join("\n").slice(
              0,
              1500,
            ),
        },
      );
      if (problem) throw problem;
      showToast(t("ai_sent"));
    } catch {
      setError(t("ai_error"));
    } finally {
      setBusy(false);
    }
  }
  function close() {
    dialog.current?.close();
  }
  return (
    <>
      <button
        type="button"
        className="chip stryt-ai-trigger"
        onClick={() => dialog.current?.showModal()}
        aria-label={t("ai_title")}
      >
        ✦ {apply ? t("ai_create") : "AI"}
      </button>
      <dialog
        ref={dialog}
        className="stryt-ai"
        aria-label={t("ai_title")}
        onClose={() => {
          setImages([]);
          setConsent(false);
          setError("");
        }}
      >
        <header>
          <strong>✦ STRYT AI</strong>
          <button type="button" className="chip" onClick={close}>
            {t("close_word")}
          </button>
        </header>
        <div className="col gap-12">
          <h2>{apply ? t("ai_create") : t("ai_title")}</h2>
          <div className="row gap-6" style={{ flexWrap: "wrap" }}>
            <button
              type="button"
              className="chip"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await history("load");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t("ai_resume")}
            </button>
            <button
              type="button"
              className="chip"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await history("delete");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t("ai_forget")}
            </button>
          </div>
          {turns.map((
            { prompt: q, draft: d, records: rows, cards: links },
            i,
          ) => (
            <section key={i}>
              <b>{q}</b>
              <p>{d.answer}</p>
              {apply && (
                <p>
                  {[d.name, d.category, d.description].filter(Boolean).join(
                    "\n",
                  )}
                </p>
              )}
              {d.suggestions && <p>{d.suggestions}</p>}
              {apply && (
                <p>
                  {[
                    d.address,
                    d.city,
                    d.pin,
                    d.hours,
                    d.radius ? d.radius + " km" : "",
                    d.price ? "₹" + d.price : "",
                  ].filter(Boolean).join(" · ")}
                </p>
              )}
              {d.items && <p>{d.items}</p>}
              {links?.map((c) => (
                <button
                  className="ai-match"
                  key={c.path}
                  type="button"
                  onClick={() => {
                    close();
                    nav(c.path);
                  }}
                >
                  {c.name} {c.km != null ? " · " + c.km.toFixed(1) + " km" : ""}
                  {" "}
                  ›
                </button>
              ))}
              {links && !links.length && <p>{t("ai_empty")}</p>}
              {rows && d.period && <b>{d.period} · IST</b>}
              {rows && <p>{rows.join("\n") || t("ai_empty")}</p>}
              <button
                type="button"
                className="chip"
                onClick={() =>
                  void copyText(
                    [d.answer, d.description, d.items].filter(Boolean).join(
                      "\n",
                    ),
                  )}
              >
                {t("ai_copy")}
              </button>
              <button
                type="button"
                disabled={busy}
                className="chip"
                onClick={() => setPrompt(q)}
              >
                {t("ai_repeat")}
              </button>
              <button
                type="button"
                className="chip"
                disabled={busy}
                onClick={() => void report(d)}
              >
                {t("ai_report")}
              </button>
            </section>
          ))}
          {last?.items && seller && id && (
            <CatalogReview
              key={generation}
              target={id}
              kind={mode}
              items={last.items}
            />
          )}
          {last && apply && (last.name || last.description || last.category) &&
            (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => {
                  apply(
                    last,
                    categories.find((c) => c.name === last.category)?.id,
                  );
                  close();
                }}
              >
                {t("ai_apply")}
              </button>
            )}
          {!apply && link && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                close();
                nav(link, {
                  state: link === "/search"
                    ? { aiQuery: last?.query.slice(0, 80) }
                    : undefined,
                });
              }}
            >
              {t("ai_open")} ·{" "}
              {link === "/search" ? last?.query : link.split("/").pop()}
            </button>
          )}
          <textarea
            className="input"
            rows={3}
            value={prompt}
            maxLength={1800}
            disabled={busy}
            onChange={(e) => setPrompt(e.target.value)}
            aria-label={t("ai_title")}
            placeholder={apply ? t("ai_example") : t("ai_ask")}
          />
          {(apply || seller) && (
            <label>
              {t("ai_photos")} ({images.length}/5)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                disabled={busy}
                onChange={async (e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  setImages([]);
                  setError("");
                  setBusy(true);
                  try {
                    if (files.length > 5) throw Error("PHOTO");
                    const next: string[] = [];
                    for (const file of files) {
                      next.push(await encodePhoto(file));
                    }
                    if (dialog.current?.open) setImages(next);
                  } catch {
                    setError(t("ai_photos"));
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </label>
          )}
          {images.length > 0 && (
            <div>
              {images.map((image, i) => (
                <button
                  type="button"
                  key={i}
                  aria-label={t("ai_remove")}
                  disabled={busy}
                  onClick={() => setImages(images.filter((_, j) => i !== j))}
                >
                  <img
                    alt=""
                    width={48}
                    src={"data:image/jpeg;base64," + image}
                  />{" "}
                  ×
                </button>
              ))}
            </div>
          )}
          <label className="small">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />{" "}
            {t("ai_consent")}
          </label>
          <label className="small">
            <input
              type="checkbox"
              checked={remember}
              disabled={busy}
              onChange={(e) => setRemember(e.target.checked)}
            />{" "}
            {t("ai_remember")}
          </label>
          {notice && <div role="status">{notice}</div>}
          {error && <div role="alert">{error}</div>}
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !consent || (!prompt.trim() && !images.length)}
            onClick={() => void send()}
          >
            {busy ? "…" : t("ai_send")}
          </button>
          <button
            type="button"
            className="chip"
            disabled={busy}
            onClick={() => {
              setTurns([]);
              setPrompt("");
              setImages([]);
              setError("");
            }}
          >
            {t("ai_clear")}
          </button>
          <div ref={bottom} />
        </div>
      </dialog>
    </>
  );
}
