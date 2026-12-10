import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { copyText } from "@/lib/clipboard";
import { formatDayNo } from "@/lib/dayNumber";

/**
 * The customer's number at a shop for the day (#7), plus — optionally — which of their
 * orders that day this is and the permanent order code (tap to copy).
 *
 * Renders nothing for rows without a number (only possible before migration
 * 20261209010000 is applied), so screens can drop it in unconditionally.
 */
export function DayNumberBadge({
  dayNo,
  daySeq,
  orderCode,
  size = "md",
}: {
  dayNo?: number | null;
  daySeq?: number | null;
  orderCode?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const { showToast } = useApp();
  const { t, tf } = useI18n();
  const label = formatDayNo(dayNo);
  if (!label && !orderCode) return null;

  const fontSize = size === "lg" ? 22 : size === "md" ? 16 : 13;

  return (
    <div className="row wrap gap-6 center-v">
      {label && (
        <span
          className="bold"
          aria-label={tf("dayno_customer_aria", { n: dayNo ?? "" })}
          style={{
            fontSize,
            lineHeight: 1,
            padding: size === "lg" ? "8px 12px" : "5px 9px",
            borderRadius: 10,
            background: "var(--brand-600)",
            color: "var(--white)",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {label}
        </span>
      )}
      {typeof daySeq === "number" && daySeq > 1 && (
        <span className="badge badge-purple" style={{ fontSize: 10 }}>
          {tf("dayno_seq", { n: daySeq })}
        </span>
      )}
      {orderCode && (
        <button
          type="button"
          className="tiny"
          onClick={async (e) => {
            e.stopPropagation();
            const ok = await copyText(orderCode);
            showToast(ok ? tf("dayno_copied", { code: orderCode }) : orderCode);
          }}
          aria-label={`${t("dayno_order_id")} ${orderCode}`}
          style={{
            border: "1px solid var(--line)",
            background: "var(--surface)",
            borderRadius: 8,
            padding: "3px 7px",
            color: "var(--ink-600)",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
            letterSpacing: 0.5,
            cursor: "copy",
          }}
        >
          {orderCode}
        </button>
      )}
    </div>
  );
}
