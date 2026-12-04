import { hasSellerFeature } from "@/lib/sellerFeatures";
import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { AppBar } from "@/components/common";
import { businessService, bustBusinessGetCache, profileControlService, uploadService, userService } from "@/services";
import { invalidateQueryCache } from "@/hooks/useApi";
import { ErrorView, Skeleton } from "@/components/states";
import { SettingsSection, SettingsRow, SettingsToggleRow } from "@/components/settings";
import { BadgeCheck, UserPlus, X, Image as ImageIcon, Trash2, Star, MapPin } from "@/components/Icons";
import { useApp } from "@/store";
import ManageNav from "./ManageNav";
import { useBusinessConsoleData } from "@/features/business-home/businessConsoleData";
import {
  resolvePackage,
  resolveTradeCopy,
  BUSINESS_PACKAGES,
  type BusinessPackageKey,
} from "@/lib/businessPackages";
import { MARKETPLACE_PACKAGE_KEYS } from "@/lib/marketplaceScope";
import { PackageMismatchBanner } from "@/components/business/PackageMismatchBanner";
import { PackageSwitchConfirmSheet } from "@/components/business/PackageSwitchConfirmSheet";
import { DELIVERY_AGENT_ENABLED } from "@/lib/features";
import DeliveryTermsEditor from "@/components/delivery/DeliveryTermsEditor";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/errorMessage";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";

export default function BusinessSettings() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const { showToast, setContext, signOut, user, refreshUser } = useApp();
  const { t, tf } = useI18n();
  // #5 — delete flow state. Typed confirmation, not a yes/no: this is the one
  // action on this screen that removes the shop from the app.
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const { shop: { data: business, loading: bizLoading, error: bizError, refetch: refetchBiz } } = useBusinessConsoleData();
  const [ownerEnabled, setOwnerEnabled] = useState(true);
  const [savingOwnerEnabled, setSavingOwnerEnabled] = useState(false);
  const [accepting, setAccepting] = useState(true);
  const [savingAccepting, setSavingAccepting] = useState(false);
  const [savingBookingsOn, setSavingBookingsOn] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  // "New leads"/"New reviews" have no notification-emission trigger yet (no
  // insert into public.notifications is fired by the leads or ratings
  // tables) — localStorage-only until that trigger exists. "Matching
  // requests", below, is different: it already fires server-side via
  // NEARBY_REQUEST/notif_nearby_requests, so it's wired to the real column.
  const [leads, setLeads] = useState(() => localStorage.getItem("biz_notif_leads") !== "false");
  const [reviewsN, setReviewsN] = useState(() => localStorage.getItem("biz_notif_reviews") !== "false");
  useEffect(() => { localStorage.setItem("biz_notif_leads", String(leads)); }, [leads]);
  useEffect(() => { localStorage.setItem("biz_notif_reviews", String(reviewsN)); }, [reviewsN]);
  const [requests, setRequests] = useState(user.notifNearbyRequests !== false);
  useEffect(() => { setRequests(user.notifNearbyRequests !== false); }, [user.notifNearbyRequests]);
  const [upiId, setUpiId] = useState("");
  const [savingUpi, setSavingUpi] = useState(false);
  const [email, setEmail] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [showPhone, setShowPhone] = useState(true);
  const [showEmail, setShowEmail] = useState(false);
  const [locPublic, setLocPublic] = useState(false);
  const customQrUrl = uploadService.publicUrl(business?.upiQrPath);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [paymentTiming, setPaymentTiming] = useState<"AT_BOOKING" | "AT_APPOINTMENT">("AT_APPOINTMENT");
  const [savingTiming, setSavingTiming] = useState(false);
  const [depositPercent, setDepositPercent] = useState("0");
  const [savingDeposit, setSavingDeposit] = useState(false);
  const [defaultCapacity, setDefaultCapacity] = useState("1");
  const [ceiling, setCeiling] = useState("");
  const [savingCapacity, setSavingCapacity] = useState(false);
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [defaultEta, setDefaultEta] = useState("");
  const [savingEta, setSavingEta] = useState(false);
  const [packagePicking, setPackagePicking] = useState(false);
  const [switchTarget, setSwitchTarget] = useState<BusinessPackageKey | null>(null);
  const [bookingsOn, setBookingsOn] = useState(true);

  function persistMatchingRequests(v: boolean) {
    setRequests(v);
    userService.update({ notifNearbyRequests: v } as any)
      .then(() => showToast(v ? "You'll hear about matching requests" : "Matching-request alerts off"))
      .catch(() => {
        setRequests(!v);
        showToast(t("cpd_save_failed"));
      });
  }

  async function handleQrUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    try {
      const url = await uploadService.upload(file, "business-payment-qr");
      const path = uploadService.publicPath(url);
      if (!path) throw new Error("Couldn’t identify the payment QR upload.");
      await businessService.update(id, { upiQrPath: path });
      refetchBiz();
      if (customQrUrl) void uploadService.remove(customQrUrl);
      showToast(t("bset_qr_uploaded"));
    } catch {
      showToast(t("bset_qr_upload_failed"));
    } finally {
      setUploadingQr(false);
    }
  }

  async function clearCustomQr() {
    setUploadingQr(true);
    try {
      await businessService.update(id, { upiQrPath: null });
      refetchBiz();
      if (customQrUrl) void uploadService.remove(customQrUrl);
      showToast(t("bset_qr_reverted"));
    } catch {
      showToast(t("bset_qr_upload_failed"));
    } finally {
      setUploadingQr(false);
    }
  }

  useEffect(() => {
    if (business) {
      setOwnerEnabled(business.ownerEnabled !== false);
      setAccepting(business.isOpenNow !== false);
      setUpiId(business.upiId ?? "");
      setEmail(business.email ?? "");
      setShowPhone(business.showPhonePublicly !== false);
      setShowEmail(business.showEmailPublicly === true);
      setLocPublic(business.locationPublic === true);
      setPaymentTiming(business.paymentTiming === "AT_BOOKING" ? "AT_BOOKING" : "AT_APPOINTMENT");
      setDepositPercent(String((business as any).depositPercent ?? 0));
      setDeliveryEnabled(business.deliveryEnabled === true);
      setDefaultEta(business.deliveryTime ?? "");
      setDefaultCapacity(String(business.defaultSlotCapacity ?? 1));
      setCeiling(business.maxConcurrentBookings != null ? String(business.maxConcurrentBookings) : "");
      // bookingsEnabled null means "inherit the resolved package's own
      // default" — resolve it once here rather than showing a toggle in an
      // ambiguous third state.
      setBookingsOn(business.bookingsEnabled ?? BUSINESS_PACKAGES[resolvePackage(business)].bookingsDefault);
    }
  }, [business]);

  const pkg = BUSINESS_PACKAGES[business ? resolvePackage(business) : "generic"];
  const tradeCopy = resolveTradeCopy(business ?? {});

  if (!id) {
    return (
      <div className="screen">
        <AppBar title={t("settings")} />
        <ErrorView error={{ code: "BAD_REQUEST", message: "Missing target ID parameter." } as any} />
      </div>
    );
  }

  if (bizError && !business) {
    return (
      <div className="screen with-nav">
        <AppBar title={t("settings")} />
        <div className="page-pad" style={{ marginTop: 20 }}>
          <ErrorView error={bizError} onRetry={() => refetchBiz()} />
        </div>
        <ManageNav bizId={id} />
      </div>
    );
  }

  if (bizLoading && !business) {
    return (
      <div className="screen with-nav">
        <AppBar title={t("settings")} />
        <div className="page-pad col gap-12" style={{ marginTop: 20 }}>
          <Skeleton h={80} r={14} mb={0} />
          <Skeleton h={140} r={14} mb={0} />
          <Skeleton h={100} r={14} mb={0} />
        </div>
        <ManageNav bizId={id} />
      </div>
    );
  }

  async function toggleShowPhone(v: boolean) {
    const prev = showPhone;
    setShowPhone(v);
    setSavingPrivacy(true);
    try {
      await businessService.update(id, { showPhonePublicly: v } as any);
      showToast(v ? "Phone number visible publicly" : "Phone number hidden from profile");
      bustBusinessGetCache(id);
      void refetchBiz();
    } catch {
      setShowPhone(prev);
      showToast(t("cpd_save_failed"));
    } finally {
      setSavingPrivacy(false);
    }
  }

  async function toggleShowEmail(v: boolean) {
    const prev = showEmail;
    setShowEmail(v);
    setSavingPrivacy(true);
    try {
      await businessService.update(id, { showEmailPublicly: v } as any);
      showToast(v ? "Email address visible publicly" : "Email hidden from profile");
      bustBusinessGetCache(id);
      void refetchBiz();
    } catch {
      setShowEmail(prev);
      showToast(t("cpd_save_failed"));
    } finally {
      setSavingPrivacy(false);
    }
  }

  async function toggleLocPublic(v: boolean) {
    const prev = locPublic;
    setLocPublic(v);
    setSavingPrivacy(true);
    try {
      await businessService.update(id, { locationPublic: v } as any);
      showToast(v ? "Exact location visible publicly" : "Exact location hidden from profile");
      bustBusinessGetCache(id);
      void refetchBiz();
    } catch {
      setLocPublic(prev);
      showToast(t("cpd_save_failed"));
    } finally {
      setSavingPrivacy(false);
    }
  }
  async function saveEmail() {
    setSavingEmail(true);
    try {
      await businessService.update(id, { email: email.trim() || null } as any);
      showToast(t("bset_email_saved"));
      void refetchBiz();
    } catch {
      showToast(t("bset_email_save_failed"));
    } finally {
      setSavingEmail(false);
    }
  }

  async function saveUpiId() {
    setSavingUpi(true);
    try {
      await businessService.update(id, { upiId: upiId.trim() || null } as any);
      showToast(t("bset_upi_saved"));
      void refetchBiz();
    } catch {
      showToast(t("bset_upi_save_failed"));
    } finally {
      setSavingUpi(false);
    }
  }

  async function savePaymentTiming(v: "AT_BOOKING" | "AT_APPOINTMENT") {
    const prev = paymentTiming;
    setPaymentTiming(v);
    setSavingTiming(true);
    try {
      await businessService.update(id, { paymentTiming: v } as any);
      void refetchBiz();
    } catch {
      setPaymentTiming(prev);
      showToast(t("cpd_save_failed"));
    } finally {
      setSavingTiming(false);
    }
  }

  async function saveDepositPercent() {
    const n = Math.max(0, Math.min(100, Math.round(Number(depositPercent) || 0)));
    setDepositPercent(String(n));
    setSavingDeposit(true);
    try {
      await businessService.update(id, { depositPercent: n } as any);
      showToast(t("bset_deposit_saved"));
      void refetchBiz();
    } catch {
      showToast(t("cpd_save_failed"));
    } finally {
      setSavingDeposit(false);
    }
  }

  async function saveCapacity() {
    setSavingCapacity(true);
    try {
      await businessService.update(id, {
        defaultSlotCapacity: Math.max(1, Number(defaultCapacity) || 1),
        maxConcurrentBookings: ceiling.trim() ? Math.max(1, Number(ceiling) || 1) : null,
      } as any);
      showToast(t("bset_capacity_saved"));
      void refetchBiz();
    } catch {
      showToast(t("cpd_save_failed"));
    } finally {
      setSavingCapacity(false);
    }
  }

  async function toggleDelivery(v: boolean) {
    setDeliveryEnabled(v);
    try {
      await businessService.update(id, { deliveryEnabled: v } as any);
      showToast(
        v
          ? DELIVERY_AGENT_ENABLED
            ? "Home delivery is on — customers can now order delivery"
            : "Saved — delivery will switch on for customers once the feature ships"
          : "Home delivery turned off"
      );
      void refetchBiz();
    } catch {
      setDeliveryEnabled(!v); // optimistic + revert, per the app-wide write pattern
      showToast(t("cpd_save_failed"));
    }
  }

  async function saveDefaultEta() {
    setSavingEta(true);
    try {
      await businessService.update(id, { deliveryTime: defaultEta.trim() || null } as any);
      showToast(t("bset_delivery_time_saved"));
      void refetchBiz();
    } catch {
      showToast(t("cpd_save_failed"));
    } finally {
      setSavingEta(false);
    }
  }

  async function handleToggleVisibility(v: boolean) {
    const prev = ownerEnabled;
    setOwnerEnabled(v);
    setSavingOwnerEnabled(true);
    try {
      await profileControlService.setEnabled("BUSINESS", id, v);
      showToast(v ? "Business is now visible publicly" : "Business is hidden from discovery");
      void refetchBiz();
    } catch (err) {
      setOwnerEnabled(prev);
      showToast(errorMessage(err, "Failed to update visibility"));
    } finally {
      setSavingOwnerEnabled(false);
    }
  }

  async function toggleBookingsEnabled(v: boolean) {
    const prev = bookingsOn;
    setBookingsOn(v);
    setSavingBookingsOn(true);
    try {
      await businessService.update(id, { bookingsEnabled: v } as any);
      showToast(v ? "Bookings are on for this page" : "Bookings are off — your page shows products/services only, no booking button");
      void refetchBiz();
    } catch {
      setBookingsOn(prev);
      showToast(t("cpd_save_failed"));
    } finally {
      setSavingBookingsOn(false);
    }
  }

  async function toggleAccepting(v: boolean) {
    const prev = accepting;
    setAccepting(v);
    setSavingAccepting(true);
    try {
      await businessService.update(id, { isOpenNow: v } as any);
      showToast(v ? "Now accepting appointments" : "Paused — customers can't book new appointments");
      invalidateQueryCache(`business:${id}`, () => bustBusinessGetCache(id));
      void refetchBiz();
    } catch (err) {
      setAccepting(prev);
      showToast(errorMessage(err, "Couldn't save — try again"));
    } finally {
      setSavingAccepting(false);
    }
  }

  return (
    <div className="screen with-nav">
      <AppBar title={t("bset_business_settings")} />
      <div className="screen-scroll page-pad col gap-16" style={{ paddingBottom: 20 }}>

        <SettingsSection title={t("bset_visibility")}>
          <SettingsToggleRow label={t("bset_show_publicly")} on={ownerEnabled} disabled={savingOwnerEnabled} onChange={handleToggleVisibility} />
        </SettingsSection>

        {business && (
          <PackageMismatchBanner
            business={business}
            onReviewSwitch={(m) => setSwitchTarget(m.suggested)}
            onDismissed={() => void refetchBiz()}
          />
        )}

        {/* Business Packages — the choice made visible and changeable for
            good, not just a one-time onboarding moment (PackageConfirmCard). */}
        <SettingsSection title={t("bset_page_type")}>
          <SettingsRow
            icon={<span style={{ fontSize: 18, lineHeight: 1 }}>{pkg.icon || "🏪"}</span>}
            label={t("bset_page_type")}
            hint={t("bset_page_type_hint")}
            value={pkg.label}
            onClick={() => setPackagePicking(true)}
          />
          <SettingsToggleRow
            label={t("bset_take_bookings")}
            hint={bookingsOn ? t("bset_bookings_on") : t("bset_bookings_off")}
            on={bookingsOn}
            disabled={savingBookingsOn}
            onChange={toggleBookingsEnabled}
          />
        </SettingsSection>

        <SettingsSection title={t("bset_notifications_reviews")}>
          <SettingsRow
            icon={<Star size={18} color="var(--amber-500)" />}
            label={t("bset_customer_reviews")}
            hint={t("bset_customer_reviews_hint")}
            onClick={() => nav(`/business/${id}/manage/reviews`)}
          />
          <SettingsToggleRow
            label={t("bset_new_leads")}
            hint="Saved on this device. Live push notifications for new leads coming soon."
            on={leads}
            onChange={setLeads}
          />
          <SettingsToggleRow
            label={t("bset_new_reviews")}
            hint="Saved on this device. Live push notifications for new reviews coming soon."
            on={reviewsN}
            onChange={setReviewsN}
          />
          <SettingsToggleRow
            label={t("bset_matching_requests")}
            hint={t("bset_matching_requests_hint")}
            on={requests}
            onChange={persistMatchingRequests}
          />
        </SettingsSection>

        {/* Accepting appointments — the real "pause bookings" control (businesses.is_open_now).
            Mirrored on the manage dashboard front door for one-tap access; this is the
            fuller settings-page home for it, alongside the rest of the booking controls. */}
        {hasSellerFeature(business, "bookings") && (
        <SettingsSection title={t(tradeCopy.appointmentsTitle)}>
          <SettingsToggleRow
            label={t(tradeCopy.acceptingTitle)}
            hint={accepting ? t(tradeCopy.acceptingOn) : t(tradeCopy.acceptingOff)}
            on={accepting}
            disabled={savingAccepting}
            onChange={toggleAccepting}
          />
        </SettingsSection>
        )}

        <SettingsSection title={t(tradeCopy.radiusTitle)}>
          <SettingsRow
            icon={<MapPin size={18} color="var(--brand-600)" />}
            label={t(tradeCopy.radiusTitle)}
            hint={t("bset_service_radius_hint")}
            value={business?.broadcastRadius ? `${business.broadcastRadius} km` : "5 km"}
            onClick={() => nav(`/business/${id}/manage/broadcast`)}
          />
        </SettingsSection>

        {/* Booking capacity — how many bookings can share one time slot. 1 is
            the classic one-at-a-time rule; per-service overrides live on each
            catalogue item. Gated the same way CatalogManager.tsx gates the
            equivalent per-item field — businesses whose package doesn't take
            slot bookings at all (pharmacy, shop, takeaway) were shown this
            unconditionally before, with nothing behind it to actually use it. */}
        {pkg.showSlotCapacitySection && (
        <div>
          <div className="profile-eyebrow">{t("bset_booking_capacity")}</div>
          <div className="card col gap-12" style={{ padding: 14 }}>
            <div>
              <div className="tiny semi" style={{ marginBottom: 4 }}>{t("bset_default_per_slot")}</div>
              <div className="tiny muted" style={{ marginBottom: 8, lineHeight: 1.5 }}>
                How many customers you can serve at the same time. Individual services can override this in your catalogue.
              </div>
              <input
                className="input"
                inputMode="numeric"
                value={defaultCapacity}
                onChange={(e) => setDefaultCapacity(e.target.value.replace(/\D/g, "").slice(0, 3))}
                placeholder="1"
              />
            </div>
            <div>
              <div className="tiny semi" style={{ marginBottom: 4 }}>{t("bset_overall_limit")}</div>
              <div className="tiny muted" style={{ marginBottom: 8, lineHeight: 1.5 }}>
                A hard cap across <em>all</em> services combined — useful when different services share the same space or staff. Leave blank for no overall limit.
              </div>
              <input
                className="input"
                inputMode="numeric"
                value={ceiling}
                onChange={(e) => setCeiling(e.target.value.replace(/\D/g, "").slice(0, 3))}
                placeholder={t("bset_no_limit")}
              />
            </div>
            <button className="btn btn-outline btn-sm" disabled={savingCapacity} onClick={saveCapacity}>
              {savingCapacity ? "Saving…" : "Save capacity"}
            </button>
          </div>
        </div>
        )}

        {/* Home delivery — opt-in. Off means the delivery option never appears
            in the booking sheet for this shop (enforced server-side too).
            DELIVERY_AGENT_ENABLED is false this release, so the toggle stays
            available to pre-configure but the hint is honest that flipping
            it doesn't do anything customer-facing yet — matching how
            ManageDashboard.tsx guards its own delivery tile behind the same
            flag rather than showing something that silently does nothing. */}
        {hasSellerFeature(business, "delivery") && (
        <SettingsSection title={t("bset_home_delivery")}>
          <SettingsToggleRow
            label={t("bset_offer_delivery")}
            hint={DELIVERY_AGENT_ENABLED
              ? t("bset_delivery_on_hint")
              : t("bset_delivery_soon_hint")}
            on={deliveryEnabled}
            onChange={toggleDelivery}
          />
          {deliveryEnabled && business && <DeliveryTermsEditor business={business} onSaved={() => { bustBusinessGetCache(id); void refetchBiz(); }} />}
          {deliveryEnabled && (
            <div style={{ padding: "13px 14px", borderTop: "1px solid var(--line)" }}>
              <div className="tiny semi" style={{ marginBottom: 4 }}>{t("bset_typical_delivery_time")}</div>
              <div className="tiny muted" style={{ marginBottom: 8, lineHeight: 1.5 }}>
                Shown to customers as a guide. You still confirm an exact ETA when you accept each order.
              </div>
              <div className="row gap-8">
                <input
                  className="input grow"
                  placeholder={t("bset_delivery_time_placeholder")}
                  value={defaultEta}
                  maxLength={40}
                  onChange={(e) => setDefaultEta(e.target.value)}
                />
                <button className="btn btn-outline btn-sm" disabled={savingEta} onClick={saveDefaultEta}>
                  {savingEta ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          )}
        </SettingsSection>
        )}

        {hasSellerFeature(business, "payments") && (
        <div>
          <div className="profile-eyebrow">{t("payment")}</div>
          <div className="card col gap-12" style={{ padding: 14 }}>
            {/* UPI ID */}
            <div>
              <div className="tiny semi" style={{ marginBottom: 4 }}>{t("bset_upi_id")}</div>
              <div className="tiny muted" style={{ marginBottom: 8, lineHeight: 1.5 }}>{t("bset_upi_hint")}</div>
              <div className="row gap-8">
                <input
                  className="input grow"
                  placeholder={t("bset_upi_placeholder")}
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  style={{ fontSize: 14 }}
                />
                <button className="btn btn-outline btn-sm" disabled={savingUpi} onClick={saveUpiId}>
                  {savingUpi ? "…" : "Save"}
                </button>
              </div>
            </div>

            <div className="divider" style={{ margin: "2px 0" }} />

            {/* Custom QR upload */}
            <div>
              <div className="tiny semi" style={{ marginBottom: 4 }}>{t("bset_custom_qr")}</div>
              <div className="tiny muted" style={{ marginBottom: 10, lineHeight: 1.5 }}>{t("bset_custom_qr_hint")}</div>

              {customQrUrl ? (
                <div className="col gap-8" style={{ alignItems: "center" }}>
                  <img src={customQrUrl} alt={t("bset_custom_qr_alt")} style={{ width: 140, height: 140, objectFit: "contain", borderRadius: 8, border: "1px solid var(--line)", background: "#fff", padding: 6 }} />
                  <div className="row gap-8">
                    <label className="btn btn-outline btn-sm row gap-6" style={{ cursor: "pointer" }}>
                      <ImageIcon size={13} /> Change
                      <input type="file" accept="image/*" style={{ display: "none" }} onChange={handleQrUpload} />
                    </label>
                    <button className="btn btn-outline btn-sm row gap-6" onClick={clearCustomQr} disabled={uploadingQr}><X size={13} /> {t("bset_remove")}</button>
                  </div>
                </div>
              ) : (
                <label className="btn btn-outline btn-sm row gap-6" style={{ cursor: "pointer", alignSelf: "flex-start" }}>
                  {uploadingQr ? "Uploading…" : <><ImageIcon size={13} /> {t("bset_upload_qr")}</>}
                  <input type="file" accept="image/*" style={{ display: "none" }} onChange={handleQrUpload} disabled={uploadingQr} />
                </label>
              )}
            </div>

            <div className="divider" style={{ margin: "2px 0" }} />

            {/* Appointment payment timing */}
            <div>
              <div className="tiny semi" style={{ marginBottom: 4 }}>{t("bset_when_collect")}</div>
              <div className="tiny muted" style={{ marginBottom: 10, lineHeight: 1.5 }}>
                "At booking" requires the customer to pay before you can accept their appointment. "At appointment" (default) lets you accept first — payment happens around the service, whenever suits you.
              </div>
              <div className="row gap-8">
                {(["AT_APPOINTMENT", "AT_BOOKING"] as const).map((pt) => (
                  <button
                    key={pt}
                    className="grow"
                    disabled={savingTiming}
                    style={{
                      padding: "10px 0",
                      borderRadius: 12,
                      border: paymentTiming === pt ? "2px solid var(--brand-600)" : "1.5px solid var(--ink-200)",
                      background: paymentTiming === pt ? "var(--brand-50)" : "#fff",
                      fontWeight: 700,
                      fontSize: 13,
                      color: paymentTiming === pt ? "var(--brand-700)" : "var(--ink-500)",
                    }}
                    onClick={() => savePaymentTiming(pt)}
                  >
                    {pt === "AT_BOOKING"
                      ? t(tradeCopy.paymentTimingAtOrderLabel)
                      : t(tradeCopy.paymentTimingAtArrivalLabel)}
                  </button>
                ))}
              </div>

              {/* Deposit % — only meaningful when payment is collected upfront. */}
              {paymentTiming === "AT_BOOKING" && (
                <div style={{ marginTop: 12 }}>
                  <div className="tiny semi" style={{ marginBottom: 4 }}>{t("bset_upfront_deposit")}</div>
                  <div className="tiny muted" style={{ marginBottom: 8, lineHeight: 1.5 }}>
                    Upfront deposit (%) — rest collected at the appointment. 0 = full amount up front.
                  </div>
                  <div className="row gap-8">
                    <input
                      className="input grow"
                      inputMode="numeric"
                      placeholder="0"
                      value={depositPercent}
                      onChange={(e) => setDepositPercent(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
                      style={{ fontSize: 14 }}
                    />
                    <button className="btn btn-outline btn-sm" disabled={savingDeposit} onClick={saveDepositPercent}>
                      {savingDeposit ? "…" : "Save"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        )}

        {/* Contact & privacy — control what customers can see */}
        <SettingsSection title={t("bset_contact_privacy")}>
          <div style={{ padding: "13px 14px" }}>
            <div className="tiny semi" style={{ marginBottom: 6 }}>{t("bset_business_email")}</div>
            <div className="row gap-8">
              <input
                className="input grow"
                placeholder={t("bset_email_placeholder")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{ fontSize: 14 }}
              />
              <button className="btn btn-outline btn-sm" disabled={savingEmail} onClick={saveEmail}>
                {savingEmail ? "…" : "Save"}
              </button>
            </div>
          </div>
          <SettingsToggleRow label={t("bset_show_phone")} on={showPhone} disabled={savingPrivacy} onChange={toggleShowPhone} />
          <SettingsToggleRow label={t("bset_show_email")} on={showEmail} disabled={savingPrivacy} onChange={toggleShowEmail} />
          <SettingsToggleRow label={t("bset_exact_location")} hint={t("bset_exact_location_hint")} on={locPublic} disabled={savingPrivacy} onChange={toggleLocPublic} />
        </SettingsSection>

        <SettingsSection title={t("bset_account")}>
          {hasSellerFeature(business, "team") && (
          <SettingsRow icon={<UserPlus size={18} />} label={t("bset_team_access")} hint={t("bset_team_access_hint")} onClick={() => nav("/account/business-access")} />
          )}
          <SettingsRow icon={<BadgeCheck size={18} />} label={t("bset_verification")} hint={t("bset_verification_hint")} onClick={() => nav(`/business/${id}/manage/verify`)} />
        </SettingsSection>

        <button type="button" className="btn btn-outline btn-block" onClick={async () => { if (await signOut()) nav("/", { replace: true }); }}>{t("sign_out")}</button>
        <button className="btn btn-ghost btn-block" onClick={() => { setContext({ type: "customer", id: null, name: user.name || "Personal" }); nav("/home", { replace: true }); }}>
          Exit business mode
        </button>

        {/* Feedback #5 — there was no way to delete a business at all.
            Owner-only, last on the page, and behind a typed confirmation:
            this is the single most destructive thing an owner can do here. */}
        <SettingsSection title={t("bset_danger_zone")}>
          <SettingsRow
            icon={<Trash2 size={18} color="var(--red-600)" />}
            label={t("bset_delete_business")}
            hint={t("bset_delete_hint")}
            onClick={() => setDeleteOpen(true)}
          />
        </SettingsSection>

        <AccessibleSheet
          isOpen={deleteOpen}
          onClose={() => !deleting && setDeleteOpen(false)}
          title={`Delete ${business?.name || "this business"}?`}
          description="It disappears from search, the map and nearby feeds, and your team loses access. Bookings customers already have with you are kept, so nobody loses their history. This can't be undone from the app."
          variant="bottom-sheet"
        >
          <label htmlFor="businesssettings-delete-confirm" className="tiny semi" style={{ display: "block", marginBottom: 6 }}>
            Type <b>DELETE</b> to confirm
          </label>
          <input id="businesssettings-delete-confirm"
            className="input"
            value={deleteConfirm}
            disabled={deleting}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            placeholder="DELETE"
            autoFocus
          />
          <button
            className="btn btn-block"
            style={{ marginTop: 14, height: 48, background: deleteConfirm.trim().toUpperCase() === "DELETE" ? "var(--red-500)" : "var(--ink-200)", color: "#fff", fontWeight: 700 }}
            disabled={deleting || deleteConfirm.trim().toUpperCase() !== "DELETE"}
            onClick={async () => {
              setDeleting(true);
              try {
                await businessService.delete(id);
                showToast(t("bset_business_deleted"));
                setContext({ type: "customer", id: null, name: user.name || "Personal" });
                await refreshUser();
                nav("/home", { replace: true });
              } catch (e: any){
                // Surfaces the server's own reason — e.g. "You have 3
                // upcoming booking(s)" — which is actionable, unlike a
                // generic failure.
                showToast(e?.message || "Couldn't delete this business");
                setDeleting(false);
              }
            }}
          >
            {deleting ? "Deleting…" : "Delete permanently"}
          </button>
          <button
            className="btn btn-block"
            style={{ marginTop: 8, height: 44, background: "transparent", color: "var(--ink-600)" }}
            disabled={deleting}
            onClick={() => setDeleteOpen(false)}
          >
            Keep my business
          </button>
        </AccessibleSheet>

        <AccessibleSheet
          isOpen={packagePicking}
          onClose={() => setPackagePicking(false)}
          title={t("bset_choose_page_type")}
          description="Controls your page's layout, CTA wording, and the owner-side catalogue form."
          variant="bottom-sheet"
        >
          <div className="col gap-8">
            {MARKETPLACE_PACKAGE_KEYS.map((key) => {
              const p = BUSINESS_PACKAGES[key];
              const active = pkg.key === key;
              return (
                <button
                  key={key}
                  className="card row gap-10"
                  style={{ padding: 12, alignItems: "flex-start", textAlign: "left", border: active ? "2px solid var(--brand-600)" : "1px solid var(--line)" }}
                  onClick={() => {
                    if (key === pkg.key) {
                      setPackagePicking(false);
                      return;
                    }
                    setPackagePicking(false);
                    setSwitchTarget(key);
                  }}
                >
                  <span style={{ fontSize: 22, lineHeight: 1 }}>{p.icon || "🏪"}</span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="semi small" style={{ display: "block" }}>{key === "generic" ? "Plain page" : p.label}</span>
                    <span className="tiny muted" style={{ display: "block", marginTop: 2, lineHeight: 1.4 }}>{p.blurb}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </AccessibleSheet>
        {switchTarget && (
          <PackageSwitchConfirmSheet
            isOpen={true}
            businessId={id}
            currentKey={pkg.key}
            targetKey={switchTarget}
            reason="Manual change in BusinessSettings"
            onClose={() => setSwitchTarget(null)}
            onSwitched={() => {
              setSwitchTarget(null);
              void refetchBiz();
            }}
          />
        )}
      </div>
      <ManageNav bizId={id} />
    </div>
  );
}
