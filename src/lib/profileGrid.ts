import { isAgreementClosed } from "@/lib/machines/agreement";
import { isLiveOrder, isOrderActivity } from "@/lib/orderLists";
import type { Agreement, AppointmentRecord, CommunityPost, MyPgStay, MyQueueEntry, PgPendingInvite, Story } from "@/types";

export type ProfileTabKey = "posts" | "activity" | "saved" | "badges";
export type ProfilePostsFilter = "all" | "visual" | "posts";

export type ProfileGridItem =
  | {
      kind: "story";
      id: string;
      story: Story;
      storyIndex: number;
      isLive: boolean;
      isHighlighted: boolean;
      image: string;
      caption: string;
    }
  | {
      kind: "photo-post" | "text-post";
      id: string;
      post: CommunityPost;
      image?: string;
      mediaCount: number;
      hiddenFromPublic: boolean;
    };

export interface ProfileLiveItem {
  id: string;
  kind: "queue" | "order" | "appointment" | "agreement" | "stay";
  title: string;
  chip: string;
  chipTone: "amber" | "green" | "brand" | "delivery";
  sub: string;
  to: string;
}

export interface ProfileMenuRow {
  id: string;
  label: string;
  hint?: string;
  value?: string;
  badge?: string;
  badgeTone?: "brand" | "amber" | "green" | "red";
  tone?: "default" | "accent" | "danger";
  keywords?: string;
  /** Listed only in search results — an opt-in feature this user hasn't used (see optInSurfaces.ts). */
  searchOnly?: boolean;
  icon?: unknown;
  onClick: () => void;
}

export interface ProfileMenuGroup<T extends ProfileMenuRow = ProfileMenuRow> {
  id: string;
  title: string;
  rows: T[];
}

export function profileTabFromParam(value: string | null): ProfileTabKey {
  return value === "activity" || value === "saved" || value === "badges" ? value : "posts";
}

/**
 * Deduplicate live stories and saved highlights (same order as MyActivity) so
 * story tiles never appear twice in the profile grid.
 */
export function mergeUniqueStories(activeStories: Story[], highlights: Story[]): Story[] {
  const liveIds = new Set(activeStories.map((s) => s.id));
  return [...activeStories.slice().reverse(), ...highlights.filter((h) => !liveIds.has(h.id))];
}

/**
 * Combine the user's community posts and stories/highlights into unified IG grid
 * entries, distinguishing visual tiles (photos/stories) from typographic text tiles.
 */
export function buildProfileGridItems(
  posts: CommunityPost[],
  activeStories: Story[],
  highlights: Story[],
  nowMs = Date.now()
): { items: ProfileGridItem[]; storiesForViewer: Story[] } {
  const storiesForViewer = mergeUniqueStories(activeStories, highlights);

  const storyItems: ProfileGridItem[] = storiesForViewer.map((story, storyIndex) => {
    const isLive = Boolean(story.expiresAt && Date.parse(story.expiresAt) > nowMs);
    return {
      kind: "story",
      id: `story:${story.id}`,
      story,
      storyIndex,
      isLive,
      isHighlighted: Boolean(story.isHighlighted),
      image: story.image,
      caption: story.caption,
    };
  });

  const postItems: ProfileGridItem[] = posts.map((post) => {
    const media = post.media && post.media.length > 0 ? post.media : post.image ? [post.image] : [];
    return {
      kind: media.length > 0 ? "photo-post" : "text-post",
      id: `post:${post.id}`,
      post,
      image: media[0],
      mediaCount: media.length,
      hiddenFromPublic: post.showOnProfile === false,
    };
  });

  return {
    items: [...storyItems, ...postItems],
    storiesForViewer,
  };
}

export function filterProfileGridItems(
  items: ProfileGridItem[],
  filter: ProfilePostsFilter
): ProfileGridItem[] {
  if (filter === "visual") {
    return items.filter((item) => item.kind === "story" || item.kind === "photo-post");
  }
  if (filter === "posts") {
    return items.filter((item) => item.kind === "photo-post" || item.kind === "text-post");
  }
  return items;
}

export function buildProfileLiveItems({
  queues,
  appointments,
  agreements,
  currentUserId,
  pgStays = [],
  pgInvites = [],
}: {
  queues: MyQueueEntry[];
  appointments: AppointmentRecord[];
  agreements: Agreement[];
  currentUserId: string;
  pgStays?: MyPgStay[];
  pgInvites?: PgPendingInvite[];
}): ProfileLiveItem[] {
  const items: ProfileLiveItem[] = [];

  if (pgInvites[0]) {
    items.push({
      id: `pg-inv:${pgInvites[0].residentId}`,
      kind: "stay",
      title: pgInvites[0].businessName,
      chip: "PG Invite",
      chipTone: "brand",
      sub: `Room ${pgInvites[0].roomLabel}`,
      to: "/my-stay",
    });
  } else if (pgStays[0]) {
    items.push({
      id: `pg:${pgStays[0].residentId}`,
      kind: "stay",
      title: pgStays[0].businessName,
      chip: "My PG",
      chipTone: "brand",
      sub: `Room ${pgStays[0].roomLabel}`,
      to: "/my-stay",
    });
  }

  for (const q of queues) {
    if (q.status !== "WAITING" && q.status !== "CALLED") continue;
    items.push({
      id: `q:${q.tokenId}`,
      kind: "queue",
      title: q.businessName,
      chip: q.status === "CALLED" ? "Your turn" : `#${q.position}`,
      chipTone: "amber",
      sub: q.status === "CALLED" ? "Head in now" : `~${q.estWaitMin ?? 0} min wait`,
      to: "/queues",
    });
  }

  for (const apt of appointments) {
    if (!isLiveOrder(apt)) continue;
    const isOrder = isOrderActivity(apt);
    items.push({
      id: `a:${apt.id}`,
      kind: isOrder ? "order" : "appointment",
      title: apt.targetName || apt.packageName || (isOrder ? "Store order" : "Appointment"),
      chip: isOrder ? apt.status.replace(/_/g, " ") : apt.status === "ACCEPTED" ? "Confirmed" : apt.status.replace(/_/g, " "),
      chipTone: isOrder ? "delivery" : "brand",
      sub: apt.packageName || apt.dateLabel || "Live",
      to: isOrder ? "/agreements" : "/appointments",
    });
  }

  for (const ag of agreements) {
    if (isAgreementClosed(ag.status)) continue;
    const otherName = ag.responderUserId === currentUserId ? ag.requesterName : ag.responderName;
    items.push({
      id: `ag:${ag.id}`,
      kind: "agreement",
      title: ag.requestTitle,
      chip: ag.status === "PENDING" ? "Confirm" : "Active",
      chipTone: "green",
      sub: `with ${otherName}`,
      to: `/agreement/${ag.id}`,
    });
  }

  return items;
}

export function filterProfileMenuGroups<T extends ProfileMenuRow>(
  groups: ProfileMenuGroup<T>[],
  query: string
): ProfileMenuGroup<T>[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    if (!groups.some((g) => g.rows.some((r) => r.searchOnly))) return groups;
    return groups
      .map((group) => ({ ...group, rows: group.rows.filter((row) => !row.searchOnly) }))
      .filter((group) => group.rows.length > 0);
  }
  const terms = q.split(/\s+/).filter(Boolean);

  return groups
    .map((group) => {
      const groupHit = group.title.toLowerCase().includes(q);
      const rows = groupHit
        ? group.rows
        : group.rows.filter((row) => {
            const haystack = `${row.label} ${row.hint ?? ""} ${row.value ?? ""} ${row.keywords ?? ""}`.toLowerCase();
            return terms.every((term) => haystack.includes(term));
          });
      return { ...group, rows };
    })
    .filter((group) => group.rows.length > 0);
}
