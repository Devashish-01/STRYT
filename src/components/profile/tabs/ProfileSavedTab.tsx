import { useNavigate } from "react-router-dom";
import { Bookmark, ChevronRight, Lock, Plus } from "@/components/Icons";
import { EmptyState } from "@/components/common";
import { BusinessCardWide, PostSummaryRow, ProviderCard, RequestCard } from "@/components/cards";
import { ListSkeleton } from "@/components/states";
import { useI18n } from "@/lib/i18n";
import type { Business, CommunityPost, Provider, RequestPost } from "@/types";

interface ProfileSavedList {
  id: string;
  name: string;
  emoji: string;
  items: { id: string; type: string }[];
}

export default function ProfileSavedTab({
  lists,
  savedPosts,
  savedBusinesses,
  savedProviders,
  savedRequests,
  loading,
}: {
  lists: ProfileSavedList[];
  savedPosts: CommunityPost[];
  savedBusinesses: Business[];
  savedProviders: Provider[];
  savedRequests: RequestPost[];
  loading: boolean;
}) {
  const nav = useNavigate();
  const { t, tf } = useI18n();
  const savedPlacesCount = savedBusinesses.length + savedProviders.length + savedRequests.length;
  const hasAnySaved = lists.length > 0 || savedPosts.length > 0 || savedPlacesCount > 0;

  return (
    <div id="pf-panel-saved" role="tabpanel" aria-labelledby="pf-tab-saved" className="pf-tab-panel">
      <div className="page-pad col gap-12" style={{ paddingTop: 12 }}>
        <div className="row between center-v">
          <span className="tiny muted row gap-6 center-v">
            <Lock size={12} /> {t("prof_ig_saved_private_note")}
          </span>
          <button
            type="button"
            className="tiny semi"
            style={{ color: "var(--brand-700)", border: "none", background: "none", cursor: "pointer", padding: 0 }}
            onClick={() => nav("/lists")}
          >
            <Plus size={12} style={{ verticalAlign: "middle" }} /> {t("prof_ig_create_list")}
          </button>
        </div>

        {loading && !hasAnySaved ? (
          <ListSkeleton count={3} />
        ) : !hasAnySaved ? (
          <EmptyState
            compact
            emoji="🔖"
            title={t("prof_ig_saved_empty_title")}
            text={t("prof_ig_saved_empty_text")}
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => nav("/explore")}>
                {t("explore_now")}
              </button>
            }
          />
        ) : (
          <>
            {/* Collections Grid */}
            <div className="pf-saved-collections">
              <button
                type="button"
                className="card pf-collection-card"
                onClick={() => nav("/bookmarks?tab=post")}
              >
                <span className="pf-collection-emoji">💬</span>
                <span className="semi small ellipsis">{t("prof_ig_saved_posts")}</span>
                <span className="tiny muted tabular-nums">{savedPosts.length}</span>
              </button>

              <button
                type="button"
                className="card pf-collection-card"
                onClick={() => nav("/bookmarks")}
              >
                <span className="pf-collection-emoji">🏪</span>
                <span className="semi small ellipsis">{t("prof_ig_saved_places")}</span>
                <span className="tiny muted tabular-nums">{savedPlacesCount}</span>
              </button>

              {lists.map((list) => (
                <button
                  key={list.id}
                  type="button"
                  className="card pf-collection-card"
                  onClick={() => nav(`/lists?list=${encodeURIComponent(list.id)}`)}
                >
                  <span className="pf-collection-emoji">{list.emoji}</span>
                  <span className="semi small ellipsis">{list.name}</span>
                  <span className="tiny muted tabular-nums">{tf("n_saved", { n: list.items.length })}</span>
                </button>
              ))}
            </div>

            {savedBusinesses.slice(0, 4).map((b) => (
              <BusinessCardWide key={`sb:${b.id}`} b={b} expandable={false} />
            ))}
            {savedProviders.slice(0, 4).map((p) => (
              <ProviderCard key={`sp:${p.id}`} p={p} expandable={false} />
            ))}
            {savedRequests.slice(0, 3).map((r) => (
              <RequestCard key={`sr:${r.id}`} r={r} />
            ))}
            {savedPosts.slice(0, 4).map((post) => (
              <PostSummaryRow
                key={`spost:${post.id}`}
                post={post}
                onClick={() => nav(`/community/${post.id}`, { state: { post } })}
              />
            ))}

            <button
              type="button"
              className="btn btn-outline btn-sm btn-block row center gap-6"
              onClick={() => nav("/bookmarks")}
            >
              <Bookmark size={14} />
              <span>{t("prof_ig_see_all_saved")}</span>
              <ChevronRight size={14} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
