import { createPortal } from "react-dom";
import {
  ArrowRight,
  Calendar,
  ChartBar,
  Check,
  ChevronRight,
  Copy,
  DotsThree,
  Flag,
  ImageIcon,
  Info,
  MapPin,
  Package,
  Repeat,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  X,
} from "@/components/Icons";
import {
  consentPreference,
  guideDraft,
  overview,
  paragraphs,
  suggestions,
} from "./experience";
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
  const { user } = useApp();
  const nav = useNavigate();
  const { radiusKm } = useViewerRadius();
  const scope = id ? mode + ":" + id : mode;
  const [remember, setRemember] = useState(false);
  const [notice, setNotice] = useState("");
  const [generation, setGeneration] = useState(0);
  const inflight = useRef(false);
  const latest = useRef<HTMLElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const [settings, showSettings] = useState(false);
  const [waiting, setWaiting] = useState("");
  const [reported, setReported] = useState<Draft>();
  const [copied, setCopied] = useState<Draft>();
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
  const contextKey = apply ? "profile" : seller ? "seller" : "customer";
  const guideKey = apply ? "profile" : mode;
  const [confirmDelete, askDelete] = useState(false);
  const [help, setHelp] = useState(false);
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
        [
          p.serviceName || p.targetName,
          p.visitTime,
          t(`rv_status_${p.status}`, p.status),
        ].filter(Boolean).join(" · ")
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
          [
            a.packageName || a.targetName,
            a.dateLabel,
            a.timeLabel,
            a.status.replace(/_/g, " ").toLowerCase(),
          ].filter(Boolean)
            .join(" · ")
        );
    }
  }
  function reveal() {
    requestAnimationFrame(() =>
      latest.current?.scrollIntoView({ block: "start" })
    );
  }
  function fill(text: string) {
    setPrompt(text);
    setError("");
    input.current?.focus();
  }
  function reset() {
    setTurns([]);
    setPrompt("");
    setImages([]);
    setError("");
    setNotice("");
    setHelp(false);
    setCopied(undefined);
    setReported(undefined);
  }
  async function send(grant = false, question = prompt) {
    if (
      inflight.current || busy || (!question.trim() && !images.length)
    ) return;
    const query = question.trim();
    const local = !images.length && (query === t("ai_help") || overview(query));
    if (!local && !consent && !grant) {
      fill(query);
      return;
    }
    if (!local && !consent) {
      consentPreference(user.id, true);
      setConsent(true);
    }
    inflight.current = true;
    setWaiting(query || t("ai_attached"));
    setHelp(local);
    reveal();
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const context = turns.filter((x) =>
        !x.draft.answer.startsWith(t(`ai_guide_${guideKey}`))
      ).slice(-3).map(
        (x) => [
          x.prompt,
          x.draft.answer,
          ...(apply
            ? [x.draft.name, x.draft.description, x.draft.category]
            : []),
        ],
      ).flat().join("\n").slice(-1800);
      const { data, error: failure } = local
        ? { data: guideDraft(t(`ai_guide_${guideKey}`)), error: null }
        : await getSupabase().functions.invoke(
          "stryt-ai",
          {
            body: {
              mode,
              target: id,
              lang,
              consent: consent || grant,
              images,
              categories: categories.map((c) => c.name).slice(0, 150),
              prompt: query,
              context,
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
        prompt: query || t("ai_attached"),
        draft,
        records: rows,
        cards: links,
      }];
      setTurns(next);
      setGeneration((g) => g + 1);
      setImages([]);
      setWaiting("");
      reveal();
      if (remember) await history("save", next);
      setPrompt("");
    } catch {
      setError(t("ai_error"));
    } finally {
      setWaiting("");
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
      setReported(d);
      setNotice(t("ai_sent"));
    } catch {
      setError(t("ai_error"));
    } finally {
      setBusy(false);
    }
  }
  function close() {
    dialog.current?.close();
  }

  const intro = !turns.length && !waiting;
  const icons = apply
    ? [Store, Package, Info]
    : seller
    ? [Calendar, ChartBar, Package]
    : [MapPin, Calendar, Store];
  const choices = (
    <div className="ai-choices">
      {suggestions[mode].map((key, i) => {
        const Icon = icons[i], text = t(`ai_${key}`);
        return (
          <button
            type="button"
            key={key}
            disabled={busy}
            onClick={() => {
              if (!consent || images.length || prompt.trim() || apply) {
                fill(text);
              } else void send(false, text);
            }}
          >
            <span>
              <Icon size={19} />
            </span>
            {text}
            <ArrowRight size={17} />
          </button>
        );
      })}
    </div>
  );
  const localQuestion = !images.length &&
    (overview(prompt) || prompt.trim() === t("ai_help"));
  const canSend = !!(prompt.trim() || images.length) && !busy;
  const ask = !consent && !localQuestion && !!(prompt.trim() || images.length);
  async function runHistory(op: "load" | "delete") {
    if (busy) return;
    setBusy(true);
    showSettings(false);
    setHelp(false);
    try {
      await history(op);
      reveal();
    } finally {
      setBusy(false);
    }
  }
  const brand = (
    <img
      className="ai-symbol"
      src="/icon-192.png"
      alt=""
      width="32"
      height="32"
    />
  );
  return (
    <>
      <button
        type="button"
        className={"stryt-ai-trigger " +
          (apply ? "ai-create" : seller ? "ai-console" : "ai-home")}
        aria-haspopup="dialog"
        aria-label={apply ? t("ai_create") : t("ai_title")}
        onClick={() => {
          setConsent(consentPreference(user.id));
          askDelete(false);
          showSettings(false);
          dialog.current?.showModal();
          reveal();
        }}
      >
        <Sparkles size={18} weight="fill" />
        {apply ? t("ai_create") : seller ? t("ai_title") : "STRYT AI"}
        {seller && <small>{t("ai_seller_entry")}</small>}
        {(apply || seller) && <ChevronRight size={16} />}
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className="stryt-ai"
          aria-label={t("ai_title")}
          onCancel={(e) => {
            if (settings) {
              e.preventDefault();
              showSettings(false);
            }
          }}
          onClose={() => {
            setImages([]);
            setError("");
            setNotice("");
            showSettings(false);
          }}
          onClick={(e) => {
            if (e.target === dialog.current) close();
          }}
        >
          <div className="ai-shell">
            <header className="ai-bar">
              {brand}
              <strong>STRYT AI</strong>
              <button
                type="button"
                className="ai-icon"
                title={t("ai_options")}
                aria-label={t("ai_options")}
                aria-expanded={settings}
                onClick={() => {
                  askDelete(false);
                  showSettings(!settings);
                }}
              >
                <DotsThree size={23} weight="bold" />
              </button>
              <button
                type="button"
                className="ai-icon"
                title={t("close_word")}
                aria-label={t("close_word")}
                onClick={close}
              >
                <X size={19} />
              </button>
            </header>
            {settings && (
              <div className="ai-settings">
                <strong>{t("ai_options")}</strong>
                <label>
                  <input
                    type="checkbox"
                    checked={remember}
                    disabled={busy}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  {t("ai_remember")}
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runHistory("load")}
                >
                  {t("ai_resume")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    reset();
                    showSettings(false);
                  }}
                >
                  {t("ai_clear")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    confirmDelete ? void runHistory("delete") : askDelete(true)}
                >
                  {t(confirmDelete ? "ai_delete_confirm" : "ai_forget")}
                </button>
                {consent && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      consentPreference(user.id, false);
                      setConsent(false);
                      showSettings(false);
                    }}
                  >
                    {t("ai_revoke")}
                  </button>
                )}
                <a
                  href="/legal/privacy-policy"
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("ai_privacy")}
                </a>
              </div>
            )}
            <div className="ai-thread" hidden={settings} role="log" aria-live="polite">
              {intro && (
                <div className="ai-welcome">
                  <div className="ai-emblem">
                    <Sparkles size={31} weight="fill" />
                  </div>
                  <h2>{t(`ai_intro_${mode}`)}</h2>
                  <p>{t(`ai_sub_${contextKey}`)}</p>
                  {choices}
                  <button
                    className="ai-help"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      fill(t("ai_help"));
                      if (!images.length) void send(false, t("ai_help"));
                    }}
                  >
                    {t("ai_help")} <ChevronRight size={14} />
                  </button>
                </div>
              )}
              {turns.map(
                ({ prompt: q, draft: d, records: rows, cards: links }, i) => {
                  const newest = i === turns.length - 1;
                  const profile = apply &&
                    [
                      d.name,
                      d.category,
                      d.description,
                      [d.address, d.city, d.pin].filter(Boolean).join(", "),
                      d.hours,
                      d.radius ? d.radius + " km" : "",
                      d.price ? "₹" + d.price : "",
                    ].filter(Boolean);
                  return (
                    <article
                      className="ai-turn"
                      ref={newest && !waiting ? latest : null}
                      key={i}
                    >
                      <div className="ai-question">{q}</div>
                      <div className="ai-answer">
                        <div className="ai-byline">
                          <Sparkles size={16} weight="fill" /> STRYT AI
                        </div>
                        {paragraphs(d.answer).map((line, j) => (
                          /^[1-9]\.\s/.test(line) ? <p key={j} className="ai-step"><b>{line[0]}</b><span>{line.slice(3)}</span></p> : <p key={j}>{line}</p>
                        ))}
                        {profile && !!profile.length && (
                          <div className="ai-data">
                            <strong>{t("ai_review_draft")}</strong>
                            {profile.map((value, j) => (
                              <div key={j}>{value}</div>
                            ))}
                          </div>
                        )}
                        {d.items && (!seller || !newest) && (
                          <div className="ai-data">
                            {d.items.split(/\n|,\s*(?=[^,|]+\|)/).map(
                              (item, j) => {
                                const [name, price] = item.split("|");
                                return (
                                  <div key={j}>
                                    {name}
                                    {price && <b>₹{price}</b>}
                                  </div>
                                );
                              },
                            )}
                          </div>
                        )}
                        {d.suggestions && (
                          <p className="ai-hint">{d.suggestions}</p>
                        )}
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
                            <MapPin size={18} />
                            <b>{c.name}</b>
                            {c.km != null ? c.km.toFixed(1) + " km" : ""}
                            <ChevronRight size={16} />
                          </button>
                        ))}
                        {rows && d.period &&
                          ["today", "tomorrow", "week", "month"].includes(
                            d.period,
                          ) && (
                          <small className="ai-hint">
                            {t(`ai_period_${d.period}`)} · IST
                          </small>
                        )}
                        {rows && rows.length > 0 && (
                          <div className="ai-data">
                            {rows.map((line, j) => {
                              const parts = line.split(" · ");
                              const suffix = parts.length > 1
                                ? parts.pop()
                                : undefined;
                              return (
                                <div key={j}>
                                  <span>{parts.join(" · ")}</span>
                                  {suffix && <b>{suffix}</b>}
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {(links?.length === 0 || rows?.length === 0) && (
                          <p className="ai-hint">{t("ai_empty")}</p>
                        )}
                        {newest && !waiting && (
                          <>
                            {last?.items && seller && id && (
                              <CatalogReview
                                key={generation}
                                target={id}
                                kind={mode}
                                items={last.items}
                              />
                            )}
                            {apply && profile && !!profile.length && (
                              <button
                                type="button"
                                className="ai-go"
                                disabled={busy}
                                onClick={() => {
                                  apply(
                                    d,
                                    categories.find((c) =>
                                      c.name === d.category
                                    )?.id,
                                  );
                                  close();
                                }}
                              >
                                {t("ai_apply")} <ArrowRight size={17} />
                              </button>
                            )}
                            {!apply && link && (
                              <button
                                type="button"
                                className="ai-go"
                                onClick={() => {
                                  close();
                                  nav(link, {
                                    state: link === "/search"
                                      ? { aiQuery: d.query.slice(0, 80) }
                                      : undefined,
                                  });
                                }}
                              >
                                {t(`ai_open_${d.action}`)}{" "}
                                <ArrowRight size={17} />
                              </button>
                            )}
                            {help && choices}
                          </>
                        )}
                        <div className="ai-actions">
                          <button
                            type="button"
                            className="ai-icon"
                            aria-label={t("ai_copy")}
                            title={t("ai_copy")}
                            onClick={async () => {
                              if (
                                await copyText(
                                  [d.answer, d.description, d.items].filter(
                                    Boolean,
                                  ).join("\n"),
                                )
                              ) setCopied(d);
                            }}
                          >
                            {copied === d
                              ? <Check size={16} />
                              : <Copy size={16} />}
                          </button>
                          <button
                            type="button"
                            className="ai-icon"
                            disabled={busy}
                            aria-label={t("ai_repeat")}
                            title={t("ai_repeat")}
                            onClick={() => fill(q)}
                          >
                            <Repeat size={17} />
                          </button>
                          <button
                            type="button"
                            disabled={busy || reported === d}
                            title={t("ai_report")}
                            onClick={() => void report(d)}
                          >
                            <Flag size={15} />
                            {reported === d ? t("ai_sent") : t("ai_report")}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                },
              )}
              {waiting && (
                <article className="ai-turn" ref={latest}>
                  <div className="ai-question">{waiting}</div>
                  <div role="status" className="ai-byline ai-wait">
                    <Sparkles size={16} />
                    {t("ai_wait")}
                  </div>
                </article>
              )}
            </div>
            <footer className="ai-foot" hidden={settings}>
              {notice && <div role="status">{notice}</div>}
              {error && <div role="alert">{error}</div>}
              {!!images.length && (
                <div className="ai-attachments">
                  {images.map((image, i) => (
                    <button
                      type="button"
                      key={i}
                      aria-label={t("ai_remove")}
                      disabled={busy}
                      onClick={() =>
                        setImages(images.filter((_, j) => j !== i))}
                    >
                      <img alt="" src={"data:image/jpeg;base64," + image} />
                      <X size={14} />
                    </button>
                  ))}
                </div>
              )}
              {ask && (
                <div className="ai-consent">
                  <ShieldCheck size={17} />
                  <span>
                    {t("ai_consent")}{" "}
                    <a
                      href="/legal/privacy-policy"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("ai_privacy")}
                    </a>
                  </span>
                </div>
              )}
              <div className="ai-composer">
                {(apply || seller) && (
                  <>
                    <button
                      type="button"
                      className="ai-icon"
                      title={t("ai_photos")}
                      aria-label={t("ai_photos")}
                      disabled={busy}
                      onClick={() => upload.current?.click()}
                    >
                      <ImageIcon size={22} />
                    </button>
                    <input
                      type="file"
                      hidden
                      ref={upload}
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      disabled={busy}
                      onChange={async (e) => {
                        const files = Array.from(e.target.files ?? []);
                        e.target.value = "";
                        setError("");
                        setBusy(true);
                        try {
                          if (files.length + images.length > 5) {
                            throw Error("PHOTO");
                          }
                          const next: string[] = [];
                          for (const file of files) {
                            next.push(await encodePhoto(file));
                          }
                          if (dialog.current?.open) {
                            setImages([...images, ...next]);
                          }
                        } catch {
                          setError(t("ai_photos"));
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                  </>
                )}
                <textarea
                  ref={input}
                  rows={1}
                  value={waiting ? "" : prompt}
                  maxLength={1800}
                  disabled={busy}
                  aria-label={t("ai_title")}
                  placeholder={apply ? t("ai_example") : t("ai_placeholder")}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" && !e.shiftKey &&
                      !e.nativeEvent.isComposing && !ask
                    ) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    setError("");
                  }}
                />
                <button
                  type="button"
                  className="ai-send"
                  aria-label={ask ? t("ai_agree") : t("ai_send")}
                  disabled={!canSend}
                  onClick={() => void send(ask)}
                >
                  {ask ? t("ai_agree") : <Send size={18} weight="fill" />}
                </button>
              </div>
              {!ask && <small>{t("ai_notice")}</small>}
            </footer>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
