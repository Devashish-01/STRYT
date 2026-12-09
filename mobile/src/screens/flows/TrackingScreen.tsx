import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRoute } from "@react-navigation/native";
import { ArrowsClockwise, ShareNetwork, Truck } from "phosphor-react-native";
import { AppHeader, AppScreen, Avatar, BadgePill, Button, Card, ErrorView, LoadingView } from "@/components/ui/AppPrimitives";
import { DeliveryLiveMapCard } from "@/components/ui/MiniMapCard";
import { ShareCardModal } from "@/components/ui/ShareAndReportSheets";
import { ORDER_STAGES, orderStageIndex } from "@/core/lib/deliveryStage";
import { liveStatusToDeliveryStatus } from "@/core/lib/deliveryStatus";
import { journeyFraction, MILESTONES, milestoneIndex } from "@/core/lib/orderJourney";
import { publicTrackingPosition, trackingUrl } from "@/core/lib/trackingLink";
import { getSupabase } from "@/core/supabaseClient";
import { colors, radii, spacing, typography } from "@/theme/tokens";

type TrackingRow = {
  agreement_id: string;
  live_status: string | null;
  provider_name: string | null;
  provider_avatar: string | null;
  stops_before: number | null;
  eta_minutes?: number | null;
  is_delivery?: boolean | null;
  provider_lat?: number | null;
  provider_lng?: number | null;
};

const MILESTONE_LABELS: Record<(typeof MILESTONES)[number], string> = {
  placed: "Placed",
  packing: "Packing",
  rider: "Assigned",
  on_the_way: "On the way",
  delivered: "Delivered",
};

const STATUS_BADGE: Record<string, { label: string; tone: "brand" | "green" | "amber" | "red" | "blue" }> = {
  ASSIGNED: { label: "Partner assigned", tone: "blue" },
  LEAVING: { label: "Preparing to leave", tone: "brand" },
  ON_THE_WAY: { label: "On the way", tone: "brand" },
  ARRIVED: { label: "Arrived nearby", tone: "amber" },
  WORKING: { label: "Service in progress", tone: "brand" },
  DONE: { label: "Completed", tone: "green" },
  DELIVERED: { label: "Delivered", tone: "green" },
  CANCELLED: { label: "Cancelled", tone: "red" },
};

export function TrackingScreen() {
  const route = useRoute<any>();
  const token: string = route.params?.token ?? "";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);
  const [row, setRow] = useState<TrackingRow | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const load = useCallback(async () => {
    if (!token.trim()) {
      setLoading(false);
      setExpired(true);
      return;
    }
    try {
      const sb = getSupabase();
      const baseReq = () => sb.rpc("get_tracking", { p_token: token });
      const baseCols = "agreement_id,live_status,provider_name,provider_avatar,stops_before";
      let res = await baseReq().select(`${baseCols},eta_minutes,is_delivery`);
      if (res.error?.code === "42703") {
        res = await baseReq().select(baseCols);
      }
      if (res.error) {
        setError(res.error.message || "Could not load tracking status.");
        setLoading(false);
        return;
      }
      const first = (Array.isArray(res.data) ? res.data[0] : res.data) as TrackingRow | undefined;
      if (!first) {
        setExpired(true);
        setLoading(false);
        return;
      }
      const pos = publicTrackingPosition(first);
      if (!pos.delivery) {
        const coordsRes = await baseReq().select("provider_lat,provider_lng").is("stops_before", null);
        const point = Array.isArray(coordsRes.data) ? (coordsRes.data[0] as Partial<TrackingRow> | undefined) : undefined;
        setRow({ ...first, provider_lat: point?.provider_lat ?? null, provider_lng: point?.provider_lng ?? null });
      } else {
        setRow(first);
      }
      setError(null);
      setExpired(false);
      setLoading(false);
    } catch (e: any) {
      setError(e?.message || "Could not reach tracking service.");
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const status = row?.live_status || "ON_THE_WAY";
  const finished = status === "DONE" || status === "DELIVERED" || status === "CANCELLED";

  useEffect(() => {
    if (!token || expired || finished) return;
    const timer = setInterval(() => {
      void load();
    }, 6000);
    return () => clearInterval(timer);
  }, [token, expired, finished, load]);

  if (loading && !row) {
    return (
      <AppScreen>
        <AppHeader title="Live Tracking" />
        <LoadingView label="Fetching live progress…" />
      </AppScreen>
    );
  }

  if (expired) {
    return (
      <AppScreen>
        <AppHeader title="Live Tracking" />
        <View style={styles.body}>
          <Card style={styles.centerCard}>
            <Truck size={36} color={colors.ink400} />
            <Text style={typography.h2}>Tracking link expired or unavailable</Text>
            <Text style={[typography.small, { textAlign: "center" }]}>
              Live tracking links remain active for 4 hours while a booking or delivery is in progress.
            </Text>
          </Card>
        </View>
      </AppScreen>
    );
  }

  if (error || !row) {
    return (
      <AppScreen>
        <AppHeader title="Live Tracking" />
        <ErrorView message={error || "Could not load tracking"} onRetry={load} />
      </AppScreen>
    );
  }

  const pos = publicTrackingPosition(row);
  const badge = STATUS_BADGE[status] ?? { label: status.replace(/_/g, " "), tone: "brand" as const };
  const dlvStatus = liveStatusToDeliveryStatus(status);
  const sIdx = orderStageIndex(
    { status: dlvStatus === "DELIVERED" ? "COMPLETED" : dlvStatus === "CANCELLED" ? "CANCELLED" : "ACCEPTED" },
    { status: dlvStatus, pickedUp: dlvStatus !== "ASSIGNED" },
  );
  const activeStage = ORDER_STAGES[Math.max(0, sIdx)] ?? "on_the_way";
  const activeMilestone = milestoneIndex(sIdx);
  const pct = Math.round(journeyFraction(activeStage, status === "ARRIVED", row.eta_minutes ?? null, 30) * 100);

  return (
    <AppScreen contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader
        title="Live Tracking"
        subtitle={pos.delivery ? "Delivery order progress" : "Service arrival progress"}
        right={
          <View style={styles.rowGap}>
            <TouchableOpacity onPress={() => void load()} hitSlop={8}>
              <ArrowsClockwise size={20} color={colors.brand600} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShareOpen(true)} hitSlop={8}>
              <ShareNetwork size={20} color={colors.ink600} />
            </TouchableOpacity>
          </View>
        }
      />

      <View style={styles.body}>
        <Card style={styles.heroCard}>
          <View style={styles.rowGap}>
            <Avatar uri={row.provider_avatar} name={row.provider_name || "Partner"} size={52} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={typography.h2}>{row.provider_name || "Partner"}</Text>
              <BadgePill label={badge.label} tone={badge.tone} />
            </View>
            {row.eta_minutes != null && !finished ? (
              <View style={styles.etaBox}>
                <Text style={styles.etaNum}>{row.eta_minutes}m</Text>
                <Text style={styles.etaLab}>ETA</Text>
              </View>
            ) : null}
          </View>

          {row.stops_before != null && row.stops_before > 0 && !finished ? (
            <BadgePill label={`${row.stops_before} delivery stop${row.stops_before === 1 ? "" : "s"} ahead`} tone="amber" />
          ) : null}

          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.max(8, Math.min(100, pct))}%` }]} />
          </View>

          <View style={styles.milestonesRow}>
            {MILESTONES.map((m, idx) => {
              const reached = activeMilestone >= idx;
              return (
                <View key={m} style={styles.milestoneCell}>
                  <View style={[styles.milestoneDot, reached && styles.milestoneDotOn]} />
                  <Text style={[styles.milestoneText, reached && styles.milestoneTextOn]} numberOfLines={1}>
                    {MILESTONE_LABELS[m]}
                  </Text>
                </View>
              );
            })}
          </View>
        </Card>

        {!pos.delivery && pos.lat != null && pos.lng != null ? (
          <DeliveryLiveMapCard
            riderLat={pos.lat}
            riderLng={pos.lng}
            pickupLabel={row.provider_name || "Provider"}
            height={260}
          />
        ) : (
          <Card>
            <Text style={typography.h3}>Privacy-protected live progress</Text>
            <Text style={typography.small}>
              Order stage, stops remaining, and arrival estimates refresh automatically every few seconds while out for delivery.
            </Text>
          </Card>
        )}

        <Button label="Share Tracking Link" variant="secondary" onPress={() => setShareOpen(true)} />
      </View>

      <ShareCardModal
        visible={shareOpen}
        title="Live Tracking"
        shareUrl={trackingUrl(token)}
        onClose={() => setShareOpen(false)}
      />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.md },
  centerCard: { padding: spacing.lg, alignItems: "center", gap: spacing.sm },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  heroCard: { padding: spacing.md, gap: spacing.md },
  etaBox: {
    alignItems: "center",
    backgroundColor: colors.brand50,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.brand200,
  },
  etaNum: { fontSize: 18, fontWeight: "800", color: colors.brand700 },
  etaLab: { fontSize: 10, fontWeight: "700", color: colors.brand600 },
  progressTrack: { height: 7, backgroundColor: colors.ink100, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: colors.brand500, borderRadius: 4 },
  milestonesRow: { flexDirection: "row", justifyContent: "space-between", gap: 4 },
  milestoneCell: { flex: 1, alignItems: "center", gap: 4 },
  milestoneDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink200 },
  milestoneDotOn: { backgroundColor: colors.brand600 },
  milestoneText: { fontSize: 10, fontWeight: "600", color: colors.ink400 },
  milestoneTextOn: { color: colors.brand700, fontWeight: "800" },
});
