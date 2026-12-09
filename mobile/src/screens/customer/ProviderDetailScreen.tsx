import React, { useEffect, useMemo, useState } from "react";
import { Image, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import {
  BookmarkSimple,
  ChatCircle,
  CheckCircle,
  Flag,
  Handshake,
  ListPlus,
  Phone,
  ShareNetwork,
  Star,
} from "phosphor-react-native";
import { GradientBox } from "@/components/brand/StrytBrand";
import {
  AppHeader,
  AppScreen,
  Avatar,
  BadgePill,
  Button,
  Card,
  EmptyState,
  ErrorView,
  LoadingView,
} from "@/components/ui/AppPrimitives";
import { AppointmentSheet } from "@/components/ui/AppointmentCheckoutSheets";
import { CommunityPostCard, StoryRail } from "@/components/ui/ListingCards";
import { MiniMapCard } from "@/components/ui/MiniMapCard";
import { CustomPaySheet } from "@/components/ui/PaymentSheets";
import { PhotoViewerModal } from "@/components/ui/PhotoViewerModal";
import { AddToListSheet, ReportSheet, ReviewSheet, ShareCardModal } from "@/components/ui/ShareAndReportSheets";
import { StoryViewerModal } from "@/components/ui/StoryViewerModal";
import { errorMessage } from "@/core/lib/errorMessage";
import { pushRecentlyViewed } from "@/core/lib/recentlyViewed";
import { splitLiveAndHighlightedStories } from "@/core/lib/storefrontProfileHelpers";
import { communityService, providerService, socialService } from "@/core/services";
import type { Story } from "@/core/types";
import { useQuery } from "@/hooks/useApi";
import { useMessageUser } from "@/hooks/useMessageUser";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { navigateFromDeepLink } from "@/navigation/deepLinkRouter";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

type ProvTab = "services" | "work" | "posts" | "about" | "reviews";

export function ProviderDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const providerId: string = route.params?.providerId ?? "";

  const { user, isBookmarked, toggleBookmark, isFollowing, toggleFollow, vouched, toggleVouch, endorsed, toggleEndorse, showToast } =
    useApp();
  const requireAuth = useRequireAuth();
  const messageUser = useMessageUser();

  const [tab, setTab] = useState<ProvTab>("services");
  const [bookOpen, setBookOpen] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [customPayOpen, setCustomPayOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  const { data: prov, loading, error, refetch } = useQuery(
    () => providerService.get(providerId, user.lat || undefined, user.lng || undefined),
    [providerId, user.lat, user.lng],
    `prov:detail:${providerId}`,
  );
  const { data: reviews, refetch: refetchReviews } = useQuery(() => providerService.reviews(providerId), [providerId], `prov:reviews:${providerId}`);
  const { data: posts } = useQuery(() => communityService.byAuthorRef("provider", providerId), [providerId], `prov:posts:${providerId}`);
  const { data: stories, refetch: refetchStories } = useQuery(() => socialService.activeFor("provider", providerId), [providerId], `prov:stories:${providerId}`);

  useEffect(() => {
    if (prov) {
      pushRecentlyViewed({ type: "provider", id: prov.id, name: prov.displayName, image: prov.avatar || "" });
    }
  }, [prov?.id, prov?.displayName, prov?.avatar]);

  const { liveStories, highlights } = useMemo(() => splitLiveAndHighlightedStories(stories ?? []), [stories]);
  const combinedStories = useMemo(() => [...liveStories, ...highlights], [liveStories, highlights]);

  if (loading && !prov) return <LoadingView />;
  if (error || !prov) return <ErrorView message="Provider not found." onRetry={refetch} />;

  const saved = isBookmarked("PROVIDER", prov.id);
  const following = isFollowing("PROVIDER", prov.id);
  const hasVouched = vouched.includes(prov.id);
  const selectedPkg = prov.catalog.find((c) => c.id === selectedServiceId) ?? prov.catalog[0] ?? null;
  const workPhotos = (prov.portfolio ?? []).map((p) => ({ uri: p.url, caption: p.caption }));
  const shareUrl = `https://stryt.in/provider/${prov.id}`;

  const submitReview = async (rating: number, comment: string) => {
    setReviewBusy(true);
    try {
      await providerService.addReview(prov.id, rating, comment);
      setReviewOpen(false);
      refetchReviews();
      showToast("Review submitted");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't post review"));
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader
        title={prov.displayName}
        subtitle={prov.categoryName}
        right={
          <View style={styles.headerIcons}>
            <TouchableOpacity onPress={() => setShareOpen(true)} hitSlop={8}>
              <ShareNetwork size={20} color={colors.ink600} />
            </TouchableOpacity>
            <TouchableOpacity onPress={requireAuth(() => setListOpen(true), "Sign in to save to a list")} hitSlop={8}>
              <ListPlus size={20} color={colors.ink600} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => toggleBookmark("PROVIDER", prov.id)} hitSlop={8}>
              <BookmarkSimple size={21} color={saved ? colors.brand600 : colors.ink500} weight={saved ? "fill" : "regular"} />
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.provHead}>
          <GradientBox colors={[colors.green50, colors.delivery50]} style={styles.provBand}>
            <View style={styles.provHeroRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  if (combinedStories.length > 0) setActiveStory(combinedStories[0]);
                }}
                style={styles.avatarWrap}
              >
                <GradientBox colors={[colors.green500, colors.delivery600]} style={styles.provRing}>
                  <View style={styles.provRingInner}>
                    <Avatar uri={prov.avatar} name={prov.displayName} size={74} />
                  </View>
                </GradientBox>
                {prov.isAvailableNow ? <View style={styles.onlineDot} /> : null}
              </TouchableOpacity>
              <View style={styles.flex}>
                <View style={styles.nameRow}>
                  <Text style={[typography.h1, { flexShrink: 1 }]} numberOfLines={1}>
                    {prov.displayName}
                  </Text>
                  {prov.isVerified ? <CheckCircle size={19} color={colors.green600} weight="fill" /> : null}
                </View>
                <Text style={styles.catLabel}>{prov.categoryName}</Text>
                <View style={styles.badgeRow}>
                  {prov.startingPrice > 0 ? <BadgePill label={`Starts ₹${prov.startingPrice}`} tone="brand" /> : null}
                  {prov.isAvailableNow ? <BadgePill label="Available now" tone="green" /> : null}
                </View>
              </View>
            </View>
          </GradientBox>

          <View style={styles.provBody}>
            <View style={styles.scorecard}>
              <View style={styles.scoreCell}>
                <Text style={styles.scoreVal}>{prov.jobsDone ?? 0}</Text>
                <Text style={styles.scoreLab}>Jobs done</Text>
              </View>
              <View style={styles.scoreDiv} />
              <TouchableOpacity style={styles.scoreCell} onPress={() => setTab("reviews")}>
                <Text style={styles.scoreVal}>{prov.ratingCount > 0 ? `★ ${prov.ratingAvg.toFixed(1)}` : "New"}</Text>
                <Text style={styles.scoreLab}>Rating ({prov.ratingCount})</Text>
              </TouchableOpacity>
              <View style={styles.scoreDiv} />
              <TouchableOpacity style={styles.scoreCell} onPress={() => setTab("work")}>
                <Text style={styles.scoreVal}>{workPhotos.length}</Text>
                <Text style={styles.scoreLab}>Work</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.rowGap}>
              <Button label="Book service" style={styles.flex} onPress={requireAuth(() => setBookOpen(true), "Sign in to book")} />
              <Button
                label="Chat"
                variant="secondary"
                icon={<ChatCircle size={16} color={colors.brand700} />}
                onPress={requireAuth(
                  () =>
                    void messageUser(prov.userId, {
                      type: "provider",
                      id: prov.id,
                      name: prov.displayName,
                      avatar: prov.avatar,
                      ownerUserId: prov.userId,
                    }),
                  "Sign in to chat",
                )}
              />
              {prov.phone ? (
                <Button
                  label="Call"
                  variant="secondary"
                  icon={<Phone size={16} color={colors.brand700} />}
                  onPress={() => {
                    void providerService.recordInteraction(prov.id, "CALL");
                    void Linking.openURL(`tel:${prov.phone}`);
                  }}
                />
              ) : null}
            </View>

            <View style={styles.rowGap}>
              <Button
                label={following ? "Following" : "Follow"}
                size="sm"
                variant={following ? "secondary" : "ghost"}
                style={styles.flex}
                onPress={() => toggleFollow("PROVIDER", prov.id, prov.displayName)}
              />
              <Button
                label={hasVouched ? "Vouched" : "Vouch"}
                size="sm"
                variant={hasVouched ? "secondary" : "ghost"}
                icon={<Handshake size={16} color={colors.brand700} />}
                style={styles.flex}
                onPress={requireAuth(() => toggleVouch(prov.id), "Sign in to vouch")}
              />
              {prov.upiId ? (
                <Button
                  label="Pay Pro"
                  size="sm"
                  variant="secondary"
                  style={styles.flex}
                  onPress={requireAuth(() => setCustomPayOpen(true), "Sign in to pay")}
                />
              ) : null}
            </View>
          </View>
        </View>

        {combinedStories.length > 0 ? (
          <View style={styles.storiesStrip}>
            <StoryRail stories={combinedStories} onOpenStory={(s) => setActiveStory(s)} />
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabStrip} contentContainerStyle={{ minWidth: "100%" }}>
          {(
            [
              { key: "services", label: `Services (${prov.catalog.length})` },
              { key: "work", label: `Work (${workPhotos.length})` },
              { key: "posts", label: `Posts (${posts?.length ?? 0})` },
              { key: "about", label: "About" },
              { key: "reviews", label: `Reviews (${reviews?.length ?? 0})` },
            ] as { key: ProvTab; label: string }[]
          ).map((item) => {
            const on = tab === item.key;
            return (
              <TouchableOpacity key={item.key} onPress={() => setTab(item.key)} style={[styles.tabCell, on && styles.tabCellActive]}>
                <Text style={[styles.tabLabel, on && styles.tabLabelActive]}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.sectionPad}>
          {tab === "services" ? (
            <>
              {prov.skills.length > 0 ? (
                <Card style={styles.card}>
                  <Text style={typography.h3}>Skills & Endorsements (tap to endorse)</Text>
                  <View style={styles.chipWrap}>
                    {prov.skills.map((skill) => {
                      const isEndorsed = endorsed.includes(`${prov.id}:${skill}`);
                      return (
                        <TouchableOpacity
                          key={skill}
                          onPress={requireAuth(() => toggleEndorse(prov.id, skill), "Sign in to endorse")}
                          style={[styles.skillChip, isEndorsed && styles.skillChipOn]}
                        >
                          <Text style={[styles.skillText, isEndorsed && styles.skillTextOn]}>
                            {skill} {isEndorsed ? "✓" : ""}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </Card>
              ) : null}

              {prov.catalog.length === 0 ? (
                <EmptyState title="No fixed service rates yet" message="Tap 'Book service' for a consultation." />
              ) : (
                prov.catalog.map((item) => (
                  <Card
                    key={item.id}
                    onPress={requireAuth(() => {
                      setSelectedServiceId(item.id);
                      setBookOpen(true);
                    }, "Sign in to book")}
                  >
                    <View style={styles.rowBetween}>
                      <View style={styles.flex}>
                        <Text style={typography.h3}>{item.name}</Text>
                        <Text style={typography.small}>{item.description}</Text>
                      </View>
                      <Text style={styles.price}>₹{(item.salePrice ?? item.price).toLocaleString("en-IN")}</Text>
                    </View>
                  </Card>
                ))
              )}
            </>
          ) : null}

          {tab === "work" ? (
            workPhotos.length === 0 ? (
              <EmptyState title="No portfolio photos yet" />
            ) : (
              <View style={styles.photoGrid}>
                {workPhotos.map((p, idx) => (
                  <TouchableOpacity key={`${p.uri}:${idx}`} activeOpacity={0.86} onPress={() => setViewerIndex(idx)} style={styles.photoTile}>
                    <Image source={{ uri: p.uri }} style={styles.photoImg} />
                    {p.caption ? (
                      <Text style={styles.photoCaption} numberOfLines={1}>
                        {p.caption}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>
            )
          ) : null}

          {tab === "posts" ? (
            (posts?.length ?? 0) === 0 ? (
              <EmptyState title="No posts yet" />
            ) : (
              (posts ?? []).map((p) => (
                <CommunityPostCard key={p.id} post={p} onPress={() => navigation.navigate("CommunityPostDetail", { postId: p.id })} />
              ))
            )
          ) : null}

          {tab === "about" ? (
            <View style={styles.section}>
              <Card>
                <Text style={typography.h3}>About {prov.displayName}</Text>
                <Text style={typography.body}>{prov.bio || "Trusted local professional on STRYT."}</Text>
                <Text style={[typography.h3, { marginTop: spacing.xs }]}>Working hours</Text>
                <Text style={typography.body}>{prov.availabilityNote || "Flexible slots"}</Text>
              </Card>
              <MiniMapCard
                lat={prov.lat}
                lng={prov.lng}
                label={prov.displayName}
                kind="provider"
                radiusKm={prov.serviceRadiusKm}
                distanceLabel={prov.distanceKm > 0 ? `${prov.distanceKm.toFixed(1)} km` : undefined}
              />
              <Button
                label="Report profile"
                variant="ghost"
                size="sm"
                icon={<Flag size={15} color={colors.red600} />}
                onPress={requireAuth(() => setReportOpen(true), "Sign in to report")}
              />
            </View>
          ) : null}

          {tab === "reviews" ? (
            <View style={styles.section}>
              <Button
                label="Write a review"
                size="sm"
                icon={<Star size={15} color={colors.white} weight="fill" />}
                onPress={requireAuth(() => setReviewOpen(true), "Sign in to review")}
              />
              {(reviews ?? []).map((r) => (
                <Card key={r.id}>
                  <View style={styles.rowBetween}>
                    <Text style={typography.h3}>{r.raterName}</Text>
                    <BadgePill label={`★ ${r.rating}`} tone="amber" />
                  </View>
                  <Text style={typography.body}>{r.comment}</Text>
                </Card>
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>

      <AppointmentSheet
        visible={bookOpen}
        targetId={prov.id}
        targetName={prov.displayName}
        targetAvatar={prov.avatar}
        targetType="PROVIDER"
        availabilityNote={prov.availabilityNote}
        packageItem={
          selectedPkg
            ? {
                id: selectedPkg.id,
                name: selectedPkg.name,
                price: selectedPkg.salePrice ?? selectedPkg.price,
                slotCapacity: selectedPkg.slotCapacity,
                maxPartySize: selectedPkg.maxPartySize,
              }
            : { id: "consult", name: "Service booking", price: prov.startingPrice }
        }
        upiId={prov.upiId}
        paymentTiming={prov.paymentTiming ?? "AT_APPOINTMENT"}
        depositPercent={prov.depositPercent}
        targetPackageKey={prov.packageKey}
        onCreated={() => navigation.navigate("MyAppointments")}
        onClose={() => setBookOpen(false)}
      />

      <CustomPaySheet
        visible={customPayOpen}
        targetType="PROVIDER"
        targetId={prov.id}
        payeeName={prov.displayName}
        upiId={prov.upiId}
        onClose={() => setCustomPayOpen(false)}
      />

      <PhotoViewerModal visible={viewerIndex !== null} photos={workPhotos} initialIndex={viewerIndex ?? 0} onClose={() => setViewerIndex(null)} />
      <ShareCardModal visible={shareOpen} title={prov.displayName} subtitle={prov.categoryName} shareUrl={shareUrl} onClose={() => setShareOpen(false)} />
      <AddToListSheet visible={listOpen} targetType="PROVIDER" targetId={prov.id} targetName={prov.displayName} onClose={() => setListOpen(false)} />
      <ReportSheet visible={reportOpen} targetLabel={prov.displayName} targetType="PROVIDER" targetId={prov.id} onClose={() => setReportOpen(false)} />
      <ReviewSheet visible={reviewOpen} targetName={prov.displayName} submitting={reviewBusy} onSubmit={submitReview} onClose={() => setReviewOpen(false)} />
      <StoryViewerModal
        story={activeStory}
        stories={combinedStories}
        initialIndex={activeStory ? Math.max(0, combinedStories.findIndex((s) => s.id === activeStory.id)) : 0}
        onDeleted={() => void refetchStories()}
        onMuted={() => void refetchStories()}
        onNavigateCta={(target) => navigateFromDeepLink(navigation, target)}
        onClose={() => setActiveStory(null)}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { paddingBottom: spacing.xxxl },
  headerIcons: { flexDirection: "row", alignItems: "center", gap: 12 },
  provHead: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  provBand: { padding: spacing.md },
  provHeroRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatarWrap: { position: "relative" },
  provRing: { width: 80, height: 80, borderRadius: 40, padding: 3, alignItems: "center", justifyContent: "center" },
  provRingInner: { width: 74, height: 74, borderRadius: 37, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  onlineDot: { position: "absolute", right: 2, bottom: 2, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.green500, borderWidth: 2.5, borderColor: colors.surface },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  catLabel: { fontSize: 13, fontWeight: "700", color: colors.delivery700, marginTop: 1, marginBottom: 4 },
  provBody: { padding: spacing.md, gap: spacing.sm },
  scorecard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.ink50, borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingVertical: 10 },
  scoreCell: { flex: 1, alignItems: "center" },
  scoreDiv: { width: 1, height: 24, backgroundColor: colors.line },
  scoreVal: { fontSize: 15, fontWeight: "800", color: colors.ink900 },
  scoreLab: { fontSize: 11, fontWeight: "600", color: colors.ink500, marginTop: 1 },
  storiesStrip: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  tabStrip: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  tabCell: { paddingHorizontal: 14, paddingVertical: 12, alignItems: "center", borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabCellActive: { borderBottomColor: colors.brand600 },
  tabLabel: { fontSize: 12.5, fontWeight: "600", color: colors.ink500 },
  tabLabelActive: { color: colors.brand700, fontWeight: "800" },
  sectionPad: { padding: spacing.md, gap: spacing.md },
  card: { gap: spacing.sm },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  price: { fontSize: 14, fontWeight: "800", color: colors.brand700 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  skillChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  skillChipOn: { backgroundColor: colors.brand500, borderColor: colors.brand500 },
  skillText: { fontSize: 12, fontWeight: "700", color: colors.ink700 },
  skillTextOn: { color: colors.white },
  section: { gap: spacing.sm },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  photoTile: { width: "48%", borderRadius: radii.md, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  photoImg: { width: "100%", height: 132, backgroundColor: colors.ink100 },
  photoCaption: { padding: spacing.xs, fontSize: 12, fontWeight: "600", color: colors.ink800 },
});
