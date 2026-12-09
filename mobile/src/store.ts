import { createContext, useContext } from "react";
import type { BookmarkTarget, CurrentUser, Role } from "@/core/types";
import type { BookmarkKey, FollowKey, UserList } from "@/store/sliceTypes";
import type { LiveNotificationAlert } from "@/store/useNotificationBadges";

export type ContextType = "customer" | "business" | "provider" | "delivery";

export interface ActiveContext {
  type: ContextType;
  id: string | null;
  name: string;
}

export interface AppState {
  user: CurrentUser;
  refreshUser: (options?: { throwOnError?: boolean }) => Promise<void>;

  area: string;
  city: string;
  setArea: (area: string) => void;

  activeRole: Role;
  roles: Role[];
  setActiveRole: (r: Role) => void;
  addRole: (r: Role) => Promise<void>;

  activeContext: ActiveContext;
  setContext: (ctx: ActiveContext) => void;
  ownedBusinessIds: string[];
  delegatedBusinessIds: string[];
  manageableBusinessIds: string[];
  ownedProviderId: string | null;
  ownedEntitiesLoaded: boolean;

  businessPasswordIsSet: boolean;
  providerPasswordIsSet: boolean;
  businessRecoveryIsSet: boolean;
  providerRecoveryIsSet: boolean;
  businessPasswordRequired: Record<string, boolean>;
  pendingContextSwitch: { ctx: ActiveContext; dest: string } | null;
  attemptSwitchContext: (ctx: ActiveContext, dest: string) => boolean;
  confirmPendingSwitch: () => string | null;
  cancelPendingSwitch: () => void;
  refreshEntityPasswordStatus: () => Promise<void>;

  bookmarks: BookmarkKey[];
  toggleBookmark: (type: BookmarkTarget, id: string) => void;
  isBookmarked: (type: BookmarkTarget, id: string) => boolean;

  follows: FollowKey[];
  toggleFollow: (type: "BUSINESS" | "PROVIDER" | "USER", id: string, name?: string) => void;
  isFollowing: (type: "BUSINESS" | "PROVIDER" | "USER", id: string) => boolean;
  refreshSocial?: () => Promise<void>;

  viewedStories: string[];
  markStoryViewed: (id: string) => void;

  meToos: string[];
  toggleMeToo: (requestId: string) => void;

  likes: string[];
  toggleLike: (postId: string) => void;
  votes: Record<string, string>;
  votePoll: (postId: string, optionId: string | null) => void;

  savedCoupons: string[];
  toggleCoupon: (id: string) => void;

  extraStamps: Record<string, number>;
  addStamp: (cardId: string) => void;

  endorsed: string[];
  toggleEndorse: (providerId: string, skill: string) => void;

  vouched: string[];
  toggleVouch: (providerId: string) => void;

  notifySubs: string[];
  toggleNotify: (key: string) => void;

  queuesJoined: string[];
  joinQueue: (businessId: string) => void;

  lists: UserList[];
  createList: (name: string, emoji: string) => Promise<string>;
  addToList: (listId: string, type: BookmarkTarget, id: string) => Promise<boolean>;
  deleteList: (listId: string) => Promise<void>;
  removeFromList: (listId: string, type: BookmarkTarget, id: string) => Promise<void>;
  isInAnyList: (type: BookmarkTarget, id: string) => boolean;

  profileReady: boolean;
  profileLoadError: boolean;
  offerNotificationPermission: () => Promise<void>;

  chatUnread: number;
  setChatUnread: (n: number) => void;
  notifUnread: number;
  refreshNotifBadges: () => void;
  liveNotification: LiveNotificationAlert | null;
  dismissLiveNotification: () => void;

  toast: string | null;
  showToast: (msg: string) => void;

  isAuthed: boolean;
  authReady: boolean;
  signIn: () => void;
  signOut: () => Promise<boolean>;

  isGuest: boolean;
  guestLocation: { lat: number; lng: number } | null;
  guestLocationStatus: "idle" | "asking" | "granted" | "denied";
  requestGuestLocation: () => void;
  setGuestLocation: (loc: { lat: number; lng: number }) => void;

  dataSaver: boolean;
  setDataSaver: (v: boolean) => void;

  notifExplainerPending: boolean;
  confirmNotifExplainer: () => void;
  dismissNotifExplainer: () => void;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
