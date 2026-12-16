// STRYT — send-push edge function
// Contract (from notificationService): { userId, title, body, deepLink }
// Loads the recipient's Web Push and native FCM subscriptions and delivers a push.
//
// Degrades gracefully: if credentials are unset, it no-ops with 200.
//
// Required secrets (set with `supabase secrets set ...`):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY   (npx web-push generate-vapid-keys)
//   VAPID_SUBJECT                         (e.g. "mailto:team@stryt.app")
//   FIREBASE_SERVICE_ACCOUNT              (Full contents of Firebase Service Account JSON file)
//   SUPABASE_URL, SUPABASE_SECRET_KEYS       (auto-injected)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "https://esm.sh/web-push@3.6.7";

/**
 * The project's secret API key, for the RLS-bypassing admin client.
 *
 * Reads the new `SUPABASE_SECRET_KEYS` map the platform injects (our key is
 * named "default") instead of the legacy `SUPABASE_SERVICE_ROLE_KEY`. The
 * legacy service_role JWT is being retired because its value leaked in this
 * repo's git history, and it will be disabled in Settings -> API Keys.
 *
 * Falls back to the legacy variable so this deploys safely BEFORE the legacy
 * key is switched off, and keeps working if it is ever re-enabled.
 */
function secretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (keys?.default) return keys.default as string;
  } catch { /* malformed or absent -- fall through to the legacy key */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

// CORS allowlist — reflects only known app origins, never "*" (Security
// Audit M-3). Inlined (not a shared import) so this function deploys
// standalone via the Supabase dashboard.
const ALLOWED_ORIGINS = new Set([
  "https://stryt.in",
  "https://www.stryt.in",
  "https://localhost", // Capacitor Android/iOS WebView (androidScheme: 'https')
  "http://localhost:5173", // Vite dev
  "http://localhost:4173", // Vite preview
]);

function corsHeaders(req: Request, extraHeaders = "authorization, x-client-info, apikey, content-type"): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const allow = ALLOWED_ORIGINS.has(origin) ? origin : "https://stryt.in";
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": extraHeaders,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
    "Vary": "Origin",
  };
}

function json(body: unknown, status = 200, cors: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

const admin = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  secretKey(),
);

const EXACT_PUSH_HOSTS = new Set([
  "fcm.googleapis.com",
  "android.googleapis.com",
  "push.services.mozilla.com",
  "updates.push.services.mozilla.com",
  "updates-autopush.sandbox.push.mozilla.com",
  "updates-autopush.stage.mozaws.net",
  "web.push.apple.com",
]);

function isAllowedWebPushEndpoint(raw: string): boolean {
  if (!raw || raw.length > 2048) return false;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    if (u.username || u.password || u.port) return false;
    const host = u.hostname.toLowerCase();
    if (EXACT_PUSH_HOSTS.has(host)) return true;
    return (
      /^[a-z0-9-]+\.push\.services\.mozilla\.com$/.test(host) ||
      /^[a-z0-9-]+\.notify\.windows\.com$/.test(host) ||
      /^[a-z0-9-]+\.push\.apple\.com$/.test(host) ||
      /^[a-z0-9-]+\.push\.samsungosp\.com$/.test(host)
    );
  } catch {
    return false;
  }
}

// VAPID public key is PUBLIC by design (it's shipped to browsers via
// VITE_VAPID_PUBLIC_KEY). Fall back to the known public key so web push works
// even if the VAPID_PUBLIC_KEY edge secret was never set — the private key
// (VAPID_PRIVATE_KEY) is the only sensitive half and must still be a secret.
const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY")
  ?? "BNA9V7sxLJVJNQfP7ueCA-_majXBa76gvlQp0RNLd2HEi2Z5dcTouf6mOAD9dTAXAojvMSi9IadhKGSpJ0oiHtE";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY");
const VAPID_SUBJECT = Deno.env.get("VAPID_SUBJECT") ?? "mailto:team@stryt.app";

const FIREBASE_SA = Deno.env.get("FIREBASE_SERVICE_ACCOUNT");

if (VAPID_PUBLIC && VAPID_PRIVATE) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
}

// Custom base64 decoder to avoid standard library imports
function decodeBase64(b64: string): Uint8Array {
  const binString = atob(b64);
  const len = binString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binString.charCodeAt(i);
  }
  return bytes;
}

// Generate Google OAuth2 access token for FCM v1
async function getFcmAccessToken(serviceAccountJson: string): Promise<string> {
  const sa = JSON.parse(serviceAccountJson);
  const jwtHeader = { alg: "RS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const jwtClaim = {
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: sa.token_uri,
    exp: now + 3600,
    iat: now,
  };

  const encodedHeader = btoa(JSON.stringify(jwtHeader)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const encodedClaim = btoa(JSON.stringify(jwtClaim)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const signInput = `${encodedHeader}.${encodedClaim}`;

  const pemHeader = "-----BEGIN PRIVATE KEY-----";
  const pemFooter = "-----END PRIVATE KEY-----";
  const pemContents = sa.private_key
    .replace(pemHeader, "")
    .replace(pemFooter, "")
    .replace(/\s/g, "");
  
  const keyBuffer = decodeBase64(pemContents);
  
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    keyBuffer,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signatureBuffer = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(signInput)
  );

  const signature = btoa(String.fromCharCode(...new Uint8Array(signatureBuffer)))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const assertion = `${signInput}.${signature}`;

  const res = await fetch(sa.token_uri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${assertion}`,
  });

  const data = await res.json();
  if (!data.access_token) {
    throw new Error(`Failed to get OAuth token: ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

/**
 * Which notification types a user preference is allowed to suppress.
 *
 * This is deliberately an ALLOWLIST, not a denylist: a notification type not
 * named here is always delivered. Bookings, queue calls, agreements,
 * deliveries, chat and payments are transactional — the user is waiting on
 * them, and a discovery-preference switch must never be able to swallow one.
 * Adding a new marketing type means adding it here on purpose.
 */
const PREF_GATED_TYPES: Record<string, string> = {
  NEW_BUSINESS: "notif_new_business",
  NEW_PROVIDER: "notif_new_business",
  NEARBY_REQUEST: "notif_nearby_requests",
  QUOTE_BROADCAST: "notif_nearby_requests",
  OFFER: "notif_offers",
};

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

function isPlaceholderTitle(val: unknown): boolean {
  return PLACEHOLDER_TITLES.has(String(val ?? "").trim().toLowerCase());
}

function isPlaceholderBody(val: unknown): boolean {
  return PLACEHOLDER_BODIES.has(String(val ?? "").trim().toLowerCase());
}

function sanitizePushText(val: unknown): string {
  return String(val ?? "")
    .replace(/[\r\n]+/g, " · ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/\b(otp|verification code|code)\s*[:-]?\s*\d{4,8}\b/gi, "$1 [hidden]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[hidden email]")
    .replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, "[hidden number]")
    .replace(/upi:\/\/pay\S+/gi, "[UPI payment link]")
    .replace(/\b[A-Z0-9._-]{2,}@[A-Z][A-Z0-9]{1,}\b(?![.\w])/gi, "[hidden UPI]");
}

function truncatePushText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
}

function formatNotificationContent(opts: {
  type?: string | null;
  title?: string | null;
  body?: string | null;
  targetName?: string | null;
  entityType?: string | null;
}): { title: string; body: string } {
  const normType = String(opts.type ?? "SYSTEM").trim().toUpperCase() || "SYSTEM";
  const cleanTitle = sanitizePushText(opts.title);
  const cleanBody = sanitizePushText(opts.body);
  const cleanTarget = sanitizePushText(opts.targetName);

  let title = cleanTitle && !isPlaceholderTitle(cleanTitle)
    ? cleanTitle
    : (TYPE_DEFAULT_TITLES[normType] ?? "STRYT update");

  if (
    cleanTarget &&
    (opts.entityType === "BUSINESS" || opts.entityType === "PROVIDER") &&
    !title.toLowerCase().includes(cleanTarget.toLowerCase()) &&
    !cleanBody.toLowerCase().includes(cleanTarget.toLowerCase())
  ) {
    title = `${title} · ${cleanTarget}`;
  }

  const body = cleanBody && !isPlaceholderBody(cleanBody)
    ? cleanBody
    : cleanTarget
      ? `Tap to check your latest update for ${cleanTarget}.`
      : "Tap to view full details in STRYT.";

  return {
    title: truncatePushText(title, 90),
    body: truncatePushText(body, 220),
  };
}

/** True when local time in `tz` is inside the 22:00–07:00 quiet window. */
function isQuietHour(tz: string | null | undefined): boolean {
  try {
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone: tz || "Asia/Kolkata",
        hour: "2-digit",
        hour12: false,
      }).format(new Date()),
    );
    return hour >= 22 || hour < 7;
  } catch {
    // Unknown/invalid zone — treat as not-quiet rather than silencing wrongly.
    return false;
  }
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // Internal-only: this function exists to be called exclusively by the
  // push_on_notification_insert DB trigger
  // (supabase/migrations/20260731_push_on_every_notification.sql).
  // Without this check, any signed-in user could push arbitrary
  // title/body/deepLink to ANY userId (push-phishing). verify_jwt is now
  // FALSE for this function — the new secret keys are not JWTs, so the
  // platform gate cannot vet them — which makes this in-handler check the
  // ONLY boundary. It must stay strict.
  //
  // Two accepted shapes now that the legacy service_role key/JWT secret are
  // both confirmed disabled (docs/launch/PLAY_SUBMISSION_CHECKLIST.md):
  //   1. `apikey: <secret key>`. Secret keys are not JWTs, so they are
  //      rejected on Authorization: Bearer and must travel on the apikey
  //      header.
  //   2. `Authorization: Bearer <secret key>` — exact match, fast path.
  // The legacy shape (an unverified `service_role` JWT claim, accepted only
  // because verify_jwt=false stops the gateway from checking its signature)
  // was removed once the key it trusted was confirmed dead on both surfaces.
  const authHeader = req.headers.get("Authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const apiKeyHeader = req.headers.get("apikey") ?? "";
  const serviceKey = secretKey();

  const authorized = !!serviceKey && (apiKeyHeader === serviceKey || bearer === serviceKey);
  if (!authorized) {
    return json({ error: "Forbidden: internal use only" }, 403, cors);
  }

  try {
    const request = await req.json();
    const { userId, type, notificationId, entityType, entityId } = request;
    if (!userId) return json({ error: "userId required" }, 400, cors);
    const isDigest = type === "RECENT_DIGEST";
    let digestToken: string | null = null;
    let digestAuthorizedAt = 0;
    if (isDigest) {
      if (!FIREBASE_SA || typeof request.digestClaimId !== "string") {
        return json({ ok: true, webSent: 0, fcmSent: 0, skipped: "digest-unavailable" }, 200, cors);
      }
      const { data, error } = await admin.rpc("consume_recent_notification_digest_push", {
        p_user_id: userId,
        p_claim_id: request.digestClaimId,
      });
      if (error) return json({ error: "Digest authorization failed" }, 500, cors);
      if (typeof data !== "string" || !data) {
        return json({ ok: true, webSent: 0, fcmSent: 0, skipped: "digest-ineligible" }, 200, cors);
      }
      digestToken = data;
      digestAuthorizedAt = Date.now();
    }
    let resolvedType = type;
    let resolvedEntityType = entityType;
    let rawTitle = isDigest ? "Recent STRYT activity" : request.title;
    let rawBody = isDigest ? "Open your inbox to catch up on your latest unread updates." : request.body;
    let targetName = typeof request.targetName === "string" ? request.targetName : undefined;

    if (!isDigest && notificationId && (isPlaceholderTitle(rawTitle) || isPlaceholderBody(rawBody))) {
      const { data: notifRow } = await admin
        .from("notifications")
        .select("title, body, type, entity_type, metadata")
        .eq("id", notificationId)
        .eq("user_id", userId)
        .maybeSingle();

      if (notifRow) {
        if (notifRow.title) rawTitle = notifRow.title;
        if (notifRow.body) rawBody = notifRow.body;
        if (!resolvedType && notifRow.type) resolvedType = notifRow.type;
        if (!resolvedEntityType && notifRow.entity_type) resolvedEntityType = notifRow.entity_type;
        const meta = notifRow.metadata as Record<string, unknown> | null;
        if (!targetName && meta) {
          targetName = String(meta.targetName ?? meta.businessName ?? meta.providerName ?? meta.actorName ?? "").trim() || undefined;
        }
      }
    }

    const formatted = isDigest
      ? { title: String(rawTitle), body: String(rawBody) }
      : formatNotificationContent({
          type: resolvedType,
          title: rawTitle,
          body: rawBody,
          targetName,
          entityType: resolvedEntityType,
        });
    const title = formatted.title;
    const body = formatted.body;
    const deepLink = isDigest ? "/notifications?recent=1" : request.deepLink;

    // Load the recipient's push preferences once, up front. These columns were
    // added in 20260859 — before that the six toggles in the app's Settings
    // screen wrote to localStorage and nothing ever read them, so they changed
    // nothing about delivery.
    const { data: prefs } = await admin
      .from("users")
      .select("notif_new_business, notif_nearby_requests, notif_offers, notif_silent, notif_quiet_hours, timezone")
      .eq("id", userId)
      .maybeSingle();

    // Discovery types the user has opted out of stop here. Transactional types
    // aren't in PREF_GATED_TYPES at all, so they always fall through.
    const gateColumn = resolvedType ? PREF_GATED_TYPES[resolvedType as string] : undefined;
    if (gateColumn && prefs && (prefs as Record<string, unknown>)[gateColumn] === false) {
      return json({ ok: true, webSent: 0, fcmSent: 0, skipped: "user-preference" }, 200, cors);
    }

    // Silent/quiet-hours downgrade the ALERT only — the notification is still
    // delivered and still lands in the tray, it just doesn't make a sound.
    const silent = prefs?.notif_silent === true
      || (prefs?.notif_quiet_hours === true && isQuietHour(prefs?.timezone as string | null));

    let webSent = 0;
    let fcmSent = 0;
    let digestOutcome: boolean | null = false;

    // 1. Deliver Web Push if configured
    if (!isDigest && VAPID_PUBLIC && VAPID_PRIVATE) {
      const { data: subs } = await admin
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("user_id", userId);

      if (subs && subs.length > 0) {
        // `type` lets the service worker group/tag notifications so a burst
        // of the same kind coalesces instead of stacking dozens of banners.
        const notification = JSON.stringify({
          id: notificationId,
          title,
          body,
          url: deepLink || "/",
          type: resolvedType || "SYSTEM",
          entity_type: resolvedEntityType,
          entity_id: entityId,
          silent: Boolean(silent),
        });
        await Promise.all(
          subs.map(async (s: { endpoint: string; p256dh: string; auth: string }) => {
            if (!isAllowedWebPushEndpoint(s.endpoint)) return;
            try {
              await webpush.sendNotification(
                { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
                notification,
              );
              webSent++;
            } catch (err: unknown) {
              const code = (err as { statusCode?: number })?.statusCode;
              if (code === 404 || code === 410) {
                await admin.from("push_subscriptions").delete()
                  .eq("user_id", userId).eq("endpoint", s.endpoint);
              }
            }
          })
        );
      }
    }

    // 2. Deliver Native FCM Push if configured
    if (FIREBASE_SA) {
      let tokenQuery = admin
        .from("fcm_tokens")
        .select("token, platform")
        .eq("user_id", userId)
        .eq("platform", "android");
      if (digestToken) tokenQuery = tokenQuery.eq("token", digestToken);
      const { data: fcmTokens } = await tokenQuery;

      if (fcmTokens && fcmTokens.length > 0) {
        try {
          const accessToken = await getFcmAccessToken(FIREBASE_SA);
          const sa = JSON.parse(FIREBASE_SA);
          const projectId = sa.project_id;

          await Promise.all(
            fcmTokens.map(async (t: { token: string; platform: string }) => {
              try {
                if (isDigest && Date.now() - digestAuthorizedAt > 60_000) return;
                if (isDigest) digestOutcome = null;
                const res = await fetch(
                  `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
                  {
                    method: "POST",
                    ...(isDigest ? { signal: AbortSignal.timeout(15_000) } : {}),
                    headers: {
                      "Content-Type": "application/json",
                      "Authorization": `Bearer ${accessToken}`,
                    },
                    body: JSON.stringify({
                      message: {
                        token: t.token,
                        notification: {
                          title,
                          body,
                        },
                        // Android: give the notification a channel with sound +
                        // heads-up priority so it behaves like a real app's push
                        // (banner + sound), not a silent tray entry.
                        // `silent` (user's silent switch, or an active quiet
                        // hour) drops the sound and the heads-up banner but
                        // still delivers to the tray — it must never swallow
                        // the notification itself. The stryt_silent channel is
                        // created in MainActivity.java; on an older install that
                        // lacks it, FCM falls back to the manifest's declared
                        // default channel rather than dropping the message.
                        android: {
                          priority: silent ? "NORMAL" : "HIGH",
                          ...(isDigest ? { ttl: "900s" } : {}),
                          notification: {
                            ...(silent ? {} : { sound: "default", default_sound: true }),
                            channel_id: silent ? "stryt_silent" : "stryt_default",
                            notification_priority: silent ? "PRIORITY_LOW" : "PRIORITY_HIGH",
                            visibility: "PRIVATE",
                            tag: isDigest
                              ? "stryt_recent_digest"
                              : notificationId
                                ? `notif_${String(notificationId)}`
                                : undefined,
                          },
                        },
                        apns: {
                          payload: { aps: silent ? {} : { sound: "default" } },
                        },
                        data: {
                          url: deepLink || "/", type: resolvedType || "SYSTEM",
                          ...(notificationId ? { id: String(notificationId) } : {}),
                          ...(resolvedEntityType ? { entity_type: String(resolvedEntityType) } : {}),
                          ...(entityId ? { entity_id: String(entityId) } : {}),
                        },
                      },
                    }),
                  }
                );

                if (res.ok) {
                  fcmSent++;
                  if (isDigest) digestOutcome = true;
                } else {
                  if (isDigest) digestOutcome = false;
                  const errorRes = await res.json();
                  const status = errorRes?.error?.status;
                  const fcmCode = errorRes?.error?.details?.[0]?.errorCode;
                  // If token is invalid/unregistered, delete it
                  if (status === "NOT_FOUND" || fcmCode === "UNREGISTERED" || status === "UNREGISTERED" || status === "INVALID_ARGUMENT") {
                    await admin.from("fcm_tokens").delete().eq("user_id", userId).eq("token", t.token);
                  }
                }
              } catch (err) {
                console.error("FCM sending error:", err);
              }
            })
          );
        } catch (err) {
          console.error("FCM token authorization or delivery failed:", err);
        }
      }
    }

    if (isDigest && digestOutcome !== null) {
      const { error } = await admin.rpc("finish_recent_notification_digest_push", {
        p_user_id: userId,
        p_claim_id: request.digestClaimId,
        p_sent: digestOutcome,
      });
      if (error) return json({ error: "Digest completion failed" }, 500, cors);
    }
    return json({ ok: true, webSent, fcmSent }, 200, cors);
  } catch (e) {
    console.error("[send-push] unhandled failure:", e);
    return json({ error: "Notification delivery failed" }, 500, cors);
  }
});
