import { currentUserId, getSupabase } from "@/lib/supabaseClient";
import type { Business, Provider } from "@/types";

export const BUSINESS_PUBLIC_COLUMNS =
  "id, owner_user_id, name, slug, category_id, category_name, sub_category, description, address_line1, city, pincode, lat, lng, phone, whatsapp, hours, is_open_now, opening_date, is_new, status, cover_image, gallery, rating_avg, rating_count, view_count, is_featured, is_verified, tags, price_for_two, delivery_time, offer_text, created_at, call_count, directions_count, is_boosted, boosted_until, verification_status, broadcast_radius, broadcast_radius_km, pro_until, lead_credits, owner_enabled, disabled_at, deleted_at, is_available_now, available_until, has_upi, email, show_phone_publicly, show_email_publicly, location_public, payment_timing, boost_reminder_sent, verification_reviewed_at, location_review_status, pending_location_requested_at, deposit_percent, delivery_enabled, default_slot_capacity, max_concurrent_bookings, special_hours, package_key, bookings_enabled, delivery_radius_km, delivery_fee, free_delivery_above, min_order_amount, delivery_prep_min, delivery_proof_allowed, operating_model, fulfillment_capabilities, package_mismatch_dismissed_category, upi_qr_path, enabled_features, features_configured, stay_profile, client_submission_id";

export const PROVIDER_PUBLIC_COLUMNS =
  "id, user_id, display_name, category_id, category_name, sub_category, bio, avatar, lat, lng, service_radius_km, starting_price, availability_note, status, is_verified, rating_avg, rating_count, jobs_done, response_time, is_new, skills, phone, created_at, is_available_now, available_until, view_count, verification_status, lead_credits, owner_enabled, disabled_at, deleted_at, email, has_upi, show_phone_publicly, show_email_publicly, location_public, payment_timing, boost_reminder_sent, verification_reviewed_at, deposit_percent, is_open_now, package_key, bookings_enabled, upi_qr_url, enabled_features, features_configured";

interface PrivateContactRow {
  target_id: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address_line1: string | null;
  lat: number | null;
  lng: number | null;
  upi_id: string | null;
}

interface VerificationNoteRow {
  target_id: string;
  verification_reason: string | null;
  verification_reviewed_by: string | null;
  verification_reviewed_at: string | null;
}

async function fetchPrivateListingMeta(
  targetType: "BUSINESS" | "PROVIDER",
  targetIds: string[],
): Promise<{
  contacts: Map<string, PrivateContactRow>;
  notes: Map<string, VerificationNoteRow>;
}> {
  const contacts = new Map<string, PrivateContactRow>();
  const notes = new Map<string, VerificationNoteRow>();
  if (targetIds.length === 0) return { contacts, notes };

  try {
    const sb = getSupabase();
    const [contactRes, noteRes] = await Promise.all([
      sb
        .from("listing_private_contacts")
        .select("target_id, phone, whatsapp, email, address_line1, lat, lng, upi_id")
        .eq("target_type", targetType)
        .in("target_id", targetIds),
      sb
        .from("listing_verification_notes")
        .select("target_id, verification_reason, verification_reviewed_by, verification_reviewed_at")
        .eq("target_type", targetType)
        .in("target_id", targetIds),
    ]);

    if (!contactRes.error && Array.isArray(contactRes.data)) {
      for (const row of contactRes.data as PrivateContactRow[]) {
        contacts.set(row.target_id, row);
      }
    }
    if (!noteRes.error && Array.isArray(noteRes.data)) {
      for (const row of noteRes.data as VerificationNoteRow[]) {
        notes.set(row.target_id, row);
      }
    }
  } catch {
    // Gracefully skip in isolated test mocks or before migration is present.
  }

  return { contacts, notes };
}

type ListingWithVerificationNote = {
  verificationReason?: string;
  verificationReviewedBy?: string | null;
  verificationReviewedAt?: string | null;
};

function applyVerificationNote<T extends ListingWithVerificationNote>(
  merged: T,
  note: VerificationNoteRow | undefined,
): void {
  if (!note) return;
  if (note.verification_reason != null) {
    merged.verificationReason = note.verification_reason;
  }
  if (note.verification_reviewed_by != null) {
    merged.verificationReviewedBy = note.verification_reviewed_by;
  }
  if (note.verification_reviewed_at != null) {
    merged.verificationReviewedAt = note.verification_reviewed_at;
  }
}

export async function hydrateOwnedBusinessesPrivacy(businesses: Business[]): Promise<Business[]> {
  if (businesses.length === 0) return businesses;
  const uid = await currentUserId();
  if (!uid) return businesses;

  const ownedIds = businesses.filter((b) => b.ownerUserId === uid).map((b) => b.id);
  if (ownedIds.length === 0) return businesses;

  const { contacts, notes } = await fetchPrivateListingMeta("BUSINESS", ownedIds);
  if (contacts.size === 0 && notes.size === 0) return businesses;

  return businesses.map((b) => {
    if (b.ownerUserId !== uid) return b;
    const priv = contacts.get(b.id);
    const note = notes.get(b.id);
    if (!priv && !note) return b;

    const merged: Business = { ...b };
    if (priv) {
      if (priv.phone != null) merged.phone = priv.phone;
      if (priv.whatsapp != null) merged.whatsapp = priv.whatsapp;
      if (priv.email != null) merged.email = priv.email;
      if (priv.address_line1 != null) merged.addressLine1 = priv.address_line1;
      if (priv.upi_id != null) merged.upiId = priv.upi_id;
      if (priv.lat != null && priv.lng != null) {
        merged.lat = priv.lat;
        merged.lng = priv.lng;
      }
    }
    applyVerificationNote(merged, note);
    return merged;
  });
}

export async function hydrateOwnedProvidersPrivacy(providers: Provider[]): Promise<Provider[]> {
  if (providers.length === 0) return providers;
  const uid = await currentUserId();
  if (!uid) return providers;

  const ownedIds = providers.filter((p) => p.userId === uid).map((p) => p.id);
  if (ownedIds.length === 0) return providers;

  const { contacts, notes } = await fetchPrivateListingMeta("PROVIDER", ownedIds);
  if (contacts.size === 0 && notes.size === 0) return providers;

  return providers.map((p) => {
    if (p.userId !== uid) return p;
    const priv = contacts.get(p.id);
    const note = notes.get(p.id);
    if (!priv && !note) return p;

    const merged: Provider = { ...p };
    if (priv) {
      if (priv.phone != null) merged.phone = priv.phone;
      if (priv.email != null) merged.email = priv.email;
      if (priv.upi_id != null) merged.upiId = priv.upi_id;
      if (priv.lat != null && priv.lng != null) {
        merged.lat = priv.lat;
        merged.lng = priv.lng;
      }
    }
    applyVerificationNote(merged, note);
    return merged;
  });
}
