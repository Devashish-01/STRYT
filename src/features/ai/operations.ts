import type { Draft } from "./assistantTools";
import type { AppointmentRecord } from "@/types/console";

export type MenuRow = { name: string; price: string };
export function menuRows(items: string): MenuRow[] {
  return items.split(/\r?\n|[,;]\s*(?=[^|,;\n]+\|)/).filter((s) => s.trim())
    .slice(0, 20).map((line) => {
      const [name, raw = "", extra] = line.split("|");
      const value = raw.replace(/^\s*(?:₹|INR)\s*/i, "").trim();
      return {
        name: name.trim(),
        price: extra === undefined && /^\d+$/.test(value) ? value : "",
      };
    });
}
export function checkedMenu(rows: MenuRow[]) {
  const names = new Set<string>();
  if (!rows.length || rows.length > 20) throw Error("MENU");
  return rows.map((row) => {
    const name = row.name.trim(), price = Number(row.price);
    if (
      !name || name.length > 100 || names.has(name.toLowerCase()) ||
      !/^\d+$/.test(row.price) || price <= 0 || price > 1000000
    ) throw Error("MENU");
    names.add(name.toLowerCase());
    return { name, price };
  });
}

export function inPeriod(
  iso: string,
  period: string | undefined,
  now = Date.now(),
) {
  const day = (ts: number) => Math.floor((ts + 19800000) / 86400000);
  const at = day(Date.parse(iso)), today = day(now);
  switch (period) {
    case "today":
      return at === today;
    case "tomorrow":
      return at === today + 1;
    case "week": {
      const monday = today - (today + 3) % 7;
      return at >= monday && at < monday + 7;
    }
    case "month":
      return new Date(at * 86400000).toISOString().slice(0, 7) ===
        new Date(today * 86400000).toISOString().slice(0, 7);
    default:
      return true;
  }
}
export function matchingRows(rows: AppointmentRecord[], d: Draft) {
  return rows.filter((a) =>
    inPeriod(a.scheduledForISO, d.period) &&
    (!d.filter || d.filter === a.status || d.filter === a.paymentStatus)
  );
}
export function paidTotal(rows: AppointmentRecord[]) {
  return rows.reduce(
    (sum, a) =>
      sum +
      (a.paymentStatus === "PAID" && a.paymentAmount != null
        ? Number(a.paymentAmount)
        : 0),
    0,
  );
}
export function privateTranscript(turns: { prompt: string; draft: Draft }[]) {
  // Never retain result cards, appointment data, photos or server tickets.
  return turns.slice(-10).map(({ prompt, draft }) => ({
    prompt,
    draft: { ...draft },
  }));
}
