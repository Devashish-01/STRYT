import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useFocusEffect } from "@react-navigation/native";
import {
  Camera,
  CheckCircle,
  CurrencyInr,
  MapPin,
  NavigationArrow,
  Package,
  Phone,
  QrCode,
  ShieldWarning,
  Truck,
} from "phosphor-react-native";
import {
  AppHeader,
  AppScreen,
  BadgePill,
  Button,
  Card,
  ChipRow,
  EmptyState,
  ErrorView,
  InputField,
  LoadingView,
  SectionHeader,
} from "@/components/ui/AppPrimitives";
import { DeliveryLiveMapCard } from "@/components/ui/MiniMapCard";
import {
  BackgroundLocationDisclosureModal,
  BottomSheetModal,
  QrScannerModal,
} from "@/components/ui/ModalsAndSheets";
import { DeliveryTrackCard } from "@/components/ui/WebMatchedUI";
import { openExternalUrl } from "@/core/lib/openExternal";
import { backgroundLocation } from "@/core/native/backgroundLocation";
import { requestBatteryOptimizationExemption } from "@/core/native/nativeAppSettings";
import { nativeGeolocation } from "@/core/native/nativeGeolocation";
import { uploadService } from "@/core/services/core/uploadService";
import {
  deliveryService,
  friendlyDeliveryError,
  type CancelReason,
  type DeliveryItem,
  type DeliveryLiveStatus,
} from "@/core/services/engagement/deliveryService";
import { useApi } from "@/hooks/useApi";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

export function DeliveryConsoleScreen({ navigation }: { navigation: any }) {
  const { setContext, showToast } = useApp();

  const [disclosureOpen, setDisclosureOpen] = useState(false);
  const [dutyBusy, setDutyBusy] = useState(false);
  const [scanTarget, setScanTarget] = useState<DeliveryItem | null>(null);
  const [otpSheetItem, setOtpSheetItem] = useState<DeliveryItem | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [cancelTarget, setCancelTarget] = useState<DeliveryItem | null>(null);
  const [cancelReason, setCancelReason] = useState<CancelReason>("CUSTOMER_UNAVAILABLE");
  const [cancelNote, setCancelNote] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, loading, error, reload } = useApi(async () => {
    const [onDuty, blockers, deliveries] = await Promise.all([
      deliveryService.myDutyStatus(),
      deliveryService.dutyBlockers(),
      deliveryService.myDeliveries(),
    ]);
    return { onDuty, blockers, deliveries };
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  // Also ensure foreground GPS heartbeats fire while on this screen with active deliveries
  useEffect(() => {
    const active = (data?.deliveries ?? []).filter(
      (d) => d.status === "ASSIGNED" || d.status === "EN_ROUTE" || d.status === "ARRIVED",
    );
    if (active.length === 0) return;

    const pushCurrentCoords = async () => {
      try {
        const pos = await nativeGeolocation.getCurrentCoords({ enableHighAccuracy: true });
        const batchIds = [...new Set(active.map((d) => d.batchId).filter(Boolean))] as string[];
        for (const bid of batchIds) {
          await deliveryService.updateBatchPosition(bid, pos.lat, pos.lng).catch(() => {});
        }
        for (const d of active.filter((x) => !x.batchId)) {
          await deliveryService.updatePosition(d.id, pos.lat, pos.lng).catch(() => {});
        }
      } catch {
        // Silent best-effort sync
      }
    };

    pushCurrentCoords();
    const timer = setInterval(pushCurrentCoords, 15000);
    return () => clearInterval(timer);
  }, [data?.deliveries]);

  const toggleDuty = async (next: boolean) => {
    if (!next && (data?.blockers.count ?? 0) > 0) {
      showToast(`Complete your ${data?.blockers.count} active delivery stop(s) before going off-duty`);
      return;
    }
    if (next) {
      setDisclosureOpen(true);
      return;
    }
    setDutyBusy(true);
    try {
      await deliveryService.setDuty(false);
      await backgroundLocation.stop("delivery");
      showToast("You are now off duty");
      await reload();
    } catch (e: any) {
      showToast(e?.message || "Could not update duty status");
    } finally {
      setDutyBusy(false);
    }
  };

  const confirmGoOnDuty = async () => {
    setDisclosureOpen(false);
    setDutyBusy(true);
    try {
      await deliveryService.setDuty(true);
      const mode = await backgroundLocation.start(
        (fix) => {
          for (const d of activeStopsRef.current) {
            void deliveryService.updatePosition(d.id, fix.lat, fix.lng, fix.heading, fix.speed).catch(() => {});
          }
        },
        {
          title: "STRYT Rider On Duty",
          message: "Sharing delivery location while on duty so shops & customers can track active stops.",
        },
        "delivery",
      );
      showToast(mode === "background" ? "You are ON DUTY with background tracking" : "You are ON DUTY (foreground updates)");
      await reload();
    } catch (e: any) {
      showToast(e?.message || "Could not go on duty");
    } finally {
      setDutyBusy(false);
    }
  };

  const runAction = async (id: string, fn: () => Promise<any>, okMsg: string) => {
    setBusyId(id);
    try {
      await fn();
      showToast(okMsg);
      await reload();
    } catch (e) {
      const err = friendlyDeliveryError(e);
      showToast(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  };

  const verifyOtpCode = async (delivery: DeliveryItem, rawCode: string) => {
    let code = rawCode.trim();
    if (code.includes("code=")) {
      const m = /code=([^&]+)/.exec(code);
      if (m) code = decodeURIComponent(m[1]);
    }
    await runAction(
      delivery.id,
      () => deliveryService.confirmHandoff(delivery.id, code),
      "Customer handoff verified",
    );
    setOtpSheetItem(null);
    setScanTarget(null);
    setOtpInput("");
  };

  const uploadProofPhoto = async (delivery: DeliveryItem) => {
    const camPerm = await ImagePicker.requestCameraPermissionsAsync();
    const useCam = camPerm.granted;
    const res = useCam
      ? await ImagePicker.launchCameraAsync({ quality: 0.72 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.72 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    await runAction(
      delivery.id,
      async () => {
        const url = await uploadService.upload(
          { uri: res.assets![0].uri, type: res.assets![0].mimeType || "image/jpeg", name: "proof.jpg" },
          "delivery-proof",
        );
        await deliveryService.recordProof(delivery.id, url, "Left safely at door");
      },
      "Delivery proof saved",
    );
  };

  const deliveries = data?.deliveries ?? [];
  const pendingBatches = deliveries.filter((d) => d.batchId && d.batchStatus === "PENDING_ACCEPTANCE");
  const uniqueBatchIds = [...new Set(pendingBatches.map((d) => d.batchId!))];
  const activeStops = deliveries.filter(
    (d) =>
      (d.status === "ASSIGNED" || d.status === "EN_ROUTE" || d.status === "ARRIVED") &&
      (!d.batchId || d.batchStatus !== "PENDING_ACCEPTANCE"),
  );
  const activeStopsRef = useRef(activeStops);
  activeStopsRef.current = activeStops;
  const completedStops = deliveries.filter((d) => d.status === "DELIVERED" || d.status === "CANCELLED");

  return (
    <AppScreen refreshing={loading} onRefresh={reload} contentStyle={{ paddingBottom: spacing.xxxl }}>
      <AppHeader
        title="Delivery Rider Console"
        variant="delivery"
        subtitle={data?.onDuty ? "On Duty · Live" : "Off Duty"}
        right={
          <TouchableOpacity
            onPress={() => {
              setContext({ type: "customer", id: null, name: "Personal" });
              navigation.navigate("CustomerTabs");
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>Exit</Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.container}>
        <Card style={styles.dutyCard}>
          <View style={styles.rowBetween}>
            <View style={styles.rowStart}>
              <Truck size={24} color={data?.onDuty ? colors.green500 : colors.ink500} weight="fill" />
              <View>
                <Text style={typography.h2}>{data?.onDuty ? "On Duty" : "Off Duty"}</Text>
                <Text style={styles.subText}>
                  {data?.onDuty ? "Accepting & tracking nearby shop runs" : "Go on duty to receive delivery runs"}
                </Text>
              </View>
            </View>
            <Switch
              value={!!data?.onDuty}
              disabled={dutyBusy}
              onValueChange={toggleDuty}
              trackColor={{ true: colors.green500 }}
            />
          </View>

          {Platform.OS === "android" ? (
            <TouchableOpacity
              onPress={() => requestBatteryOptimizationExemption()}
              style={styles.batteryBanner}
            >
              <ShieldWarning size={16} color={colors.amber600} />
              <Text style={styles.batteryText}>
                Keep tracking reliable in background: Tap to allow Unrestricted Battery Usage
              </Text>
            </TouchableOpacity>
          ) : null}
        </Card>

        {loading && !data ? <LoadingView label="Checking your deliveries…" /> : null}
        {error ? <ErrorView message={error} onRetry={reload} /> : null}

        {uniqueBatchIds.length > 0 ? (
          <View style={{ marginTop: spacing.lg }}>
            <SectionHeader title="New Delivery Runs Waiting Acceptance" />
            {uniqueBatchIds.map((bid) => {
              const stops = pendingBatches.filter((s) => s.batchId === bid);
              return (
                <Card key={bid} style={styles.stopCard}>
                  <Text style={typography.h3}>
                    {stops[0]?.businessName || "Shop"} · {stops.length} Stop Run
                  </Text>
                  {stops.map((s, idx) => (
                    <Text key={s.id} style={styles.subText}>
                      {idx + 1}. {s.customerName} — {s.deliveryAddressLine || s.customerArea || "Address"}
                    </Text>
                  ))}
                  <View style={[styles.rowStart, { marginTop: spacing.md }]}>
                    <Button
                      title="Accept Run"
                      size="sm"
                      loading={busyId === bid}
                      onPress={() =>
                        runAction(
                          bid,
                          () => deliveryService.acceptBatch(bid, stops.map((s) => s.id)),
                          "Delivery run accepted",
                        )
                      }
                      style={styles.flex}
                    />
                    <Button
                      title="Decline"
                      size="sm"
                      variant="secondary"
                      loading={busyId === bid}
                      onPress={() =>
                        runAction(
                          bid,
                          () => deliveryService.declineBatch(bid, stops[0]?.businessId),
                          "Run declined",
                        )
                      }
                      style={styles.flex}
                    />
                  </View>
                </Card>
              );
            })}
          </View>
        ) : null}

        <SectionHeader title={`Active Stops (${activeStops.length})`} style={{ marginTop: spacing.lg }} />
        {activeStops[0] && (activeStops[0].deliveryLat || activeStops[0].businessLat) ? (
          <View style={{ marginBottom: spacing.md }}>
            <DeliveryLiveMapCard
              riderLat={activeStops[0].lat}
              riderLng={activeStops[0].lng}
              pickupLat={activeStops[0].businessLat}
              pickupLng={activeStops[0].businessLng}
              pickupLabel={activeStops[0].businessName || "Shop"}
              dropoffLat={activeStops[0].deliveryLat}
              dropoffLng={activeStops[0].deliveryLng}
              dropoffLabel={activeStops[0].customerName}
              height={196}
            />
          </View>
        ) : null}
        {activeStops.length === 0 && !loading ? (
          <EmptyState
            icon={<Package size={30} color={colors.ink400} />}
            title="No active deliveries"
            message={data?.onDuty ? "Assigned deliveries from local shops will appear here automatically." : "Switch On Duty above to start taking deliveries."}
          />
        ) : null}

        {activeStops.map((d) => {
          const coordsLat = d.deliveryLat ?? d.businessLat;
          const coordsLng = d.deliveryLng ?? d.businessLng;
          const stepIndex = d.status === "DELIVERED"
            ? 4
            : d.liveStatus === "ARRIVED"
              ? 3
              : d.liveStatus === "ON_THE_WAY"
                ? 2
                : d.pickedUpAt
                  ? 1
                  : 0;
          return (
            <Card key={d.id} style={styles.stopCard}>
              <DeliveryTrackCard
                shopName={`${d.businessName} → ${d.customerName}`}
                status={d.liveStatus || d.status}
                stepIndex={stepIndex}
              />
              <Text style={[styles.subText, { marginTop: spacing.xs }]}>
                {d.deliveryAddressLine || d.customerArea || "Customer address"}
              </Text>
              {d.packageName ? <Text style={styles.subText}>Order: {d.packageName}</Text> : null}
              {d.orderNotes ? <Text style={styles.noteText}>Note: {d.orderNotes}</Text> : null}
              {d.amountDue > 0 && !d.cashCollectedAt ? (
                <View style={styles.cashBox}>
                  <CurrencyInr size={16} color={colors.amber600} weight="bold" />
                  <Text style={styles.cashText}>Collect Cash: ₹{d.amountDue}</Text>
                </View>
              ) : null}

              <View style={[styles.rowStart, { marginTop: spacing.sm, flexWrap: "wrap" }]}>
                {coordsLat && coordsLng ? (
                  <Button
                    title="Navigate"
                    size="sm"
                    variant="secondary"
                    icon={<NavigationArrow size={14} color={colors.brand600} />}
                    onPress={() =>
                      openExternalUrl(`https://www.google.com/maps/dir/?api=1&destination=${coordsLat},${coordsLng}`)
                    }
                  />
                ) : null}
                {d.customerPhone ? (
                  <Button
                    title="Call Customer"
                    size="sm"
                    variant="secondary"
                    icon={<Phone size={14} color={colors.brand600} />}
                    onPress={() => openExternalUrl(`tel:${d.customerPhone}`)}
                  />
                ) : null}
                {!d.pickedUpAt ? (
                  <Button
                    title="Confirm Pick-up"
                    size="sm"
                    loading={busyId === d.id}
                    onPress={() =>
                      runAction(d.id, () => deliveryService.markPickedUp(d.id), "Order picked up from shop")
                    }
                  />
                ) : (
                  <>
                    {(["EN_ROUTE", "ARRIVED"] as const).map((nextSt) => (
                      <Button
                        key={nextSt}
                        title={nextSt === "EN_ROUTE" ? "On the way" : "Arrived"}
                        size="sm"
                        variant={d.liveStatus === (nextSt === "EN_ROUTE" ? "ON_THE_WAY" : "ARRIVED") ? "primary" : "secondary"}
                        loading={busyId === d.id}
                        onPress={() => {
                          const live: DeliveryLiveStatus = nextSt === "EN_ROUTE" ? "ON_THE_WAY" : "ARRIVED";
                          runAction(d.id, () => deliveryService.updateStatus(d.id, live), `Marked ${live}`);
                        }}
                      />
                    ))}
                    {!d.handoffVerified ? (
                      <>
                        <Button
                          title="Scan QR"
                          size="sm"
                          variant="secondary"
                          icon={<QrCode size={14} color={colors.brand600} />}
                          onPress={() => setScanTarget(d)}
                        />
                        <Button
                          title="Enter Code"
                          size="sm"
                          variant="secondary"
                          onPress={() => {
                            setOtpInput("");
                            setOtpSheetItem(d);
                          }}
                        />
                      </>
                    ) : (
                      <BadgePill label="OTP Verified" tone="success" />
                    )}
                    {d.amountDue > 0 && !d.cashCollectedAt ? (
                      <Button
                        title={`Collect ₹${d.amountDue}`}
                        size="sm"
                        loading={busyId === d.id}
                        onPress={() =>
                          runAction(d.id, () => deliveryService.collectCash(d.id), "Cash marked collected")
                        }
                      />
                    ) : null}
                    <Button
                      title="Door Photo"
                      size="sm"
                      variant="secondary"
                      icon={<Camera size={14} color={colors.ink700} />}
                      onPress={() => uploadProofPhoto(d)}
                    />
                    <Button
                      title="Mark Delivered"
                      size="sm"
                      icon={<CheckCircle size={14} color="#fff" />}
                      loading={busyId === d.id}
                      onPress={() =>
                        runAction(d.id, () => deliveryService.updateStatus(d.id, "DONE"), "Marked Delivered!")
                      }
                    />
                  </>
                )}
                <Button
                  title="Issue / Cancel"
                  size="sm"
                  variant="ghost"
                  onPress={() => {
                    setCancelReason("CUSTOMER_UNAVAILABLE");
                    setCancelNote("");
                    setCancelTarget(d);
                  }}
                />
              </View>
            </Card>
          );
        })}

        {completedStops.length > 0 ? (
          <View style={{ marginTop: spacing.lg }}>
            <SectionHeader title={`Completed / Closed (${completedStops.length})`} />
            {completedStops.slice(0, 10).map((d) => (
              <Card key={d.id} style={styles.completedCard}>
                <View style={styles.rowBetween}>
                  <Text style={typography.h3}>{d.customerName}</Text>
                  <BadgePill label={d.status} tone={d.status === "DELIVERED" ? "success" : "neutral"} />
                </View>
                <Text style={styles.subText}>{d.businessName}</Text>
              </Card>
            ))}
          </View>
        ) : null}
      </View>

      <BackgroundLocationDisclosureModal
        visible={disclosureOpen}
        purpose="delivery"
        onDecline={() => setDisclosureOpen(false)}
        onAccept={confirmGoOnDuty}
      />

      <QrScannerModal
        visible={Boolean(scanTarget)}
        title="Scan Customer Handoff QR"
        onClose={() => setScanTarget(null)}
        onScan={(val) => {
          if (scanTarget) verifyOtpCode(scanTarget, val);
        }}
      />

      <BottomSheetModal
        visible={Boolean(otpSheetItem)}
        title="Customer Delivery Code"
        subtitle={otpSheetItem ? `Ask ${otpSheetItem.customerName} for the 4-digit handoff code` : undefined}
        onClose={() => setOtpSheetItem(null)}
      >
        <View style={{ gap: spacing.md }}>
          <InputField
            label="Handoff Code"
            value={otpInput}
            onChangeText={setOtpInput}
            keyboardType="number-pad"
            placeholder="e.g. 4821"
          />
          <Button
            title="Verify & Confirm Handoff"
            loading={busyId === otpSheetItem?.id}
            onPress={() => {
              if (otpSheetItem && otpInput.trim()) verifyOtpCode(otpSheetItem, otpInput);
            }}
          />
        </View>
      </BottomSheetModal>

      <BottomSheetModal
        visible={Boolean(cancelTarget)}
        title="Report Delivery Issue"
        onClose={() => setCancelTarget(null)}
      >
        <View style={{ gap: spacing.md }}>
          <ChipRow
            options={[
              { value: "CUSTOMER_UNAVAILABLE" as CancelReason, label: "Customer unavailable" },
              { value: "ADDRESS_PROBLEM" as CancelReason, label: "Wrong address" },
              { value: "CUSTOMER_REFUSED" as CancelReason, label: "Customer refused" },
              { value: "AGENT_EMERGENCY" as CancelReason, label: "Emergency" },
              { value: "OTHER" as CancelReason, label: "Other" },
            ]}
            value={cancelReason}
            onChange={setCancelReason}
          />
          <InputField label="Details (optional)" value={cancelNote} onChangeText={setCancelNote} />
          <Button
            title="Submit & Cancel Stop"
            variant="danger"
            loading={busyId === cancelTarget?.id}
            onPress={async () => {
              if (!cancelTarget) return;
              await runAction(
                cancelTarget.id,
                () => deliveryService.cancelDelivery(cancelTarget.id, cancelReason, cancelNote.trim()),
                "Stop cancelled",
              );
              setCancelTarget(null);
            }}
          />
        </View>
      </BottomSheetModal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: spacing.lg },
  dutyCard: { padding: spacing.lg },
  rowStart: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  subText: { fontSize: 13, color: colors.ink500, marginTop: 2 },
  noteText: { fontSize: 13, color: colors.ink700, fontWeight: "600", marginTop: 4 },
  batteryBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginTop: spacing.md,
    backgroundColor: "#fef3c7",
    padding: spacing.sm,
    borderRadius: radii.md,
  },
  batteryText: { fontSize: 12, color: colors.ink800, flex: 1 },
  stopCard: { padding: spacing.md, marginBottom: spacing.md },
  cashBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: spacing.xs,
    backgroundColor: "#fffbeb",
    alignSelf: "flex-start",
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.sm,
  },
  cashText: { fontSize: 13, fontWeight: "700", color: colors.amber600 },
  completedCard: { padding: spacing.md, marginBottom: spacing.xs, opacity: 0.8 },
});
