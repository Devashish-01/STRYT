// Shared date and day helpers for the regular-visit screens (ISSUE-050).
import { useI18n } from "@/lib/i18n";

/** Today in India time as YYYY-MM-DD (the server checks dates in India time). */
export function istTodayISO(now = new Date()): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2026-12-21" → "21 Dec" without a time-zone shift. */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function useWeekdaysLabel() {
  const { t } = useI18n();
  return (days: number[]) => {
    const set = [...new Set(days)];
    const has = (list: number[]) => list.every((d) => set.includes(d));
    if (set.length === 7) return t("rv_every_day");
    if (set.length === 5 && has([1, 2, 3, 4, 5])) return t("rv_mon_fri");
    if (set.length === 6 && has([1, 2, 3, 4, 5, 6])) return t("rv_mon_sat");
    return set
      .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
      .map((d) => t(`rv_d${d}`))
      .join(", ");
  };
}
