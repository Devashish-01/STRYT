/**
 * Daily customer numbers (#7) and permanent order codes (ST-XXXXXX).
 *
 * The database assigns both (migration 20261209010000): each shop numbers its customers
 * from #1 every day at midnight India time, a customer keeps one number per shop per day
 * across all their orders and queue tokens there, and every order also has a permanent
 * code because #7 repeats daily. This module only formats and matches them.
 */

/** "#7", or "" when the row predates the migration / is unsaved. */
export function formatDayNo(dayNo: number | null | undefined): string {
  return typeof dayNo === "number" && dayNo > 0 ? `#${dayNo}` : "";
}

/** India-time calendar day (YYYY-MM-DD), the same day boundary the database uses. */
export function indiaBusinessDate(at: Date = new Date()): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/**
 * Does a typed query match this order? Accepts "7", "#7", an order code with or without
 * "ST-", and forgives O/0, I/L/1 and U/V typos in codes (the code alphabet has no I, L, O, U).
 */
export function matchesOrderQuery(
  order: { dayNo?: number | null; orderCode?: string | null },
  rawQuery: string,
): boolean {
  const q = rawQuery.trim().toUpperCase().replace(/\s+/g, "");
  if (!q) return false;

  const asNumber = q.replace(/^#/, "");
  if (/^\d+$/.test(asNumber) && asNumber.length <= 4) {
    return order.dayNo === Number(asNumber);
  }

  if (!order.orderCode) return false;
  const norm = (s: string) =>
    s.toUpperCase().replace(/^ST-?/, "").replace(/-/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V");
  const needle = norm(q);
  return needle.length >= 3 && norm(order.orderCode).includes(needle);
}

/**
 * UPI transaction note. Shops see this line in their UPI app's credit list, so the number
 * goes first. UPI apps truncate notes around 50 characters; this stays well under.
 */
export function upiOrderNote(opts: { dayNo?: number | null; orderCode?: string | null; fallback: string }): string {
  const parts = ["STRYT", formatDayNo(opts.dayNo), opts.orderCode ?? ""].filter(Boolean);
  return parts.length > 1 ? parts.join(" ") : opts.fallback.slice(0, 50);
}
