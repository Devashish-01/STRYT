import { describe, expect, it } from "vitest";
import {
  formatPushNotificationContent,
  isPlaceholderPushBody,
  isPlaceholderPushTitle,
} from "./pushPayload";

describe("ISSUE-044 formatPushNotificationContent", () => {
  it("preserves exact booking purpose, customer, time and amount instead of generic placeholders", () => {
    const res = formatPushNotificationContent({
      type: "APPOINTMENT",
      title: "New booking request",
      body: "Rahul requested 9:30 AM — Razor Fade & Texturized Crop",
      entityType: "BUSINESS",
      targetName: "Urban Edge Barber & Salon",
    });

    expect(res.title).toBe("New booking request · Urban Edge Barber & Salon");
    expect(res.body).toBe("Rahul requested 9:30 AM — Razor Fade & Texturized Crop");
  });

  it("does not duplicate business name if title or body already includes it", () => {
    const res = formatPushNotificationContent({
      type: "APPOINTMENT",
      title: "Booking cancelled",
      body: "Urban Edge Barber & Salon cancelled your 9:30 AM slot.",
      entityType: "CUSTOMER",
      targetName: "Urban Edge Barber & Salon",
    });

    expect(res.title).toBe("Booking cancelled");
    expect(res.body).toBe("Urban Edge Barber & Salon cancelled your 9:30 AM slot.");
  });

  it("identifies legacy generic placeholder strings so the DB row can hydrate real text", () => {
    expect(isPlaceholderPushTitle("Booking or order update")).toBe(true);
    expect(isPlaceholderPushTitle("STRYT activity")).toBe(true);
    expect(isPlaceholderPushBody("Open STRYT to view this update.")).toBe(true);
    expect(isPlaceholderPushTitle("Payment claim to verify")).toBe(false);
    expect(isPlaceholderPushBody("Rahul paid ₹240 via UPI")).toBe(false);
  });

  it("sanitizes accidental OTP codes, raw emails, phone numbers, bare UPI IDs and UPI links while keeping @mentions, INR and booking codes", () => {
    const res = formatPushNotificationContent({
      type: "APPOINTMENT",
      title: "Payment claim to verify",
      body: "Booking ST-6VVF27 ₹240 from @rahul OTP 482910 call +91 9822012345 or test@example.com or pay merchant@oksbi 9876543210@ybl",
    });

    expect(res.body).toContain("ST-6VVF27");
    expect(res.body).toContain("₹240");
    expect(res.body).toContain("@rahul");
    expect(res.body).not.toContain("482910");
    expect(res.body).not.toContain("9822012345");
    expect(res.body).not.toContain("test@example.com");
    expect(res.body).not.toContain("merchant@oksbi");
    expect(res.body).not.toContain("9876543210@ybl");
  });
});
