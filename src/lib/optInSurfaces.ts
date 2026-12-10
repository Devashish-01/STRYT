/**
 * Opt-in surfaces: rows for features most people never use (PG stay, queues, street deals)
 * appear only for someone who has used them — fewer dead rows for everyone else.
 *
 * The server answers "what does this person use?" in one call (`my_engagement_summary`,
 * migration 20261209020000). A row hidden here is never unreachable: settings and profile
 * search still find it, and deep links still open it.
 */

export interface EngagementSummary {
  hasStay: boolean;
  hasStayInvite: boolean;
  hasQueues: boolean;
  hasAgreements: boolean;
}

export type OptInSurface = "stay" | "queues" | "agreements";

/**
 * Should this surface's row be listed? `summary` is null while loading, for guests, and when
 * the call fails (e.g. before the migration is applied): then everything shows, exactly as it
 * did before this gate existed — a slow or broken call must never hide a resident's rent.
 */
export function showOptIn(surface: OptInSurface, summary: EngagementSummary | null | undefined): boolean {
  if (!summary) return true;
  switch (surface) {
    case "stay":
      return summary.hasStay || summary.hasStayInvite;
    case "queues":
      return summary.hasQueues;
    case "agreements":
      return summary.hasAgreements;
  }
}

/** Should Home / Profile fetch PG stay data at all? Unknown → yes (pre-gate behaviour). */
export function needsPgData(summary: EngagementSummary | null | undefined): boolean {
  return showOptIn("stay", summary);
}

export const ENGAGEMENT_CHANGED_EVENT = "stryt:engagement-changed";

/**
 * Call after a first use of an opt-in feature (joined a queue, accepted a PG invite, a deal was
 * agreed) so the summary refetches and the feature's row appears without a reload. An event,
 * not a cache import, so services can call it without depending on React hooks.
 */
export function notifyEngagementChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(ENGAGEMENT_CHANGED_EVENT));
}
