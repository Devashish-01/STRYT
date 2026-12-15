/**
 * Foreground notification sound, quiet-hours evaluation, and cross-path
 * deduplication (Supabase Realtime + remote push + service worker messages).
 */

export interface AlertSoundPreferences {
  notifSilent?: boolean;
  notifQuietHours?: boolean;
  timezone?: string | null;
}

export interface DedupCandidate {
  id: string;
  type: string;
  title: string;
  body: string;
  deepLink: string;
  entityId?: string;
  dedupKey?: string;
}

const DEFAULT_DEDUP_WINDOW_MS = 10_000;
const MAX_SEEN_IDS = 250;

/**
 * Mirrors send-push's 22:00-07:00 quiet window using the user's IANA timezone
 * (falling back to Asia/Kolkata when unset, matching backend behavior).
 */
export function isWithinQuietHours(tz: string | null | undefined, now = new Date()): boolean {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz || "Asia/Kolkata",
      hour: "numeric",
      hour12: false,
    }).formatToParts(now);
    const hourStr = parts.find((p) => p.type === "hour")?.value;
    const hour = hourStr ? Number(hourStr) % 24 : -1;
    if (!Number.isFinite(hour) || hour < 0) return false;
    return hour >= 22 || hour < 7;
  } catch {
    return false;
  }
}

export function shouldMuteForegroundAlertSound(prefs: AlertSoundPreferences, now = new Date()): boolean {
  if (prefs.notifSilent === true) return true;
  if (prefs.notifQuietHours === true && isWithinQuietHours(prefs.timezone, now)) return true;
  return false;
}

export class AlertDeduplicator {
  private seenIds = new Set<string>();
  private seenEntities = new Map<string, number>();
  private recentFingerprints = new Map<string, number>();

  clear(): void {
    this.seenIds.clear();
    this.seenEntities.clear();
    this.recentFingerprints.clear();
  }

  /**
   * Returns true if this alert should be surfaced (first time seen); false if it is a
   * duplicate/replay across Realtime + push + local display within the session/window.
   * Distinct events close together (e.g. different notification IDs or different
   * follow requesters) are never suppressed.
   */
  accept(candidate: DedupCandidate, now = Date.now(), windowMs = DEFAULT_DEDUP_WINDOW_MS): boolean {
    const hasRealId = Boolean(candidate.id && !candidate.id.startsWith("push:"));
    if (hasRealId && this.seenIds.has(candidate.id)) {
      return false;
    }

    for (const [k, ts] of this.seenEntities.entries()) {
      if (now - ts > windowMs) this.seenEntities.delete(k);
    }
    for (const [k, ts] of this.recentFingerprints.entries()) {
      if (now - ts > windowMs) this.recentFingerprints.delete(k);
    }

    // Fallback entity dedup when remote push payload omitted id (e.g. legacy push vs redacted title)
    const entitySig = candidate.dedupKey
      ? `${candidate.type}|${candidate.dedupKey}`
      : candidate.entityId
        ? `${candidate.type}|${candidate.deepLink}|${candidate.entityId}`
        : null;

    if (!hasRealId && entitySig) {
      const entityTs = this.seenEntities.get(entitySig);
      if (entityTs !== undefined && now - entityTs < windowMs) {
        return false;
      }
    }

    // Identical content+deepLink without distinct dedupKey within burst window
    const fingerprint = `${candidate.type}|${candidate.title}|${candidate.body}|${candidate.deepLink}|${candidate.dedupKey ?? ""}`;
    const lastFp = this.recentFingerprints.get(fingerprint);
    if (!hasRealId && lastFp !== undefined && now - lastFp < windowMs) {
      return false;
    }
    // Replaying exact same content with a synthetic fallback or repeat event within window when id matched above
    if (hasRealId) {
      this.seenIds.add(candidate.id);
      if (this.seenIds.size > MAX_SEEN_IDS) {
        const oldest = this.seenIds.values().next().value;
        if (oldest) this.seenIds.delete(oldest);
      }
    }
    if (entitySig) this.seenEntities.set(entitySig, now);
    this.recentFingerprints.set(fingerprint, now);
    return true;
  }
}

let sharedAudioCtx: AudioContext | null = null;

/**
 * Plays a gentle two-note chime via Web Audio API when foreground notifications arrive
 * and sound is permitted. Fails silently if AudioContext is unavailable or blocked by autoplay.
 */
export function playForegroundNotificationSound(muted: boolean): boolean {
  if (muted) return false;
  if (typeof window === "undefined") return false;
  try {
    const Ctor = (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    if (!Ctor) return false;
    const ctx = sharedAudioCtx && sharedAudioCtx.state !== "closed" ? sharedAudioCtx : new Ctor();
    sharedAudioCtx = ctx;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1174.66, now + 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
    return true;
  } catch {
    return false;
  }
}
