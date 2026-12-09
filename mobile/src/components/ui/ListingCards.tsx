import React from "react";
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { BookmarkSimple, ChatCircle, Heart, MapPin, Star, Users } from "phosphor-react-native";
import type { Business, CommunityPost, Provider, RequestPost, Story } from "@/core/types";
import { useApp } from "@/store";
import { colors, radii, shadows, spacing, typography } from "@/theme/tokens";
import { GradientBox } from "@/components/brand/StrytBrand";
import { Avatar, BadgePill } from "./AppPrimitives";
export { StoryViewerModal } from "./StoryViewerModal";

function formatDist(km?: number): string {
  if (!km || !Number.isFinite(km) || km <= 0) return "Nearby";
  return km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)} km`;
}

function formatRating(avg?: number, count?: number): string {
  if (!avg || !count) return "New";
  return `${avg.toFixed(1)} (${count})`;
}

export function BusinessCard({
  business,
  onPress,
}: {
  business: Business;
  onPress: () => void;
}) {
  const { isBookmarked, toggleBookmark } = useApp();
  const saved = isBookmarked("BUSINESS", business.id);

  return (
    <TouchableOpacity activeOpacity={0.86} onPress={onPress} style={[styles.card, shadows.sm]}>
      {business.coverImage ? (
        <Image source={{ uri: business.coverImage }} style={styles.cover} />
      ) : null}
      <View style={styles.cardBody}>
        <View style={styles.topRow}>
          <View style={styles.flex}>
            <Text style={styles.title} numberOfLines={1}>
              {business.name}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {business.categoryName} • {business.addressLine1 || business.city}
            </Text>
          </View>
          <TouchableOpacity onPress={() => toggleBookmark("BUSINESS", business.id)} hitSlop={8}>
            <BookmarkSimple
              size={20}
              color={saved ? colors.brand600 : colors.ink400}
              weight={saved ? "fill" : "regular"}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.badgeRow}>
          <BadgePill
            label={business.isOpenNow ? "Open now" : "Closed"}
            tone={business.isOpenNow ? "green" : "neutral"}
          />
          {business.fulfillmentCapabilities?.queue ? (
            <BadgePill label="Live queue" tone="pink" />
          ) : null}
          <View style={styles.ratingInline}>
            <Star size={13} color={colors.accent500} weight="fill" />
            <Text style={styles.ratingText}>{formatRating(business.ratingAvg, business.ratingCount)}</Text>
          </View>
          <View style={styles.ratingInline}>
            <MapPin size={13} color={colors.ink500} />
            <Text style={styles.ratingText}>{formatDist(business.distanceKm)}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export function ProviderCard({
  provider,
  onPress,
}: {
  provider: Provider;
  onPress: () => void;
}) {
  const { isBookmarked, toggleBookmark } = useApp();
  const saved = isBookmarked("PROVIDER", provider.id);

  return (
    <TouchableOpacity activeOpacity={0.86} onPress={onPress} style={[styles.card, shadows.sm]}>
      <View style={styles.cardBody}>
        <View style={styles.rowGap}>
          <Avatar uri={provider.avatar} name={provider.displayName} size={48} />
          <View style={styles.flex}>
            <Text style={styles.title} numberOfLines={1}>
              {provider.displayName}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {provider.categoryName} • {provider.subCategory || "Local"}
            </Text>
          </View>
          <TouchableOpacity onPress={() => toggleBookmark("PROVIDER", provider.id)} hitSlop={8}>
            <BookmarkSimple
              size={20}
              color={saved ? colors.brand600 : colors.ink400}
              weight={saved ? "fill" : "regular"}
            />
          </TouchableOpacity>
        </View>
        {(provider.availabilityNote || provider.bio) ? (
          <Text style={styles.desc} numberOfLines={2}>
            {provider.availabilityNote || provider.bio}
          </Text>
        ) : null}
        <View style={styles.badgeRow}>
          <BadgePill
            label={provider.isVerified ? "Verified" : "Pro"}
            tone={provider.isVerified ? "brand" : "neutral"}
          />
          <View style={styles.ratingInline}>
            <Star size={13} color={colors.accent500} weight="fill" />
            <Text style={styles.ratingText}>{formatRating(provider.ratingAvg, provider.ratingCount)}</Text>
          </View>
          <Text style={styles.ratingText}>{formatDist(provider.distanceKm)}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export function RequestCard({
  request,
  onPress,
}: {
  request: RequestPost;
  onPress: () => void;
}) {
  const { meToos, toggleMeToo } = useApp();
  const joined = meToos.includes(request.id);

  return (
    <TouchableOpacity activeOpacity={0.86} onPress={onPress} style={[styles.card, shadows.sm]}>
      <View style={styles.cardBody}>
        <View style={styles.topRow}>
          <View style={styles.flex}>
            <Text style={styles.title} numberOfLines={2}>
              {request.title}
            </Text>
            <Text style={styles.meta}>
              {request.categoryName} • {request.area} • {request.postedAt}
            </Text>
          </View>
          <BadgePill
            label={request.isUrgent ? "URGENT" : request.status}
            tone={request.isUrgent ? "red" : request.status === "OPEN" ? "green" : "neutral"}
          />
        </View>

        {request.description ? (
          <Text style={styles.desc} numberOfLines={2}>
            {request.description}
          </Text>
        ) : null}

        <View style={styles.bottomRow}>
          <View style={styles.badgeRow}>
            {request.budgetMax ? (
              <BadgePill
                label={`Budget ₹${request.budgetMin ? `${request.budgetMin}–` : ""}${request.budgetMax}`}
                tone="amber"
              />
            ) : null}
            {typeof request.proposalCount === "number" ? (
              <BadgePill label={`${request.proposalCount} quotes`} tone="blue" />
            ) : null}
          </View>
          <TouchableOpacity
            onPress={() => toggleMeToo(request.id)}
            style={[styles.meTooBtn, joined && styles.meTooBtnActive]}
          >
            <Users size={14} color={joined ? colors.white : colors.brand700} />
            <Text style={[styles.meTooText, joined && styles.meTooTextActive]}>
              Me too ({(request.meTooCount ?? 0) + (joined ? 1 : 0)})
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export function CommunityPostCard({
  post,
  onPress,
}: {
  post: CommunityPost;
  onPress?: () => void;
}) {
  const { likes, toggleLike } = useApp();
  const liked = likes.includes(post.id) || post.liked;
  const tone =
    post.type === "ALERT"
      ? "red"
      : post.type === "LOST_FOUND"
        ? "amber"
        : post.type === "GIVEAWAY"
          ? "green"
          : "brand";

  const Wrapper = onPress ? TouchableOpacity : View;
  const wrapperProps = onPress ? { activeOpacity: 0.86, onPress } : {};

  return (
    <Wrapper {...(wrapperProps as any)} style={[styles.card, shadows.sm]}>
      <View style={styles.cardBody}>
        <View style={styles.rowGap}>
          <Avatar uri={post.authorAvatar} name={post.authorName} size={36} />
          <View style={styles.flex}>
            <Text style={styles.authorName} numberOfLines={1}>
              {post.authorName}
            </Text>
            <Text style={styles.meta}>
              {post.area} • {post.postedAt}
            </Text>
          </View>
          <BadgePill label={post.type.replace("_", " ")} tone={tone} />
        </View>

        <Text style={styles.title}>{post.title}</Text>
        {post.body ? (
          <Text style={styles.desc} numberOfLines={3}>
            {post.body}
          </Text>
        ) : null}
        {post.image ? <Image source={{ uri: post.image }} style={styles.postPhoto} /> : null}

        <View style={styles.bottomRow}>
          <TouchableOpacity onPress={() => toggleLike(post.id)} style={styles.actionPill}>
            <Heart size={16} color={liked ? colors.pink500 : colors.ink500} weight={liked ? "fill" : "regular"} />
            <Text style={styles.actionText}>{post.likes + (likes.includes(post.id) && !post.liked ? 1 : 0)}</Text>
          </TouchableOpacity>
          <View style={styles.actionPill}>
            <ChatCircle size={16} color={colors.ink500} />
            <Text style={styles.actionText}>{post.commentsCount}</Text>
          </View>
        </View>
      </View>
    </Wrapper>
  );
}

export function StoryRail({
  stories,
  onOpenStory,
}: {
  stories: Story[];
  onOpenStory: (story: Story) => void;
}) {
  const { viewedStories } = useApp();
  if (stories.length === 0) return null;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.storyRail}>
      {stories.map((story) => {
        const seen = viewedStories.includes(story.id) || story.viewed;
        return (
          <TouchableOpacity key={story.id} onPress={() => onOpenStory(story)} style={styles.storyItem}>
            {seen ? (
              <View style={[styles.storyRing, styles.storyRingSeen]}>
                <Avatar uri={story.authorAvatar || story.image} name={story.authorName} size={56} />
              </View>
            ) : (
              <GradientBox
                colors={[colors.storyRingAmber, colors.pink500]}
                style={styles.storyRingGrad}
              >
                <View style={styles.storyInnerWhite}>
                  <Avatar uri={story.authorAvatar || story.image} name={story.authorName} size={54} />
                </View>
              </GradientBox>
            )}
            <Text style={styles.storyName} numberOfLines={1}>
              {story.authorName}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export function BusinessCardSmall({
  business,
  onPress,
}: {
  business: Business;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity activeOpacity={0.88} onPress={onPress} style={[styles.smallCard, shadows.sm]}>
      <View style={styles.smallThumbWrap}>
        {business.coverImage ? (
          <Image source={{ uri: business.coverImage }} style={styles.smallThumb} />
        ) : (
          <GradientBox colors={[colors.brand100, colors.brand50]} style={styles.smallThumbFallback}>
            <Text style={styles.smallFallbackLetter}>
              {(business.name || "S").slice(0, 1).toUpperCase()}
            </Text>
          </GradientBox>
        )}
        <View style={[styles.smallStatusPill, { backgroundColor: business.isOpenNow ? colors.green500 : colors.ink700 }]}>
          <Text style={styles.smallStatusText}>{business.isOpenNow ? "OPEN" : "CLOSED"}</Text>
        </View>
        {business.distanceKm ? (
          <View style={styles.smallDistPill}>
            <Text style={styles.smallDistText}>{formatDist(business.distanceKm)}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.smallBody}>
        <Text style={styles.smallTitle} numberOfLines={1}>
          {business.name}
        </Text>
        <Text style={styles.smallMeta} numberOfLines={1}>
          {business.categoryName}
        </Text>
        <View style={styles.smallBottom}>
          <View style={styles.ratingInline}>
            <Star size={12} color={colors.accent500} weight="fill" />
            <Text style={styles.smallRating}>{formatRating(business.ratingAvg, business.ratingCount)}</Text>
          </View>
          {business.fulfillmentCapabilities?.queue ? (
            <Text style={styles.smallQueueTag}>Queue</Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
}

export function ProviderCardSmall({
  provider,
  onPress,
}: {
  provider: Provider;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity activeOpacity={0.88} onPress={onPress} style={[styles.smallCard, shadows.sm]}>
      <View style={styles.smallThumbWrap}>
        {provider.avatar ? (
          <Image source={{ uri: provider.avatar }} style={styles.smallThumb} />
        ) : (
          <GradientBox colors={[colors.brand200, colors.pink100]} style={styles.smallThumbFallback}>
            <Text style={styles.smallFallbackLetter}>
              {(provider.displayName || "P").slice(0, 1).toUpperCase()}
            </Text>
          </GradientBox>
        )}
        {provider.isAvailableNow ? (
          <View style={[styles.smallStatusPill, { backgroundColor: colors.green500 }]}>
            <Text style={styles.smallStatusText}>AVAILABLE</Text>
          </View>
        ) : null}
        {provider.distanceKm ? (
          <View style={styles.smallDistPill}>
            <Text style={styles.smallDistText}>{formatDist(provider.distanceKm)}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.smallBody}>
        <Text style={styles.smallTitle} numberOfLines={1}>
          {provider.displayName}
        </Text>
        <Text style={styles.smallMeta} numberOfLines={1}>
          {provider.categoryName}
        </Text>
        <View style={styles.smallBottom}>
          <View style={styles.ratingInline}>
            <Star size={12} color={colors.accent500} weight="fill" />
            <Text style={styles.smallRating}>{formatRating(provider.ratingAvg, provider.ratingCount)}</Text>
          </View>
          {provider.startingPrice ? (
            <Text style={styles.smallPriceTag}>₹{provider.startingPrice}+</Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: "hidden",
  },
  cover: { width: "100%", height: 148, backgroundColor: colors.ink100 },
  postPhoto: { width: "100%", height: 170, borderRadius: radii.sm, backgroundColor: colors.ink100 },
  cardBody: { padding: spacing.md, gap: spacing.xs },
  topRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.xs },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  title: { fontSize: 15, fontWeight: "700", color: colors.ink900 },
  authorName: { fontSize: 13, fontWeight: "700", color: colors.ink900 },
  meta: { fontSize: 12, color: colors.ink500 },
  desc: { ...typography.small, lineHeight: 18 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  ratingInline: { flexDirection: "row", alignItems: "center", gap: 3 },
  ratingText: { fontSize: 12, fontWeight: "600", color: colors.ink700 },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
    gap: spacing.xs,
  },
  meTooBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand200,
  },
  meTooBtnActive: { backgroundColor: colors.brand500, borderColor: colors.brand500 },
  meTooText: { fontSize: 11, fontWeight: "700", color: colors.brand700 },
  meTooTextActive: { color: colors.white },
  actionPill: { flexDirection: "row", alignItems: "center", gap: 5 },
  actionText: { fontSize: 12, fontWeight: "600", color: colors.ink600 },
  storyRail: { gap: spacing.sm, paddingVertical: 2 },
  storyItem: { alignItems: "center", width: 68, gap: 4 },
  storyRing: {
    padding: 2.5,
    borderRadius: 34,
    borderWidth: 2.5,
    borderColor: colors.pink500,
  },
  storyRingGrad: {
    width: 62,
    height: 62,
    borderRadius: 31,
    padding: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  storyInnerWhite: {
    width: 57,
    height: 57,
    borderRadius: 28.5,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  storyRingSeen: { borderColor: colors.ink200 },
  smallCard: {
    width: 158,
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: "hidden",
  },
  smallThumbWrap: {
    height: 102,
    backgroundColor: colors.ink100,
    position: "relative",
  },
  smallThumb: {
    width: "100%",
    height: "100%",
  },
  smallThumbFallback: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  smallFallbackLetter: {
    fontSize: 28,
    fontWeight: "900",
    color: colors.brand700,
  },
  smallStatusPill: {
    position: "absolute",
    top: 8,
    left: 8,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  smallStatusText: {
    color: "#ffffff",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  smallDistPill: {
    position: "absolute",
    bottom: 8,
    right: 8,
    backgroundColor: "rgba(26,21,48,0.72)",
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  smallDistText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "700",
  },
  smallBody: {
    padding: 10,
    gap: 3,
  },
  smallTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink900,
  },
  smallMeta: {
    fontSize: 11.5,
    color: colors.ink500,
  },
  smallBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  smallRating: {
    fontSize: 11.5,
    fontWeight: "700",
    color: colors.ink800,
  },
  smallQueueTag: {
    fontSize: 10,
    fontWeight: "800",
    color: colors.pink600,
    backgroundColor: colors.pink50,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  smallPriceTag: {
    fontSize: 11,
    fontWeight: "800",
    color: colors.brand700,
  },
  storyName: { fontSize: 11, fontWeight: "600", color: colors.ink800 },
  storyViewer: { flex: 1, backgroundColor: "#000" },
  storyFullImg: { flex: 1, width: "100%", height: "100%" },
  storyTopOverlay: {
    position: "absolute",
    top: 44,
    left: spacing.md,
    right: spacing.md,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  storyViewerName: { color: colors.white, fontWeight: "700", fontSize: 14 },
  storyViewerTime: { color: "rgba(255,255,255,0.75)", fontSize: 11 },
  storyClose: { padding: 4 },
  storyCaptionBar: {
    position: "absolute",
    bottom: 44,
    left: spacing.md,
    right: spacing.md,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: radii.md,
    padding: spacing.md,
  },
  storyCaptionText: { color: colors.white, fontSize: 14, lineHeight: 20 },
});
