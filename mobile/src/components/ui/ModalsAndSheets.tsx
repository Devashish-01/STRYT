import React, { useEffect, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Location from "expo-location";
import QRCode from "react-native-qrcode-svg";
import { ArrowSquareOut, Check, Copy, Crosshair, MapPin, ShieldCheck, X } from "phosphor-react-native";
import { forwardGeocode, reverseGeocode, type GeoPlace } from "@/core/lib/geocode";
import { copyToClipboard } from "@/core/lib/nativeUtils";
import { backgroundLocation, LIVE_SHARE_NOTICE } from "@/core/native/backgroundLocation";
import { nativeGeolocation } from "@/core/native/nativeGeolocation";
import { entityPasswordService } from "@/core/services/core/entityPasswordService";
import { userService } from "@/core/services/core/userService";
import { deliveryService } from "@/core/services/engagement/deliveryService";
import type { PaymentMethod } from "@/core/types";
import { recordFix, setTrackingState } from "@/features/delivery-tracking/trackingStore";
import { useRadiusPresets } from "@/hooks/useRadiusPresets";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";
import { BadgePill, Button, InputField } from "./AppPrimitives";

export function BottomSheetModal({
  visible,
  title,
  subtitle,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.modalBackdrop}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={styles.flex} onPress={onClose} />
        <View style={styles.sheetBox}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={styles.flex}>
              <Text style={typography.h2}>{title}</Text>
              {subtitle ? <Text style={styles.sheetSub}>{subtitle}</Text> : null}
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <X size={18} color={colors.ink700} weight="bold" />
            </TouchableOpacity>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetBody}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function PinGateSheet({ onUnlocked }: { onUnlocked?: (dest: string) => void }) {
  const { pendingContextSwitch, confirmPendingSwitch, cancelPendingSwitch, showToast } = useApp();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const visible = Boolean(pendingContextSwitch);
  const ctx = pendingContextSwitch?.ctx;

  const submit = async () => {
    if (!ctx || !password.trim()) {
      setError("Enter your console password");
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const kind = ctx.type === "provider" ? "provider" : "business";
      const ok = await entityPasswordService.verify(kind, ctx.id ?? undefined, password.trim());
      if (!ok) {
        setError("Incorrect password");
        return;
      }
      if (ctx.id) entityPasswordService.markSessionUnlocked(ctx.id);
      const dest = confirmPendingSwitch();
      setPassword("");
      showToast(`Switched to ${ctx.name}`);
      if (dest) onUnlocked?.(dest);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not verify password");
    } finally {
      setChecking(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={`Unlock ${ctx?.name ?? "Console"}`}
      subtitle="Enter the owner console password to switch hats."
      onClose={() => {
        setPassword("");
        setError(null);
        cancelPendingSwitch();
      }}
    >
      <InputField
        label="Console password"
        value={password}
        onChangeText={setPassword}
        placeholder="Enter console password"
        secureTextEntry
        error={error}
      />
      <Button label="Unlock & switch" onPress={submit} loading={checking} />
    </BottomSheetModal>
  );
}

const PRESET_AREAS: GeoPlace[] = [
  { area: "Koregaon Park", full: "Koregaon Park, Pune", lat: 18.5362, lng: 73.894 },
  { area: "Baner", full: "Baner, Pune", lat: 18.559, lng: 73.7868 },
  { area: "Kothrud", full: "Kothrud, Pune", lat: 18.5074, lng: 73.8077 },
  { area: "Viman Nagar", full: "Viman Nagar, Pune", lat: 18.5679, lng: 73.9143 },
];

export function StartupLocationSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { isGuest, setArea, refreshUser, setGuestLocation, showToast } = useApp();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [detecting, setDetecting] = useState(false);

  const applyLocation = async (place: GeoPlace) => {
    try {
      if (isGuest) {
        setGuestLocation({ lat: place.lat, lng: place.lng });
        setArea(place.area);
      } else {
        await userService.setLocation(place.lat, place.lng, place.area);
        setArea(place.area);
        await refreshUser();
      }
      showToast(`Location set to ${place.area}`);
      onClose();
    } catch {
      showToast("Couldn't save location. Try again.");
    }
  };

  const detectGps = () => {
    setDetecting(true);
    void nativeGeolocation.getCurrentPosition(
      async (pos) => {
        try {
          const areaName =
            (await reverseGeocode(pos.coords.latitude, pos.coords.longitude).catch(() => null)) ||
            "Your area";
          await applyLocation({
            area: areaName,
            full: areaName,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
        } finally {
          setDetecting(false);
        }
      },
      () => {
        setDetecting(false);
        showToast("Location permission denied or unavailable");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const runSearch = async () => {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const hits = await forwardGeocode(query.trim());
      setResults(hits);
    } finally {
      setSearching(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title="Set your street location"
      subtitle="See shops, services, and requests near you."
      onClose={onClose}
    >
      <Button
        label="Use current GPS location"
        onPress={detectGps}
        loading={detecting}
        icon={<Crosshair size={18} color={colors.white} weight="bold" />}
      />
      <View style={styles.rowGap}>
        <View style={styles.flex}>
          <InputField
            value={query}
            onChangeText={setQuery}
            placeholder="Search neighborhood, area, or city"
          />
        </View>
        <Button label="Search" onPress={runSearch} loading={searching} variant="secondary" size="sm" />
      </View>

      {(results.length > 0 ? results : PRESET_AREAS).map((item) => (
        <TouchableOpacity
          key={`${item.area}:${item.lat}`}
          style={styles.placeRow}
          onPress={() => void applyLocation(item)}
        >
          <MapPin size={18} color={colors.brand600} weight="duotone" />
          <View style={styles.flex}>
            <Text style={styles.placeTitle}>{item.area}</Text>
            <Text style={styles.placeSub} numberOfLines={1}>
              {item.full}
            </Text>
          </View>
        </TouchableOpacity>
      ))}
    </BottomSheetModal>
  );
}

export function BackgroundLocationDisclosureModal({
  visible,
  purpose,
  onAccept,
  onDecline,
}: {
  visible: boolean;
  purpose: "live-share" | "delivery";
  onAccept: () => void;
  onDecline: () => void;
}) {
  const isDelivery = purpose === "delivery";
  return (
    <BottomSheetModal
      visible={visible}
      title={isDelivery ? "Allow background location for deliveries" : "Allow background location for My People"}
      subtitle="Prominent disclosure required before enabling background GPS."
      onClose={onDecline}
    >
      <View style={styles.disclosureBox}>
        <ShieldCheck size={24} color={colors.brand600} weight="duotone" />
        <Text style={styles.disclosureText}>
          {isDelivery
            ? "STRYT collects location data in the background while you are on duty with an active delivery so customers and the store can track live order progress even when the screen is locked or the app is minimized. Tracking stops automatically when you go off duty or complete all stops."
            : "STRYT collects location data in the background while you actively share your live location with My People so your chosen contacts can track you even when the screen is off or the app is in the background. You can stop sharing at any time."}
        </Text>
      </View>
      <Button label="Continue & allow location" onPress={onAccept} />
      <Button label="Not now" onPress={onDecline} variant="ghost" />
    </BottomSheetModal>
  );
}

export function NotificationPermissionModal() {
  const { notifExplainerPending, confirmNotifExplainer, dismissNotifExplainer } = useApp();
  return (
    <BottomSheetModal
      visible={notifExplainerPending}
      title="Turn on order & street alerts"
      subtitle="Get instant alerts for quotes, queue turns, deliveries, and chat replies."
      onClose={dismissNotifExplainer}
    >
      <Text style={typography.body}>
        STRYT never uses push notifications for spam. You stay in full control inside Account Settings.
      </Text>
      <Button label="Enable notifications" onPress={confirmNotifExplainer} />
      <Button label="Maybe later" onPress={dismissNotifExplainer} variant="ghost" />
    </BottomSheetModal>
  );
}

export function QrScannerModal({
  visible,
  title = "Scan QR Code",
  onScan,
  onClose,
}: {
  visible: boolean;
  title?: string;
  onScan: (value: string) => void;
  onClose: () => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  useEffect(() => {
    if (visible) setScanned(false);
  }, [visible]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.scannerScreen}>
        <View style={styles.scannerHeader}>
          <Text style={styles.scannerTitle}>{title}</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <X size={18} color={colors.ink900} weight="bold" />
          </TouchableOpacity>
        </View>
        {!permission?.granted ? (
          <View style={styles.scannerCenter}>
            <Text style={styles.scannerHint}>Camera permission is needed to scan QR codes.</Text>
            <Button label="Grant camera access" onPress={() => void requestPermission()} />
          </View>
        ) : (
          <View style={styles.flex}>
            <CameraView
              style={styles.flex}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={
                scanned
                  ? undefined
                  : (result) => {
                      if (!result?.data) return;
                      setScanned(true);
                      onScan(result.data);
                    }
              }
            />
            <View style={styles.scannerOverlay}>
              <View style={styles.scannerFrame} />
              <Text style={styles.scannerOverlayText}>Align QR code inside the frame</Text>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

export function PaymentMethodPanel({
  amount,
  upiId,
  payeeName,
  note,
  submitting = false,
  onSubmitClaim,
}: {
  amount: number;
  upiId?: string | null;
  payeeName: string;
  note?: string;
  submitting?: boolean;
  onSubmitClaim: (method: PaymentMethod, reference?: string) => void;
}) {
  const { showToast } = useApp();
  const [method, setMethod] = useState<PaymentMethod>(upiId ? "UPI" : "CASH");
  const [utr, setUtr] = useState("");
  const [copied, setCopied] = useState(false);

  const upiUri = upiId
    ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${amount.toFixed(2)}&cu=INR${note ? `&tn=${encodeURIComponent(note)}` : ""}`
    : "";

  return (
    <View style={styles.payBox}>
      <View style={styles.payTabRow}>
        {(["UPI", "CASH"] as PaymentMethod[]).map((m) => {
          const active = method === m;
          const disabled = m === "UPI" && !upiId;
          return (
            <TouchableOpacity
              key={m}
              disabled={disabled}
              onPress={() => setMethod(m)}
              style={[styles.payTab, active && styles.payTabActive, disabled && { opacity: 0.45 }]}
            >
              <Text style={[styles.payTabText, active && styles.payTabTextActive]}>
                {m === "UPI" ? "Direct UPI" : "Cash"}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {method === "UPI" && upiId ? (
        <View style={styles.upiCenter}>
          <View style={styles.qrFrame}>
            <QRCode value={upiUri} size={156} color={colors.ink900} backgroundColor={colors.white} />
          </View>
          <Text style={styles.amountText}>₹{amount.toLocaleString("en-IN")}</Text>
          <Button
            label="Pay via UPI App (GPay / PhonePe / Paytm)"
            variant="secondary"
            size="sm"
            icon={<ArrowSquareOut size={16} color={colors.brand700} weight="bold" />}
            onPress={() => {
              Linking.openURL(upiUri).catch(() => {
                showToast("No UPI app detected — scan the QR or copy the UPI ID.");
              });
            }}
          />
          <TouchableOpacity
            style={styles.upiCopyRow}
            onPress={async () => {
              if (await copyToClipboard(upiId)) {
                setCopied(true);
                showToast("UPI ID copied");
                setTimeout(() => setCopied(false), 1800);
              }
            }}
          >
            <Text style={styles.upiIdText}>{upiId}</Text>
            {copied ? (
              <Check size={16} color={colors.green600} weight="bold" />
            ) : (
              <Copy size={16} color={colors.brand600} />
            )}
          </TouchableOpacity>
          <InputField
            label="UTR / Reference number (optional)"
            value={utr}
            onChangeText={setUtr}
            placeholder="12-digit UPI ref after paying"
          />
        </View>
      ) : (
        <View style={styles.cashBox}>
          <BadgePill label={`Pay ₹${amount.toLocaleString("en-IN")} in cash`} tone="amber" />
          <Text style={typography.small}>
            Tap below after paying directly to notify {payeeName} for confirmation.
          </Text>
        </View>
      )}

      <Button
        label={method === "UPI" ? "I've paid via UPI" : "I've paid in Cash"}
        loading={submitting}
        onPress={() => onSubmitClaim(method, method === "UPI" ? utr.trim() || undefined : undefined)}
      />
    </View>
  );
}

export function RadiusSelector({
  value,
  onChange,
  maxKm,
}: {
  value: number;
  onChange: (km: number) => void;
  maxKm?: number;
}) {
  const { presets, showCustom, customVal, setCustomVal, isActive, selectPreset, openCustom, applyCustom } =
    useRadiusPresets(value, onChange, maxKm);

  return (
    <View style={styles.radiusWrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.radiusRow}>
        {presets.map((p) => {
          const active = isActive(p.km);
          return (
            <TouchableOpacity
              key={p.km}
              onPress={() => selectPreset(p.km)}
              style={[styles.radiusChip, active && styles.radiusChipActive]}
            >
              <Text style={[styles.radiusText, active && styles.radiusTextActive]}>{p.label}</Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity onPress={openCustom} style={styles.radiusChip}>
          <Text style={styles.radiusText}>Custom</Text>
        </TouchableOpacity>
      </ScrollView>
      {showCustom ? (
        <View style={styles.rowGap}>
          <View style={styles.flex}>
            <InputField
              value={customVal}
              onChangeText={setCustomVal}
              keyboardType="decimal-pad"
              placeholder="Radius in km (e.g. 3.5)"
            />
          </View>
          <Button label="Set" onPress={applyCustom} size="sm" />
        </View>
      ) : null}
    </View>
  );
}

export function DeliveryTrackingRunner() {
  const { isAuthed, user } = useApp();

  useEffect(() => {
    if (!isAuthed || !user.id) return;
    let active = true;
    let started = false;

    const sync = async () => {
      try {
        const list = await deliveryService.myDeliveries();
        const activeRun = list.find(
          (d) =>
            d.status === "ASSIGNED" ||
            d.status === "EN_ROUTE" ||
            d.status === "ARRIVED",
        );
        if (!active) return;
        if (activeRun && !started) {
          const fg = await Location.getForegroundPermissionsAsync();
          if (fg.status !== Location.PermissionStatus.GRANTED) {
            setTrackingState({ status: "declined" });
            return;
          }
          started = true;
          setTrackingState({ status: "starting" });
          await backgroundLocation.start(
            (fix) => {
              recordFix(fix);
              setTrackingState({ status: "on", lastFixAt: Date.now() });
              void deliveryService
                .updatePosition(activeRun.id, fix.lat, fix.lng, fix.heading, fix.speed)
                .catch(() => {});
            },
            {
              title: "STRYT active delivery",
              message: "Sharing live delivery location while an assigned run is active.",
            },
            "delivery",
          );
        } else if (!activeRun && started) {
          started = false;
          await backgroundLocation.stop("delivery");
          setTrackingState({ status: "idle", lastFixAt: null });
        }
      } catch {
        // Runner fails soft when not a delivery agent.
      }
    };

    void sync();
    const timer = setInterval(sync, 25_000);
    return () => {
      active = false;
      clearInterval(timer);
      if (started) void backgroundLocation.stop("delivery");
    };
  }, [isAuthed, user.id]);

  return null;
}

export { LIVE_SHARE_NOTICE };

const styles = StyleSheet.create({
  flex: { flex: 1 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(26,21,48,0.48)",
    justifyContent: "flex-end",
  },
  sheetBox: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
    maxHeight: "88%",
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.ink200,
    alignSelf: "center",
    marginBottom: spacing.sm,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  sheetSub: { ...typography.small, marginTop: 2 },
  sheetBody: { gap: spacing.sm, paddingBottom: spacing.md },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.ink100,
    alignItems: "center",
    justifyContent: "center",
  },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  placeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 11,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.line,
  },
  placeTitle: { fontSize: 14, fontWeight: "700", color: colors.ink900 },
  placeSub: { fontSize: 12, color: colors.ink500 },
  disclosureBox: {
    backgroundColor: colors.brand50,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.brand150,
  },
  disclosureText: { ...typography.body, lineHeight: 20 },
  scannerScreen: { flex: 1, backgroundColor: colors.ink900 },
  scannerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingTop: 48,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
  },
  scannerTitle: { ...typography.h2 },
  scannerCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.bg,
  },
  scannerHint: { ...typography.body, textAlign: "center" },
  scannerOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  scannerFrame: {
    width: 230,
    height: 230,
    borderRadius: radii.lg,
    borderWidth: 3,
    borderColor: colors.brand400,
    backgroundColor: "transparent",
  },
  scannerOverlayText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: "700",
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  payBox: { gap: spacing.sm },
  payTabRow: { flexDirection: "row", gap: spacing.xs },
  payTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  payTabActive: { backgroundColor: colors.brand50, borderColor: colors.brand500 },
  payTabText: { fontSize: 13, fontWeight: "700", color: colors.ink600 },
  payTabTextActive: { color: colors.brand700 },
  upiCenter: { alignItems: "center", gap: spacing.sm },
  qrFrame: {
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  amountText: { fontSize: 22, fontWeight: "800", color: colors.ink900 },
  upiCopyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.brand50,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  upiIdText: { fontSize: 13, fontWeight: "700", color: colors.brand700 },
  cashBox: { gap: spacing.xs, paddingVertical: spacing.xs },
  radiusWrap: { gap: spacing.xs },
  radiusRow: { gap: spacing.xs },
  radiusChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  radiusChipActive: { backgroundColor: colors.brand500, borderColor: colors.brand500 },
  radiusText: { fontSize: 12, fontWeight: "700", color: colors.ink700 },
  radiusTextActive: { color: colors.white },
});
