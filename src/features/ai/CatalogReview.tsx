import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { getSupabase } from "@/lib/supabaseClient";
import { requireMarketplaceEntry } from "@/services/marketplace/catalogService";
import { bustBusinessGetCache } from "@/services/marketplace/businessService";
import { bustProviderGetCache } from "@/services/marketplace/providerService";
import { checkedMenu, menuRows } from "./operations";

type Preview = {
  ticket: string;
  changes: {
    id: string | null;
    name: string;
    before: number | null;
    price: number;
  }[];
};
export default function CatalogReview(
  { items, kind, target }: { items: string; kind: string; target: string },
) {
  const { t } = useI18n();
  const [rows, setRows] = useState(() => menuRows(items));
  const [preview, setPreview] = useState<Preview>();
  const [done, setDone] = useState(false);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function submit() {
    if (lock.current || done) return;
    lock.current = true;
    setBusy(true);
    setError(false);
    try {
      const sb = getSupabase();
      if (preview) {
        const { error, data } = await sb.rpc("ai_catalog_confirm", {
          p_ticket: preview.ticket,
        });
        if (error || data !== preview.changes.length) throw Error("STALE");
        if (kind === "business") bustBusinessGetCache(target);
        else bustProviderGetCache(target);
        setDone(true);
      } else {
        const clean = checkedMenu(rows);
        await Promise.all(
          clean.map(({ name }) => requireMarketplaceEntry({ name })),
        );
        const { error, data } = await sb.rpc("ai_catalog_preview", {
          p_kind: kind,
          p_target: target,
          p_items: clean,
        });
        if (error || !data) throw Error("INVALID");
        setPreview(data as unknown as Preview);
      }
    } catch {
      setError(true);
      setPreview(undefined);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  if (done) return <p role="status">{t("ai_saved")}</p>;
  return (
    <section className="ai-menu">
      <strong>{t("ai_catalog")}</strong>
      <p>{t("ai_review_note")}</p>
      {preview
        ? preview.changes.map((row) => (
          <p key={row.name}>
            {row.name} · {row.before === null ? t("ai_new") : "₹" + row.before}
            {" "}
            → ₹{row.price}
          </p>
        ))
        : rows.map((row, i) => (
          <div className="row gap-6" key={i}>
            <input
              className="input"
              aria-label={t("ai_item")}
              maxLength={100}
              disabled={busy}
              value={row.name}
              onChange={(e) =>
                setRows(
                  rows.map((r, k) =>
                    k === i ? { ...r, name: e.target.value } : r
                  ),
                )}
            />
            <input
              className="input"
              style={{ maxWidth: 90 }}
              aria-label={t("ai_price")}
              placeholder="₹"
              inputMode="numeric"
              disabled={busy}
              value={row.price}
              onChange={(e) =>
                setRows(
                  rows.map((r, k) =>
                    k === i ? { ...r, price: e.target.value } : r
                  ),
                )}
            />
            <button
              type="button"
              disabled={busy}
              aria-label={t("ai_delete_row")}
              onClick={() => setRows(rows.filter((_, k) => k !== i))}
            >
              ×
            </button>
          </div>
        ))}
      {error && <p role="alert">{t("ai_check_menu")}</p>}
      {preview
        ? (
          <button
            type="button"
            className="chip"
            disabled={busy}
            onClick={() => setPreview(undefined)}
          >
            {t("cancel")}
          </button>
        )
        : rows.length < 20 && (
          <button
            type="button"
            className="chip"
            disabled={busy}
            onClick={() => setRows([...rows, { name: "", price: "" }])}
          >
            + {t("ai_item")}
          </button>
        )}
      <button
        type="button"
        className="btn btn-primary"
        disabled={busy || !rows.length}
        onClick={() => void submit()}
      >
        {preview ? t("ai_confirm_prices") : t("ai_review")}
      </button>
    </section>
  );
}
