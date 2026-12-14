import ListingCategoryChangeStatus from "@/components/console/ListingCategoryChangeStatus";
import { listingCategoryReviewService } from "@/services/marketplace/listingCategoryReviewService";
import { useI18n } from "@/lib/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { AppBar, SafeImg } from "@/components/common";
import { Skeleton, ErrorView } from "@/components/states";
import { catalogService, businessService, uploadService } from "@/services";
import { isImageFile } from "@/services/core/uploadService";
import { useQuery } from "@/hooks/useApi";
import { useApp } from "@/store";
import RadiusSelector from "@/components/RadiusSelector";
import MiniMap from "@/components/MiniMap";
import LocationPicker from "@/components/LocationPicker";
import { Camera, Check, ImageIcon, Loader, MapPin, Trash2 } from "@/components/Icons";
import ManageNav from "./ManageNav";
import { SelectableChip } from "@/components/ui/SelectableChip";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { invalidateQueryCache } from "@/hooks/useApi";
import { bustBusinessGetCache } from "@/services";
import { contactNumberProblem, formatPhone, isSamplePhone, normalizePhone } from "@/lib/phone";

const MAX_GALLERY_PHOTOS = 8;
const MAX_RAW_GALLERY_BYTES = 20 * 1024 * 1024;


export default function ProfileEditor() {
  const { id = "" } = useParams();
  const location = useLocation();
  const { data: b, loading, refetch } = useQuery(() => businessService.get(id), [id], `business:${id}`);
  const { data: categories } = useQuery(() => catalogService.getCategories(), [], "categories");
  const { showToast } = useApp();
  const { t, tf } = useI18n();
  const { data: categoryChange, refetch: refetchCategoryChange } = useQuery(
    () => listingCategoryReviewService.get("business", id), [id], `business:${id}:category-change`,
  );
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [cat, setCat] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [broadcastRadius, setBroadcastRadius] = useState(5);
  const [saving, setSaving] = useState(false);

  // Cover photo & multi-photo gallery management (#photos).
  const coverInputRef = useRef<HTMLInputElement>(null);
  const photosSectionRef = useRef<HTMLDivElement>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [busyPhotoUrl, setBusyPhotoUrl] = useState<string | null>(null);
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState<string | null>(null);

  const galleryUrls = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const u of [b?.coverImage, ...(b?.gallery ?? [])]) {
      if (u && !seen.has(u)) {
        seen.add(u);
        list.push(u);
      }
    }
    return list;
  }, [b?.coverImage, b?.gallery]);

  useEffect(() => {
    if (!loading && b && location.hash === "#photos") {
      photosSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [loading, b, location.hash]);

  async function pickCover(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (coverInputRef.current) coverInputRef.current.value = "";
    if (!file) return;
    if (!isImageFile(file)) {
      showToast(t("bon_not_an_image"));
      return;
    }
    if (file.size > MAX_RAW_GALLERY_BYTES) {
      showToast(tf("bon_photo_too_big", { size: (file.size / 1024 / 1024).toFixed(1) }));
      return;
    }
    setUploadingCover(true);
    try {
      const url = await uploadService.upload(file, "business-photo");
      await businessService.addPhoto(id, url);
      await businessService.setCoverPhoto(id, url);
      invalidateQueryCache(`business:${id}`, () => bustBusinessGetCache(id));
      showToast("Cover photo updated");
      await refetch();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't upload the photo. Try again.");
    } finally {
      setUploadingCover(false);
    }
  }

  async function addGalleryPhotos(fileList: FileList | null) {
    if (!fileList || fileList.length === 0 || uploadingGallery) return;
    const remaining = Math.max(0, MAX_GALLERY_PHOTOS - galleryUrls.length);
    const chosen: File[] = [];
    for (const file of Array.from(fileList)) {
      if (chosen.length >= remaining) break;
      if (!isImageFile(file)) {
        showToast(t("bon_not_an_image"));
        continue;
      }
      if (file.size > MAX_RAW_GALLERY_BYTES) {
        showToast(tf("bon_photo_too_big", { size: (file.size / 1024 / 1024).toFixed(1) }));
        continue;
      }
      chosen.push(file);
    }
    if (chosen.length === 0) return;

    setUploadingGallery(true);
    let added = 0;
    try {
      for (const file of chosen) {
        const url = await uploadService.upload(file, "business-photo");
        await businessService.addPhoto(id, url);
        added++;
      }
      invalidateQueryCache(`business:${id}`, () => bustBusinessGetCache(id));
      await refetch();
      if (added > 0) showToast(tf("pedit_gallery_added", { count: added }));
    } catch (err) {
      if (added > 0) {
        invalidateQueryCache(`business:${id}`, () => bustBusinessGetCache(id));
        await refetch();
      }
      showToast(err instanceof Error ? err.message : t("bon_photo_upload_failed"));
    } finally {
      setUploadingGallery(false);
    }
  }

  async function promoteCover(url: string) {
    if (busyPhotoUrl) return;
    setBusyPhotoUrl(url);
    try {
      await businessService.setCoverPhoto(id, url);
      invalidateQueryCache(`business:${id}`, () => bustBusinessGetCache(id));
      await refetch();
      showToast("Cover photo updated");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't update cover photo");
    } finally {
      setBusyPhotoUrl(null);
    }
  }

  async function removeGalleryPhoto(url: string) {
    if (busyPhotoUrl) return;
    setBusyPhotoUrl(url);
    try {
      await businessService.deletePhoto(id, url);
      invalidateQueryCache(`business:${id}`, () => bustBusinessGetCache(id));
      await refetch();
      setConfirmRemovePhoto(null);
      showToast(t("pedit_gallery_removed"));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't remove photo");
    } finally {
      setBusyPhotoUrl(null);
    }
  }

  // Business location change is review-gated — the owner can only *request* a
  // move via an explicit full-map picker; it never touches the live location
  // until an admin approves it. (Never auto-updates from device GPS.)
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [pickLat, setPickLat] = useState<number | null>(null);
  const [pickLng, setPickLng] = useState<number | null>(null);
  const [requestingLoc, setRequestingLoc] = useState(false);
  const locationPending = (b as any)?.locationReviewStatus === "PENDING";

  function openLocationPicker() {
    // Seed the picker with the current live location so it opens on the shop's
    // existing spot (and so LocationPicker won't auto-detect device GPS).
    setPickLat(b?.lat ?? null);
    setPickLng(b?.lng ?? null);
    setLocModalOpen(true);
  }

  async function submitLocationChange() {
    if (pickLat == null || pickLng == null) return;
    setRequestingLoc(true);
    try {
      await businessService.requestLocationChange(id, pickLat, pickLng);
      showToast("Location change submitted for admin review");
      setLocModalOpen(false);
      refetch();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Couldn't submit location change");
    } finally {
      setRequestingLoc(false);
    }
  }


  // Preserve an in-progress edit when a separate action refreshes the profile.
  const hydratedBusiness = useRef<string | null>(null);
  useEffect(() => {
    if (!b || b.id !== id || hydratedBusiness.current === id) return;
    hydratedBusiness.current = id;
    setName(b.name);
    setDesc(b.description);
    setCat(b.categoryId);
    setAddress(b.addressLine1);
    setCity(b.city);
    setPincode(b.pincode);
    setPhone(formatPhone(b.phone));
    setWhatsapp(b.whatsapp ? formatPhone(b.whatsapp) : "");
    setBroadcastRadius(b.broadcastRadius ?? 5);
  }, [b, id]);


  const cats = (categories ?? [])
    .filter((category) => category.kind !== "SERVICE")
    .map((category) => ({ ...category, children: category.children?.filter((child) => child.kind !== "SERVICE") }));
  // Only a number the owner changed is checked and sent, so an old entry can't block an unrelated edit.
  const phoneChanged = Boolean(b) && normalizePhone(phone) !== normalizePhone(b?.phone ?? "");
  const whatsappChanged = Boolean(b) && normalizePhone(whatsapp) !== normalizePhone(b?.whatsapp ?? "");
  const phoneProblem = phoneChanged ? contactNumberProblem(phone) : null;
  const whatsappProblem = whatsappChanged && whatsapp.trim() ? contactNumberProblem(whatsapp) : null;
  const contactProblem = phoneProblem
    ? t(phoneProblem === "required" ? "contact_number_required" : phoneProblem === "sample" ? "ob_phone_sample" : "contact_number_invalid")
    : whatsappProblem
      ? t("whatsapp_number_invalid")
      : pincode && !/^\d{6}$/.test(pincode)
        ? "A pincode is 6 digits."
        : null;
  const valid = name.trim().length > 1 && city.trim().length > 0 && !contactProblem;

  async function save() {
    if (!valid) {
      if (contactProblem) showToast(contactProblem);
      return;
    }
    setSaving(true);
    try {
      const categoryChanged = Boolean(b && cat && cat !== b.categoryId);
      const updated = await businessService.update(id, {
        name, description: desc, addressLine1: address, city, pincode, broadcastRadius,
        ...(phoneChanged ? { phone: normalizePhone(phone) } : {}),
        ...(whatsappChanged ? { whatsapp: whatsapp.trim() ? normalizePhone(whatsapp) : "" } : {}),
        ...(categoryChanged ? { categoryId: cat } : {}),
      });
      if (categoryChanged) setCat(updated.categoryId);
      invalidateQueryCache(`business:${id}`, () => bustBusinessGetCache(id));
      await Promise.all([refetch(), refetchCategoryChange()]);
      showToast(categoryChanged ? t("category_change_submitted") : "Profile saved");
    } catch (err) {
      // Without this the button stayed stuck on "Saving…" and still claimed
      // success — a failed save was indistinguishable from a successful one.
      showToast(err instanceof Error ? err.message : "Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  }


  const parentCat = cats.find((c) => c.id === cat || c.children?.some((ch) => ch.id === cat));

  if (!id) {
    return (
      <div className="screen">
        <AppBar title="Edit profile" />
        <ErrorView error={{ code: "BAD_REQUEST", message: "Missing target ID parameter." } as any} />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="screen with-nav">
        <AppBar title="Edit profile" />
        <div className="page-pad col gap-12" style={{ marginTop: 12 }}>
          <Skeleton h={130} mb={0} />
          <Skeleton h={44} mb={0} />
          <Skeleton h={80} mb={0} />
        </div>
        <ConfirmDialog
          isOpen={Boolean(confirmRemovePhoto)}
          onClose={() => !busyPhotoUrl && setConfirmRemovePhoto(null)}
          onConfirm={() => {
            if (confirmRemovePhoto) void removeGalleryPhoto(confirmRemovePhoto);
          }}
          title={t("pedit_gallery_remove_confirm_title")}
          description={t("pedit_gallery_remove_confirm_desc")}
          confirmLabel={t("bset_remove")}
          cancelLabel={t("cancel")}
          destructive
          busy={Boolean(busyPhotoUrl)}
        />
        <ManageNav bizId={id} />
      </div>
    );
  }

  return (
    <div className="screen with-nav">
      <AppBar title="Edit profile" subtitle={b?.name} />
      {/* paddingBottom clears the sticky "Save changes" bar below —
          ProviderProfileEditor.tsx (this screen's provider twin) already has
          it; this one didn't, so the last field rendered under the button. */}
      <div className="screen-scroll page-pad col gap-16" style={{ paddingBottom: "calc(90px + var(--safe-area-bottom))" }}>
        {/* Live preview — the cover image doubles as the change-photo control,
            so the owner edits it where they already see it. */}
        <div className="card" style={{ overflow: "hidden" }}>
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            onChange={pickCover}
            style={{ display: "none" }}
          />
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            disabled={uploadingCover}
            aria-label="Change cover photo"
            style={{ display: "block", width: "100%", padding: 0, position: "relative", cursor: "pointer", background: "none", border: "none" }}
          >
            <SafeImg src={b?.coverImage} style={{ width: "100%", height: 110, objectFit: "cover", display: "block" }} />
            <span
              className="row gap-6 center-v"
              style={{
                position: "absolute", right: 10, bottom: 10,
                background: "rgba(0,0,0,.62)", color: "var(--white)",
                padding: "6px 11px", borderRadius: 999, fontSize: 12, fontWeight: 600,
              }}
            >
              <Camera size={14} /> {uploadingCover ? "Uploading…" : "Change photo"}
            </span>
          </button>
          <div style={{ padding: 12 }}>
            <div className="bold">{name || "Business name"}</div>
            <div className="tiny muted">{parentCat?.name} • {city}</div>
          </div>
        </div>

        <div ref={photosSectionRef} id="photos" className="card col gap-12" style={{ padding: 14 }}>
          <div className="row between center-v">
            <div>
              <div className="semi small">{t("pedit_gallery_title")}</div>
              <div className="tiny muted" style={{ marginTop: 2 }}>{t("pedit_gallery_sub")}</div>
            </div>
            <span className="tiny semi muted">{galleryUrls.length}/{MAX_GALLERY_PHOTOS}</span>
          </div>

          {galleryUrls.length > 0 ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
              {galleryUrls.map((url, idx) => {
                const isCover = url === b?.coverImage || (idx === 0 && !b?.coverImage);
                const isBusy = busyPhotoUrl === url;
                return (
                  <div key={url} style={{ position: "relative", borderRadius: 12, overflow: "hidden", border: "1px solid var(--line)" }}>
                    <SafeImg src={url} alt={isCover ? t("pedit_gallery_cover_badge") : `${t("pedit_gallery_title")} ${idx + 1}`} className="thumb" style={{ width: "100%", height: 112, objectFit: "cover", display: "block" }} />
                    {isCover && (
                      <span className="tiny semi" style={{ position: "absolute", top: 6, left: 6, background: "rgba(0,0,0,0.72)", color: "#fff", borderRadius: 6, padding: "2px 7px", fontSize: 10 }}>
                        {t("pedit_gallery_cover_badge")}
                      </span>
                    )}
                    <div className="row gap-6" style={{ position: "absolute", bottom: 6, right: 6, left: 6, justifyContent: "flex-end" }}>
                      {!isCover && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={isBusy}
                          onClick={() => void promoteCover(url)}
                          style={{ background: "rgba(255,255,255,0.94)", color: "var(--ink-900)", padding: "4px 8px", fontSize: 11, minHeight: 30 }}
                        >
                          <Check size={12} /> {t("pedit_gallery_set_cover")}
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={t("pedit_gallery_remove_confirm_title")}
                        disabled={isBusy}
                        onClick={() => setConfirmRemovePhoto(url)}
                        style={{ width: 32, height: 32, minWidth: 32, minHeight: 32, background: "rgba(255,255,255,0.94)", color: "var(--red-600)" }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="tiny muted" style={{ margin: 0 }}>{t("pedit_gallery_empty")}</p>
          )}

          {galleryUrls.length < MAX_GALLERY_PHOTOS && (
            <div className="row gap-8">
              <label className="btn btn-outline btn-sm grow row center gap-6" style={{ cursor: uploadingGallery ? "default" : "pointer" }}>
                {uploadingGallery ? <Loader size={14} className="spin" /> : <ImageIcon size={15} />}
                <span>{uploadingGallery ? t("bon_photo_uploading") : t("bon_photo_gallery_btn")}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingGallery}
                  style={{ display: "none" }}
                  onChange={(e) => {
                    void addGalleryPhotos(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
              <label className="btn btn-outline btn-sm grow row center gap-6" style={{ cursor: uploadingGallery ? "default" : "pointer" }}>
                <Camera size={15} />
                <span>{t("bon_photo_camera_btn")}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploadingGallery}
                  style={{ display: "none" }}
                  onChange={(e) => {
                    void addGalleryPhotos(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          )}
        </div>

        <div className="field">
          <label htmlFor="biz-profile-name">Business name</label>
          <input id="biz-profile-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="biz-profile-desc">Description</label>
          <textarea id="biz-profile-desc" className="input" value={desc} onChange={(e) => setDesc(e.target.value)} />
        </div>
        <div className="field">
          <label id="biz-profile-category-label">Category</label>
          <ListingCategoryChangeStatus change={categoryChange} selectionChanged={Boolean(b && cat && cat !== b.categoryId)} />
          <div className="row wrap gap-8" role="radiogroup" aria-labelledby="biz-profile-category-label">
            {cats.map((c) => (
              <SelectableChip
                key={c.id}
                role="radio"
                selected={cat === c.id}
                onSelect={() => setCat(c.id)}
                label={<>{c.icon} {c.name}</>}
              />
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="biz-profile-address">Address</label>
          <textarea id="biz-profile-address" className="input" style={{ minHeight: 64 }} value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <div className="row gap-10">
          <div className="field grow">
            <label htmlFor="biz-profile-city">City</label>
            <input id="biz-profile-city" className="input" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <div className="field grow">
            <label htmlFor="biz-profile-pincode">Pincode</label>
            <input id="biz-profile-pincode" className="input" inputMode="numeric" value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))} />
          </div>
        </div>

        {/* Business location — map pin, changed only via the full-map picker
            below and only after admin approval. */}
        <div className="field">
          <label>Business location</label>
          {b?.lat && b?.lng ? (
            <MiniMap lat={b.lat} lng={b.lng} pinColor="var(--orange-500)" height={150} label={b.city || b.addressLine1 || undefined} />
          ) : (
            <div className="card tiny muted" style={{ padding: 12 }}>No map location set yet.</div>
          )}
          {locationPending ? (
            <div className="card row gap-8" style={{ padding: 10, marginTop: 8, background: "var(--ink-50)", alignItems: "center" }}>
              <MapPin size={15} color="var(--ink-500)" />
              <span className="tiny muted">Location change pending admin review — you'll be notified once it's approved.</span>
            </div>
          ) : (
            <button type="button" className="btn btn-outline btn-block row center gap-8" style={{ marginTop: 8 }} onClick={openLocationPicker}>
              <MapPin size={16} /> Request location change
            </button>
          )}
          <span className="tiny muted" style={{ marginTop: 6, display: "block", lineHeight: 1.5 }}>
            Moving your business needs admin approval. Your current location stays live until the change is approved.
          </span>
        </div>

        <div className="field">
          <label htmlFor="biz-profile-phone">Phone</label>
          <input
            id="biz-profile-phone"
            className="input"
            type="tel"
            inputMode="tel"
            maxLength={18}
            aria-invalid={Boolean(phoneProblem)}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          {phoneProblem && (
            <span className="tiny semi" role="alert" style={{ color: "var(--red-600)" }}>
              {t(phoneProblem === "required" ? "contact_number_required" : phoneProblem === "sample" ? "ob_phone_sample" : "contact_number_invalid")}
            </span>
          )}
          {!phoneChanged && b?.phone && isSamplePhone(b.phone) && (
            <span className="tiny" role="status" style={{ color: "var(--red-600)" }}>{t("contact_number_example_warning")}</span>
          )}
        </div>
        <div className="field">
          <label htmlFor="biz-profile-whatsapp">WhatsApp</label>
          <input
            id="biz-profile-whatsapp"
            className="input"
            type="tel"
            inputMode="tel"
            maxLength={18}
            aria-invalid={Boolean(whatsappProblem)}
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
          />
          {whatsappProblem && (
            <span className="tiny semi" role="alert" style={{ color: "var(--red-600)" }}>{t("whatsapp_number_invalid")}</span>
          )}
        </div>
        <div className="field">
          <RadiusSelector
            value={broadcastRadius}
            onChange={setBroadcastRadius}
            accentColor="var(--brand-600)"
            label="Service radius"
            description="How far you'll take bookings from, and how far your posts and stories reach nearby customers."
          />
        </div>
      </div>

      <div className="action-bar">
        <button className="btn btn-primary btn-block" disabled={saving || !valid} onClick={save}>{saving ? "Saving…" : "Save changes"}</button>
      </div>

      <AccessibleSheet
        isOpen={locModalOpen}
        onClose={() => setLocModalOpen(false)}
        title="Set business location"
        description="Tap the map or drag the pin to your business's exact spot. This is submitted for admin review — your live location won't change until it's approved."
        variant="bottom-sheet"
      >
        <LocationPicker
          lat={pickLat}
          lng={pickLng}
          storedLat={b?.lat ?? undefined}
          storedLng={b?.lng ?? undefined}
          pinColor="var(--orange-500)"
          height={320}
          onChange={(newLat, newLng) => { setPickLat(newLat); setPickLng(newLng); }}
          onError={(msg) => showToast(msg)}
        />
        <button
          className="btn btn-primary btn-block"
          style={{ marginTop: 14 }}
          disabled={requestingLoc || pickLat == null || pickLng == null}
          onClick={submitLocationChange}
        >
          {requestingLoc ? "Submitting…" : "Submit for review"}
        </button>
      </AccessibleSheet>
      <ConfirmDialog
        isOpen={Boolean(confirmRemovePhoto)}
        onClose={() => !busyPhotoUrl && setConfirmRemovePhoto(null)}
        onConfirm={() => {
          if (confirmRemovePhoto) void removeGalleryPhoto(confirmRemovePhoto);
        }}
        title={t("pedit_gallery_remove_confirm_title")}
        description={t("pedit_gallery_remove_confirm_desc")}
        confirmLabel={t("bset_remove")}
        cancelLabel={t("cancel")}
        destructive
        busy={Boolean(busyPhotoUrl)}
      />
      <ManageNav bizId={id} />
    </div>
  );
}
