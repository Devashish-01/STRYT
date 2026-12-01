import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { AppBar, SafeImg } from "@/components/common";
import { Skeleton, ErrorView } from "@/components/states";
import { catalogService, businessService, uploadService } from "@/services";
import { useQuery } from "@/hooks/useApi";
import { useApp } from "@/store";
import RadiusSelector from "@/components/RadiusSelector";
import MiniMap from "@/components/MiniMap";
import LocationPicker from "@/components/LocationPicker";
import { Camera, MapPin, X } from "@/components/Icons";
import ManageNav from "./ManageNav";
import { SelectableChip } from "@/components/ui/SelectableChip";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";
import { getBusinessTheme } from "@/lib/businessPackages";
import { invalidateQueryCache } from "@/hooks/useApi";
import { bustBusinessGetCache } from "@/services";


export default function ProfileEditor() {
  const { id = "" } = useParams();
  const { data: b, loading, refetch } = useQuery(() => businessService.get(id), [id], `business:${id}`);
  const { data: categories } = useQuery(() => catalogService.getCategories(), [], "categories");
  const { showToast } = useApp();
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

  // Cover photo. Saved immediately on pick (not deferred to "Save changes") —
  // it's a discrete action with its own upload round trip, and bundling it
  // into the text-field save would mean a half-finished upload could block
  // the whole form. Mirrors PhotosManager's upload path.
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [uploadingCover, setUploadingCover] = useState(false);

  async function pickCover(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const url = await uploadService.upload(file, "business-photo");
      // Keep it in the gallery too, so the photo isn't orphaned if the owner
      // later picks a different cover.
      await businessService.addPhoto(id, url);
      await businessService.setCoverPhoto(id, url);
      showToast("Cover photo updated");
      refetch();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't upload the photo. Try again.");
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = ""; // allow re-picking the same file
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
    setPhone(b.phone);
    setWhatsapp(b.whatsapp ?? "");
    setBroadcastRadius(b.broadcastRadius ?? 5);
  }, [b, id]);


  const cats = categories ?? [];
  // A wrong phone or pincode is worse than a missing one: the shop looks reachable and isn't (PRF-6).
  const phoneDigits = phone.replace(/\D/g, "");
  const whatsappDigits = whatsapp.replace(/\D/g, "");
  const contactProblem =
    phoneDigits && !/^[6-9]\d{9}$/.test(phoneDigits.slice(-10))
      ? "Enter a valid 10-digit mobile number."
      : whatsappDigits && !/^[6-9]\d{9}$/.test(whatsappDigits.slice(-10))
        ? "Enter a valid 10-digit WhatsApp number."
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
      // categoryId/categoryName were missing here — the chip picker below
      // updated `cat` and looked selectable, but changing it never actually
      // persisted anything. Business Packages resolves from categoryName, so
      // a silently-ignored category change also meant a silently-stuck
      // package suggestion.
      const allCats = cats.flatMap((c) => [c, ...(c.children ?? [])]);
      const newCat = allCats.find((c) => c.id === cat);
      const prevSuggested = b
        ? getBusinessTheme(b.categoryName, b.subCategory, b.categoryId, b.categorySlug)
        : "generic";
      const categoryChanged = Boolean(b && cat && cat !== b.categoryId);
      const nextSub = categoryChanged ? undefined : b?.subCategory;
      const nextSuggested = getBusinessTheme(
        newCat?.name ?? b?.categoryName,
        nextSub,
        newCat?.id ?? cat ?? b?.categoryId,
        newCat?.slug ?? b?.categorySlug
      );
      const shouldSyncPackage =
        categoryChanged && (!b?.packageKey || b.packageKey === prevSuggested) && nextSuggested !== "generic";

      await businessService.update(id, {
        name, description: desc, addressLine1: address, city, pincode, phone, whatsapp, broadcastRadius,
        categoryId: cat ?? undefined,
        categoryName: newCat?.name ?? b?.categoryName,
        ...(categoryChanged ? { subCategory: "" } : {}),
        ...(shouldSyncPackage ? { packageKey: nextSuggested, packageMismatchDismissedCategory: null } : {}),
      } as any);
      invalidateQueryCache(`business:${id}`, () => bustBusinessGetCache(id));
      refetch();
      showToast("Profile saved");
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
            Moving your shop needs admin approval. Your current location stays live until the change is approved.
          </span>
        </div>

        <div className="field">
          <label htmlFor="biz-profile-phone">Phone</label>
          <input id="biz-profile-phone" className="input" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="biz-profile-whatsapp">WhatsApp</label>
          <input id="biz-profile-whatsapp" className="input" inputMode="numeric" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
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
        description="Tap the map or drag the pin to your shop's exact spot. This is submitted for admin review — your live location won't change until it's approved."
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
      <ManageNav bizId={id} />
    </div>
  );
}
