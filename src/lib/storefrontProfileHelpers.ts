import type { Business, Provider, Story } from "@/types";

export interface StorefrontStatItem {
  id: string;
  value: string;
  label: string;
  tabTarget?: string;
}

/**
 * Split `socialService.activeFor()` rows into live (non-expired) stories for
 * the `AvatarRing` ring vs permanent Highlights for the horizontal strip.
 */
export function splitLiveAndHighlightedStories(
  stories: Story[],
  nowMs = Date.now()
): { liveStories: Story[]; highlights: Story[] } {
  const liveStories: Story[] = [];
  const highlights: Story[] = [];
  for (const s of stories) {
    const expMs = s.expiresAt ? Date.parse(s.expiresAt) : NaN;
    if (!Number.isNaN(expMs) && expMs > nowMs) {
      liveStories.push(s);
    }
    if (s.isHighlighted) {
      highlights.push(s);
    }
  }
  return { liveStories, highlights };
}

/** Format compact pay label for the unified 3-slot storefront action bar. */
export function resolveStorefrontPayLabel({
  payableAmount,
  t,
  tf,
}: {
  payableAmount?: number | null;
  t: (k: string) => string;
  tf: (k: string, vars: Record<string, string | number>) => string;
}): string {
  if (typeof payableAmount === "number" && payableAmount > 0) {
    return tf("pay_amount_now", { amount: payableAmount });
  }
  return t("pay_now");
}

/** Build the 3 uniform inline stats for a Business storefront header. */
export function buildBusinessStats(
  business: Pick<Business, "catalog" | "ratingAvg" | "ratingCount">,
  catalogLabel: string,
  galleryCount: number,
  t: (k: string) => string
): StorefrontStatItem[] {
  const reviewWord =
    business.ratingCount === 1 ? t("review_suffix_one") : t("reviews_suffix");
  return [
    {
      id: "catalog",
      value: String(business.catalog.length),
      label: catalogLabel,
      tabTarget: "catalog",
    },
    {
      id: "rating",
      value: business.ratingCount > 0 ? `${business.ratingAvg.toFixed(1)}★` : t("new_word"),
      label:
        business.ratingCount > 0
          ? `${business.ratingCount} ${reviewWord}`
          : t("rating_label"),
      tabTarget: "reviews",
    },
    {
      id: "photos",
      value: String(galleryCount),
      label: t("bon_step_photos"),
      tabTarget: "work",
    },
  ];
}

/** Build the 3 uniform inline stats for a Provider profile header. */
export function buildProviderStats(
  provider: Pick<Provider, "jobsDone" | "ratingAvg" | "ratingCount" | "serviceRadiusKm">,
  t: (k: string) => string
): StorefrontStatItem[] {
  const reviewWord =
    provider.ratingCount === 1 ? t("review_suffix_one") : t("reviews_suffix");
  return [
    {
      id: "jobs",
      value: String(provider.jobsDone),
      label: t("jobs_done_label"),
      tabTarget: "about",
    },
    {
      id: "rating",
      value: provider.ratingCount > 0 ? `${provider.ratingAvg.toFixed(1)}★` : t("new_word"),
      label:
        provider.ratingCount > 0
          ? `${provider.ratingCount} ${reviewWord}`
          : t("rating_label"),
      tabTarget: "reviews",
    },
    {
      id: "area",
      value: `${provider.serviceRadiusKm} km`,
      label: t("service_area_label"),
      tabTarget: "about",
    },
  ];
}

/** Scrolls to the currently visible instance of a responsive section marker (mobile vs desktop). */
export function scrollToVisibleTarget(target: string, block: ScrollLogicalPosition = "start") {
  if (typeof document === "undefined") return;
  const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-sf-scroll="${target}"]`));
  const visible = els.find((el) => el.getClientRects().length > 0);
  visible?.scrollIntoView({ behavior: "smooth", block });
}
