import type { CommunityPost } from "./social";

// The signed-in user, public profiles, and app-wide notification/bookmark
// primitives that don't belong to any single other domain.

export type Role = "customer" | "business_owner" | "provider";

export type BookmarkTarget = "BUSINESS" | "PROVIDER" | "REQUEST";

export type NotificationType =
  | "NEW_BUSINESS"
  // Admin-facing: a business is sitting in the review queue (20260933).
  | "ADMIN_REVIEW_QUEUE"
  | "NEW_PROVIDER"
  | "NEW_PLACE"
  | "NEARBY_REQUEST"
  | "PROPOSAL"
  | "AGREEMENT"
  | "OFFER"
  | "ME_TOO"
  | "GROUP_BUY_UNLOCKED"
  | "QUOTE_BROADCAST"
  | "LOCATION_REQUEST"
  | "LOCATION_APPROVED"
  | "LOCATION_DENIED"
  | "LOCATION_REVOKED"
  | "COMMUNITY_COMMENT"
  // The rest of the community loop (20260896). Before these, liking a post,
  // answering someone's question with a recommendation, resolving a lost-and-
  // found, closing a poll, being @mentioned, and an urgent street alert were all
  // silent — you had to already be looking at the app for any of it to land.
  | "COMMUNITY_LIKE"
  | "COMMUNITY_RECOMMENDATION"
  | "COMMUNITY_RESOLVED"
  | "COMMUNITY_POLL_ENDED"
  | "COMMUNITY_MENTION"
  /** Someone replied to YOUR comment, as distinct from commenting on your post
   *  (20260926). Nested replies shipped in 20260807 without ever notifying the
   *  person being replied to. */
  | "COMMUNITY_REPLY"
  /** Someone reacted to your comment (20260927). comment_reactions shipped in
   *  20260895 with no notification trigger, unlike post_likes. */
  | "COMMUNITY_COMMENT_REACTION"
  /** Broadcast to neighbours within radius when an ALERT is posted. Rate-limited
   *  and capped server-side, and opt-out-able via users.notif_nearby_alerts. */
  | "NEARBY_ALERT"
  | "REPORT_RESOLVED"
  | "STORY_REACTION"
  | "SAVED_SEARCH_MATCH"
  | "VERIFICATION_DECIDED"
  | "QUEUE_UPDATE"
  | "APPOINTMENT"
  | "DELIVERY"
  | "BUSINESS_ACCESS"
  | "PROPOSAL_COUNTER"
  | "RATING"
  | "RATING_REPLY"
  | "BULK_DEAL_PLEDGE"
  | "BULK_DEAL_DEPOSIT_CLAIMED"
  // These two were already inserted by 20260900_bulk_deal_campaigns.sql's
  // confirm/reject_deposit RPCs but were never added here — an orphaned type,
  // silently rendering as a generic bell, exactly the failure mode
  // communityNotifications.test.ts exists to catch. Added while touching the
  // adjacent bulk-deal types above, not part of the flow-completeness audit
  // fixes themselves.
  | "BULK_DEAL_DEPOSIT_CONFIRMED"
  | "BULK_DEAL_DEPOSIT_REJECTED"
  // The campaign-lifecycle three. BULK_DEAL_UNLOCKED is the "your claim pass is
  // ready" payoff of the whole bulk-buying feature and had been rendering as a
  // generic grey bell since 20260900 (gap log #17).
  | "BULK_DEAL_UNLOCKED"
  | "BULK_DEAL_REFUNDED"
  | "BULK_DEAL_EXTENDED"
  // Found by the same pass, once the drift guard stopped filtering to an
  // allowlist of prefixes — orphaned since 20260818 / 20260824 respectively.
  | "LIVE_LOCATION"
  | "CUSTOM_PAYMENT_RECEIVED"
  | "CUSTOM_PAYMENT_CONFIRMED"
  | "CUSTOM_PAYMENT_REJECTED"
  | "PG_RESIDENT_INVITE"
  | "PG_RENT_DUE"
  | "PG_RENT_CLAIM"
  | "PG_RENT_CONFIRMED"
  | "PG_TICKET"
  | "REPORT_RESOLVED"
  | "QNA"
  | "CHAT"
  | "SYSTEM";

/** Semantic tone for a notification's status pill / accent — maps to the
 *  app's existing semantic color tokens (green/red/amber/blue/purple/gray). */
export type NotificationTone = "success" | "danger" | "warning" | "info" | "brand" | "neutral" | "accent" | "primary" | "positive";

/** Structured, per-type enrichment snapshotted at notification-creation time
 *  (DB trigger or service call) from data that already exists in scope right
 *  then — a proposer's avatar, a deal's ₹ amount, a listing's cover photo,
 *  a verification rejection reason, etc. Deliberately a snapshot, not a live
 *  join: a notification is a historical record, so it should read exactly as
 *  it did when created even if the source entity later changes (same
 *  reasoning as `appointments.customer_avatar` being copied at booking time).
 *  Always optional — every field must degrade gracefully to plain title/body
 *  when absent (older rows, or a type that hasn't been enriched). */
export interface NotificationMetadata {
  /** Allows additional dynamic properties while remaining strictly typed. */
  [key: string]: any;
  /** Person/business/provider avatar or cover photo for a circular treatment. */
  avatarUrl?: string;
  /** A larger photo for a listing-style thumbnail (business/provider/story cover). */
  imageUrl?: string;
  /** Display name of the acting person/entity, when distinct from the title. */
  actorName?: string;
  /** ₹ amount relevant to the notification (quote price, deal value, payment). */
  amount?: number;
  /** Short label paired with `amount`, e.g. "Quoted", "Paid", "Deal value". */
  amountLabel?: string;
  /** Short structured status text, e.g. "Confirmed", "Rejected", "Pending". */
  statusPill?: string;
  /** Semantic tone driving the status pill / accent color. */
  tone?: NotificationTone;
  /** Free-text reason (verification rejection, report outcome, etc.). */
  reason?: string;
  /** A single emoji for lightweight reactions (story reactions, etc.). */
  emoji?: string;
  /** Category label for discovery-type notifications. */
  category?: string;
  /** Group-buy / "me too" progress, e.g. { current: 6, target: 10 }. */
  progressCurrent?: number;
  progressTarget?: number;
  /** Group 1 Appointments: ID of the appointment record. */
  appointmentId?: string;
  /** Scheduled ISO timestamp. */
  scheduledFor?: string;
  /** Human-readable date label, e.g. "Tomorrow, 12 Sep". */
  dateLabel?: string;
  /** Human-readable time label, e.g. "10:30 AM". */
  timeLabel?: string;
  /** Reschedule: Original time slot before change, e.g. "11:30 AM". */
  originalTimeLabel?: string;
  /** Name of service/package booked. */
  serviceName?: string;
  /** Party size / number of guests. */
  partySize?: number;
  /** Fulfillment mode: in-store visit or home delivery. */
  fulfillmentType?: "IN_STORE" | "DELIVERY";
  /** Group 2 Deliveries & Logistics */
  deliveryId?: string;
  batchId?: string;
  handoffCode?: string;
  /** The order was left at the door with a photo as proof instead of being handed over (20261004). */
  leftAtDoor?: boolean;
  pickupAddress?: string;
  dropoffAddress?: string;
  etaText?: string;
  stopCount?: number;
  agentName?: string;
  agentPhone?: string;
  customerPhone?: string;
  cancelReason?: string;
  cancelNote?: string;
  /** Group 3 Community, Feeds, Street Alerts & Social Interactions */
  postId?: string;
  commentId?: string;
  storyId?: string;
  severity?: "INFO" | "WARNING" | "URGENT";
  area?: string;
  recommendedName?: string;
  recommendedId?: string;
  recommendedType?: "BUSINESS" | "PROVIDER";
  recommendedAvatar?: string;
  /** Group 4 Bulk Buying Hub, Deals & Group Buying */
  dealId?: string;
  dealTitle?: string;
  tokenCode?: string;
  quantity?: number;
  unitPrice?: number;
  depositAmount?: number;
  balanceDue?: number;
  paymentRef?: string;
  paymentMethod?: string;
  pledgerUserId?: string;
  /** Group 5 Live Presence, Radar & Location Approvals */
  requesterUserId?: string;
  ownerUserId?: string;
  shareId?: string;
  conversationId?: string;
  lat?: number;
  lng?: number;
  /** Group 6 Custom Payments & Direct In-Person Transactions */
  paymentId?: string;
  targetName?: string;
  payerName?: string;
  note?: string;
  /** Group 7 Trust, Ratings, Reviews & Safety Reports */
  rating?: number;
  ratingId?: string;
  raterName?: string;
  comment?: string;
  replyText?: string;
  reportId?: string;
  businessName?: string;
  /** Group 8 Local Discovery, Places & Category Announcements */
  businessId?: string;
  providerId?: string;
  placeId?: string;
  offerId?: string;
  offerCode?: string;
  offerTitle?: string;
  discountText?: string;
  validUntil?: string;
  address?: string;
  phone?: string;
  providerName?: string;
  placeName?: string;
  /** Group 9 Proposals, Quotes & Bargain Counteroffers */
  requestId?: string;
  requestTitle?: string;
  proposalId?: string;
  counterId?: string;
  agreementId?: string;
  proposerName?: string;
  proposerAvatar?: string;
  quotedPrice?: number;
  counterPrice?: number;
  agreedPrice?: number;
  message?: string;
  /** Group 10 Identity, Role Management & System Administration */
  senderId?: string;
  senderName?: string;
  question?: string;
  answer?: string;
  scopes?: string[];
  /** Contextual action buttons supported on the notification card. */
  actions?: (
    | "ACCEPT"
    | "DECLINE"
    | "CALENDAR"
    | "RESCHEDULE"
    | "DIRECTIONS"
    | "PAY"
    | "ACCEPT_DELIVERY"
    | "DECLINE_DELIVERY"
    | "TRACK_DELIVERY"
    | "CALL_RIDER"
    | "CALL_CUSTOMER"
    | "REASSIGN_DELIVERY"
    | "VIEW_POST"
    | "SHARE_ALERT"
    | "REPLY_COMMENT"
    | "VIEW_RECOMMENDED"
    | "CONFIRM_DEPOSIT"
    | "REJECT_DEPOSIT"
    | "VIEW_DEAL"
    | "VIEW_CLAIM_PASS"
    | "SHARE_DEAL"
    | "APPROVE_LOCATION"
    | "DECLINE_LOCATION"
    | "VIEW_ON_MAP"
    | "TRACK_LIVE"
    | "OPEN_CHAT"
    | "CONFIRM_CUSTOM_PAYMENT"
    | "REJECT_CUSTOM_PAYMENT"
    | "VIEW_RECEIPT"
    | "VIEW_STORE"
    | "RETRY_PAYMENT"
    | "REPLY_RATING"
    | "VIEW_REVIEW"
    | "REVIEW_BUSINESS"
    | "VIEW_ADMIN"
    | "VIEW_REPORT_TARGET"
    | "VIEW_BUSINESS"
    | "VIEW_PROVIDER"
    | "VIEW_PLACE"
    | "CLAIM_OFFER"
    | "CALL"
    | "BOOK_APPOINTMENT"
    | "VIEW_QUOTE"
    | "ACCEPT_QUOTE"
    | "COUNTER_QUOTE"
    | "ACCEPT_COUNTER"
    | "DECLINE_COUNTER"
    | "JOIN_DEAL"
    | "VIEW_AGREEMENT"
    | "CONFIRM_PAYMENT"
    | "REJECT_PAYMENT"
    | "SEND_QUOTE"
    | "VIEW_REQUEST"
    | "SWITCH_BUSINESS"
    | "RESUBMIT_VERIFY"
    | "REPLY_CHAT"
    | "ANSWER_QNA"
    | "VIEW_QNA"
    | "VIEW_DETAILS"
    | "READY_FOR_REDELIVERY"
  )[];
  /** Target entity reference for scoping and deep-links. */
  targetType?: "BUSINESS" | "PROVIDER";
  targetId?: string;
}

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  deepLink: string;
  isRead: boolean;
  /** Human-friendly relative label, e.g. "2h ago" — for display only. */
  time: string;
  /** Raw ISO timestamp — used for day-grouping (Today/Yesterday/Earlier). */
  createdAt: string;
  /** Present only for notifications created after the metadata column shipped
   *  and enriched by their creation path — see NotificationMetadata. */
  metadata?: NotificationMetadata | null;
}

export interface PublicUser {
  id: string;
  name: string; // real name — shown only where a relationship permits; prefer `alias` publicly
  /** Unique public handle — the identity strangers should see. */
  alias?: string | null;
  phone?: string;
  whatsapp?: string;
  avatar: string;
  area: string;
  /** Precomputed server-side from the viewer's own coords — never the
   *  target's raw coordinates, see ISS-009. Deprecated in favor of distanceBand. */
  distanceKm?: number;
  /** Coarse server-computed distance band (SEC-03), present only when target opted into location_public. */
  distanceBand?: "under 1 km" | "1 to 3 km" | "3 to 5 km" | "5 to 10 km" | "10+ km" | null;
  memberSince: string;
  ratingAvg: number;
  ratingCount: number;
  helpedCount: number;
  requestsCount: number;
  vouchCount: number;
  badges: string[];
  verifications: ("phone" | "id" | "address" | "business")[];
  reviewsGiven: { id: string; target: string; rating: number; comment: string; date: string }[];
  /** `showOnProfile` is the real, server-side flag (20260925). The older
   *  `hiddenOnProfile` was never populated from the DB — the hide control used
   *  to write only to the viewer's own localStorage, so it hid nothing from
   *  anyone else (COMMUNITY_POSTS_GAP_LOG #7). */
  posts?: (CommunityPost & { date?: string; likesCount?: number })[];
  requests?: { id: string; categoryName?: string; description: string; status: string; budget?: number; date: string }[];
  // requestId is nullable in the column (a proposal whose request was deleted keeps the row).
  proposalsGiven?: { id: string; requestId: string | null; requestTitle: string; price: number; note: string; date: string }[];
  proposalsReceivedCount?: number;
  showPostsPublicly?: boolean;
  showAsksPublicly?: boolean;
  showBadgesPublicly?: boolean;
  showPhonePublicly?: boolean;
  showEmailPublicly?: boolean;
  showCityPublicly?: boolean;
  showRatingPublicly?: boolean;
  /** Opt-in to showing the real `name` publicly instead of alias/first-name. Defaults false. */
  showNamePublicly?: boolean;
  email?: string;        // present only if the owner made it public
  locationShared?: boolean; // viewer currently has an approved location grant
  locationRequestStatus?: "NONE" | "PENDING" | "APPROVED" | "DENIED";
  ownedProvider?: {
    id: string;
    displayName: string;
    avatar?: string | null;
    ratingAvg?: number;
    ratingCount?: number;
    category?: string | null;
    isVerified?: boolean;
  } | null;
  ownedBusiness?: {
    id: string;
    name: string;
    coverImage?: string | null;
    ratingAvg?: number;
    ratingCount?: number;
    category?: string | null;
    isVerified?: boolean;
  } | null;
}

export interface CurrentUser {
  id: string;
  name: string;
  /** Unique public handle — the only identity strangers see; real `name` is private. */
  alias?: string | null;
  phone: string;
  whatsapp?: string | null;
  showWhatsappPublicly?: boolean;
  email?: string;
  avatar: string;
  roles: Role[];
  area: string;
  city: string;
  lat: number;
  lng: number;
  ratingAvg: number;
  ratingCount: number;
  language: string;
  notificationRadiusKm: number;
  showPostsPublicly?: boolean;
  showAsksPublicly?: boolean;
  showBadgesPublicly?: boolean;
  showPhonePublicly?: boolean;
  showEmailPublicly?: boolean;
  showCityPublicly?: boolean;
  showRatingPublicly?: boolean;
  /** Opt-in to showing the real `name` publicly instead of alias/first-name. Defaults false. */
  showNamePublicly?: boolean;
  locationPublic?: boolean; // global "anyone can see my exact location"
  /** Discovery/marketing push preferences, read by the send-push edge function
   *  at delivery time. These may only ever gate DISCOVERY notifications —
   *  bookings, queue updates, agreements, deliveries, chat and payments are
   *  transactional and always deliver regardless. Default true (opted in). */
  notifNewBusiness?: boolean;
  /** Receive NEARBY_ALERT broadcasts from neighbours (water cuts, road closures,
   *  safety notices). Unlike the others this is honoured at notification-INSERT
   *  time, not only at push time — a broadcast this wide shouldn't fill an
   *  opted-out neighbour's in-app list either. */
  notifNearbyAlerts?: boolean;
  notifNearbyRequests?: boolean;
  notifOffers?: boolean;
  /** Deliver without sound. Suppresses the alert, never the notification. */
  notifSilent?: boolean;
  /** Silence sounds 22:00–07:00 in the user's own `timezone`. */
  notifQuietHours?: boolean;
  notifDigestPush?: boolean;
  /** IANA zone, seeded from the device at sign-in. Quiet hours is meaningless
   *  without it, so send-push falls back to Asia/Kolkata when it's unset. */
  timezone?: string | null;
  customerEnabled?: boolean;
  customerDeletedAt?: string | null;
  deletionScheduledAt?: string | null;
  /** Set while an admin has suspended the account (account_suspensions); the app signs the person out. */
  suspendedAt?: string | null;
  suspensionReason?: string | null;
  /** Set once the user finishes or explicitly skips first-login onboarding (UserOnboard.tsx). */
  onboardingCompletedAt?: string | null;
  onboardingStep?: number;
  ageConfirmedAt?: string | null;
  /** Top-level category ids picked during first-run onboarding. A RANKING
   *  signal for Home's nearby rail only — never a filter that hides listings.
   *  Null/empty means no preference, which must render as the pre-redesign order. */
  interestCategoryIds?: string[] | null;
  /** Last accepted legal version. A failed read blocks protected routing. */
  termsAcceptedVersion?: string | null;
  termsAcceptedAt?: string | null;
}
