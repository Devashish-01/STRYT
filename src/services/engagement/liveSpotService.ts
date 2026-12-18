// ISSUE-051: a provider's posts and stories travel with the provider. The server keeps ONE approximate (about 1 km)
// spot per consenting provider (supabase/migrations/20261218110000_provider_live_spot.sql). It is only ever updated
// while the app is open: this app has no background location for it.
//
// Every call here is optional: against a server without the migration the feature is simply off (nulls and empty
// maps), so the app keeps working.
import { getSupabase } from "@/lib/supabaseClient";

export interface LiveSpotStatus {
  /** The server kill switch is on. */
  available: boolean;
  /** This provider switched "posts and stories travel with me" on. */
  enabled: boolean;
  spotAt?: string;
  /** The last spot was at the provider's base, so the base is shown. */
  inHomeZone: boolean;
}

export interface ProviderContext {
  lastActiveAt?: string;
  /** Seen at this spot within the last 15 minutes. */
  isLive: boolean;
  distanceKm: number;
  outsideServiceArea: boolean;
  atBase: boolean;
}

/** PostgREST / Postgres codes for "this function or table is not on this server yet". */
export function isMissingFeature(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return ["PGRST202", "PGRST205", "42883", "42P01"].includes(error.code ?? "")
    || /could not find the (function|table)/i.test(error.message ?? "");
}

export const liveSpotService = {
  /** null when the server does not have the feature (or the caller does not own this provider). */
  async status(providerId: string): Promise<LiveSpotStatus | null> {
    const { data, error } = await getSupabase().rpc("provider_live_spot_status", { in_provider_id: providerId });
    if (error) return null;
    const row = (data ?? {}) as { available?: boolean; enabled?: boolean; spot_at?: string | null; in_home_zone?: boolean };
    return {
      available: !!row.available,
      enabled: !!row.enabled,
      spotAt: row.spot_at ?? undefined,
      inHomeZone: !!row.in_home_zone,
    };
  },

  /** Switching off is "hide me now": the server forgets the spot. */
  async setEnabled(providerId: string, enabled: boolean): Promise<void> {
    const { error } = await getSupabase().rpc("provider_live_spot_set_enabled", { in_provider_id: providerId, in_enabled: enabled });
    if (error) throw new Error(error.message || "LIVE_SPOT_FAILED");
  },

  /** Best effort: a refused or failed reading keeps the previous spot. Returns whether it was stored. */
  async update(providerId: string, fix: { lat: number; lng: number; accuracy?: number }): Promise<boolean> {
    const { data, error } = await getSupabase().rpc("provider_live_spot_update", {
      in_provider_id: providerId,
      in_lat: fix.lat,
      in_lng: fix.lng,
      in_accuracy_m: fix.accuracy,
    });
    if (error) return false;
    return (data as { status?: string } | null)?.status === "ok";
  },

  async context(providerIds: string[], lat: number, lng: number): Promise<Map<string, ProviderContext>> {
    const out = new Map<string, ProviderContext>();
    const ids = [...new Set(providerIds.filter(Boolean))].slice(0, 100);
    if (ids.length === 0 || !lat || !lng) return out;
    const { data, error } = await getSupabase().rpc("provider_content_context", { in_provider_ids: ids, in_lng: lng, in_lat: lat });
    if (error || !Array.isArray(data)) return out;
    for (const row of data as Array<{
      provider_id: string; last_active_at: string | null; is_live: boolean;
      distance_km: number | string; outside_service_area: boolean; at_base: boolean;
    }>) {
      out.set(row.provider_id, {
        lastActiveAt: row.last_active_at ?? undefined,
        isLive: !!row.is_live,
        distanceKm: Number(row.distance_km),
        outsideServiceArea: !!row.outside_service_area,
        atBase: !!row.at_base,
      });
    }
    return out;
  },
};
