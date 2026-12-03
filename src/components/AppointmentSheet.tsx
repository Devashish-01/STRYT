import { useState, useEffect, useRef } from "react";
import { X, Calendar as CalendarIcon, Clock, Check, Camera, Image as ImageIcon, Trash2, Store, Package } from "@/components/Icons";
import { useApp } from "@/store";
import { generateWorkingSlots, isWorkingDay, type AppointmentSlot, DEFAULT_WORKING_HOURS, formatHoursForDisplay } from "@/utils/availability";
import { uploadService } from "@/services/core/uploadService";
import { appointmentService, type BookedSlotUsage } from "@/services/engagement/appointmentService";
import { slotBlockService } from "@/services/engagement/slotBlockService";
import type { AppointmentRecord, BlockedSlot } from "@/types";
import { displayName as safeName } from "@/lib/publicName";
import { haptics } from "@/lib/haptics";
import { Skeleton } from "@/components/states";
import { PaymentSheet } from "@/components/PaymentSheet";
import { DELIVERY_AGENT_ENABLED } from "@/lib/features";
import LocationPicker from "@/components/LocationPicker";
import { BUSINESS_PACKAGES, type BizVocabulary } from "@/lib/businessPackages";
import { inr } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import {
  DEFAULT_DELIVERY_TERMS, asapEstimateMin, deliveryFeeFor, distanceKm, effectiveRadiusKm, freeDeliveryRemaining,
  isOutsideDeliveryArea, minOrderShortfall, type DeliveryTerms,
} from "@/lib/deliveryTerms";
import { errorMessage } from "@/lib/errorMessage";

function getSlotHour(s: AppointmentSlot): number {
  if (s.isoTimestamp) {
    const d = new Date(s.isoTimestamp);
    if (!isNaN(d.getTime())) return d.getHours();
  }
  const match = s.timeLabel.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (match) {
    let h = parseInt(match[1], 10);
    const isPm = match[3].toUpperCase() === "PM";
    if (isPm && h < 12) h += 12;
    if (!isPm && h === 12) h = 0;
    return h;
  }
  return 12;
}

export interface BookingPackage {
  id: string;
  name: string;
  price: number;
  duration?: string;
}

export interface AppointmentSheetProps {
  targetId: string;
  targetName: string;
  targetType: "BUSINESS" | "PROVIDER";
  availabilityNote?: string;
  packages?: BookingPackage[];
  /** Optional cart items if booking from multi-item catalog checkout */
  items?: Array<{ catalogItemId: string; name: string; price: number; quantity: number }>;
  availableNow?: boolean;
  initialPackage?: BookingPackage | null;
  initialNotes?: string;
  paymentTiming?: "AT_BOOKING" | "AT_APPOINTMENT";
  payeeUpiId?: string | null;
  depositPercent?: number;
  /** When rescheduling: the existing appointment being replaced. */
  rescheduledFromId?: string;
  originalPhotoUrl?: string;
  /** When rescheduling: human-readable label of the slot being moved. */
  rescheduledFromLabel?: { dateLabel: string; timeLabel: string };
  /** True when the customer is beyond the business's broadcast radius. */
  outOfRange?: boolean;
  /** Business-level opt-in for home delivery. False for providers. */
  deliveryEnabled?: boolean;
  /** Expected delivery turnaround from business row (e.g. "30 mins", "1 hour"). */
  deliveryTime?: string | null;
  /** The shop's delivery terms (fee, free-above, minimum, radius, prep). Defaults to "no fee, no minimum". */
  deliveryTerms?: DeliveryTerms;
  /** The shop's position and reach, to tell the customer when a drop-off is outside the delivery area. */
  shopLat?: number | null;
  shopLng?: number | null;
  shopReachKm?: number | null;
  /** Pre-select the fulfillment mode — used when rescheduling or re-booking so a
   *  delivery order doesn't silently come back as an in-store visit. */
  initialFulfillmentType?: "IN_STORE" | "DELIVERY";
  /** Pre-fill the number of spots, for the same reason. Clamped down by the
   *  existing ceiling effect once the slot's real remaining capacity loads. */
  initialPartySize?: number;
  /** Vocabulary override from business package preset. Defaults to generic. */
  vocabulary?: BizVocabulary;
  targetPackageKey?: string;
  onClose: () => void;
  onBooked?: () => void;
}

export function AppointmentSheet({
  targetId,
  targetName,
  targetType,
  availabilityNote,
  packages = [],
  items,
  availableNow = false,
  initialPackage,
  initialNotes,
  paymentTiming = "AT_APPOINTMENT",
  payeeUpiId,
  depositPercent = 0,
  rescheduledFromId,
  originalPhotoUrl,
  rescheduledFromLabel,
  outOfRange = false,
  deliveryEnabled = false,
  deliveryTime,
  deliveryTerms = DEFAULT_DELIVERY_TERMS,
  shopLat,
  shopLng,
  shopReachKm,
  initialFulfillmentType,
  initialPartySize,
  vocabulary = BUSINESS_PACKAGES.generic.vocabulary,
  targetPackageKey,
  onClose,
  onBooked,
}: AppointmentSheetProps) {
  const { user, showToast } = useApp();
  const { t, tf } = useI18n();
  const isReschedule = !!rescheduledFromId;
  const [dayOffset, setDayOffset] = useState<number>(0);
  const [selectedSlot, setSelectedSlot] = useState<AppointmentSlot | null>(null);
  const [slotPeriod, setSlotPeriod] = useState<"all" | "morning" | "afternoon" | "evening">("all");
  const [selectedPkg, setSelectedPkg] = useState<BookingPackage | null>(initialPackage ?? null);
  const [notes, setNotes] = useState(initialNotes ?? "");
  // Home delivery is a business-only choice — a provider visit doesn't have a
  // "product to deliver" in the same sense, so this stays IN_STORE for providers.
  // Gated on the shop's own opt-in, not just the global flag: a business that
  // hasn't turned delivery on can't fulfil it, and appointment_create rejects
  // DELIVERY for such a shop anyway (DELIVERY_NOT_OFFERED).
  const canOfferDelivery = !isReschedule && DELIVERY_AGENT_ENABLED && targetType === "BUSINESS" && deliveryEnabled;
  const [fulfillmentType, setFulfillmentType] = useState<"IN_STORE" | "DELIVERY">(
    initialFulfillmentType === "DELIVERY" && canOfferDelivery ? "DELIVERY" : "IN_STORE"
  );
  // Delivery can be "as soon as possible" (the shop's prep time from now) or a picked slot. ASAP is the default for a new
  // order; a reschedule is always a slot by definition.
  // "As soon as possible" only makes sense while the shop is open: outside its hours the order would sit unanswered (and be
  // cancelled by the sweep), so the option isn't offered and the customer picks a time instead.
  const asapAvailable = availableNow;
  const [timing, setTiming] = useState<"ASAP" | "SCHEDULED">(isReschedule || !availableNow ? "SCHEDULED" : "ASAP");
  const [deliveryAddressLine, setDeliveryAddressLine] = useState(user?.area || "");
  const [requestedWindow, setRequestedWindow] = useState("");
  const [deliveryLat, setDeliveryLat] = useState<number | null>(user?.lat ?? null);
  const [deliveryLng, setDeliveryLng] = useState<number | null>(user?.lng ?? null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [cachedPhotoUrl, setCachedPhotoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [existingAppointments, setExistingAppointments] = useState<AppointmentRecord[]>([]);
  // Occupied timestamps for the target from the privacy-safe booked_slots RPC —
  // other customers' rows are hidden by RLS, so this is how their taken slots
  // still show as unavailable (closing the double-booking hole).
  const [bookedTimes, setBookedTimes] = useState<BookedSlotUsage[]>([]);
  /** package_id → { capacity, maxPartySize }, resolved server-side against the
   *  business default. Empty for providers (always capacity 1). */
  const [capacities, setCapacities] = useState<Record<string, { capacity: number; maxPartySize: number }>>({});
  const [partySize, setPartySize] = useState(Math.max(1, initialPartySize ?? 1));
  const [customerAppointments, setCustomerAppointments] = useState<AppointmentRecord[]>([]);
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlot[]>([]);
  const [loadingApts, setLoadingApts] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [bookedAppointment, setBookedAppointment] = useState<AppointmentRecord | null>(null);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  useEffect(() => {
    let active = true;
    async function loadApts() {
      try {
        const [targetList, customerList, blocked, booked, caps] = await Promise.all([
          appointmentService.listForTarget(targetId),
          appointmentService.listForCustomer(user?.id || "guest"),
          slotBlockService.list(targetId).catch(() => []),
          appointmentService.bookedSlots(targetId).catch(() => []),
          // Providers have no capacity concept — skip the round trip entirely.
          targetType === "BUSINESS"
            ? appointmentService.slotCapacities(targetId).catch(() => ({}))
            : Promise.resolve({}),
        ]);
        if (active) {
          setExistingAppointments(targetList);
          setCustomerAppointments(customerList);
          setBlockedSlots(blocked);
          setBookedTimes(booked);
          setCapacities(caps);
        }
      } catch (err) {
        console.error("Failed to load appointments", err);
        if (active) {
          setLoadError(true);
          showToast("Couldn't load current availability — slots shown may be inaccurate.");
        }
      } finally {
        if (active) {
          setLoadingApts(false);
        }
      }
    }
    loadApts();
    return () => {
      active = false;
    };
  }, [targetId, user?.id, targetType, showToast]);

  /** Reload just the live usage — after a SLOT_FULL race, so the grid reflects
   *  reality in place instead of stranding the user on a stale view. */
  async function refreshSlotUsage() {
    const booked = await appointmentService.bookedSlots(targetId).catch(() => []);
    setBookedTimes(booked);
  }

  // Generate 7 upcoming day choices
  const dates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  });

  const selectedDate = dates[dayOffset] || new Date();

  // Capacity is per-service, so availability depends on which service is
  // selected. Falls back to 1 (classic one-per-slot) for providers, for a
  // cart/no-service booking, or if the lookup failed.
  const activeCapacity = selectedPkg ? capacities[selectedPkg.id] : undefined;
  const slotCapacity = Math.max(1, activeCapacity?.capacity ?? 1);
  const maxPartySize = Math.min(slotCapacity, Math.max(1, activeCapacity?.maxPartySize ?? 1));

  // Server-side usage for the selected service only — bookings for a DIFFERENT
  // service don't consume this service's capacity (the overall ceiling, when
  // set, is enforced server-side at confirm time).
  const usedByIso: Record<string, number> = {};
  for (const b of bookedTimes) {
    if ((b.packageId ?? null) !== (selectedPkg?.id ?? null)) continue;
    usedByIso[b.scheduledForISO] = (usedByIso[b.scheduledForISO] ?? 0) + b.usedSpots;
  }

  // Local rows must be filtered to the SAME service, or a customer's booking
  // for a different service would wrongly consume this one's capacity (the two
  // have independent limits). The server RPC already counts these same rows,
  // and generateWorkingSlots takes max(server, local), so there's no double
  // count — the local pass only adds off-grid overlap coverage.
  const occupiedForSlots: AppointmentRecord[] = existingAppointments.filter(
    (a) => (a.packageId ?? null) === (selectedPkg?.id ?? null),
  );
  const slots = generateWorkingSlots(availabilityNote, selectedDate, occupiedForSlots, blockedSlots, {
    capacity: slotCapacity,
    usedByIso,
  });

  const morningSlots = slots.filter((s) => getSlotHour(s) < 12);
  const afternoonSlots = slots.filter((s) => {
    const h = getSlotHour(s);
    return h >= 12 && h < 17;
  });
  const eveningSlots = slots.filter((s) => getSlotHour(s) >= 17);

  const displayedSlots =
    slotPeriod === "morning"
      ? morningSlots
      : slotPeriod === "afternoon"
      ? afternoonSlots
      : slotPeriod === "evening"
      ? eveningSlots
      : slots;

  // Spots the customer may take right now: capped by the service's max party
  // size and by what's actually left in the chosen slot.
  const partyCeiling = Math.max(1, Math.min(maxPartySize, selectedSlot ? selectedSlot.remaining : maxPartySize));
  const canPickParty = !isReschedule && maxPartySize > 1;

  // Declared AFTER canPickParty, which it reads. It used to sit above it and
  // hit the temporal dead zone — a runtime throw on the ordinary path of
  // "package selected", not an edge case.
  const activePrice =
    items && items.length > 0
      ? items.reduce((s, it) => s + it.price * it.quantity, 0)
      : selectedPkg
      ? selectedPkg.price * (canPickParty ? partySize : 1)
      : null;

  const asapOn = canOfferDelivery && fulfillmentType === "DELIVERY" && timing === "ASAP" && !isReschedule;
  const subtotal = activePrice ?? 0;
  const feeNow = canOfferDelivery && fulfillmentType === "DELIVERY" ? deliveryFeeFor(subtotal, deliveryTerms) : 0;
  const shortfall = canOfferDelivery && fulfillmentType === "DELIVERY" ? minOrderShortfall(subtotal, deliveryTerms) : 0;
  const freeLeft = canOfferDelivery && fulfillmentType === "DELIVERY" && !isReschedule ? freeDeliveryRemaining(subtotal, deliveryTerms) : null;
  const dropPoint = { lat: deliveryLat, lng: deliveryLng };
  const outsideArea =
    canOfferDelivery && fulfillmentType === "DELIVERY" &&
    isOutsideDeliveryArea({ lat: shopLat, lng: shopLng }, dropPoint, effectiveRadiusKm(deliveryTerms, shopReachKm));
  const km = shopLat != null && shopLng != null && deliveryLat != null && deliveryLng != null
    ? distanceKm({ lat: shopLat, lng: shopLng }, { lat: deliveryLat, lng: deliveryLng })
    : null;
  const asapMin = asapEstimateMin(deliveryTerms, km);
  const slotLabel = asapOn ? "ASAP" : selectedSlot?.timeLabel ?? "";

  // Switching service changes both capacity and party limits, so a slot or
  // party size chosen under the old service may no longer be valid. Clamp the
  // party size and drop a selection that no longer fits rather than letting
  // the customer submit something the server will reject.
  useEffect(() => {
    setPartySize((n) => Math.max(1, Math.min(n, maxPartySize)));
  }, [maxPartySize]);

  useEffect(() => {
    if (!selectedSlot) return;
    const fresh = slots.find((s) => s.id === selectedSlot.id);
    if (!fresh || !fresh.isAvailable || fresh.remaining < partySize) {
      setSelectedSlot(fresh && fresh.isAvailable ? fresh : null);
      if (fresh && fresh.isAvailable && fresh.remaining < partySize) {
        setPartySize(Math.max(1, fresh.remaining));
      }
    } else if (fresh.remaining !== selectedSlot.remaining) {
      setSelectedSlot(fresh); // keep the live remaining count in sync
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPkg?.id, bookedTimes, slotCapacity]);

  // Default to the first working day with available slots rather than staying stuck on "Today" after hours.
  const hasAutoAdvancedRef = useRef(false);
  useEffect(() => {
    if (hasAutoAdvancedRef.current) return;
    if (dayOffset !== 0) return;
    const todaySlots = generateWorkingSlots(availabilityNote, dates[0]);
    const hasAvailableToday = isWorkingDay(availabilityNote, dates[0]) && todaySlots.some((s) => s.isAvailable);
    if (!hasAvailableToday) {
      const firstOpen = dates.findIndex((d, idx) => idx > 0 && isWorkingDay(availabilityNote, d));
      if (firstOpen > 0) {
        setDayOffset(firstOpen);
        hasAutoAdvancedRef.current = true;
      }
    } else {
      hasAutoAdvancedRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availabilityNote]);

  // Reset time period filter to 'all' if selected period has no slots on this date (Gap B7)
  useEffect(() => {
    if (slotPeriod !== "all") {
      if (
        (slotPeriod === "morning" && morningSlots.length === 0) ||
        (slotPeriod === "afternoon" && afternoonSlots.length === 0) ||
        (slotPeriod === "evening" && eveningSlots.length === 0)
      ) {
        setSlotPeriod("all");
      }
    }
  }, [dayOffset, slotPeriod, morningSlots.length, afternoonSlots.length, eveningSlots.length]);

  const isSameDay = (d1: Date, d2: Date) =>
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate();

  const DAILY_APPOINTMENT_LIMIT = 5;
  const aptsTodayCount = customerAppointments.filter(
    (apt) =>
      apt.status !== "CANCELLED" &&
      apt.status !== "REJECTED" &&
      // A reschedule replaces the original booking, so the very booking being
      // moved must not count against the daily limit and block its own move.
      apt.id !== rescheduledFromId &&
      isSameDay(new Date(apt.scheduledForISO), selectedDate)
  ).length;
  const hasAptToday = aptsTodayCount >= DAILY_APPOINTMENT_LIMIT;

  function handlePhotoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast("Photo must be under 10MB");
      return;
    }
    if (photoPreview) {
      try { URL.revokeObjectURL(photoPreview); } catch {}
    }
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setCachedPhotoUrl(null);
  }

  function removePhoto() {
    if (photoPreview) {
      try { URL.revokeObjectURL(photoPreview); } catch {}
    }
    setPhotoFile(null);
    setPhotoPreview(null);
    setCachedPhotoUrl(null);
  }

  const deliveryAddressReady = fulfillmentType !== "DELIVERY" || (deliveryAddressLine.trim().length > 2 && deliveryLat !== null && deliveryLng !== null);

  async function handleConfirm() {
    if (!selectedSlot && !asapOn) {
      showToast("Please select a time slot");
      return;
    }
    if (shortfall > 0) {
      showToast(tf("dlv_min_short", { n: Math.ceil(shortfall), min: deliveryTerms.minOrder }));
      return;
    }
    if (fulfillmentType === "DELIVERY") {
      if (!deliveryAddressLine.trim()) {
        showToast("Please enter your delivery address");
        return;
      }
      if (deliveryLat === null || deliveryLng === null) {
        showToast("Please pin your location on the map to confirm delivery");
        return;
      }
    }
    setSubmitting(true);
    let uploadedUrl = originalPhotoUrl;
    try {
      if (photoFile) {
        if (cachedPhotoUrl) {
          uploadedUrl = cachedPhotoUrl;
        } else {
          setUploading(true);
          uploadedUrl = await uploadService.upload(photoFile, "appointment");
          setCachedPhotoUrl(uploadedUrl);
          setUploading(false);
        }
      }

      const created = await appointmentService.create({
        targetId,
        targetName,
        targetType,
        customerId: user.id || "guest",
        customerName: safeName(user.name, "Customer"),
        customerAvatar: user.avatar,
        // ASAP: the server computes the real time from the shop's prep time; these are placeholders it overrides.
        scheduledForISO: asapOn ? new Date(Date.now() + 60 * 60_000).toISOString() : selectedSlot!.isoTimestamp,
        dateLabel: asapOn ? "Today" : selectedSlot!.dateLabel,
        timeLabel: asapOn ? "ASAP" : selectedSlot!.timeLabel,
        asap: asapOn || undefined,
        notes: notes.trim() || undefined,
        photoUrl: uploadedUrl,
        packageId: selectedPkg?.id,
        packageName: selectedPkg?.name,
        packagePrice: activePrice ?? undefined,
        items,
        rescheduledFrom: rescheduledFromId ?? null,
        fulfillmentType: canOfferDelivery ? fulfillmentType : "IN_STORE",
        deliveryAddressLine: canOfferDelivery && fulfillmentType === "DELIVERY" ? deliveryAddressLine.trim() : undefined,
        deliveryLat: canOfferDelivery && fulfillmentType === "DELIVERY" ? deliveryLat ?? undefined : undefined,
        deliveryLng: canOfferDelivery && fulfillmentType === "DELIVERY" ? deliveryLng ?? undefined : undefined,
        requestedDeliveryWindow:
          canOfferDelivery && fulfillmentType === "DELIVERY" && requestedWindow.trim()
            ? requestedWindow.trim()
            : undefined,
        partySize: canPickParty ? partySize : undefined,
        targetPackageKey,
      });

      showToast(
        asapOn
          ? created?.isOutOfRange
            ? "Request sent! The shop will confirm delivery to your address 📍"
            : `${vocabulary.bookedVerb} — delivery in about ${asapMin} min 🛵`
          : isReschedule
          ? `Rescheduled to ${selectedSlot!.dateLabel} at ${selectedSlot!.timeLabel} 🔄`
          : created?.isOutOfRange
          ? `Request sent! Awaiting confirmation for ${selectedSlot!.dateLabel} 📍`
          : `${vocabulary.bookedVerb} for ${selectedSlot!.dateLabel} at ${selectedSlot!.timeLabel} 📅`
      );

      if (paymentTiming === "AT_BOOKING" && (!isReschedule || created.paymentStatus !== "PAID")) {
        // Pay now, before the seller can accept — sheet hands off to PaymentSheet below.
        // For already-paid reschedules, don't demand a second payment.
        setBookedAppointment(created);
      } else {
        onBooked?.();
        onClose();
      }
    } catch (err) {
      const msg: string = errorMessage(err, `Couldn't complete your ${vocabulary.noun}. Try again.`);
      showToast(msg);
      // Someone took the last spots between load and confirm. Refresh usage in
      // place so the grid tells the truth and the customer can pick again,
      // rather than leaving them staring at a slot that looks free.
      if (/just went|fully booked|just taken|spots/i.test(msg)) {
        await refreshSlotUsage();
        setSelectedSlot(null);
      }
    } finally {
      setUploading(false);
      setSubmitting(false);
    }
  }

  if (bookedAppointment) {
    return (
      <PaymentSheet
        appointment={bookedAppointment}
        businessUpiId={payeeUpiId}
        businessName={targetName}
        depositPercent={depositPercent}
        vocabulary={vocabulary}
        onPaid={() => {
          onBooked?.();
          onClose();
        }}
        onClose={() => {
          onBooked?.();
          onClose();
        }}
      />
    );
  }

  return (
    <div
      className="overlay"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1100,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "flex-end",
        animation: "fadeIn .2s",
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 480,
          margin: "0 auto",
          background: "#fff",
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
          animation: "slideUp .25s ease-out",
          overflow: "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed Header */}
        <div className="row between center-v" style={{ padding: "18px 20px 14px", borderBottom: "1px solid var(--ink-100)" }}>
          <div>
            <div className="bold large" style={{ fontSize: 18, color: "var(--ink-900)" }}>
              {isReschedule ? `🔄 ${vocabulary.sheetTitleReschedule}` : `📅 ${vocabulary.sheetTitleNew}`}
            </div>
            <div className="tiny muted" style={{ marginTop: 2 }}>
              {isReschedule
                ? (vocabulary.sheetSubtitlePrefix ? `${vocabulary.sheetSubtitlePrefix.replace(/Select/i, "Change")} ` : "Pick a new slot with ")
                : canOfferDelivery && fulfillmentType === "DELIVERY"
                  ? `${t("sheet_delivery_from")} `
                  : (vocabulary.sheetSubtitlePrefix || "Book a slot with ")}
              <strong style={{ color: "var(--brand-700)" }}>{targetName}</strong>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px 80px" }}>
          {/* Reschedule mode — reference card showing what's being replaced. */}
          {isReschedule && (
            <p className="small muted">Only the time changes. The original items, delivery details, and payment stay with the booking.</p>
          )}
          {isReschedule && rescheduledFromLabel && (
            <div className="card card-condensed" style={{ background: "var(--ink-50)", border: "1px solid var(--ink-200)", marginBottom: 16 }}>
              <div className="row gap-8 center-v">
                <CalendarIcon size={16} color="var(--ink-500)" />
                <div className="grow">
                  <div className="tiny semi muted">Currently booked</div>
                  <div className="bold small" style={{ color: "var(--ink-700)", marginTop: 1 }}>
                    {rescheduledFromLabel.dateLabel} at {rescheduledFromLabel.timeLabel}
                  </div>
                  {selectedPkg && (
                    <div className="tiny muted" style={{ marginTop: 2 }}>
                      {selectedPkg.name} {selectedPkg.price ? `• ${inr(selectedPkg.price)}` : ""}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {outOfRange && (
            <div
              className="card card-condensed"
              style={{
                background: "var(--amber-50)",
                border: "1px solid var(--amber-200)",
                marginBottom: 16,
              }}
            >
              <div className="row gap-8" style={{ alignItems: "flex-start" }}>
                <span style={{ fontSize: 16, lineHeight: 1.2 }}>📍</span>
                <div>
                  <div className="bold small" style={{ color: "var(--amber-800)" }}>
                    Outside standard service area
                  </div>
                  <div className="tiny" style={{ color: "var(--amber-900)", marginTop: 1, lineHeight: 1.5 }}>
                    You are beyond this {targetType === "BUSINESS" ? "business" : "provider"}&apos;s standard service radius. You can still send this booking as a request. The calendar slot will be reserved once they review and accept.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Slot data failed to load — the grid below may be missing occupied slots. */}
          {loadError && (
            <div className="card card-condensed" style={{ background: "var(--red-50)", border: "1px solid var(--red-100)", marginBottom: 16 }}>
              <div className="row gap-8" style={{ alignItems: "flex-start" }}>
                <span style={{ fontSize: 16, lineHeight: 1.2 }}>⚠️</span>
                <div>
                  <div className="bold small" style={{ color: "var(--red-600)" }}>Couldn't load current availability</div>
                  <div className="tiny" style={{ color: "var(--red-600)", marginTop: 1, lineHeight: 1.5 }}>
                    Some slots shown as open may already be taken. Close and reopen to try again, or book carefully.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Availability info card */}
          {availableNow ? (
            <div className="card card-condensed" style={{ background: "var(--green-100)", border: "1px solid var(--green-500)", marginBottom: 16 }}>
              <div className="row gap-8 center-v">
                <span style={{ width: 9, height: 9, borderRadius: "50%", background: "var(--green-500)", boxShadow: "0 0 0 3px rgba(22,163,74,0.18)" }} />
                <div>
                  <div className="bold small" style={{ color: "var(--green-600)" }}>Available now</div>
                  <div className="tiny" style={{ color: "var(--green-700)", marginTop: 1 }}>
                    {vocabulary.availableNowText || (vocabulary.noun === "order"
                      ? "Open right now — stop by or pick the earliest time below."
                      : "Pick the earliest slot below — they can take you right away.")}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="card card-condensed" style={{ background: "var(--brand-50)", border: "1px solid var(--brand-100)", marginBottom: 16 }}>
              <div className="row gap-8 center-v">
                <Clock size={16} color="var(--brand-700)" />
                <div>
                  <div className="tiny semi muted">Working Hours Schedule</div>
                  <div className="bold small" style={{ color: "var(--brand-800)", marginTop: 1 }}>
                    {formatHoursForDisplay(availabilityNote || DEFAULT_WORKING_HOURS)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Fulfillment — visit the store, or have it delivered home */}
          {canOfferDelivery && (
            <div className="field" style={{ marginBottom: 16 }}>
              <label className="tiny semi muted" style={{ display: "block", marginBottom: 8 }}>
                How would you like this?
              </label>
              <div className="row gap-8">
                <button
                  type="button"
                  onClick={() => setFulfillmentType("IN_STORE")}
                  className="row gap-8 center grow"
                  style={{
                    padding: "12px 10px", borderRadius: 12,
                    border: fulfillmentType === "IN_STORE" ? "2px solid var(--brand-600)" : "1px solid var(--ink-200)",
                    background: fulfillmentType === "IN_STORE" ? "var(--brand-50)" : "#fff",
                    color: fulfillmentType === "IN_STORE" ? "var(--brand-800)" : "var(--ink-700)",
                    fontWeight: 600, fontSize: 13,
                  }}
                >
                  <Store size={16} /> Visit the store
                </button>
                <button
                  type="button"
                  onClick={() => setFulfillmentType("DELIVERY")}
                  className="row gap-8 center grow"
                  style={{
                    padding: "12px 10px", borderRadius: 12,
                    border: fulfillmentType === "DELIVERY" ? "2px solid var(--delivery-600)" : "1px solid var(--ink-200)",
                    background: fulfillmentType === "DELIVERY" ? "var(--delivery-50)" : "#fff",
                    color: fulfillmentType === "DELIVERY" ? "var(--delivery-600)" : "var(--ink-700)",
                    fontWeight: 600, fontSize: 13,
                  }}
                >
                  <Package size={16} /> Home delivery
                </button>
              </div>

              {fulfillmentType === "DELIVERY" && (
                <div className="col gap-8" style={{ marginTop: 12 }}>
                  {deliveryTime && (
                    <div className="tiny" style={{ color: "var(--delivery-600)" }}>
                      Usually delivered in {deliveryTime}.
                    </div>
                  )}
                  {!isReschedule && (
                    <div className="row gap-8">
                      {asapAvailable ? (
                        <button type="button" className={`chip ${timing === "ASAP" ? "active" : ""}`} onClick={() => { haptics.selection(); setTiming("ASAP"); }}>
                          ⚡ {t("dlv_asap")} · {tf("dlv_asap_eta", { n: asapMin })}
                        </button>
                      ) : (
                        <span className="tiny muted" style={{ alignSelf: "center" }}>{t("dlv_asap_closed")}</span>
                      )}
                      <button type="button" className={`chip ${timing === "SCHEDULED" ? "active" : ""}`} onClick={() => { haptics.selection(); setTiming("SCHEDULED"); }}>
                        {t("dlv_pick_time")}
                      </button>
                    </div>
                  )}
                  <input
                    className="input"
                    placeholder="Flat / house no., street, landmark"
                    value={deliveryAddressLine}
                    onChange={(e) => setDeliveryAddressLine(e.target.value)}
                    style={{ fontSize: 13 }}
                  />
                  <LocationPicker
                    lat={deliveryLat}
                    lng={deliveryLng}
                    storedLat={user?.lat ?? undefined}
                    storedLng={user?.lng ?? undefined}
                    onChange={(lat, lng) => { setDeliveryLat(lat); setDeliveryLng(lng); }}
                    height={140}
                    pinColor="var(--delivery-600)"
                  />
                  <span className="tiny muted">Tap the map or drag the pin to mark exactly where the agent should come.</span>
                  {outsideArea && (
                    <div className="tiny" style={{ color: "var(--amber-800)", background: "var(--amber-50)", border: "1px solid var(--amber-200)", borderRadius: 10, padding: "8px 10px", lineHeight: 1.45 }}>
                      📍 {t("dlv_outside")}
                    </div>
                  )}
                  {shortfall > 0 && (
                    <div className="tiny" style={{ color: "var(--red-700)", background: "var(--red-50)", border: "1px solid var(--red-100)", borderRadius: 10, padding: "8px 10px", lineHeight: 1.45 }}>
                      {tf("dlv_min_short", { n: Math.ceil(shortfall), min: deliveryTerms.minOrder })}
                    </div>
                  )}
                  {shortfall === 0 && freeLeft != null && (
                    <div className="tiny semi" style={{ color: "var(--green-700)", background: "var(--green-100)", borderRadius: 10, padding: "8px 10px" }}>
                      🎉 {tf("dlv_free_progress", { n: Math.ceil(freeLeft) })}
                    </div>
                  )}
                  {timing === "SCHEDULED" && (
                    <input
                      className="input"
                      placeholder="Preferred time, e.g. before 6pm (optional)"
                      value={requestedWindow}
                      maxLength={60}
                      onChange={(e) => setRequestedWindow(e.target.value)}
                      style={{ fontSize: 13 }}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* Cart items summary (multi-item checkout) OR Package selector */}
          {items && items.length > 0 ? (
            <div className="field" style={{ marginBottom: 16 }}>
              <label className="tiny semi muted" style={{ display: "block", marginBottom: 8 }}>
                Your Order ({items.reduce((s, it) => s + it.quantity, 0)} {items.reduce((s, it) => s + it.quantity, 0) > 1 ? "items" : "item"})
              </label>
              <div className="card col gap-8" style={{ padding: "12px 14px", background: "var(--ink-50)", border: "1px solid var(--ink-200)" }}>
                {items.map((it, idx) => (
                  <div key={it.catalogItemId || `${it.name}-${idx}`} className="row between center-v">
                    <div className="small">
                      <span className="semi">{it.name}</span>
                      <span className="tiny muted" style={{ marginLeft: 6 }}>× {it.quantity}</span>
                    </div>
                    <div className="semi small">{inr(it.price * it.quantity)}</div>
                  </div>
                ))}
                <div className="row between center-v" style={{ borderTop: "1px dashed var(--ink-200)", paddingTop: 8, marginTop: 4 }}>
                  <span className="bold small">Total Amount</span>
                  <span className="bold small" style={{ color: "var(--brand-700)", fontSize: 15 }}>
                    {inr(items.reduce((s, it) => s + it.price * it.quantity, 0))}
                  </span>
                </div>
              </div>
            </div>
          ) : !isReschedule && packages.length > 0 ? (
            <div className="field" style={{ marginBottom: 16 }}>
              <label className="tiny semi muted" style={{ display: "block", marginBottom: 8 }}>
                {vocabulary.itemSectionHeading || (vocabulary.noun === "order" ? "Select an Item" : "Choose a package / service")}
              </label>
              <div className="col gap-8">
                {packages.map((pk) => {
                  const on = selectedPkg?.id === pk.id;
                  return (
                    <button
                      key={pk.id}
                      type="button"
                      onClick={() => setSelectedPkg(on ? null : pk)}
                      className="row gap-10"
                      style={{
                        padding: "var(--space-sm)", borderRadius: 12, textAlign: "left",
                        border: on ? "2px solid var(--brand-600)" : "1px solid var(--ink-200)",
                        background: on ? "var(--brand-50)" : "#fff",
                      }}
                    >
                      <span style={{ width: 20, height: 20, borderRadius: "50%", flexShrink: 0, border: on ? "6px solid var(--brand-600)" : "2px solid var(--ink-300)" }} />
                      <div className="grow">
                        <div className="semi small">{pk.name}</div>
                        {pk.duration && <div className="tiny muted">{pk.duration}</div>}
                      </div>
                      <div className="bold small" style={{ color: "var(--brand-700)" }}>₹{pk.price}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {!asapOn && (
          <>
          {/* Date Selector Chips */}
          <div className="field" style={{ marginBottom: 16 }}>
            <label className="tiny semi muted" style={{ display: "block", marginBottom: 8 }}>
              Select Date
            </label>
            <div
              className="row gap-8"
              style={{
                overflowX: "auto",
                paddingBottom: 6,
                paddingRight: 16,
                scrollSnapType: "x mandatory",
                WebkitOverflowScrolling: "touch",
              }}
            >
              {dates.map((d, idx) => {
                const isToday = idx === 0;
                const isTomorrow = idx === 1;
                const label = isToday
                  ? "Today"
                  : isTomorrow
                  ? "Tomorrow"
                  : d.toLocaleDateString("en-US", { weekday: "short", day: "numeric" });
                const isSelected = dayOffset === idx;
                const working = isWorkingDay(availabilityNote, d);
                return (
                  <button
                    key={d.toISOString()}
                    type="button"
                    disabled={!working}
                    onClick={() => {
                      setDayOffset(idx);
                      setSelectedSlot(null);
                    }}
                    className={`chip ${isSelected ? "active" : ""}`}
                    style={{
                      flexShrink: 0,
                      scrollSnapAlign: "start",
                      padding: "8px 14px",
                      borderRadius: "var(--radius)",
                      fontSize: 13,
                      fontWeight: isSelected ? 700 : 500,
                      opacity: working ? 1 : 0.4,
                    }}
                  >
                    <CalendarIcon size={13} style={{ marginRight: 4 }} /> {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Daily limit warning */}
          {hasAptToday && (
            <div className="card card-condensed" style={{ background: "var(--red-50)", border: "1px solid var(--red-100)", marginBottom: 16 }}>
              <div className="row gap-8 center-v">
                <span style={{ fontSize: 16 }}>⚠️</span>
                <div>
                  <div className="bold small" style={{ color: "var(--red-600)" }}>Daily {vocabulary.nounCap} Limit Hit</div>
                  <div className="tiny" style={{ color: "var(--red-600)", marginTop: 1 }}>
                    You've reached the limit of {DAILY_APPOINTMENT_LIMIT} {vocabulary.nounPlural} for this day. Please pick another date.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Available Time Slots Grid */}
          <div className="field" style={{ marginBottom: 16 }}>
            <label className="tiny semi muted" style={{ display: "block", marginBottom: 8 }}>
              {vocabulary.slotSectionHeading || (vocabulary.noun === "order" ? "Select Pickup / Store Visit Time" : "Available Time Slots")}
              {slots.length > 0 && ` (${slots.filter((s) => s.isAvailable).length} slots)`}
            </label>

            {/* Time-of-Day Filter Tabs (Morning / Afternoon / Evening) */}
            {slots.length > 6 && (
              <div className="row gap-6" style={{ marginBottom: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={`chip ${slotPeriod === "all" ? "active" : ""}`}
                  style={{ fontSize: 11.5, padding: "4px 10px", borderRadius: 20 }}
                  onClick={() => setSlotPeriod("all")}
                >
                  All ({slots.filter((s) => s.isAvailable).length})
                </button>
                {morningSlots.length > 0 && (
                  <button
                    type="button"
                    className={`chip ${slotPeriod === "morning" ? "active" : ""}`}
                    style={{ fontSize: 11.5, padding: "4px 10px", borderRadius: 20 }}
                    onClick={() => setSlotPeriod("morning")}
                  >
                    🌅 Morning ({morningSlots.filter((s) => s.isAvailable).length})
                  </button>
                )}
                {afternoonSlots.length > 0 && (
                  <button
                    type="button"
                    className={`chip ${slotPeriod === "afternoon" ? "active" : ""}`}
                    style={{ fontSize: 11.5, padding: "4px 10px", borderRadius: 20 }}
                    onClick={() => setSlotPeriod("afternoon")}
                  >
                    ☀️ Afternoon ({afternoonSlots.filter((s) => s.isAvailable).length})
                  </button>
                )}
                {eveningSlots.length > 0 && (
                  <button
                    type="button"
                    className={`chip ${slotPeriod === "evening" ? "active" : ""}`}
                    style={{ fontSize: 11.5, padding: "4px 10px", borderRadius: 20 }}
                    onClick={() => setSlotPeriod("evening")}
                  >
                    🌆 Evening ({eveningSlots.filter((s) => s.isAvailable).length})
                  </button>
                )}
              </div>
            )}

            {loadingApts ? (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: "var(--space-xs)",
                }}
              >
                <Skeleton h={38} r={12} />
                <Skeleton h={38} r={12} />
                <Skeleton h={38} r={12} />
              </div>
            ) : slots.length === 0 ? (
              <div className="card col center" style={{ padding: 20, textAlign: "center", background: "var(--ink-50)" }}>
                <span style={{ fontSize: 24, marginBottom: 4 }}>😴</span>
                <span className="semi small">Closed on this date</span>
                <span className="tiny muted">Please pick another working day above</span>
              </div>
            ) : displayedSlots.length === 0 ? (
              <div className="card col center" style={{ padding: 18, textAlign: "center", background: "var(--ink-50)" }}>
                <span className="semi small">No slots in the {slotPeriod} period</span>
                <button
                  type="button"
                  className="tiny semi"
                  style={{ color: "var(--brand-700)", marginTop: 4, background: "none", border: "none", cursor: "pointer" }}
                  onClick={() => setSlotPeriod("all")}
                >
                  Show all available slots ({slots.filter((s) => s.isAvailable).length})
                </button>
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: "var(--space-xs)",
                  maxHeight: 180,
                  overflowY: "auto",
                  paddingRight: 2,
                }}
              >
                {displayedSlots.map((s) => {
                  const isSelected = selectedSlot?.id === s.id;
                  const showRemaining = s.capacity > 1 && s.isAvailable && s.remaining <= 3;
                  const scarce = showRemaining && s.remaining === 1;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={!s.isAvailable}
                      onClick={() => setSelectedSlot(s)}
                      style={{
                        padding: showRemaining ? "7px 8px" : "10px 8px",
                        borderRadius: 12,
                        border: isSelected
                          ? "2px solid var(--brand-600)"
                          : scarce
                          ? "1px solid var(--amber-500)"
                          : "1px solid var(--ink-200)",
                        background: isSelected
                          ? "var(--brand-50)"
                          : !s.isAvailable
                          ? "var(--ink-100)"
                          : "#fff",
                        color: isSelected
                          ? "var(--brand-800)"
                          : !s.isAvailable
                          ? "var(--ink-400)"
                          : "var(--ink-900)",
                        fontSize: 12.5,
                        fontWeight: isSelected ? 700 : 500,
                        cursor: s.isAvailable ? "pointer" : "not-allowed",
                        display: "flex",
                        flexDirection: showRemaining ? "column" : "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: showRemaining ? 1 : "var(--space-xxs)",
                        lineHeight: 1.15,
                      }}
                    >
                      <span className="row center-v" style={{ gap: 3 }}>
                        {isSelected && <Check size={13} color="var(--brand-600)" />}
                        {s.timeLabel}
                      </span>
                      {showRemaining && (
                        <span style={{ fontSize: 9.5, fontWeight: 600, color: scarce ? "var(--amber-600)" : "var(--ink-400)" }}>
                          {s.remaining} left
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          </>
          )}

          {/* Party size */}
          {canPickParty && (
            <div className="field" style={{ marginBottom: 16 }}>
              <label className="tiny semi muted" style={{ display: "block", marginBottom: 6 }}>
                How many spots?
              </label>
              <div className="row gap-12 center-v">
                <div className="row center-v" style={{ border: "1px solid var(--ink-200)", borderRadius: 12, overflow: "hidden" }}>
                  <button
                    type="button"
                    aria-label="Fewer spots"
                    disabled={partySize <= 1}
                    onClick={() => { haptics.selection(); setPartySize((n) => Math.max(1, n - 1)); }}
                    style={{ width: 42, height: 40, fontSize: 20, fontWeight: 600, color: partySize <= 1 ? "var(--ink-300)" : "var(--ink-700)" }}
                  >
                    −
                  </button>
                  <span className="semi" style={{ minWidth: 34, textAlign: "center", fontSize: 15 }}>{partySize}</span>
                  <button
                    type="button"
                    aria-label="More spots"
                    disabled={partySize >= partyCeiling}
                    onClick={() => { haptics.selection(); setPartySize((n) => Math.min(partyCeiling, n + 1)); }}
                    style={{ width: 42, height: 40, fontSize: 20, fontWeight: 600, color: partySize >= partyCeiling ? "var(--ink-300)" : "var(--ink-700)" }}
                  >
                    +
                  </button>
                </div>
                <div className="tiny muted">
                  {selectedSlot
                    ? `${selectedSlot.remaining} of ${selectedSlot.capacity} left at ${selectedSlot.timeLabel}`
                    : `Up to ${maxPartySize} per booking`}
                  {partySize > 1 && selectedPkg?.price ? (
                    <span className="semi" style={{ marginLeft: 6, color: "var(--brand-700)" }}>
                      • {inr(selectedPkg.price * partySize)} ({inr(selectedPkg.price)}/spot)
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          )}

          {/* Special Instructions / Notes */}
          <div className="field" style={{ marginBottom: 14 }}>
            <label htmlFor="appointmentsheet-notes" className="tiny semi muted" style={{ display: "block", marginBottom: 6 }}>
              {vocabulary.notesHeading || (vocabulary.noun === "order" ? "Order & Sizing Instructions (Optional)" : "Service Notes / Instructions (Optional)")}
            </label>
            <textarea id="appointmentsheet-notes"
              className="input"
              rows={2}
              placeholder={vocabulary.notesPlaceholder || (vocabulary.noun === "order" ? "Add size, color, alteration, or pickup preferences..." : "Describe your requirement or service details...")}
              value={notes}
              readOnly={isReschedule}
              onChange={(e) => setNotes(e.target.value)}
              style={{ fontSize: 13, padding: 10, resize: "none" }}
            />
          </div>

          {/* Attach Photograph */}
          {!isReschedule && <div className="field" style={{ marginBottom: 14 }}>
            <label className="tiny semi muted" style={{ display: "block", marginBottom: 6 }}>
              Attach Reference Photograph (Optional)
            </label>
            {photoPreview ? (
              <div style={{ position: "relative", width: 100, height: 100, borderRadius: 12, overflow: "hidden", border: "1px solid var(--ink-200)" }}>
                <img src={photoPreview} alt={`${vocabulary.nounCap} Reference`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <button
                  type="button"
                  onClick={removePhoto}
                  style={{
                    position: "absolute",
                    top: 4,
                    right: 4,
                    background: "rgba(0,0,0,0.6)",
                    color: "#fff",
                    border: "none",
                    borderRadius: "50%",
                    width: 24,
                    height: 24,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ) : (
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "var(--space-xs)",
                  padding: "10px 14px",
                  borderRadius: 12,
                  border: "1.5px dashed var(--ink-300)",
                  background: "var(--ink-50)",
                  cursor: "pointer",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--ink-700)",
                }}
              >
                <Camera size={18} color="var(--brand-600)" />
                <span>Attach photo (item / haircut / reference)</span>
                <input type="file" accept="image/*" onChange={handlePhotoSelect} style={{ display: "none" }} />
              </label>
            )}
          </div>}
        </div>

        {/* Sticky Footer */}
        <div
          style={{
            padding: "12px 20px calc(14px + var(--safe-area-bottom))",
            borderTop: "1px solid var(--ink-100)",
            background: "#fff",
            boxShadow: "0 -4px 16px rgba(0,0,0,0.06)",
          }}
        >
          {/* Order / Booking Summary preview */}
          {((items && items.length > 0) || selectedPkg || selectedSlot) && (
            <div className="row between center-v" style={{ marginBottom: 10, fontSize: 13 }}>
              <div className="ellipsis" style={{ maxWidth: "65%" }}>
                <span className="semi" style={{ color: "var(--ink-900)" }}>
                  {items && items.length > 0
                    ? `${items.reduce((s, it) => s + it.quantity, 0)} items`
                    : selectedPkg?.name || vocabulary.nounCap}
                </span>
                {selectedSlot && (
                  <span className="tiny muted" style={{ marginLeft: 6 }}>
                    • {selectedSlot.timeLabel}
                  </span>
                )}
              </div>
              {activePrice != null && (
                <div className="bold" style={{ color: "var(--brand-700)", fontSize: 15 }}>
                  {inr(activePrice)}
                </div>
              )}
            </div>
          )}

          {canOfferDelivery && fulfillmentType === "DELIVERY" && (
            <div className="col gap-4" style={{ marginBottom: 10, fontSize: 12.5 }}>
              <div className="row between center-v">
                <span className="muted">{t("dlv_fee_line")}</span>
                <span className="semi" style={{ color: feeNow === 0 ? "var(--green-600)" : undefined }}>{feeNow === 0 ? t("dlv_free") : inr(feeNow)}</span>
              </div>
              {activePrice != null && feeNow > 0 && (
                <div className="row between center-v">
                  <span className="semi">{t("dlv_total_with_fee")}</span>
                  <span className="bold" style={{ color: "var(--brand-700)" }}>{inr(subtotal + feeNow)}</span>
                </div>
              )}
            </div>
          )}

          {/* Pay-at-booking notice */}
          {paymentTiming === "AT_BOOKING" && !hasAptToday && (
            <div className="tiny muted center" style={{ marginBottom: 8, fontSize: 11.5 }}>
              Payment upfront required — pay right after confirming.
            </div>
          )}

          {/* Confirm Action Button */}
          <button
            type="button"
            className={hasAptToday ? "btn btn-outline btn-block btn-lg" : "btn btn-green btn-block btn-lg"}
            disabled={
              (!selectedSlot && !asapOn) ||
              submitting ||
              uploading ||
              hasAptToday ||
              shortfall > 0
            }
            onClick={handleConfirm}
            style={{ height: 48, fontSize: 15, fontWeight: 700 }}
          >
            {submitting || uploading
              ? "Booking & Uploading..."
              : hasAptToday
              ? "Daily Limit Exceeded"
              : (selectedSlot || asapOn)
              ? fulfillmentType === "DELIVERY" && !deliveryAddressReady
                ? deliveryAddressLine.trim().length <= 2
                  ? "Enter Delivery Address"
                  : "Pin Location on Map"
                : paymentTiming === "AT_BOOKING"
                ? `Confirm & Pay · ${slotLabel}`
                : isReschedule
                ? `Reschedule to ${slotLabel}`
                : (fulfillmentType === "DELIVERY" ? outsideArea : outOfRange)
                ? `Send Request · ${slotLabel}`
                : vocabulary.confirmCta
                ? `${vocabulary.confirmCta} · ${slotLabel}`
                : vocabulary.noun === "order"
                ? `Confirm Order · ${slotLabel}`
                : `Confirm Booking · ${slotLabel}`
              : "Select a Time Slot"}
          </button>
          {fulfillmentType === "DELIVERY" && !deliveryAddressReady && (selectedSlot || asapOn) && (
            <div className="tiny center" style={{ color: "var(--amber-700)", marginTop: 6 }}>
              📍 Pin your delivery address on the map above to confirm
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
