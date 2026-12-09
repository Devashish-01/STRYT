import React, { useEffect, useMemo, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Camera, CalendarCheck, MapPin, Minus, Plus, Truck } from "phosphor-react-native";
import { BadgePill, Button, InputField } from "@/components/ui/AppPrimitives";
import { LocationPickerSheet } from "@/components/ui/LocationPickerSheet";
import { BottomSheetModal, PaymentMethodPanel } from "@/components/ui/ModalsAndSheets";
import { config } from "@/core/config";
import { DELIVERY_AGENT_ENABLED } from "@/core/lib/features";
import { uploadService } from "@/core/services/core/uploadService";
import { appointmentService } from "@/core/services/engagement/appointmentService";
import { slotBlockService } from "@/core/services/engagement/slotBlockService";
import type {
  AppointmentRecord,
  BlockedSlot,
  CatalogItem,
  PaymentMethod,
} from "@/core/types";
import {
  type AppointmentSlot,
  generateWorkingSlots,
  isWorkingDay,
} from "@/core/utils/availability";
import { useApp } from "@/store";
import { colors, radii, spacing, typography } from "@/theme/tokens";

function buildNext7Days(): Date[] {
  const days: Date[] = [];
  const today = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    days.push(d);
  }
  return days;
}

function formatDayShort(d: Date, idx: number): { top: string; num: string } {
  if (idx === 0) return { top: "Today", num: String(d.getDate()) };
  if (idx === 1) return { top: "Tom", num: String(d.getDate()) };
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return { top: days[d.getDay()], num: String(d.getDate()) };
}

export function AppointmentSheet({
  visible,
  targetId,
  targetName,
  targetAvatar,
  targetType,
  availabilityNote,
  packageItem,
  deliverySupported = false,
  deliveryFee = 0,
  upiId,
  paymentTiming = "AT_APPOINTMENT",
  depositPercent,
  defaultSlotCapacity = 1,
  targetPackageKey,
  onCreated,
  onClose,
}: {
  visible: boolean;
  targetId: string;
  targetName: string;
  targetAvatar?: string;
  targetType: "BUSINESS" | "PROVIDER";
  availabilityNote?: string;
  packageItem?: {
    id: string;
    name: string;
    price: number;
    slotCapacity?: number | null;
    maxPartySize?: number;
  } | null;
  deliverySupported?: boolean;
  deliveryFee?: number;
  upiId?: string | null;
  paymentTiming?: "AT_BOOKING" | "AT_APPOINTMENT";
  depositPercent?: number;
  defaultSlotCapacity?: number;
  targetPackageKey?: string | null;
  onCreated?: (apt: AppointmentRecord) => void;
  onClose: () => void;
}) {
  const { user, area, showToast } = useApp();
  const days = useMemo(() => buildNext7Days(), []);
  const [dayIdx, setDayIdx] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<AppointmentSlot | null>(null);
  const [partySize, setPartySize] = useState(1);
  const [fulfillment, setFulfillment] = useState<"IN_STORE" | "DELIVERY">("IN_STORE");
  const [deliveryWindow, setDeliveryWindow] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState(area || "");
  const [deliveryLat, setDeliveryLat] = useState(config.defaultLocation.lat);
  const [deliveryLng, setDeliveryLng] = useState(config.defaultLocation.lng);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlot[]>([]);
  const [usedByIso, setUsedByIso] = useState<Record<string, number>>({});
  const [step, setStep] = useState<"form" | "prepay">("form");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!visible || !targetId) return;
    setStep("form");
    setSelectedSlot(null);
    Promise.all([
      slotBlockService.list(targetId).catch(() => []),
      appointmentService.bookedSlots(targetId).catch(() => []),
    ]).then(([blocks, booked]) => {
      setBlockedSlots(blocks);
      const map: Record<string, number> = {};
      booked.forEach((b) => {
        if (!packageItem?.id || !b.packageId || b.packageId === packageItem.id) {
          map[b.scheduledForISO] = (map[b.scheduledForISO] ?? 0) + b.usedSpots;
        }
      });
      setUsedByIso(map);
    });
  }, [visible, targetId, packageItem?.id]);

  const activeDate = days[dayIdx] ?? days[0];
  const slotCapacity = packageItem?.slotCapacity ?? defaultSlotCapacity ?? 1;
  const maxParty = Math.max(1, packageItem?.maxPartySize ?? slotCapacity);

  const slots = useMemo(
    () =>
      generateWorkingSlots(availabilityNote, activeDate, [], blockedSlots, {
        capacity: slotCapacity,
        usedByIso,
      }),
    [availabilityNote, activeDate, blockedSlots, slotCapacity, usedByIso],
  );

  const basePrice = packageItem?.price ?? 0;
  const totalFee = fulfillment === "DELIVERY" ? basePrice + deliveryFee : basePrice;
  const prepayAmount =
    paymentTiming === "AT_BOOKING" && totalFee > 0
      ? Math.max(1, Math.round(totalFee * ((depositPercent && depositPercent > 0 ? depositPercent : 100) / 100)))
      : 0;

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (!res.canceled && res.assets[0]?.uri) {
      setPhotoUri(res.assets[0].uri);
    }
  };

  const commitBooking = async (payMeta?: { method: PaymentMethod; reference?: string }) => {
    if (!selectedSlot) {
      showToast("Pick an available time slot first.");
      return;
    }
    if (fulfillment === "DELIVERY" && !deliveryAddress.trim()) {
      showToast("Enter your delivery address or drop a map pin.");
      return;
    }
    setSubmitting(true);
    try {
      let uploadedUrl: string | undefined;
      if (photoUri) {
        uploadedUrl = await uploadService.upload(photoUri, "appointment");
      }
      const created = await appointmentService.create({
        targetId,
        targetName,
        targetAvatar,
        targetType,
        customerId: user.id,
        customerName: user.name || user.alias || "Neighbor",
        customerAvatar: user.avatar,
        scheduledForISO: selectedSlot.isoTimestamp,
        dateLabel: selectedSlot.dateLabel,
        timeLabel: selectedSlot.timeLabel,
        notes: notes.trim() || undefined,
        photoUrl: uploadedUrl,
        packageId: packageItem?.id,
        packageName: packageItem?.name,
        packagePrice: totalFee > 0 ? totalFee : undefined,
        fulfillmentType: fulfillment,
        deliveryAddressLine: fulfillment === "DELIVERY" ? deliveryAddress.trim() : undefined,
        deliveryLat: fulfillment === "DELIVERY" ? deliveryLat : undefined,
        deliveryLng: fulfillment === "DELIVERY" ? deliveryLng : undefined,
        requestedDeliveryWindow: fulfillment === "DELIVERY" ? deliveryWindow.trim() || undefined : undefined,
        deliveryFee: fulfillment === "DELIVERY" ? deliveryFee : 0,
        partySize,
        targetPackageKey: targetPackageKey ?? undefined,
        ...(payMeta
          ? {
              paymentMethod: payMeta.method,
              paymentStatus: "PENDING_CONFIRM" as const,
              paymentAmount: prepayAmount,
              paymentReference: payMeta.reference ?? null,
            }
          : {}),
      });
      showToast(`Booking request sent to ${targetName}`);
      onCreated?.(created);
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not book slot");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={packageItem ? `Book · ${packageItem.name}` : `Book ${targetName}`}
      subtitle={totalFee > 0 ? `Total ₹${totalFee.toLocaleString("en-IN")}` : "Pick date & slot"}
      onClose={onClose}
    >
      {step === "prepay" ? (
        <View style={styles.gapSm}>
          <BadgePill label={`Upfront payment due: ₹${prepayAmount.toLocaleString("en-IN")}`} tone="amber" />
          <PaymentMethodPanel
            amount={prepayAmount}
            upiId={upiId}
            payeeName={targetName}
            note={packageItem?.name || `Booking ${targetName}`}
            submitting={submitting}
            onSubmitClaim={(method, reference) => void commitBooking({ method, reference })}
          />
          <Button label="Back to slot details" variant="ghost" onPress={() => setStep("form")} />
        </View>
      ) : (
        <View style={styles.gapSm}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.daysRow}>
            {days.map((d, i) => {
              const working = isWorkingDay(availabilityNote, d);
              const active = i === dayIdx;
              const lbl = formatDayShort(d, i);
              return (
                <TouchableOpacity
                  key={d.toISOString()}
                  disabled={!working}
                  onPress={() => {
                    setDayIdx(i);
                    setSelectedSlot(null);
                  }}
                  style={[styles.dayPill, active && styles.dayPillActive, !working && { opacity: 0.4 }]}
                >
                  <Text style={[styles.dayTop, active && styles.dayTextActive]}>{lbl.top}</Text>
                  <Text style={[styles.dayNum, active && styles.dayTextActive]}>{lbl.num}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={styles.sectionLbl}>Available Slots</Text>
          {slots.length === 0 ? (
            <Text style={typography.small}>Closed on this day — choose another date.</Text>
          ) : (
            <View style={styles.slotGrid}>
              {slots.slice(0, 24).map((slot) => {
                const picked = selectedSlot?.id === slot.id;
                const free = slot.isAvailable && slot.remaining >= partySize;
                return (
                  <TouchableOpacity
                    key={slot.id}
                    disabled={!free}
                    onPress={() => setSelectedSlot(slot)}
                    style={[styles.slotChip, picked && styles.slotChipActive, !free && styles.slotChipDisabled]}
                  >
                    <Text style={[styles.slotText, picked && styles.slotTextActive]}>
                      {slot.timeLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {maxParty > 1 ? (
            <View style={styles.rowBetween}>
              <Text style={styles.sectionLbl}>Party / spots</Text>
              <View style={styles.stepper}>
                <TouchableOpacity onPress={() => setPartySize((n) => Math.max(1, n - 1))} style={styles.stepBtn}>
                  <Minus size={14} color={colors.ink700} />
                </TouchableOpacity>
                <Text style={styles.stepVal}>{partySize}</Text>
                <TouchableOpacity onPress={() => setPartySize((n) => Math.min(maxParty, n + 1))} style={styles.stepBtn}>
                  <Plus size={14} color={colors.brand700} />
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {DELIVERY_AGENT_ENABLED && deliverySupported ? (
            <View style={styles.gapXs}>
              <Text style={styles.sectionLbl}>Fulfillment</Text>
              <View style={styles.rowGap}>
                {(["IN_STORE", "DELIVERY"] as const).map((mode) => {
                  const active = fulfillment === mode;
                  return (
                    <TouchableOpacity
                      key={mode}
                      onPress={() => setFulfillment(mode)}
                      style={[styles.modeBtn, active && styles.modeBtnActive]}
                    >
                      <Text style={[styles.modeText, active && styles.modeTextActive]}>
                        {mode === "IN_STORE" ? "Visit Shop" : `Delivery${deliveryFee ? ` (+₹${deliveryFee})` : ""}`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {fulfillment === "DELIVERY" ? (
                <View style={styles.gapXs}>
                  <TouchableOpacity onPress={() => setPickerOpen(true)} style={styles.pinBar}>
                    <MapPin size={16} color={colors.brand600} weight="fill" />
                    <Text style={styles.pinBarText} numberOfLines={1}>
                      {deliveryAddress || "Tap to pin delivery location"}
                    </Text>
                  </TouchableOpacity>
                  <InputField
                    value={deliveryWindow}
                    onChangeText={setDeliveryWindow}
                    placeholder="Preferred window (e.g. before 6 PM)"
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          <InputField
            label="Notes for seller (optional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Special requests, instructions…"
            multiline
            numberOfLines={2}
          />

          <View style={styles.rowGap}>
            <Button
              label={photoUri ? "Change reference photo" : "Attach reference photo"}
              variant="secondary"
              size="sm"
              icon={<Camera size={15} color={colors.brand700} />}
              onPress={() => void pickPhoto()}
            />
            {photoUri ? <Image source={{ uri: photoUri }} style={styles.thumb} /> : null}
          </View>

          <Button
            label={prepayAmount > 0 ? `Continue to Pay ₹${prepayAmount.toLocaleString("en-IN")}` : "Request Booking"}
            icon={<CalendarCheck size={16} color={colors.white} weight="bold" />}
            loading={submitting}
            disabled={!selectedSlot}
            onPress={() => {
              if (prepayAmount > 0) setStep("prepay");
              else void commitBooking();
            }}
          />
        </View>
      )}

      <LocationPickerSheet
        visible={pickerOpen}
        initialLat={deliveryLat}
        initialLng={deliveryLng}
        initialAddress={deliveryAddress}
        onConfirm={(loc) => {
          setDeliveryLat(loc.lat);
          setDeliveryLng(loc.lng);
          setDeliveryAddress(loc.address);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </BottomSheetModal>
  );
}

export function CartCheckoutSheet({
  visible,
  targetId,
  targetName,
  targetAvatar,
  catalog,
  cartQty,
  onStepItem,
  deliverySupported = false,
  deliveryFee = 0,
  upiId,
  paymentTiming = "AT_APPOINTMENT",
  availabilityNote,
  onCreated,
  onClose,
}: {
  visible: boolean;
  targetId: string;
  targetName: string;
  targetAvatar?: string;
  catalog: CatalogItem[];
  cartQty: Record<string, number>;
  onStepItem: (itemId: string, delta: number) => void;
  deliverySupported?: boolean;
  deliveryFee?: number;
  upiId?: string | null;
  paymentTiming?: "AT_BOOKING" | "AT_APPOINTMENT";
  availabilityNote?: string;
  onCreated?: (order: AppointmentRecord) => void;
  onClose: () => void;
}) {
  const { user, area, showToast } = useApp();
  const [fulfillment, setFulfillment] = useState<"IN_STORE" | "DELIVERY">(
    deliverySupported && DELIVERY_AGENT_ENABLED ? "DELIVERY" : "IN_STORE",
  );
  const [asap, setAsap] = useState(true);
  const [address, setAddress] = useState(area || "");
  const [lat, setLat] = useState(config.defaultLocation.lat);
  const [lng, setLng] = useState(config.defaultLocation.lng);
  const [notes, setNotes] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [step, setStep] = useState<"cart" | "pay">("cart");
  const [submitting, setSubmitting] = useState(false);

  const lines = useMemo(
    () =>
      catalog
        .filter((it) => (cartQty[it.id] ?? 0) > 0)
        .map((it) => ({
          catalogItemId: it.id,
          name: it.name,
          price: it.salePrice ?? it.price,
          quantity: cartQty[it.id] ?? 0,
        })),
    [catalog, cartQty],
  );

  const subtotal = useMemo(() => lines.reduce((sum, l) => sum + l.price * l.quantity, 0), [lines]);
  const fee = fulfillment === "DELIVERY" ? deliveryFee : 0;
  const total = subtotal + fee;

  useEffect(() => {
    if (visible) setStep("cart");
  }, [visible]);

  const placeOrder = async (payMeta?: { method: PaymentMethod; reference?: string }) => {
    if (lines.length === 0) return;
    if (fulfillment === "DELIVERY" && !address.trim()) {
      showToast("Pin or enter a delivery address first.");
      return;
    }
    setSubmitting(true);
    try {
      const now = new Date();
      const firstSlot = generateWorkingSlots(availabilityNote, now, [], []).find((s) => s.isAvailable);
      const created = await appointmentService.create({
        targetId,
        targetName,
        targetAvatar,
        targetType: "BUSINESS",
        customerId: user.id,
        customerName: user.name || user.alias || "Neighbor",
        customerAvatar: user.avatar,
        scheduledForISO: firstSlot?.isoTimestamp ?? new Date(Date.now() + 30 * 60_000).toISOString(),
        dateLabel: fulfillment === "DELIVERY" && asap ? "ASAP Today" : firstSlot?.dateLabel ?? "Today",
        timeLabel: fulfillment === "DELIVERY" && asap ? "ASAP (~30m)" : firstSlot?.timeLabel ?? "Next open slot",
        packageName: lines.map((l) => `${l.quantity}× ${l.name}`).join(", "),
        packagePrice: total,
        items: lines,
        notes: notes.trim() || undefined,
        fulfillmentType: fulfillment,
        asap: fulfillment === "DELIVERY" && asap,
        deliveryAddressLine: fulfillment === "DELIVERY" ? address.trim() : undefined,
        deliveryLat: fulfillment === "DELIVERY" ? lat : undefined,
        deliveryLng: fulfillment === "DELIVERY" ? lng : undefined,
        deliveryFee: fee,
        ...(payMeta
          ? {
              paymentMethod: payMeta.method,
              paymentStatus: "PENDING_CONFIRM" as const,
              paymentAmount: total,
              paymentReference: payMeta.reference ?? null,
            }
          : {}),
      });
      showToast(`Order placed with ${targetName}`);
      onCreated?.(created);
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not place order");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      title={`Cart · ${targetName}`}
      subtitle={`${lines.reduce((s, l) => s + l.quantity, 0)} items · ₹${total.toLocaleString("en-IN")}`}
      onClose={onClose}
    >
      {lines.length === 0 ? (
        <Text style={typography.body}>Your cart is empty.</Text>
      ) : step === "pay" ? (
        <View style={styles.gapSm}>
          <PaymentMethodPanel
            amount={total}
            upiId={upiId}
            payeeName={targetName}
            note={`Order at ${targetName}`}
            submitting={submitting}
            onSubmitClaim={(method, reference) => void placeOrder({ method, reference })}
          />
          <Button label="Back to cart" variant="ghost" onPress={() => setStep("cart")} />
        </View>
      ) : (
        <View style={styles.gapSm}>
          {lines.map((line) => (
            <View key={line.catalogItemId} style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle} numberOfLines={1}>
                  {line.name}
                </Text>
                <Text style={typography.small}>₹{(line.price * line.quantity).toLocaleString("en-IN")}</Text>
              </View>
              <View style={styles.stepper}>
                <TouchableOpacity onPress={() => onStepItem(line.catalogItemId, -1)} style={styles.stepBtn}>
                  <Minus size={14} color={colors.ink700} />
                </TouchableOpacity>
                <Text style={styles.stepVal}>{line.quantity}</Text>
                <TouchableOpacity onPress={() => onStepItem(line.catalogItemId, 1)} style={styles.stepBtn}>
                  <Plus size={14} color={colors.brand700} />
                </TouchableOpacity>
              </View>
            </View>
          ))}

          {DELIVERY_AGENT_ENABLED && deliverySupported ? (
            <View style={styles.rowGap}>
              {(["DELIVERY", "IN_STORE"] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => setFulfillment(m)}
                  style={[styles.modeBtn, fulfillment === m && styles.modeBtnActive]}
                >
                  <Text style={[styles.modeText, fulfillment === m && styles.modeTextActive]}>
                    {m === "DELIVERY" ? `Home Delivery${deliveryFee ? ` (+₹${deliveryFee})` : ""}` : "Store Pickup"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {fulfillment === "DELIVERY" ? (
            <View style={styles.gapXs}>
              <TouchableOpacity onPress={() => setPickerOpen(true)} style={styles.pinBar}>
                <MapPin size={16} color={colors.brand600} weight="fill" />
                <Text style={styles.pinBarText} numberOfLines={1}>
                  {address || "Tap to pin delivery location"}
                </Text>
              </TouchableOpacity>
              <View style={styles.rowGap}>
                <TouchableOpacity onPress={() => setAsap(true)} style={[styles.modeBtn, asap && styles.modeBtnActive]}>
                  <Text style={[styles.modeText, asap && styles.modeTextActive]}>ASAP Delivery</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setAsap(false)} style={[styles.modeBtn, !asap && styles.modeBtnActive]}>
                  <Text style={[styles.modeText, !asap && styles.modeTextActive]}>Next Open Slot</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          <InputField value={notes} onChangeText={setNotes} placeholder="Order instructions (optional)" />

          <Button
            label={
              paymentTiming === "AT_BOOKING"
                ? `Continue to Pay ₹${total.toLocaleString("en-IN")}`
                : `Place Order · ₹${total.toLocaleString("en-IN")}`
            }
            icon={<Truck size={16} color={colors.white} weight="bold" />}
            loading={submitting}
            onPress={() => {
              if (paymentTiming === "AT_BOOKING") setStep("pay");
              else void placeOrder();
            }}
          />
        </View>
      )}

      <LocationPickerSheet
        visible={pickerOpen}
        initialLat={lat}
        initialLng={lng}
        initialAddress={address}
        onConfirm={(loc) => {
          setLat(loc.lat);
          setLng(loc.lng);
          setAddress(loc.address);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  gapSm: { gap: spacing.sm },
  gapXs: { gap: spacing.xs },
  daysRow: { gap: spacing.xs, paddingVertical: 2 },
  dayPill: {
    width: 54,
    paddingVertical: 8,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: "center",
    gap: 2,
  },
  dayPillActive: { backgroundColor: colors.brand500, borderColor: colors.brand500 },
  dayTop: { fontSize: 11, fontWeight: "700", color: colors.ink500 },
  dayNum: { fontSize: 15, fontWeight: "800", color: colors.ink900 },
  dayTextActive: { color: colors.white },
  sectionLbl: { fontSize: 13, fontWeight: "700", color: colors.ink800 },
  slotGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  slotChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  slotChipActive: { backgroundColor: colors.brand500, borderColor: colors.brand500 },
  slotChipDisabled: { opacity: 0.35, backgroundColor: colors.ink100 },
  slotText: { fontSize: 12, fontWeight: "700", color: colors.ink800 },
  slotTextActive: { color: colors.white },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  rowGap: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.ink50,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.line,
  },
  stepBtn: { padding: 4 },
  stepVal: { fontSize: 13, fontWeight: "800", color: colors.ink900, minWidth: 16, textAlign: "center" },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  modeBtnActive: { backgroundColor: colors.brand50, borderColor: colors.brand500 },
  modeText: { fontSize: 12.5, fontWeight: "700", color: colors.ink600 },
  modeTextActive: { color: colors.brand700 },
  pinBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: colors.brand50,
    borderWidth: 1,
    borderColor: colors.brand200,
  },
  pinBarText: { flex: 1, fontSize: 12.5, fontWeight: "700", color: colors.brand700 },
  thumb: { width: 40, height: 40, borderRadius: 6 },
  itemTitle: { fontSize: 13.5, fontWeight: "700", color: colors.ink900 },
});
