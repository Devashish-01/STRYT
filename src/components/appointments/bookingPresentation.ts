import type { AppointmentRecord } from "@/types";

export interface BookingTargetPresentation {
  isProvider: boolean;
  typeLabelKey: "booking_type_provider" | "booking_type_business";
  itemLabelKey: "booking_service_label" | "booking_reserved_item";
  viewActionKey: "chat_view_provider" | "view_shop";
  profileRoute: string;
  avatarRadius: string;
}

export function getBookingTargetPresentation(
  apt: Pick<AppointmentRecord, "targetType" | "targetId">,
): BookingTargetPresentation {
  const isProvider = apt.targetType === "PROVIDER";
  return {
    isProvider,
    typeLabelKey: isProvider ? "booking_type_provider" : "booking_type_business",
    itemLabelKey: isProvider ? "booking_service_label" : "booking_reserved_item",
    viewActionKey: isProvider ? "chat_view_provider" : "view_shop",
    profileRoute: `/${isProvider ? "provider" : "business"}/${apt.targetId}`,
    avatarRadius: isProvider ? "50%" : "10px",
  };
}

export function getPaymentBadgeMeta(paymentStatus?: AppointmentRecord["paymentStatus"] | null): {
  cls: string;
  labelKey: "paid_status" | "awaiting_confirmation" | "payment_rejected_short" | "unpaid_status";
} {
  if (paymentStatus === "PAID") return { cls: "badge-green", labelKey: "paid_status" };
  if (paymentStatus === "PENDING_CONFIRM") return { cls: "badge-amber", labelKey: "awaiting_confirmation" };
  if (paymentStatus === "REJECTED") return { cls: "badge-red", labelKey: "payment_rejected_short" };
  return { cls: "badge-gray", labelKey: "unpaid_status" };
}
