import { mergeUniqueStories } from "@/lib/profileGrid";
import type { PublicUser, Story } from "@/types";

export type PublicProfileTabKey = "posts" | "asks" | "badges";

export interface ProfileImprovementItem {
  id: "handle" | "area" | "highlights" | "posts";
  to: string;
  labelKey:
    | "pub_ig_tip_handle"
    | "pub_ig_tip_area"
    | "pub_ig_tip_highlight"
    | "pub_ig_tip_post";
  ctaKey:
    | "pub_ig_tip_handle_cta"
    | "pub_ig_tip_area_cta"
    | "pub_ig_tip_highlight_cta"
    | "pub_ig_tip_post_cta";
}

/** Resolve `?tab=` URL search param safely to one of the 3 public profile tabs. */
export function publicProfileTabFromParam(value: string | null): PublicProfileTabKey {
  return value === "asks" || value === "badges" ? value : "posts";
}

/** Keep posts visible to visitors (hide posts where `showOnProfile === false`), while self always sees all posts. */
export function filterVisiblePublicPosts<T extends { showOnProfile?: boolean }>(
  posts: T[],
  isSelf: boolean
): T[] {
  return isSelf ? posts : posts.filter((p) => p.showOnProfile !== false);
}

/** Count visible posts + deduplicated live stories/highlights shown in the public header. */
export function countPublicProfilePosts(
  posts: { showOnProfile?: boolean }[],
  activeStories: Story[],
  highlights: Story[],
  isSelf: boolean
): number {
  const visiblePosts = filterVisiblePublicPosts(posts, isSelf);
  return visiblePosts.length + mergeUniqueStories(activeStories, highlights).length;
}

/**
 * Identify actionable profile gaps when an owner previews their own public profile
 * (`/u/:id`) so they can directly polish how neighbors see them.
 */
export function buildProfileImprovements({
  user,
  visiblePostsCount,
  highlightsCount,
}: {
  user: Pick<PublicUser, "alias" | "area">;
  visiblePostsCount: number;
  highlightsCount: number;
}): ProfileImprovementItem[] {
  const tips: ProfileImprovementItem[] = [];
  if (!user.alias) {
    tips.push({
      id: "handle",
      to: "/profile/edit",
      labelKey: "pub_ig_tip_handle",
      ctaKey: "pub_ig_tip_handle_cta",
    });
  }
  if (!user.area?.trim()) {
    tips.push({
      id: "area",
      to: "/profile/edit",
      labelKey: "pub_ig_tip_area",
      ctaKey: "pub_ig_tip_area_cta",
    });
  }
  if (highlightsCount === 0) {
    tips.push({
      id: "highlights",
      to: "/story/new",
      labelKey: "pub_ig_tip_highlight",
      ctaKey: "pub_ig_tip_highlight_cta",
    });
  }
  if (visiblePostsCount === 0) {
    tips.push({
      id: "posts",
      to: "/community/new",
      labelKey: "pub_ig_tip_post",
      ctaKey: "pub_ig_tip_post_cta",
    });
  }
  return tips;
}
