import React, { useMemo, useState } from "react";
import { Alert, Image, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import {
  Camera,
  ChatCircle,
  CheckCircle,
  Clock,
  Flag,
  PencilSimple,
  Plus,
  Prohibit,
  PushPin,
  ShareNetwork,
  Sparkle,
  Tag,
  Trash,
  X,
} from "phosphor-react-native";
import { GradientBox } from "@/components/brand/StrytBrand";
import {
  AppHeader,
  AppScreen,
  Avatar,
  BadgePill,
  Button,
  Card,
  ChipRow,
  EmptyState,
  ErrorView,
  InputField,
  LoadingView,
} from "@/components/ui/AppPrimitives";
import { CommunityPostCard, StoryRail } from "@/components/ui/ListingCards";
import { BottomSheetModal } from "@/components/ui/ModalsAndSheets";
import { PhotoViewerModal } from "@/components/ui/PhotoViewerModal";
import { ReportSheet, ShareCardModal } from "@/components/ui/ShareAndReportSheets";
import { StoryViewerModal } from "@/components/ui/StoryViewerModal";
import { errorMessage } from "@/core/lib/errorMessage";
import { STORY_BACKDROPS, STORY_FILTERS, STORY_STICKER_EMOJIS } from "@/core/lib/storyCanvas";
import {
  bulkService,
  communityService,
  discoveryService,
  socialService,
  uploadService,
  userService,
} from "@/core/services";
import type {
  AlertSeverity,
  Comment,
  CommentPolicy,
  CommunityPostType,
  PostTag,
  Story,
} from "@/core/types";
import { useAccountOptions } from "@/hooks/useAccountOptions";
import { useQuery } from "@/hooks/useApi";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useMessageUser } from "@/hooks/useMessageUser";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { navigateFromDeepLink } from "@/navigation/deepLinkRouter";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

type HubView = "feed" | "deals";
type FeedFilter = "ALL" | CommunityPostType;

export function CommunityHubScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const initialView: HubView = route.params?.initialTab === "deals" ? "deals" : "feed";

  const { user } = useApp();
  const requireAuth = useRequireAuth();
  const [view, setView] = useState<HubView>(initialView);
  const [filter, setFilter] = useState<FeedFilter>("ALL");

  const { data: feedPage, loading, error, refetch } = useQuery(
    () =>
      communityService.feed({
        type: filter === "ALL" ? undefined : filter,
        lat: user.lat || undefined,
        lng: user.lng || undefined,
      }),
    [filter, user.lat, user.lng],
    `community:feed:${filter}:${user.lat}:${user.lng}`,
  );
  const { data: deals, loading: dealsLoading, refetch: refetchDeals } = useQuery(
    () => bulkService.deals({ lat: user.lat || undefined, lng: user.lng || undefined }),
    [user.lat, user.lng],
    `community:deals:${user.lat}:${user.lng}`,
  );

  const { refreshing, onRefresh } = usePullToRefresh(async () => {
    await Promise.allSettled([refetch(), refetchDeals()]);
  });
  const posts = feedPage?.data ?? [];

  return (
    <AppScreen refreshing={refreshing} onRefresh={onRefresh}>
      <AppHeader
        title="Community Hub"
        subtitle={user.area || "Your street"}
        right={
          <View style={styles.rowGap}>
            <TouchableOpacity
              onPress={requireAuth(() => navigation.navigate("CommunityActivity"), "Sign in to view activity")}
              hitSlop={8}
            >
              <Clock size={20} color={colors.ink600} />
            </TouchableOpacity>
            <Button
              label="Post"
              size="sm"
              onPress={requireAuth(() => navigation.navigate("CommunityCompose"), "Sign in to post")}
            />
          </View>
        }
      />

      <View style={styles.body}>
        <ChipRow<HubView>
          selected={view}
          onSelect={setView}
          items={[
            { key: "feed", label: "Street Feed" },
            { key: "deals", label: `Bulk & Pools (${deals?.length ?? 0})` },
          ]}
        />

        {view === "deals" ? (
          dealsLoading && !(deals?.length) ? (
            <LoadingView label="Loading bulk deals…" />
          ) : !(deals?.length) ? (
            <EmptyState title="No bulk deals nearby yet" message="Pool with neighbors or check back later." />
          ) : (
            (deals ?? []).map((d) => (
              <Card key={d.id} onPress={() => navigation.navigate("BulkDealDetail", { dealId: d.id })}>
                <View style={styles.rowBetween}>
                  <BadgePill label={`MOQ ${d.moq}`} tone="pink" />
                  <Text style={typography.small}>{d.pledgedQuantity ?? 0} pledged</Text>
                </View>
                <Text style={typography.h3}>{d.title}</Text>
                <Text style={typography.small} numberOfLines={2}>
                  {d.description || d.businessName}
                </Text>
                <Text style={{ fontWeight: "800", color: colors.brand700 }}>
                  From ₹{d.tiers[0]?.unitPrice ?? d.regularPrice}
                </Text>
              </Card>
            ))
          )
        ) : (
          <>
            <ChipRow<FeedFilter>
              selected={filter}
              onSelect={setFilter}
              items={[
                { key: "ALL", label: "All" },
                { key: "ALERT", label: "Alerts" },
                { key: "LOST_FOUND", label: "Lost & Found" },
                { key: "RECOMMENDATION", label: "Ask Recs" },
                { key: "POLL", label: "Polls" },
                { key: "GIVEAWAY", label: "Giveaways" },
                { key: "SHOUTOUT", label: "Shoutouts" },
              ]}
            />

            {(deals?.length ?? 0) > 0 ? (
              <View style={styles.section}>
                <View style={styles.rowBetween}>
                  <Text style={typography.h2}>Neighborhood Bulk Deals</Text>
                  <TouchableOpacity onPress={() => setView("deals")}>
                    <Text style={{ color: colors.brand600, fontWeight: "700", fontSize: 12.5 }}>See all</Text>
                  </TouchableOpacity>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dealRow}>
                  {(deals ?? []).slice(0, 6).map((d) => (
                    <Card
                      key={d.id}
                      onPress={() => navigation.navigate("BulkDealDetail", { dealId: d.id })}
                      style={styles.dealCard}
                    >
                      <BadgePill label={`MOQ ${d.moq}`} tone="pink" />
                      <Text style={typography.h3} numberOfLines={2}>
                        {d.title}
                      </Text>
                      <Text style={typography.small}>
                        {d.pledgedQuantity ?? 0} pledged • from ₹{d.tiers[0]?.unitPrice ?? d.regularPrice}
                      </Text>
                    </Card>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {loading && posts.length === 0 ? (
              <LoadingView />
            ) : error ? (
              <ErrorView onRetry={refetch} />
            ) : posts.length === 0 ? (
              <EmptyState
                title="No posts nearby yet"
                actionLabel="Create first post"
                onAction={requireAuth(() => navigation.navigate("CommunityCompose"), "Sign in to post")}
              />
            ) : (
              posts.map((post) => (
                <CommunityPostCard
                  key={post.id}
                  post={post}
                  onPress={() => navigation.navigate("CommunityPostDetail", { postId: post.id })}
                />
              ))
            )}
          </>
        )}
      </View>
    </AppScreen>
  );
}

const COMMENT_REACTIONS = ["👍", "❤️", "🔥", "👏"];

export function CommunityPostDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const postId: string = route.params?.postId ?? "";
  const { user, votes, votePoll, showToast } = useApp();
  const requireAuth = useRequireAuth();

  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [busy, setBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const { data: post, loading, error, refetch } = useQuery(
    () => communityService.get(postId, user.lat || undefined, user.lng || undefined),
    [postId, user.lat, user.lng],
  );
  const { data: comments, refetch: refetchComments } = useQuery(
    () => communityService.comments(postId),
    [postId],
  );

  const topComments = useMemo(
    () => (comments ?? []).filter((c) => !c.parentId),
    [comments],
  );
  const repliesByParent = useMemo(() => {
    const map: Record<string, Comment[]> = {};
    for (const c of comments ?? []) {
      if (c.parentId) {
        (map[c.parentId] ??= []).push(c);
      }
    }
    return map;
  }, [comments]);

  if (loading && !post) return <LoadingView />;
  if (error || !post) return <ErrorView message="Post not found." onRetry={refetch} />;

  const isAuthor = Boolean(user.id && post.authorUserId === user.id);
  const galleryPhotos = post.media?.length ? post.media : post.image ? [post.image] : [];

  const addComment = requireAuth(async () => {
    if (!commentText.trim()) return;
    setBusy(true);
    try {
      await communityService.addComment(post.id, commentText.trim(), {
        parentId: replyTo?.id ?? null,
      });
      setCommentText("");
      setReplyTo(null);
      refetchComments();
      refetch();
      showToast("Comment posted");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't post comment"));
    } finally {
      setBusy(false);
    }
  }, "Sign in to reply");

  const castVote = requireAuth(async (optionId: string) => {
    try {
      await communityService.vote(post.id, optionId);
      votePoll(post.id, optionId);
      refetch();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't submit vote"));
    }
  }, "Sign in to vote");

  const handleSaveEdit = async () => {
    if (!editTitle.trim()) return;
    setEditBusy(true);
    try {
      await communityService.update(post.id, { title: editTitle.trim(), body: editBody.trim() });
      setEditOpen(false);
      refetch();
      showToast("Post updated");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't update post"));
    } finally {
      setEditBusy(false);
    }
  };

  const handleDeletePost = () => {
    Alert.alert("Delete post?", "This permanently removes your community post.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await communityService.delete(post.id);
            showToast("Post deleted");
            navigation.goBack();
          } catch (e) {
            showToast(errorMessage(e, "Could not delete post"));
          }
        },
      },
    ]);
  };

  const renderComment = (c: Comment, isChild = false) => {
    const canDelete = Boolean(user.id && (c.authorUserId === user.id || isAuthor));
    return (
      <Card key={c.id} style={isChild ? styles.replyCard : undefined}>
        <View style={styles.rowBetween}>
          <View style={styles.rowGap}>
            <Avatar uri={c.authorAvatar} name={c.authorName} size={28} />
            <Text style={typography.h3}>{c.authorName}</Text>
            {c.pinnedAt ? <BadgePill label="Pinned" tone="brand" /> : null}
          </View>
          <Text style={typography.small}>{c.time}</Text>
        </View>
        <Text style={typography.body}>{c.body}</Text>
        <View style={styles.commentActions}>
          {COMMENT_REACTIONS.map((em) => {
            const count = c.reactions?.[em] ?? 0;
            const active = c.myReaction === em;
            return (
              <TouchableOpacity
                key={em}
                onPress={requireAuth(async () => {
                  await communityService.reactToComment(c.id, active ? null : em);
                  refetchComments();
                }, "Sign in to react")}
                style={[styles.reactPill, active && styles.reactPillActive]}
              >
                <Text style={{ fontSize: 12 }}>
                  {em} {count > 0 ? count : ""}
                </Text>
              </TouchableOpacity>
            );
          })}
          {!isChild ? (
            <TouchableOpacity onPress={() => setReplyTo(c)} style={styles.replyBtn}>
              <Text style={styles.replyBtnText}>Reply</Text>
            </TouchableOpacity>
          ) : null}
          {isAuthor && !isChild ? (
            <TouchableOpacity
              onPress={async () => {
                await communityService.setCommentPinned(c.id, !c.pinnedAt);
                refetchComments();
              }}
              hitSlop={6}
            >
              <PushPin size={15} color={c.pinnedAt ? colors.brand600 : colors.ink400} weight={c.pinnedAt ? "fill" : "regular"} />
            </TouchableOpacity>
          ) : null}
          {canDelete ? (
            <TouchableOpacity
              onPress={async () => {
                await communityService.deleteComment(c.id);
                refetchComments();
              }}
              hitSlop={6}
            >
              <Trash size={15} color={colors.red500} />
            </TouchableOpacity>
          ) : null}
        </View>
        {(repliesByParent[c.id] ?? []).map((child) => renderComment(child, true))}
      </Card>
    );
  };

  return (
    <AppScreen>
      <AppHeader
        title={post.type.replace("_", " ")}
        subtitle={post.area}
        right={
          <View style={styles.rowGap}>
            <TouchableOpacity onPress={() => setShareOpen(true)} hitSlop={8}>
              <ShareNetwork size={19} color={colors.ink600} />
            </TouchableOpacity>
            {isAuthor ? (
              <>
                <TouchableOpacity
                  onPress={() => {
                    setEditTitle(post.title);
                    setEditBody(post.body || "");
                    setEditOpen(true);
                  }}
                  hitSlop={8}
                >
                  <PencilSimple size={19} color={colors.brand600} />
                </TouchableOpacity>
                <TouchableOpacity onPress={handleDeletePost} hitSlop={8}>
                  <Trash size={19} color={colors.red500} />
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity onPress={requireAuth(() => setReportOpen(true), "Sign in to report")} hitSlop={8}>
                <Flag size={19} color={colors.ink500} />
              </TouchableOpacity>
            )}
          </View>
        }
      />
      <View style={styles.body}>
        <CommunityPostCard post={post} />

        {galleryPhotos.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dealRow}>
            {galleryPhotos.map((uri, i) => (
              <TouchableOpacity key={`${uri}:${i}`} onPress={() => setViewerIndex(i)}>
                <Image source={{ uri }} style={styles.postThumb} />
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : null}

        {post.taggedListing ? (
          <Card
            onPress={() =>
              navigation.navigate(
                post.taggedListing!.listingType === "BUSINESS" ? "BusinessDetail" : "ProviderDetail",
                post.taggedListing!.listingType === "BUSINESS"
                  ? { businessId: post.taggedListing!.listingId }
                  : { providerId: post.taggedListing!.listingId },
              )
            }
            style={{ backgroundColor: colors.brand50, borderColor: colors.brand200 }}
          >
            <View style={styles.rowGap}>
              <Tag size={16} color={colors.brand700} weight="fill" />
              <Text style={typography.h3}>Tagged: {post.taggedListing.name}</Text>
            </View>
          </Card>
        ) : null}

        {isAuthor && post.type === "ALERT" ? (
          <Button
            label={post.resolved ? "Reopen alert" : "Mark alert resolved"}
            size="sm"
            variant="secondary"
            icon={<CheckCircle size={15} color={colors.brand700} />}
            onPress={async () => {
              await communityService.setResolved(post.id, !post.resolved);
              refetch();
            }}
          />
        ) : null}

        {post.pollOptions && post.pollOptions.length > 0 ? (
          <Card>
            <Text style={typography.h3}>Poll</Text>
            {post.pollOptions.map((opt) => {
              const selected = (votes[post.id] ?? post.votedOptionId) === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  onPress={() => void castVote(opt.id)}
                  style={[styles.pollOpt, selected && styles.pollOptOn]}
                >
                  <Text style={styles.pollOptText}>{opt.label}</Text>
                  <BadgePill label={`${opt.votes} votes`} tone={selected ? "brand" : "neutral"} />
                </TouchableOpacity>
              );
            })}
          </Card>
        ) : null}

        <Card>
          {replyTo ? (
            <View style={styles.replyBanner}>
              <Text style={typography.small}>Replying to {replyTo.authorName}</Text>
              <TouchableOpacity onPress={() => setReplyTo(null)}>
                <X size={14} color={colors.ink500} />
              </TouchableOpacity>
            </View>
          ) : null}
          <InputField
            label={replyTo ? "Reply" : "Add a comment"}
            value={commentText}
            onChangeText={setCommentText}
            placeholder="Help a neighbor out…"
            multiline
          />
          <Button label="Reply" size="sm" onPress={addComment} loading={busy} />
        </Card>

        {topComments.map((c) => renderComment(c, false))}
      </View>

      <BottomSheetModal visible={editOpen} title="Edit post" onClose={() => setEditOpen(false)}>
        <InputField label="Headline" value={editTitle} onChangeText={setEditTitle} />
        <InputField label="Details" value={editBody} onChangeText={setEditBody} multiline numberOfLines={4} />
        <Button label="Save changes" loading={editBusy} onPress={() => void handleSaveEdit()} />
      </BottomSheetModal>

      <PhotoViewerModal visible={viewerIndex !== null} photos={galleryPhotos} initialIndex={viewerIndex ?? 0} onClose={() => setViewerIndex(null)} />
      <ShareCardModal visible={shareOpen} title={post.title} shareUrl={`https://stryt.in/community/${post.id}`} onClose={() => setShareOpen(false)} />
      <ReportSheet visible={reportOpen} targetLabel={post.title} targetType="COMMUNITY_POST" targetId={post.id} onClose={() => setReportOpen(false)} />
    </AppScreen>
  );
}

const COMMENT_POLICIES: { key: CommentPolicy; label: string }[] = [
  { key: "NEIGHBORS", label: "Neighbors" },
  { key: "EVERYONE", label: "Everyone" },
  { key: "MUTUALS", label: "Mutuals" },
  { key: "OFF", label: "Off" },
];

export function CommunityComposeScreen() {
  const navigation = useNavigation<any>();
  const { user, showToast } = useApp();
  const { options } = useAccountOptions();
  const [type, setType] = useState<CommunityPostType>("RECOMMENDATION");
  const [severity, setSeverity] = useState<AlertSeverity>("INFO");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [pollOptions, setPollOptions] = useState(["Option 1", "Option 2"]);
  const [commentPolicy, setCommentPolicy] = useState<CommentPolicy>("NEIGHBORS");
  const [hideLikeCount, setHideLikeCount] = useState(false);
  const [taggedListing, setTaggedListing] = useState<PostTag | null>(null);
  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [postAsIdx, setPostAsIdx] = useState(0);
  const [busy, setBusy] = useState(false);

  const identityChoices = useMemo(
    () => options.filter((o) => o.type === "customer" || o.type === "business" || o.type === "provider"),
    [options],
  );
  const chosenIdentity = identityChoices[postAsIdx] ?? identityChoices[0];

  const draft = useFormDraft({
    key: user.id ? `stryt_comm_compose:${user.id}` : null,
    snapshot: { type, title, body },
    onRestore: (s) => {
      if (s.title && !title) setTitle(s.title);
      if (s.body && !body) setBody(s.body);
      if (s.type) setType(s.type);
    },
    isEmpty: (s) => !s.title && !s.body,
  });

  const { data: nearbyBiz } = useQuery(
    () => (tagPickerOpen ? discoveryService.businesses({ lat: user.lat || undefined, lng: user.lng || undefined }) : Promise.resolve({ data: [], page: { next_cursor: null, has_more: false } })),
    [tagPickerOpen, user.lat, user.lng],
  );

  const pickImage = async () => {
    if (photoUris.length >= 4) {
      showToast("Up to 4 photos allowed per post.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: 4 - photoUris.length,
      quality: 0.8,
    });
    if (!res.canceled && res.assets.length > 0) {
      setPhotoUris((prev) => [...prev, ...res.assets.map((a) => a.uri)].slice(0, 4));
    }
  };

  const submit = async () => {
    if (!title.trim()) {
      showToast("Enter a headline first");
      return;
    }
    setBusy(true);
    try {
      const uploadedUrls: string[] = [];
      for (const uri of photoUris) {
        uploadedUrls.push(await uploadService.upload({ uri }, "community"));
      }
      const created = await communityService.create({
        type,
        title: title.trim(),
        body: body.trim(),
        area: user.area || "Neighborhood",
        lat: user.lat || undefined,
        lng: user.lng || undefined,
        image: uploadedUrls[0],
        media: uploadedUrls,
        commentPolicy,
        hideLikeCount,
        severity: type === "ALERT" ? severity : undefined,
        taggedListing: taggedListing ?? undefined,
        authorType:
          chosenIdentity?.type === "business" || chosenIdentity?.type === "provider"
            ? chosenIdentity.type
            : "user",
        authorRefId: chosenIdentity?.id ?? undefined,
        authorName: chosenIdentity?.name,
        authorAvatar: chosenIdentity?.avatar,
        pollOptions:
          type === "POLL"
            ? pollOptions.filter((o) => o.trim()).map((label, idx) => ({ id: `opt_${idx}`, label: label.trim(), votes: 0 }))
            : undefined,
      });
      draft.clear();
      showToast("Posted to community");
      navigation.replace("CommunityPostDetail", { postId: created.id });
    } catch (e) {
      showToast(errorMessage(e, "Couldn't publish post"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader title="New Community Post" />
      <View style={styles.body}>
        <ChipRow<CommunityPostType>
          selected={type}
          onSelect={setType}
          items={[
            { key: "RECOMMENDATION", label: "Ask Recs" },
            { key: "ALERT", label: "Alert" },
            { key: "LOST_FOUND", label: "Lost & Found" },
            { key: "GIVEAWAY", label: "Giveaway" },
            { key: "POLL", label: "Poll" },
            { key: "SHOUTOUT", label: "Shoutout" },
          ]}
        />

        {identityChoices.length > 1 ? (
          <Card>
            <Text style={typography.h3}>Post as</Text>
            <ChipRow<string>
              selected={String(postAsIdx)}
              onSelect={(v) => setPostAsIdx(Number(v) || 0)}
              items={identityChoices.map((o, i) => ({ key: String(i), label: o.name }))}
            />
          </Card>
        ) : null}

        <Card>
          <InputField label="Headline" value={title} onChangeText={setTitle} placeholder="What's happening on your street?" />
          <InputField label="Details" value={body} onChangeText={setBody} placeholder="Share more context…" multiline numberOfLines={4} />

          {type === "ALERT" ? (
            <View style={styles.section}>
              <Text style={typography.h3}>Alert severity</Text>
              <ChipRow<AlertSeverity>
                selected={severity}
                onSelect={setSeverity}
                items={[
                  { key: "INFO", label: "Info" },
                  { key: "WARNING", label: "Warning" },
                  { key: "URGENT", label: "Urgent" },
                ]}
              />
            </View>
          ) : null}

          {type === "POLL" ? (
            <View style={styles.section}>
              <Text style={typography.h3}>Poll choices</Text>
              {pollOptions.map((opt, idx) => (
                <View key={idx} style={styles.rowGap}>
                  <View style={styles.flex}>
                    <InputField
                      value={opt}
                      onChangeText={(txt) => setPollOptions((prev) => prev.map((v, i) => (i === idx ? txt : v)))}
                      placeholder={`Choice ${idx + 1}`}
                    />
                  </View>
                  {pollOptions.length > 2 ? (
                    <TouchableOpacity onPress={() => setPollOptions((p) => p.filter((_, i) => i !== idx))}>
                      <Trash size={18} color={colors.red600} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
              {pollOptions.length < 4 ? (
                <Button
                  label="Add choice"
                  variant="ghost"
                  size="sm"
                  icon={<Plus size={14} color={colors.ink700} />}
                  onPress={() => setPollOptions((p) => [...p, ""])}
                />
              ) : null}
            </View>
          ) : null}

          <View style={styles.rowGap}>
            <Button
              label={`Add photos (${photoUris.length}/4)`}
              variant="secondary"
              size="sm"
              onPress={() => void pickImage()}
              style={{ flex: 1 }}
            />
            <Button
              label={taggedListing ? `Tagged: ${taggedListing.name}` : "Tag shop"}
              variant="ghost"
              size="sm"
              onPress={() => setTagPickerOpen(true)}
              style={{ flex: 1 }}
            />
          </View>

          {photoUris.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dealRow}>
              {photoUris.map((uri, i) => (
                <TouchableOpacity
                  key={`${uri}:${i}`}
                  onPress={() => setPhotoUris((prev) => prev.filter((_, idx) => idx !== i))}
                >
                  <Image source={{ uri }} style={styles.postThumb} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : null}

          <View style={styles.section}>
            <Text style={typography.h3}>Who can comment?</Text>
            <ChipRow<CommentPolicy> selected={commentPolicy} onSelect={setCommentPolicy} items={COMMENT_POLICIES} />
          </View>

          <View style={styles.rowBetween}>
            <Text style={typography.body}>Hide like count</Text>
            <Switch value={hideLikeCount} onValueChange={setHideLikeCount} />
          </View>

          <Button label="Publish post" onPress={() => void submit()} loading={busy} />
        </Card>
      </View>

      <BottomSheetModal visible={tagPickerOpen} title="Tag a local shop" onClose={() => setTagPickerOpen(false)}>
        <ScrollView style={{ maxHeight: 280 }}>
          {(nearbyBiz?.data ?? []).map((b) => (
            <TouchableOpacity
              key={b.id}
              style={styles.tagPickRow}
              onPress={() => {
                setTaggedListing({ listingType: "BUSINESS", listingId: b.id, name: b.name });
                setTagPickerOpen(false);
              }}
            >
              <Avatar uri={b.coverImage} name={b.name} size={34} />
              <View style={{ flex: 1 }}>
                <Text style={typography.h3}>{b.name}</Text>
                <Text style={typography.small}>{b.categoryName}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </BottomSheetModal>
    </AppScreen>
  );
}

const STORY_DURATIONS = [
  { key: "6", label: "6h" },
  { key: "12", label: "12h" },
  { key: "24", label: "24h" },
  { key: "48", label: "48h" },
];

export function StoryComposeScreen() {
  const navigation = useNavigation<any>();
  const { user, showToast } = useApp();
  const { options } = useAccountOptions();
  const [mode, setMode] = useState<"photo" | "text">("photo");
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [filterId, setFilterId] = useState("original");
  const [backdropId, setBackdropId] = useState(STORY_BACKDROPS[0].id);
  const [caption, setCaption] = useState("");
  const [sticker, setSticker] = useState("");
  const [hoursStr, setHoursStr] = useState("24");
  const [postAsIdx, setPostAsIdx] = useState(0);
  const [busy, setBusy] = useState(false);

  const identityChoices = useMemo(
    () => options.filter((o) => o.type === "customer" || o.type === "business" || o.type === "provider"),
    [options],
  );
  const chosenIdentity = identityChoices[postAsIdx] ?? identityChoices[0];
  const backdrop = STORY_BACKDROPS.find((b) => b.id === backdropId) ?? STORY_BACKDROPS[0];
  const filterTint = STORY_FILTERS.find((f) => f.id === filterId)?.overlayTint;

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) setImageUri(res.assets[0].uri);
  };

  const publish = async () => {
    if (mode === "photo" && !imageUri) {
      showToast("Pick a photo or switch to Text Card");
      return;
    }
    if (mode === "text" && !caption.trim()) {
      showToast("Write something for your text story");
      return;
    }
    setBusy(true);
    try {
      const imageUrl = imageUri ? await uploadService.upload({ uri: imageUri }, "story") : "";
      const finalCaption = sticker ? `${sticker} ${caption.trim()}`.trim() : caption.trim();
      await socialService.postStory({
        ownerType: chosenIdentity?.type === "business" || chosenIdentity?.type === "provider" ? chosenIdentity.type : "user",
        ownerId: chosenIdentity?.id ?? user.id,
        userId: user.id,
        authorName: chosenIdentity?.name || user.name || "Neighbor",
        authorAvatar: chosenIdentity?.avatar || user.avatar || "",
        imageUrl,
        caption: finalCaption,
        cta: chosenIdentity?.type === "business" ? "View shop" : chosenIdentity?.type === "provider" ? "Book service" : "View profile",
        expiresInHrs: Number(hoursStr) || 24,
        lat: user.lat || undefined,
        lng: user.lng || undefined,
      });
      showToast(`Story live for ${hoursStr}h`);
      navigation.goBack();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't upload story"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader title="Post a Story" />
      <View style={styles.body}>
        <ChipRow<"photo" | "text">
          selected={mode}
          onSelect={setMode}
          items={[
            { key: "photo", label: "Photo Story" },
            { key: "text", label: "Text Card" },
          ]}
        />

        {/* Preview Canvas */}
        <View style={styles.storyPreviewWrap}>
          {mode === "photo" && imageUri ? (
            <>
              <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              {filterTint ? <View style={[StyleSheet.absoluteFill, { backgroundColor: filterTint }]} /> : null}
            </>
          ) : (
            <GradientBox colors={backdrop.colors} style={StyleSheet.absoluteFill} />
          )}
          <View style={styles.storyCanvasCenter}>
            {sticker ? <Text style={{ fontSize: 38 }}>{sticker}</Text> : null}
            <Text style={styles.storyCanvasText}>
              {caption.trim() || (mode === "photo" ? "Select photo & add caption…" : "Type your text story…")}
            </Text>
          </View>
        </View>

        {identityChoices.length > 1 ? (
          <Card>
            <Text style={typography.h3}>Post on behalf of</Text>
            <ChipRow<string>
              selected={String(postAsIdx)}
              onSelect={(v) => setPostAsIdx(Number(v) || 0)}
              items={identityChoices.map((o, i) => ({ key: String(i), label: o.name }))}
            />
          </Card>
        ) : null}

        <Card>
          {mode === "photo" ? (
            <>
              <Button
                label={imageUri ? "Change story photo" : "Select photo from gallery"}
                variant="secondary"
                icon={<Camera size={16} color={colors.brand700} />}
                onPress={() => void pick()}
              />
              <ChipRow<string>
                selected={filterId}
                onSelect={setFilterId}
                items={STORY_FILTERS.map((f) => ({ key: f.id, label: f.id.toUpperCase() }))}
              />
            </>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dealRow}>
              {STORY_BACKDROPS.map((b) => (
                <TouchableOpacity key={b.id} onPress={() => setBackdropId(b.id)}>
                  <GradientBox
                    colors={b.colors}
                    style={[styles.backdropSwatch, backdropId === b.id && styles.backdropSwatchActive]}
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          <InputField label="Caption / Text" value={caption} onChangeText={setCaption} placeholder="What's going on nearby?" multiline />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dealRow}>
            {STORY_STICKER_EMOJIS.map((em) => (
              <TouchableOpacity
                key={em}
                onPress={() => setSticker((s) => (s === em ? "" : em))}
                style={[styles.reactPill, sticker === em && styles.reactPillActive]}
              >
                <Text style={{ fontSize: 18 }}>{em}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <Text style={typography.h3}>Duration</Text>
          <ChipRow<string> selected={hoursStr} onSelect={setHoursStr} items={STORY_DURATIONS} />
          <Button
            label="Share story"
            icon={<Sparkle size={16} color={colors.white} weight="fill" />}
            onPress={() => void publish()}
            loading={busy}
          />
        </Card>
      </View>
    </AppScreen>
  );
}

type PublicProfileTab = "posts" | "highlights" | "about";

export function PublicProfileScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const userId: string = route.params?.userId ?? "";
  const { user, isFollowing, toggleFollow, showToast } = useApp();
  const requireAuth = useRequireAuth();
  const messageUser = useMessageUser();

  const [tab, setTab] = useState<PublicProfileTab>("posts");
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [activeStory, setActiveStory] = useState<Story | null>(null);

  const { data: profile, loading, error, refetch } = useQuery(() => userService.publicProfile(userId), [userId]);
  const { data: posts } = useQuery(() => communityService.byAuthor(userId), [userId]);
  const { data: highlights } = useQuery(() => socialService.userHighlights(userId), [userId]);

  if (loading && !profile) return <LoadingView />;
  if (error || !profile) return <ErrorView message="Profile not found." onRetry={refetch} />;

  const following = isFollowing("USER", profile.id);
  const isSelf = user.id === profile.id;

  return (
    <AppScreen>
      <AppHeader
        title={profile.alias ? `@${profile.alias}` : profile.name}
        right={
          <View style={styles.rowGap}>
            <TouchableOpacity onPress={() => setShareOpen(true)} hitSlop={8}>
              <ShareNetwork size={19} color={colors.ink600} />
            </TouchableOpacity>
            {!isSelf ? (
              <TouchableOpacity onPress={requireAuth(() => setReportOpen(true), "Sign in to report")} hitSlop={8}>
                <Flag size={19} color={colors.ink500} />
              </TouchableOpacity>
            ) : null}
          </View>
        }
      />

      <View style={styles.igPublicHead}>
        <View style={styles.igPublicRow}>
          <GradientBox colors={[colors.storyRingAmber, colors.pink500]} style={styles.pubRing}>
            <View style={styles.pubRingInner}>
              <Avatar uri={profile.avatar} name={profile.name} size={70} />
            </View>
          </GradientBox>
          <View style={styles.pubStats}>
            <View style={styles.pubStatCell}>
              <Text style={styles.pubStatNum}>{profile.helpedCount}</Text>
              <Text style={styles.pubStatLab}>Helped</Text>
            </View>
            <View style={styles.pubStatCell}>
              <Text style={styles.pubStatNum}>{profile.vouchCount}</Text>
              <Text style={styles.pubStatLab}>Vouches</Text>
            </View>
            <View style={styles.pubStatCell}>
              <Text style={styles.pubStatNum}>{profile.memberSince}</Text>
              <Text style={styles.pubStatLab}>Joined</Text>
            </View>
          </View>
        </View>
        <Text style={typography.h2}>{profile.name}</Text>
        {profile.alias ? <Text style={styles.pubAlias}>@{profile.alias}</Text> : null}
        <Text style={typography.small}>{profile.area || "Local neighbor"}</Text>

        {!isSelf ? (
          <View style={styles.rowGap}>
            <Button
              label={following ? "Following" : "Follow"}
              size="sm"
              variant={following ? "secondary" : "primary"}
              onPress={() => toggleFollow("USER", profile.id, profile.name)}
              style={{ flex: 1 }}
            />
            <Button
              label="Message"
              size="sm"
              variant="secondary"
              icon={<ChatCircle size={15} color={colors.brand700} />}
              onPress={requireAuth(() => void messageUser(profile.id), "Sign in to message")}
              style={{ flex: 1 }}
            />
            <TouchableOpacity
              onPress={requireAuth(async () => {
                await socialService.blockUser(profile.id);
                showToast(`Blocked ${profile.name}`);
                navigation.goBack();
              }, "Sign in to block user")}
              style={styles.blockCircle}
            >
              <Prohibit size={16} color={colors.red600} />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <ChipRow<PublicProfileTab>
          selected={tab}
          onSelect={setTab}
          items={[
            { key: "posts", label: `Posts (${posts?.length ?? 0})` },
            { key: "highlights", label: `Highlights (${highlights?.length ?? 0})` },
            { key: "about", label: "About" },
          ]}
        />

        {tab === "posts" ? (
          (posts?.length ?? 0) === 0 ? (
            <EmptyState title="No public posts yet" />
          ) : (
            (posts ?? []).map((p) => (
              <CommunityPostCard
                key={p.id}
                post={p}
                onPress={() => navigation.navigate("CommunityPostDetail", { postId: p.id })}
              />
            ))
          )
        ) : null}

        {tab === "highlights" ? (
          (highlights?.length ?? 0) === 0 ? (
            <EmptyState title="No story highlights" />
          ) : (
            <StoryRail stories={highlights ?? []} onOpenStory={setActiveStory} />
          )
        ) : null}

        {tab === "about" ? (
          <Card>
            <Text style={typography.h3}>Neighborhood Reputation</Text>
            <Text style={typography.body}>
              Member since {profile.memberSince} in {profile.area || "STRYT"} · Helped {profile.helpedCount} neighbors · {profile.vouchCount} community vouches.
            </Text>
          </Card>
        ) : null}
      </View>

      <ShareCardModal
        visible={shareOpen}
        title={profile.name}
        shareUrl={`https://stryt.in/u/${profile.alias || profile.id}`}
        onClose={() => setShareOpen(false)}
      />
      <ReportSheet
        visible={reportOpen}
        targetLabel={profile.name}
        targetType="USER"
        targetId={profile.id}
        onClose={() => setReportOpen(false)}
      />
      <StoryViewerModal
        story={activeStory}
        stories={highlights}
        onNavigateCta={(t) => navigateFromDeepLink(navigation, t)}
        onClose={() => setActiveStory(null)}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: spacing.md, gap: spacing.sm },
  section: { gap: spacing.xs },
  dealRow: { gap: spacing.sm },
  dealCard: { width: 210 },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  postThumb: { width: 112, height: 112, borderRadius: radii.md, backgroundColor: colors.ink100 },
  replyCard: { marginLeft: spacing.lg, backgroundColor: colors.ink50 },
  replyBanner: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingBottom: 4 },
  commentActions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 },
  reactPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  reactPillActive: { backgroundColor: colors.brand50, borderColor: colors.brand400 },
  replyBtn: { marginRight: "auto", paddingHorizontal: 6 },
  replyBtnText: { fontSize: 12, fontWeight: "700", color: colors.brand600 },
  pollOpt: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pollOptOn: { borderColor: colors.brand500, backgroundColor: colors.brand50 },
  pollOptText: { fontSize: 14, fontWeight: "600", color: colors.ink900, flex: 1 },
  tagPickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  storyPreviewWrap: {
    height: 240,
    borderRadius: radii.lg,
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.brand700,
  },
  storyCanvasCenter: { padding: spacing.lg, alignItems: "center", gap: spacing.xs },
  storyCanvasText: { color: colors.white, fontSize: 20, fontWeight: "800", textAlign: "center" },
  backdropSwatch: { width: 42, height: 42, borderRadius: 21 },
  backdropSwatchActive: { borderWidth: 3, borderColor: colors.white },
  igPublicHead: { backgroundColor: colors.surface, padding: spacing.md, gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  igPublicRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  pubRing: { width: 78, height: 78, borderRadius: 39, padding: 3, alignItems: "center", justifyContent: "center" },
  pubRingInner: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  pubStats: { flex: 1, flexDirection: "row", justifyContent: "space-around" },
  pubStatCell: { alignItems: "center" },
  pubStatNum: { fontSize: 16, fontWeight: "800", color: colors.ink900 },
  pubStatLab: { fontSize: 11.5, color: colors.ink500, marginTop: 1 },
  pubAlias: { fontSize: 13.5, fontWeight: "700", color: colors.brand600 },
  blockCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.red200,
    backgroundColor: colors.red50,
    alignItems: "center",
    justifyContent: "center",
  },
});
