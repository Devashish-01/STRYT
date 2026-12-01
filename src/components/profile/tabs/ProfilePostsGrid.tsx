import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Copy, Heart, LayoutGrid, ListChecks, Lock, MessageCircle, Plus } from "@/components/Icons";
import { EmptyState, SafeImg } from "@/components/common";
import { PostSummaryRow } from "@/components/cards";
import { ErrorView, Skeleton } from "@/components/states";
import { postTypeMeta } from "@/lib/communityTypes";
import {
  buildProfileGridItems,
  filterProfileGridItems,
  type ProfilePostsFilter,
} from "@/lib/profileGrid";
import type { ApiError } from "@/lib/apiClient";
import { useI18n } from "@/lib/i18n";
import type { CommunityPost, Story } from "@/types";

const TEXT_TILE_CLASS: Record<"amber" | "red" | "purple" | "green" | "blue", string> = {
  amber: "pf-text-tile--amber",
  red: "pf-text-tile--red",
  purple: "pf-text-tile--purple",
  green: "pf-text-tile--green",
  blue: "pf-text-tile--blue",
};

export default function ProfilePostsGrid({
  posts,
  activeStories,
  highlights,
  loading,
  error,
  onRetry,
  onOpenStory,
  isPublicView = false,
  canCreate = true,
  onCreateStory,
  onCreatePost,
  canManageVisibility = false,
  togglingPostId = null,
  onToggleVisibility,
  emptyTitle,
  emptyText,
  panelIdPrefix = "pf",
}: {
  posts: CommunityPost[];
  activeStories: Story[];
  highlights: Story[];
  loading: boolean;
  error: ApiError | null;
  onRetry: () => void;
  onOpenStory: (stories: Story[], index: number) => void;
  isPublicView?: boolean;
  canCreate?: boolean;
  onCreateStory?: () => void;
  onCreatePost?: () => void;
  canManageVisibility?: boolean;
  togglingPostId?: string | null;
  onToggleVisibility?: (postId: string, currentlyHidden: boolean) => void;
  emptyTitle?: string;
  emptyText?: string;
  panelIdPrefix?: string;
}) {
  const nav = useNavigate();
  const { t } = useI18n();
  const [filter, setFilter] = useState<ProfilePostsFilter>("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const { items, storiesForViewer } = useMemo(
    () => buildProfileGridItems(posts, activeStories, highlights),
    [posts, activeStories, highlights]
  );

  const visible = useMemo(() => filterProfileGridItems(items, filter), [items, filter]);

  if (loading && items.length === 0) {
    return (
      <div className="pf-grid pf-grid--skel">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} h={120} r={8} />
        ))}
      </div>
    );
  }

  if (error && items.length === 0) {
    return (
      <div className="page-pad">
        <ErrorView error={error} onRetry={onRetry} />
      </div>
    );
  }

  return (
    <div id={`${panelIdPrefix}-panel-posts`} role="tabpanel" aria-labelledby={`${panelIdPrefix}-tab-posts`} className="pf-tab-panel">
      {items.length > 0 && (
        <div className="pf-subbar">
          <div className="row gap-6" style={{ overflowX: "auto" }}>
            {(
              [
                ["all", t("prof_ig_grid_all")],
                ["visual", t("prof_ig_grid_media")],
                ["posts", t("prof_ig_grid_posts")],
              ] as [ProfilePostsFilter, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`chip ${filter === k ? "active" : ""}`}
                style={{ fontSize: 12, padding: "5px 11px", minHeight: 30 }}
                onClick={() => setFilter(k)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="row gap-4 center-v" style={{ flexShrink: 0 }}>
            <button
              type="button"
              className={`icon-btn pf-mode-btn ${viewMode === "grid" ? "active" : ""}`}
              aria-label={t("prof_ig_grid_media")}
              aria-pressed={viewMode === "grid"}
              onClick={() => setViewMode("grid")}
            >
              <LayoutGrid size={15} />
            </button>
            <button
              type="button"
              className={`icon-btn pf-mode-btn ${viewMode === "list" ? "active" : ""}`}
              aria-label={t("prof_ig_grid_posts")}
              aria-pressed={viewMode === "list"}
              onClick={() => setViewMode("list")}
            >
              <ListChecks size={15} />
            </button>
          </div>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="page-pad" style={{ paddingBottom: 24 }}>
          <EmptyState
            compact
            emoji={isPublicView && !canCreate ? "💬" : "📸"}
            title={emptyTitle ?? (isPublicView && !canCreate ? t("no_posts_visible") : t("prof_ig_posts_empty_title"))}
            text={emptyText ?? (isPublicView && !canCreate ? t("no_posts_visible_desc") : t("prof_ig_posts_empty_text"))}
            action={
              canCreate ? (
                <div className="row wrap gap-8" style={{ justifyContent: "center" }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => (onCreateStory ? onCreateStory() : nav("/story/new"))}
                  >
                    <Plus size={14} /> {t("create_story_title")}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => (onCreatePost ? onCreatePost() : nav("/community/new"))}
                  >
                    <Plus size={14} /> {t("create_post_title")}
                  </button>
                </div>
              ) : undefined
            }
          />
        </div>
      ) : viewMode === "list" ? (
        <div className="col gap-10 page-pad" style={{ paddingTop: 10 }}>
          {visible.map((item) =>
            item.kind === "story" ? (
              <button
                key={item.id}
                type="button"
                className="card row gap-12 center-v"
                style={{ padding: 10, textAlign: "left" }}
                onClick={() => onOpenStory(storiesForViewer, item.storyIndex)}
              >
                <SafeImg
                  src={item.image}
                  variant="photo"
                  style={{ width: 52, height: 64, borderRadius: 10, objectFit: "cover", flexShrink: 0 }}
                />
                <div className="col grow" style={{ minWidth: 0, gap: 4 }}>
                  <div className="row gap-6 center-v">
                    <span className={`badge ${item.isLive ? "badge-green" : "badge-amber"}`}>
                      {item.isLive ? "LIVE" : `★ ${t("story_saved")}`}
                    </span>
                    <span className="tiny muted">{item.story.postedAt}</span>
                  </div>
                  <div className="semi small ellipsis">{item.caption || t("highlight_word")}</div>
                </div>
              </button>
            ) : (
              <div key={item.id} className="col gap-4">
                <div style={{ opacity: item.hiddenFromPublic && canManageVisibility ? 0.72 : 1 }}>
                  <PostSummaryRow
                    post={item.post}
                    onClick={() => nav(`/community/${item.post.id}`, { state: { post: item.post } })}
                  />
                </div>
                {canManageVisibility && onToggleVisibility && (
                  <div className="row between center-v" style={{ padding: "0 4px 4px" }}>
                    <span className={`badge ${item.hiddenFromPublic ? "badge-gray" : "badge-purple"}`} style={{ fontSize: 10.5 }}>
                      <Lock size={10} style={{ marginRight: 3 }} />
                      {item.hiddenFromPublic ? t("hidden_from_public") : t("public_word")}
                    </span>
                    <button
                      type="button"
                      className="pf-inline-toggle"
                      disabled={togglingPostId === item.post.id}
                      onClick={() => onToggleVisibility(item.post.id, item.hiddenFromPublic)}
                    >
                      {item.hiddenFromPublic ? t("unhide_word") : t("hide_from_profile")}
                    </button>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      ) : (
        <div className="pf-grid">
          {visible.map((item) => {
            if (item.kind === "story") {
              return (
                <button
                  key={item.id}
                  type="button"
                  className="pf-grid-tile"
                  onClick={() => onOpenStory(storiesForViewer, item.storyIndex)}
                >
                  <SafeImg src={item.image} variant="photo" className="pf-grid-img" />
                  <span className={`pf-grid-badge ${item.isLive ? "is-live" : ""}`}>
                    {item.isLive ? "LIVE" : "★"}
                  </span>
                </button>
              );
            }

            if (item.kind === "photo-post" && item.image) {
              return (
                <button
                  key={item.id}
                  type="button"
                  className="pf-grid-tile"
                  onClick={() => nav(`/community/${item.post.id}`, { state: { post: item.post } })}
                >
                  <SafeImg src={item.image} variant="photo" className="pf-grid-img" />
                  {item.mediaCount > 1 && (
                    <span className="pf-grid-corner" aria-hidden="true">
                      <Copy size={13} />
                    </span>
                  )}
                  {item.hiddenFromPublic && (
                    <span className="pf-grid-hidden" title={t("prof_ig_hidden_badge")}>
                      <Lock size={11} />
                    </span>
                  )}
                </button>
              );
            }

            const meta = postTypeMeta(item.post.type);
            return (
              <button
                key={item.id}
                type="button"
                className={`pf-grid-tile pf-grid-tile--text ${TEXT_TILE_CLASS[meta.tone]}`}
                onClick={() => nav(`/community/${item.post.id}`, { state: { post: item.post } })}
              >
                <div className="row between center-v" style={{ width: "100%" }}>
                  <span style={{ fontSize: 14 }}>{meta.emoji}</span>
                  {item.hiddenFromPublic && <Lock size={11} color="var(--ink-500)" />}
                </div>
                <span className="pf-text-tile-title clamp-2">{item.post.title || item.post.body}</span>
                <span className="pf-text-tile-meta row gap-8 tiny muted tabular-nums">
                  <span className="row gap-4 center-v"><Heart size={10} /> {item.post.likes}</span>
                  <span className="row gap-4 center-v"><MessageCircle size={10} /> {item.post.commentsCount}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {!isPublicView && items.length > 0 && (
        <div className="page-pad" style={{ paddingTop: 12, paddingBottom: 8 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm btn-block"
            onClick={() => nav("/my-activity")}
          >
            {t("prof_ig_manage_activity")}
          </button>
        </div>
      )}
    </div>
  );
}
