import React, { useEffect, useMemo, useState } from "react";
import { Image, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import {
  BookmarkSimple,
  ChatCircle,
  CheckCircle,
  Flag,
  ListPlus,
  MapPin,
  Minus,
  Phone,
  Plus,
  ShareNetwork,
  Stamp,
  Star,
  Storefront,
  Users,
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
  InputField,
  LoadingView,
} from "@/components/ui/AppPrimitives";
import { AppointmentSheet, CartCheckoutSheet } from "@/components/ui/AppointmentCheckoutSheets";
import { CommunityPostCard, StoryRail } from "@/components/ui/ListingCards";
import { MiniMapCard } from "@/components/ui/MiniMapCard";
import { CustomPaySheet, QueuePaymentSheet, WalkInPaySheet } from "@/components/ui/PaymentSheets";
import { PhotoViewerModal } from "@/components/ui/PhotoViewerModal";
import { AddToListSheet, ReportSheet, ReviewSheet, ShareCardModal, ShareToChatSheet } from "@/components/ui/ShareAndReportSheets";
import { StoryViewerModal } from "@/components/ui/StoryViewerModal";
import { BUSINESS_PACKAGES, resolvePackage } from "@/core/lib/businessPackages";
import { errorMessage } from "@/core/lib/errorMessage";
import { openExternalUrl } from "@/core/lib/nativeUtils";
import { pushRecentlyViewed } from "@/core/lib/recentlyViewed";
import { splitLiveAndHighlightedStories } from "@/core/lib/storefrontProfileHelpers";
import {
  appointmentService,
  businessService,
  communityService,
  socialService,
  walletService,
} from "@/core/services";
import type { CatalogItem, Story } from "@/core/types";
import { useQuery } from "@/hooks/useApi";
import { useMessageUser } from "@/hooks/useMessageUser";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { navigateFromDeepLink } from "@/navigation/deepLinkRouter";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

type DetailTab = "catalog" | "posts" | "work" | "about" | "reviews" | "mine";

export function BusinessDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const businessId: string = route.params?.businessId ?? "";

  const { user, isBookmarked, toggleBookmark, isFollowing, toggleFollow, showToast, joinQueue, extraStamps, addStamp } = useApp();
  const requireAuth = useRequireAuth();
  const messageUser = useMessageUser();

  const [tab, setTab] = useState<DetailTab>("catalog");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [bookingOpen, setBookingOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [customPayOpen, setCustomPayOpen] = useState(false);
  const [walkInPayOpen, setWalkInPayOpen] = useState(false);
  const [queuePayOpen, setQueuePayOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareChatOpen, setShareChatOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [busy, setBusy] = useState(false);
  const [questionText, setQuestionText] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  const { data: biz, loading, error, refetch } = useQuery(
    () => businessService.get(businessId, user.lat || undefined, user.lng || undefined),
    [businessId, user.lat, user.lng],
    `biz:detail:${businessId}`,
  );
  const { data: queue } = useQuery(() => businessService.queue(businessId), [businessId], `biz:queue:${businessId}`);
  const { data: reviews, refetch: refetchReviews } = useQuery(() => businessService.reviews(businessId), [businessId], `biz:reviews:${businessId}`);
  const { data: qnaList, refetch: refetchQna } = useQuery(() => businessService.qna(businessId), [businessId], `biz:qna:${businessId}`);
  const { data: posts, refetch: refetchPosts } = useQuery(() => communityService.byAuthorRef("business", businessId), [businessId], `biz:posts:${businessId}`);
  const { data: stories, refetch: refetchStories } = useQuery(() => socialService.activeFor("business", businessId), [businessId], `biz:stories:${businessId}`);
  const { data: loyaltyCard } = useQuery(() => walletService.getLoyaltyCard(businessId), [businessId], `biz:loyalty:${businessId}`);
  const { data: myAppointments, refetch: refetchMine } = useQuery(
    () => (user.id ? appointmentService.listForCustomer(user.id) : Promise.resolve([])),
    [user.id, businessId],
    user.id ? `biz:mine:apts:${user.id}` : undefined,
  );
  const { data: myQueues, refetch: refetchMyQueues } = useQuery(
    () => (user.id ? businessService.myQueues() : Promise.resolve([])),
    [user.id, businessId],
    user.id ? `biz:mine:queues:${user.id}` : undefined,
  );

  useEffect(() => {
    if (biz) {
      pushRecentlyViewed({ type: "business", id: biz.id, name: biz.name, image: biz.coverImage || "" });
    }
  }, [biz?.id, biz?.name, biz?.coverImage]);

  const { refreshing, onRefresh } = usePullToRefresh(async () => {
    await Promise.allSettled([refetch(), refetchReviews(), refetchQna(), refetchPosts(), refetchStories(), refetchMine(), refetchMyQueues()]);
  });

  const pkg = useMemo(() => (biz ? BUSINESS_PACKAGES[resolvePackage(biz)] : null), [biz]);
  const { liveStories, highlights } = useMemo(() => splitLiveAndHighlightedStories(stories ?? []), [stories]);
  const combinedStories = useMemo(() => [...liveStories, ...highlights], [liveStories, highlights]);

  const myBizAppointments = useMemo(
    () => (myAppointments ?? []).filter((a) => a.targetId === businessId),
    [myAppointments, businessId],
  );
  const myQueueToken = useMemo(
    () => (myQueues ?? []).find((q) => q.businessId === businessId) ?? null,
    [myQueues, businessId],
  );

  const workPhotos = useMemo(() => {
    if (!biz) return [];
    const portfolioItems = (biz.portfolio ?? []).map((p) => ({ uri: p.url, caption: p.caption }));
    const galleryItems = (biz.gallery ?? []).filter(Boolean).map((uri) => ({ uri, caption: biz.name }));
    return [...portfolioItems, ...galleryItems];
  }, [biz]);

  const cartItems = useMemo(() => {
    if (!biz) return [];
    return biz.catalog
      .filter((item) => (cart[item.id] ?? 0) > 0)
      .map((item) => ({
        item,
        qty: cart[item.id] ?? 0,
        unitPrice: item.salePrice ?? item.price,
      }));
  }, [biz, cart]);

  const cartTotal = useMemo(
    () => cartItems.reduce((sum, entry) => sum + entry.unitPrice * entry.qty, 0),
    [cartItems],
  );

  const adjustCart = (item: CatalogItem, delta: number) => {
    setCart((prev) => ({ ...prev, [item.id]: Math.max(0, (prev[item.id] ?? 0) + delta) }));
  };

  const stepCartId = (itemId: string, delta: number) => {
    setCart((prev) => ({ ...prev, [itemId]: Math.max(0, (prev[itemId] ?? 0) + delta) }));
  };

  const handleJoinQueue = requireAuth(async () => {
    if (!biz) return;
    setBusy(true);
    try {
      await businessService.joinQueueToken(biz.id, user.name || "Customer");
      joinQueue(biz.id);
      void refetchMyQueues();
      navigation.navigate("MyQueues");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't join queue"));
    } finally {
      setBusy(false);
    }
  }, "Sign in to join the live queue");

  const submitAsk = requireAuth(async () => {
    if (!biz || !questionText.trim()) return;
    try {
      await businessService.askQuestion(biz.id, questionText.trim());
      setQuestionText("");
      refetchQna();
      showToast("Question posted");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't post question"));
    }
  }, "Sign in to ask a question");

  const submitReview = async (rating: number, comment: string) => {
    if (!biz) return;
    setReviewBusy(true);
    try {
      await businessService.addReview(biz.id, rating, comment);
      setReviewOpen(false);
      refetchReviews();
      showToast("Review submitted");
    } catch (e) {
      showToast(errorMessage(e, "Couldn't submit review"));
    } finally {
      setReviewBusy(false);
    }
  };

  if (loading && !biz) return <LoadingView />;
  if (error || !biz) return <ErrorView message="Business not found." onRetry={refetch} />;

  const saved = isBookmarked("BUSINESS", biz.id);
  const following = isFollowing("BUSINESS", biz.id);
  const shareUrl = `https://stryt.in/business/${biz.id}`;

  return (
    <AppScreen scroll={false}>
      <AppHeader
        title={biz.name}
        subtitle={biz.categoryName}
        right={
          <View style={styles.headerIcons}>
            <TouchableOpacity onPress={() => setShareOpen(true)} hitSlop={8}>
              <ShareNetwork size={20} color={colors.ink600} />
            </TouchableOpacity>
            <TouchableOpacity onPress={requireAuth(() => setListOpen(true), "Sign in to save to a list")} hitSlop={8}>
              <ListPlus size={20} color={colors.ink600} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => toggleBookmark("BUSINESS", biz.id)} hitSlop={8}>
              <BookmarkSimple size={21} color={saved ? colors.brand600 : colors.ink500} weight={saved ? "fill" : "regular"} />
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.storefrontHead}>
          <View style={styles.coverBox}>
            {biz.coverImage ? (
              <Image source={{ uri: biz.coverImage }} style={styles.coverImg} />
            ) : (
              <GradientBox colors={[colors.brand500, colors.brand800]} style={styles.coverFallback}>
                <Storefront size={42} color="rgba(255,255,255,0.65)" weight="duotone" />
              </GradientBox>
            )}
            <View style={styles.coverScrim} />
            <View style={styles.coverTopRow}>
              <View style={styles.coverCatPill}>
                <Storefront size={12} color={colors.brand700} weight="bold" />
                <Text style={styles.coverCatText} numberOfLines={1}>
                  {biz.categoryName}
                </Text>
              </View>
              <BadgePill label={biz.isOpenNow ? "OPEN NOW" : "CLOSED"} tone={biz.isOpenNow ? "green" : "neutral"} />
            </View>
          </View>

          <View style={styles.storefrontBody}>
            <View style={styles.identityOverlapRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  if (combinedStories.length > 0) setActiveStory(combinedStories[0]);
                  else if (workPhotos.length > 0) setViewerIndex(0);
                }}
              >
                <GradientBox colors={[colors.storyRingAmber, colors.pink500]} style={styles.shopLogoRing}>
                  <View style={styles.shopLogoInner}>
                    {biz.coverImage ? (
                      <Image source={{ uri: biz.coverImage }} style={styles.shopLogoImg} />
                    ) : (
                      <Storefront size={28} color={colors.brand700} weight="duotone" />
                    )}
                  </View>
                </GradientBox>
              </TouchableOpacity>
              <View style={[styles.rowGap, { paddingBottom: 4 }]}>
                <Button
                  label="Send in Chat"
                  size="sm"
                  variant="ghost"
                  onPress={requireAuth(() => setShareChatOpen(true), "Sign in to share in chat")}
                />
                <Button
                  label={following ? "Following" : "Follow"}
                  size="sm"
                  variant={following ? "secondary" : "primary"}
                  onPress={() => toggleFollow("BUSINESS", biz.id, biz.name)}
                />
              </View>
            </View>

            <View style={styles.nameRow}>
              <Text style={[typography.h1, { flexShrink: 1 }]}>{biz.name}</Text>
              {biz.isVerified ? <CheckCircle size={20} color={colors.brand600} weight="fill" /> : null}
            </View>
            <Text style={typography.small}>{[biz.addressLine1, biz.city].filter(Boolean).join(" • ")}</Text>

            <View style={styles.scorecard}>
              <TouchableOpacity style={styles.scoreCell} onPress={() => setTab("reviews")}>
                <Text style={styles.scoreValue}>{biz.ratingCount > 0 ? `★ ${biz.ratingAvg.toFixed(1)}` : "New"}</Text>
                <Text style={styles.scoreLabel}>Rating ({biz.ratingCount})</Text>
              </TouchableOpacity>
              <View style={styles.scoreDivider} />
              <TouchableOpacity style={styles.scoreCell} onPress={() => setTab("catalog")}>
                <Text style={styles.scoreValue}>{biz.catalog.length}</Text>
                <Text style={styles.scoreLabel}>{pkg?.catalogNoun ?? "Catalog"}</Text>
              </TouchableOpacity>
              <View style={styles.scoreDivider} />
              <TouchableOpacity style={styles.scoreCell} onPress={() => setTab("work")}>
                <Text style={styles.scoreValue}>{workPhotos.length}</Text>
                <Text style={styles.scoreLabel}>Work</Text>
              </TouchableOpacity>
              <View style={styles.scoreDivider} />
              <TouchableOpacity style={styles.scoreCell} onPress={() => setTab("mine")}>
                <Text style={styles.scoreValue}>{queue?.isOpen ? `${queue.peopleAhead}` : myBizAppointments.length}</Text>
                <Text style={styles.scoreLabel}>{queue?.isOpen ? "In Queue" : "Mine"}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.badgeRow}>
              {queue?.isOpen ? <BadgePill label={`Queue live • ~${queue.estWaitMin}m`} tone="pink" /> : null}
              {biz.deliveryEnabled ? <BadgePill label="Delivery" tone="blue" /> : null}
              {biz.offerText ? <BadgePill label={biz.offerText} tone="amber" /> : null}
            </View>

            <View style={styles.actionGrid}>
              <Button
                label="Chat"
                size="sm"
                variant="secondary"
                icon={<ChatCircle size={16} color={colors.brand700} />}
                style={styles.flex}
                onPress={requireAuth(
                  () =>
                    void messageUser(biz.ownerUserId, {
                      type: "business",
                      id: biz.id,
                      name: biz.name,
                      avatar: biz.coverImage,
                      ownerUserId: biz.ownerUserId,
                    }),
                  "Sign in to message this shop",
                )}
              />
              {biz.phone ? (
                <Button
                  label="Call"
                  size="sm"
                  variant="secondary"
                  icon={<Phone size={16} color={colors.brand700} />}
                  style={styles.flex}
                  onPress={() => {
                    void businessService.recordInteraction(biz.id, "CALL");
                    void Linking.openURL(`tel:${biz.phone}`);
                  }}
                />
              ) : null}
              {biz.lat && biz.lng ? (
                <Button
                  label="Directions"
                  size="sm"
                  variant="secondary"
                  icon={<MapPin size={16} color={colors.brand700} />}
                  style={styles.flex}
                  onPress={() => {
                    void businessService.recordInteraction(biz.id, "DIRECTIONS");
                    void openExternalUrl(`https://maps.google.com/?q=${biz.lat},${biz.lng}`);
                  }}
                />
              ) : null}
            </View>

            <View style={styles.actionGrid}>
              {queue?.isOpen ? (
                <Button
                  label={busy ? "Joining…" : "Join Queue"}
                  size="sm"
                  icon={<Users size={16} color={colors.white} />}
                  style={styles.flex}
                  onPress={handleJoinQueue}
                />
              ) : null}
              <Button
                label={pkg?.primaryCtaLabel ?? "Book / Order"}
                size="sm"
                style={styles.flex}
                onPress={requireAuth(() => setBookingOpen(true), "Sign in to place a booking")}
              />
              <Button
                label="Walk-in"
                size="sm"
                variant="secondary"
                style={styles.flex}
                onPress={requireAuth(() => setWalkInPayOpen(true), "Sign in for walk-in counter payment")}
              />
              {biz.upiId ? (
                <Button
                  label="Pay Shop"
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
            <Text style={styles.storiesHeading}>Stories & Highlights</Text>
            <StoryRail stories={combinedStories} onOpenStory={(s) => setActiveStory(s)} />
          </View>
        ) : null}

        {/* 6-Tab Storefront Strip */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabStrip} contentContainerStyle={{ minWidth: "100%" }}>
          {(
            [
              { key: "catalog", label: `${pkg?.catalogNoun ?? "Catalog"} (${biz.catalog.length})` },
              { key: "posts", label: `Posts (${posts?.length ?? 0})` },
              { key: "work", label: `Work (${workPhotos.length})` },
              { key: "about", label: "About" },
              { key: "reviews", label: `Reviews (${reviews?.length ?? 0})` },
              { key: "mine", label: `Mine (${myBizAppointments.length + (myQueueToken ? 1 : 0)})` },
            ] as { key: DetailTab; label: string }[]
          ).map((tItem) => {
            const on = tab === tItem.key;
            return (
              <TouchableOpacity key={tItem.key} onPress={() => setTab(tItem.key)} style={[styles.tabCell, on && styles.tabCellActive]}>
                <Text style={[styles.tabLabel, on && styles.tabLabelActive]} numberOfLines={1}>
                  {tItem.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.tabBody}>
          {tab === "catalog" ? (
            biz.catalog.length === 0 ? (
              <EmptyState title="No items listed yet" />
            ) : (
              biz.catalog.map((item) => {
                const qty = cart[item.id] ?? 0;
                const price = item.salePrice ?? item.price;
                const soldOut = item.stockStatus === "OUT_OF_STOCK";
                return (
                  <Card key={item.id}>
                    <View style={styles.rowBetween}>
                      {item.image ? (
                        <Image source={{ uri: item.image }} style={styles.catalogThumb} />
                      ) : null}
                      <View style={styles.flex}>
                        <View style={styles.badgeRow}>
                          <Text style={typography.h3}>{item.name}</Text>
                          {item.bestSeller ? <BadgePill label="Popular" tone="amber" /> : null}
                          {soldOut ? <BadgePill label="Sold out" tone="red" /> : null}
                        </View>
                        {item.description ? (
                          <Text style={typography.small} numberOfLines={2}>
                            {item.description}
                          </Text>
                        ) : null}
                        <Text style={styles.priceText}>
                          ₹{price.toLocaleString("en-IN")}
                          {item.salePrice && item.price > item.salePrice ? `  (₹${item.price})` : ""}
                        </Text>
                      </View>
                      {!soldOut ? (
                        <View style={styles.stepper}>
                          {qty > 0 ? (
                            <>
                              <TouchableOpacity onPress={() => adjustCart(item, -1)} style={styles.stepBtn}>
                                <Minus size={14} color={colors.brand700} weight="bold" />
                              </TouchableOpacity>
                              <Text style={styles.stepQty}>{qty}</Text>
                            </>
                          ) : null}
                          <TouchableOpacity onPress={() => adjustCart(item, 1)} style={styles.stepBtn}>
                            <Plus size={14} color={colors.brand700} weight="bold" />
                          </TouchableOpacity>
                        </View>
                      ) : null}
                    </View>
                  </Card>
                );
              })
            )
          ) : null}

          {tab === "posts" ? (
            (posts?.length ?? 0) === 0 ? (
              <EmptyState title="No shop posts yet" message="Updates shared by this business appear here." />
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

          {tab === "work" ? (
            workPhotos.length === 0 ? (
              <EmptyState title="No work photos yet" message="Completed work and gallery shots appear here." />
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

          {tab === "about" ? (
            <View style={styles.section}>
              <Card>
                <Text style={typography.h3}>About</Text>
                <Text style={typography.body}>{biz.description || "Local neighborhood business on STRYT."}</Text>
                <Text style={[typography.h3, { marginTop: spacing.xs }]}>{pkg?.hoursLabel ?? "Hours"}</Text>
                <Text style={typography.body}>{biz.hours || "Contact shop for timings"}</Text>
              </Card>

              <MiniMapCard
                lat={biz.lat}
                lng={biz.lng}
                label={biz.name}
                address={[biz.addressLine1, biz.city].filter(Boolean).join(", ")}
                kind="business"
                radiusKm={biz.broadcastRadius}
                distanceLabel={biz.distanceKm > 0 ? `${biz.distanceKm.toFixed(1)} km` : undefined}
              />

              {loyaltyCard && loyaltyCard.isActive ? (
                <Card style={{ backgroundColor: colors.brand50, borderColor: colors.brand200 }}>
                  <View style={styles.rowBetween}>
                    <View style={styles.rowGap}>
                      <Stamp size={20} color={colors.brand700} weight="duotone" />
                      <Text style={typography.h3}>Loyalty Stamp Card</Text>
                    </View>
                    <BadgePill label={`${(extraStamps[biz.id] ?? 0)} / ${loyaltyCard.target}`} tone="brand" />
                  </View>
                  <Text style={typography.small}>Reward: {loyaltyCard.reward}</Text>
                  <Button
                    label="Collect stamp at counter"
                    size="sm"
                    variant="secondary"
                    onPress={requireAuth(() => addStamp(biz.id), "Sign in to collect loyalty stamps")}
                  />
                </Card>
              ) : null}

              <Card>
                <InputField
                  label="Ask a public question"
                  value={questionText}
                  onChangeText={setQuestionText}
                  placeholder="Ask about availability, pricing, or timings…"
                />
                <Button label="Post question" size="sm" onPress={submitAsk} />
              </Card>
              {(qnaList ?? []).map((q) => (
                <Card key={q.id}>
                  <Text style={typography.h3}>{q.question}</Text>
                  <Text style={typography.small}>Asked by {q.askerName}</Text>
                  {q.answer ? <Text style={styles.answerText}>Shop reply: {q.answer}</Text> : null}
                </Card>
              ))}

              <Button
                label="Report listing"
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
                    <View style={styles.rowGap}>
                      <Avatar uri={r.raterAvatar} name={r.raterName} size={32} />
                      <Text style={typography.h3}>{r.raterName}</Text>
                    </View>
                    <BadgePill label={`★ ${r.rating}`} tone="amber" />
                  </View>
                  <Text style={typography.body}>{r.comment}</Text>
                  {r.ownerReply ? <Text style={styles.answerText}>Owner reply: {r.ownerReply}</Text> : null}
                </Card>
              ))}
            </View>
          ) : null}

          {tab === "mine" ? (
            <View style={styles.section}>
              {myQueueToken ? (
                <Card style={{ backgroundColor: colors.pink50, borderColor: colors.pink200 }}>
                  <View style={styles.rowBetween}>
                    <Text style={typography.h3}>Your Live Queue Token #{myQueueToken.position}</Text>
                    <BadgePill label={myQueueToken.status} tone="pink" />
                  </View>
                  <Text style={typography.small}>{myQueueToken.peopleAhead} ahead · ~{myQueueToken.estWaitMin}m</Text>
                  <Button label="Pay Queue Visit" size="sm" onPress={() => setQueuePayOpen(true)} />
                </Card>
              ) : null}

              {myBizAppointments.length === 0 ? (
                <EmptyState title="No bookings or orders here yet" message="Your appointments, walk-ins, and orders with this shop appear here." />
              ) : (
                myBizAppointments.map((apt) => (
                  <Card key={apt.id} onPress={() => navigation.navigate("MyAppointments")}>
                    <View style={styles.rowBetween}>
                      <Text style={typography.h3}>{apt.packageName || "Booking"}</Text>
                      <BadgePill label={apt.status} tone={apt.status === "ACCEPTED" || apt.status === "COMPLETED" ? "green" : "brand"} />
                    </View>
                    <Text style={typography.small}>
                      {apt.dateLabel} · {apt.timeLabel}
                      {apt.packagePrice ? ` · ₹${apt.packagePrice.toLocaleString("en-IN")}` : ""}
                    </Text>
                  </Card>
                ))
              )}
            </View>
          ) : null}

          {refreshing ? <LoadingView /> : null}
        </View>
      </ScrollView>

      {cartItems.length > 0 ? (
        <View style={styles.cartBar}>
          <View>
            <Text style={styles.cartCount}>{cartItems.reduce((s, c) => s + c.qty, 0)} items</Text>
            <Text style={styles.cartTotal}>₹{cartTotal.toLocaleString("en-IN")}</Text>
          </View>
          <Button label="Checkout" size="sm" onPress={requireAuth(() => setCartOpen(true), "Sign in to checkout")} />
        </View>
      ) : null}

      <AppointmentSheet
        visible={bookingOpen}
        targetId={biz.id}
        targetName={biz.name}
        targetAvatar={biz.coverImage}
        targetType="BUSINESS"
        availabilityNote={biz.hours}
        deliverySupported={Boolean(biz.deliveryEnabled)}
        deliveryFee={biz.deliveryFee ?? 0}
        upiId={biz.upiId}
        paymentTiming={biz.paymentTiming ?? "AT_APPOINTMENT"}
        depositPercent={biz.depositPercent}
        defaultSlotCapacity={biz.maxConcurrentBookings ?? 1}
        targetPackageKey={biz.packageKey}
        onCreated={() => {
          void refetchMine();
          navigation.navigate("MyAppointments");
        }}
        onClose={() => setBookingOpen(false)}
      />

      <CartCheckoutSheet
        visible={cartOpen}
        targetId={biz.id}
        targetName={biz.name}
        targetAvatar={biz.coverImage}
        catalog={biz.catalog}
        cartQty={cart}
        onStepItem={stepCartId}
        deliverySupported={Boolean(biz.deliveryEnabled)}
        deliveryFee={biz.deliveryFee ?? 0}
        upiId={biz.upiId}
        paymentTiming={biz.paymentTiming ?? "AT_APPOINTMENT"}
        availabilityNote={biz.hours}
        onCreated={() => {
          setCart({});
          void refetchMine();
          navigation.navigate("MyAppointments");
        }}
        onClose={() => setCartOpen(false)}
      />

      <WalkInPaySheet
        visible={walkInPayOpen}
        targetId={biz.id}
        payeeName={biz.name}
        upiId={biz.upiId}
        catalog={biz.catalog}
        onPaid={() => void refetchMine()}
        onClose={() => setWalkInPayOpen(false)}
      />

      <CustomPaySheet
        visible={customPayOpen}
        targetType="BUSINESS"
        targetId={biz.id}
        payeeName={biz.name}
        upiId={biz.upiId}
        onClose={() => setCustomPayOpen(false)}
      />

      {myQueueToken ? (
        <QueuePaymentSheet
          visible={queuePayOpen}
          tokenId={myQueueToken.tokenId}
          tokenNumber={myQueueToken.position}
          payeeName={biz.name}
          upiId={biz.upiId}
          onPaid={() => void refetchMyQueues()}
          onClose={() => setQueuePayOpen(false)}
        />
      ) : null}

      <PhotoViewerModal
        visible={viewerIndex !== null}
        photos={workPhotos}
        initialIndex={viewerIndex ?? 0}
        onClose={() => setViewerIndex(null)}
      />

      <ShareCardModal
        visible={shareOpen}
        title={biz.name}
        subtitle={biz.categoryName}
        shareUrl={shareUrl}
        shareMessage={`Check out ${biz.name} on STRYT`}
        onClose={() => setShareOpen(false)}
      />
      <ShareToChatSheet
        visible={shareChatOpen}
        messageText={`Check out ${biz.name} on STRYT: ${shareUrl}`}
        onClose={() => setShareChatOpen(false)}
      />
      <AddToListSheet
        visible={listOpen}
        targetType="BUSINESS"
        targetId={biz.id}
        targetName={biz.name}
        onClose={() => setListOpen(false)}
      />
      <ReportSheet
        visible={reportOpen}
        targetLabel={biz.name}
        targetType="BUSINESS"
        targetId={biz.id}
        onClose={() => setReportOpen(false)}
      />
      <ReviewSheet
        visible={reviewOpen}
        targetName={biz.name}
        submitting={reviewBusy}
        onSubmit={submitReview}
        onClose={() => setReviewOpen(false)}
      />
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
  body: { paddingBottom: 92 },
  headerIcons: { flexDirection: "row", alignItems: "center", gap: 12 },
  storefrontHead: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  coverBox: { height: 136, position: "relative", backgroundColor: colors.brand100 },
  coverImg: { width: "100%", height: "100%" },
  coverFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
  coverScrim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(26,21,48,0.18)" },
  coverTopRow: { position: "absolute", top: 10, left: spacing.md, right: spacing.md, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  coverCatPill: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(255,255,255,0.94)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, maxWidth: "65%" },
  coverCatText: { fontSize: 11.5, fontWeight: "700", color: colors.ink900 },
  storefrontBody: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: 10 },
  identityOverlapRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: -32 },
  shopLogoRing: { width: 78, height: 78, borderRadius: 21, padding: 3, alignItems: "center", justifyContent: "center" },
  shopLogoInner: { width: 72, height: 72, borderRadius: 18, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  shopLogoImg: { width: "100%", height: "100%" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  scorecard: { flexDirection: "row", alignItems: "center", backgroundColor: colors.ink50, borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingVertical: 10 },
  scoreCell: { flex: 1, alignItems: "center" },
  scoreDivider: { width: 1, height: 24, backgroundColor: colors.line },
  scoreValue: { fontSize: 15, fontWeight: "800", color: colors.ink900 },
  scoreLabel: { fontSize: 11, fontWeight: "600", color: colors.ink500, marginTop: 1 },
  storiesStrip: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.xs },
  storiesHeading: { fontSize: 12, fontWeight: "700", color: colors.ink500 },
  tabStrip: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  tabCell: { paddingHorizontal: 14, paddingVertical: 12, alignItems: "center", borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabCellActive: { borderBottomColor: colors.brand600 },
  tabLabel: { fontSize: 12.5, fontWeight: "600", color: colors.ink500 },
  tabLabelActive: { color: colors.brand700, fontWeight: "800" },
  tabBody: { padding: spacing.md, gap: spacing.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" },
  actionGrid: { flexDirection: "row", gap: spacing.xs },
  catalogThumb: { width: 58, height: 58, borderRadius: radii.sm, backgroundColor: colors.ink100 },
  priceText: { fontSize: 15, fontWeight: "800", color: colors.ink900, marginTop: 4 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepBtn: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.brand50, borderWidth: 1, borderColor: colors.brand200, alignItems: "center", justifyContent: "center" },
  stepQty: { fontSize: 14, fontWeight: "800", color: colors.ink900 },
  section: { gap: spacing.sm },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  photoTile: { width: "48%", borderRadius: radii.md, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  photoImg: { width: "100%", height: 132, backgroundColor: colors.ink100 },
  photoCaption: { padding: spacing.xs, fontSize: 12, fontWeight: "600", color: colors.ink800 },
  answerText: { ...typography.body, color: colors.brand700, marginTop: 4 },
  cartBar: { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cartCount: { fontSize: 12, color: colors.ink500, fontWeight: "600" },
  cartTotal: { fontSize: 17, fontWeight: "800", color: colors.ink900 },
});
