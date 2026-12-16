/**
 * Pure notification push formatting & redaction helpers (ISSUE-044).
 *
 * Ensures every push notification carries the clear, human-readable event
 * purpose (booking venue/time/service, follow requester, payment amount, etc.)
 * rather than legacy placeholders ("Booking or order update" / "Open STRYT to
 * view this update."), while sanitizing accidental private phone numbers,
 * email addresses, and OTP verification codes before transit.
 */

const PLACEHOLDER_TITLES = new Set([
  "",
  "stryt activity",
  "stryt update",
  "booking or order update",
  "delivery update",
  "new message",
  "notification",
]);

const PLACEHOLDER_BODIES = new Set([
  "",
  "open stryt to view this update.",
  "you have a new notification",
  "you have a new notification.",
]);

const TYPE_DEFAULT_TITLES: Record<string, string> = {
  APPOINTMENT: "Booking update",
  DELIVERY: "Delivery update",
  CHAT: "New message",
  NEARBY_REQUEST: "Nearby request",
  QUOTE_BROADCAST: "New quote request",
  PROPOSAL: "New proposal",
  AGREEMENT: "Service agreement update",
  FOLLOW_REQUEST: "New follow request",
  FOLLOW_ACCEPTED: "Follow request accepted",
  VERIFICATION_DECIDED: "Listing verification update",
  BULK_DEAL_DEPOSIT_CONFIRMED: "Group buy deposit confirmed",
  BULK_DEAL_DEPOSIT_REJECTED: "Deposit needs re-verification",
  BULK_DEAL_UNLOCKED: "Group buy unlocked",
  BULK_DEAL_REFUNDED: "Group buy refund update",
  BULK_DEAL_EXTENDED: "Group buy extended",
  GROUP_BUY_UNLOCKED: "Group buy unlocked",
  STORY_REACTION: "Story reaction",
  COMMUNITY_RESOLVED: "Community post updated",
  TEAM_ACCESS: "Team access update",
  SYSTEM: "STRYT update",
};

export function isPlaceholderPushTitle(title: string | null | undefined): boolean {
  const norm = (title ?? "").trim().toLowerCase();
  return PLACEHOLDER_TITLES.has(norm);
}

export function isPlaceholderPushBody(body: string | null | undefined): boolean {
  const norm = (body ?? "").trim().toLowerCase();
  return PLACEHOLDER_BODIES.has(norm);
}

function collapseWhitespace(text: string): string {
  return text.replace(/[\r\n]+/g, " · ").replace(/\s{2,}/g, " ").trim();
}

function sanitizePushText(text: string): string {
  let out = collapseWhitespace(text);
  // Redact accidental OTP codes or direct auth links before push transport.
  out = out.replace(/\b(otp|verification code|code)\s*[:-]?\s*\d{4,8}\b/gi, "$1 [hidden]");
  // Redact explicit email addresses or raw 10+ digit Indian phone numbers if embedded.
  out = out.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[hidden email]");
  out = out.replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, "[hidden number]");
  // Redact explicit UPI deep links if accidentally placed inside freeform body text.
  out = out.replace(/upi:\/\/pay\S+/gi, "[UPI payment link]");
  // Redact bare UPI VPAs (e.g. merchant@oksbi, 9876543210@ybl) without disturbing @mentions.
  out = out.replace(/\b[A-Z0-9._-]{2,}@[A-Z][A-Z0-9]{1,}\b(?![.\w])/gi, "[hidden UPI]");
  return out;
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

export interface PushFormatInput {
  type?: string | null;
  title?: string | null;
  body?: string | null;
  targetName?: string | null;
  entityType?: string | null;
}

export interface FormattedPushContent {
  title: string;
  body: string;
}

export function formatPushNotificationContent(input: PushFormatInput): FormattedPushContent {
  const normType = (input.type ?? "SYSTEM").trim().toUpperCase() || "SYSTEM";
  const rawTitle = sanitizePushText(input.title ?? "");
  const rawBody = sanitizePushText(input.body ?? "");
  const cleanTarget = sanitizePushText(input.targetName ?? "");

  let title = rawTitle;
  if (!title || isPlaceholderPushTitle(title)) {
    title = TYPE_DEFAULT_TITLES[normType] ?? "STRYT update";
  }

  // Help multi-business owners immediately identify which listing a seller event belongs to.
  if (
    cleanTarget &&
    (input.entityType === "BUSINESS" || input.entityType === "PROVIDER") &&
    !title.toLowerCase().includes(cleanTarget.toLowerCase()) &&
    !rawBody.toLowerCase().includes(cleanTarget.toLowerCase())
  ) {
    title = `${title} · ${cleanTarget}`;
  }

  let body = rawBody;
  if (!body || isPlaceholderPushBody(body)) {
    body = cleanTarget
      ? `Tap to check your latest update for ${cleanTarget}.`
      : "Tap to view full details in STRYT.";
  }

  return {
    title: truncateText(title, 90),
    body: truncateText(body, 220),
  };
}
