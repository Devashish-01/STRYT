import { useEffect, useState } from "react";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { timeAgo } from "@/lib/timeAgo";
import type { ProviderContext } from "@/services/engagement/liveSpotService";
import { loadProviderContext } from "./providerContextLoader";

/**
 * "Active 2 hours ago · 1.2 km · Outside their service area" under a provider's post or story. Renders nothing when
 * there is nothing to add (the provider is at their base area and in range) or the server has no live-spot feature.
 */
export default function ProviderSpotLine({ providerId, className }: { providerId?: string; className?: string }) {
  const { user } = useApp();
  const { t, tf, lang } = useI18n();
  const [ctx, setCtx] = useState<{ id: string; value: ProviderContext | undefined } | null>(null);
  const lat = user.lat;
  const lng = user.lng;

  useEffect(() => {
    if (!providerId || !lat || !lng) return;
    let active = true;
    void loadProviderContext(providerId, lat, lng).then((value) => { if (active) setCtx({ id: providerId, value }); });
    return () => { active = false; };
  }, [providerId, lat, lng]);

  const value = ctx && ctx.id === providerId ? ctx.value : undefined;
  if (!value) return null;
  const parts: string[] = [];
  if (value.isLive) parts.push(t("ls_live"));
  else if (value.lastActiveAt) parts.push(tf("ls_active", { ago: timeAgo(value.lastActiveAt, lang) }));
  if (!value.atBase) parts.push(`${value.distanceKm} km`);
  if (value.outsideServiceArea) parts.push(t("ls_outside"));
  if (parts.length === 0) return null;
  return <span className={className ?? "tiny muted ls-line"}>{parts.join(" · ")}</span>;
}
