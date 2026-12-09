import { useCallback, useEffect, useState } from "react";
import { syncStore } from "@/core/adapters/storage";
import { loadSeen, rememberSeen, saveSeen } from "@/core/lib/stories";
import { socialService } from "@/core/services/engagement/socialService";
import { currentUserId, getSupabase } from "@/core/supabaseClient";
import type { BookmarkTarget } from "@/core/types";
import type { BookmarkKey, FollowKey } from "@/store/sliceTypes";

export function useSocialSlice(showToast: (msg: string) => void) {
  const [bookmarks, setBookmarks] = useState<BookmarkKey[]>([]);
  const [follows, setFollows] = useState<FollowKey[]>([]);
  const [viewedStories, setViewedStories] = useState<string[]>(() => loadSeen());
  useEffect(() => {
    saveSeen(viewedStories);
  }, [viewedStories]);
  const [meToos, setMeToos] = useState<string[]>([]);
  const [likes, setLikes] = useState<string[]>([]);
  const [votes, setVotes] = useState<Record<string, string>>({});
  const [endorsed, setEndorsed] = useState<string[]>([]);
  const [vouched, setVouched] = useState<string[]>([]);
  const [notifySubs, setNotifySubs] = useState<string[]>([]);

  const resetSocialState = useCallback(() => {
    setBookmarks([]);
    setFollows([]);
    setMeToos([]);
    setLikes([]);
    setVotes({});
    setEndorsed([]);
    setVouched([]);
    setNotifySubs([]);
    syncStore.removeItem("stryt_follows");
  }, []);

  const toggleBookmark = useCallback(
    (type: BookmarkTarget, id: string) => {
      const exists = bookmarks.some((b) => b.type === type && b.id === id);
      setBookmarks((prev) =>
        exists ? prev.filter((b) => !(b.type === type && b.id === id)) : [...prev, { type, id }],
      );
      showToast(exists ? "Removed from saved" : "Saved");
      void (async () => {
        const uid = await currentUserId();
        if (!uid) return;
        const sb = getSupabase();
        const { error } = exists
          ? await sb.from("bookmarks").delete().eq("user_id", uid).eq("target_type", type).eq("target_id", id)
          : await sb
              .from("bookmarks")
              .upsert({ user_id: uid, target_type: type, target_id: id }, { onConflict: "user_id,target_type,target_id" });
        if (error) {
          setBookmarks((prev) =>
            exists ? [...prev, { type, id }] : prev.filter((b) => !(b.type === type && b.id === id)),
          );
          showToast("Couldn't save — try again");
        }
      })();
    },
    [bookmarks, showToast],
  );

  const isBookmarked = useCallback(
    (type: BookmarkTarget, id: string) => bookmarks.some((b) => b.type === type && b.id === id),
    [bookmarks],
  );

  const toggleFollow = useCallback(
    (type: "BUSINESS" | "PROVIDER" | "USER", id: string, name?: string) => {
      const normType = type.toUpperCase() as "BUSINESS" | "PROVIDER" | "USER";
      const exists = follows.some((f) => f.type.toUpperCase() === normType && f.id === id);
      if (normType === "USER") {
        void socialService
          .setPersonalFollow(id, !exists)
          .then((status) => {
            setFollows((previous) => {
              const unchanged = previous.filter(
                (follow) => !(follow.type.toUpperCase() === "USER" && follow.id === id),
              );
              return status === "FOLLOWING" ? [...unchanged, { type: "USER", id }] : unchanged;
            });
            showToast(status === "REQUESTED" ? "Follow request sent" : status === "NONE" ? "Unfollowed" : "Following");
          })
          .catch(() => showToast("Couldn't update — try again"));
        return;
      }
      const updated = exists
        ? follows.filter((f) => !(f.type.toUpperCase() === normType && f.id === id))
        : [...follows, { type: normType, id }];
      setFollows(updated);
      showToast(exists ? "Unfollowed" : name ? `Following ${name}` : "Following");
      void (async () => {
        const uid = await currentUserId();
        if (!uid) return;
        const sb = getSupabase();
        try {
          const { error: delError } = await sb
            .from("follows")
            .delete()
            .eq("follower_user_id", uid)
            .in("target_type", [normType, normType.toLowerCase()])
            .eq("target_id", id);
          if (delError) throw delError;
          if (!exists) {
            const { error } = await sb
              .from("follows")
              .insert({ follower_user_id: uid, target_type: normType, target_id: id });
            if (error) {
              const { error: fallbackError } = await sb
                .from("follows")
                .insert({ follower_user_id: uid, target_type: normType.toLowerCase(), target_id: id });
              if (fallbackError) throw fallbackError;
            }
          }
        } catch {
          setFollows((prev) =>
            exists
              ? prev.some((f) => f.type.toUpperCase() === normType && f.id === id)
                ? prev
                : [...prev, { type: normType, id }]
              : prev.filter((f) => !(f.type.toUpperCase() === normType && f.id === id)),
          );
          showToast("Couldn't update — try again");
        }
      })();
    },
    [follows, showToast],
  );

  const isFollowing = useCallback(
    (type: "BUSINESS" | "PROVIDER" | "USER", id: string) =>
      follows.some((f) => f.type.toUpperCase() === type.toUpperCase() && f.id === id),
    [follows],
  );

  const markStoryViewed = useCallback((id: string) => {
    setViewedStories((p) => rememberSeen(p, id) as string[]);
  }, []);

  const toggleMeToo = useCallback(
    (requestId: string) => {
      setMeToos((p) => {
        if (p.includes(requestId)) return p.filter((x) => x !== requestId);
        showToast("Added — you'll be notified of offers too");
        return [...p, requestId];
      });
    },
    [showToast],
  );

  const toggleLike = useCallback((postId: string) => {
    setLikes((p) => (p.includes(postId) ? p.filter((x) => x !== postId) : [...p, postId]));
  }, []);

  const votePoll = useCallback(
    (postId: string, optionId: string | null) => {
      setVotes((p) => {
        if (optionId === null) {
          const next = { ...p };
          delete next[postId];
          return next;
        }
        return { ...p, [postId]: optionId };
      });
      showToast(optionId === null ? "Vote removed" : "Vote counted");
    },
    [showToast],
  );

  const toggleEndorse = useCallback(
    (providerId: string, skill: string) => {
      const key = `${providerId}:${skill}`;
      const exists = endorsed.includes(key);
      setEndorsed((p) => (exists ? p.filter((x) => x !== key) : [...p, key]));
      void (async () => {
        try {
          if (exists) await socialService.removeEndorsement(providerId, skill);
          else await socialService.addEndorsement(providerId, skill);
        } catch {
          setEndorsed((p) => (exists ? [...p, key] : p.filter((x) => x !== key)));
          showToast("Couldn't update — try again");
        }
      })();
    },
    [endorsed, showToast],
  );

  const toggleVouch = useCallback(
    (providerId: string) => {
      const exists = vouched.includes(providerId);
      setVouched((p) => (exists ? p.filter((x) => x !== providerId) : [...p, providerId]));
      showToast(exists ? "Vouch removed" : "You vouched for this provider");
      void (async () => {
        try {
          if (exists) await socialService.removeVouch(providerId);
          else await socialService.addVouch(providerId);
        } catch {
          setVouched((p) => (exists ? [...p, providerId] : p.filter((x) => x !== providerId)));
          showToast("Couldn't update — try again");
        }
      })();
    },
    [vouched, showToast],
  );

  const toggleNotify = useCallback(
    (key: string) => {
      setNotifySubs((p) => {
        if (p.includes(key)) {
          showToast("Alert removed");
          return p.filter((x) => x !== key);
        }
        showToast("We'll notify you");
        return [...p, key];
      });
    },
    [showToast],
  );

  return {
    bookmarks,
    setBookmarks,
    toggleBookmark,
    isBookmarked,
    follows,
    setFollows,
    toggleFollow,
    isFollowing,
    viewedStories,
    markStoryViewed,
    meToos,
    setMeToos,
    toggleMeToo,
    likes,
    toggleLike,
    votes,
    votePoll,
    endorsed,
    setEndorsed,
    toggleEndorse,
    vouched,
    setVouched,
    toggleVouch,
    notifySubs,
    toggleNotify,
    resetSocialState,
  };
}
