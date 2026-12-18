import Assistant from "@/features/ai/Assistant";
import { configuredOperatingModel } from "@/lib/storefrontActions";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppBar } from "@/components/common";
import { catalogService, businessService, uploadService } from "@/services";
import { isImageFile } from "@/services/core/uploadService";
import { useQuery } from "@/hooks/useApi";
import { Camera, Phone, Calendar, CheckCircle2, FileCheck, Store, Clock, X, Plus, Check, Mail, ImageIcon, Loader, RefreshCw } from "@/components/Icons";
import { useApp } from "@/store";
import LocationPicker from "@/components/LocationPicker";
import RadiusSelector from "@/components/RadiusSelector";
import WeeklyHoursEditor from "@/components/WeeklyHoursEditor";
import { DEFAULT_ONBOARD_DAYS_PATTERN, DEFAULT_START_TIME, DEFAULT_ONBOARD_END_TIME, expandPatternToWeekly, serializeHoursValue, evaluateProviderAvailability, findScheduleProblem } from "@/utils/availability";

import { reverseGeocodeFull } from "@/lib/geocode";
import { getBusinessTheme, BUSINESS_PACKAGES, type BusinessPackageKey } from "@/lib/businessPackages";
import SellerFeaturePicker from "@/components/console/SellerFeaturePicker";
import { planApiEnabled } from "@/services/core/sellerPlanService";
import { eligibleFeature, type SellerFeature } from "@/lib/sellerFeatures";
import { PackageConfirmCard } from "@/components/PackageConfirmCard";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useI18n } from "@/lib/i18n";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { findLikelyDuplicate, newSubmissionId } from "@/lib/listingSubmission";
import { contactNumberProblem, normalizePhone, type ContactNumberProblem } from "@/lib/phone";
import type { Business } from "@/types";
import { formatRadius } from "@/lib/viewerRadius";
import { WORLD_RADIUS_KM } from "@/utils/constants";

const CONTACT_PROBLEM_KEYS: Record<ContactNumberProblem, string> = {
  required: "contact_number_required",
  invalid: "contact_number_invalid",
  sample: "ob_phone_sample",
};
/** Keys, resolved in the header so the step name reads in the viewer's language. */
const stepKeys = ["bon_step_basics", "bon_step_features", "bon_step_location", "bon_step_photos", "bon_step_contact"];

/** Raw file pick ceiling before client-side compression shrinks camera shots down to JPEG. */
const MAX_RAW_PHOTO_BYTES = 20 * 1024 * 1024;
const MAX_ONBOARD_PHOTOS = 4;

interface DraftPhoto {
  id: string;
  url?: string;
  previewUrl?: string;
  status: "uploading" | "done" | "error";
  errorMsg?: string;
  file?: File;
}
/** Businesses per owner. Mirrors trg_enforce_business_owner_limit, which is the
 *  real boundary — this is only so the cap is met before 15 minutes of typing
 *  rather than after. */
const MAX_BUSINESSES_PER_OWNER = 5;

// Bounds for the opening-date picker, as YYYY-MM-DD (what <input type="date">
// expects, and what Postgres accepts unambiguously for a `date` column —
// no locale guessing about 03/04/2026).
function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}
/** Long-established shops exist; 50 years covers them without allowing typos like 1066. */
const OPENING_DATE_MIN = isoDay(new Date(Date.now() - 50 * 365 * 24 * 60 * 60 * 1000));
/** You can pre-register a shop that's opening soon, but not one opening in 2099. */
const OPENING_DATE_MAX = isoDay(new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000));

export default function BusinessOnboard() {
  const nav = useNavigate();
  const { user, addRole, showToast, refreshUser, isAuthed, authReady, setContext, ownedBusinessIds, ownedEntitiesLoaded } = useApp();
  const { t, tf } = useI18n();
  const { data: categories, loading: catLoading, error: catError, refetch: refetchCats } = useQuery(() => catalogService.getCategories("BUSINESS"), [], "categories:BUSINESS");
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDiscardDraft, setConfirmDiscardDraft] = useState(false);

  const [name, setName] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  // #15 — the provider flow has always let someone propose a missing category;
  // a shop owner whose trade wasn't in the list had no option at all and had to
  // file themselves under something wrong.
  const [newCat, setNewCat] = useState("");
  const [sub, setSub] = useState<string[]>([]);
  // #12 — `businesses.description` exists, BusinessDetail renders it at the top
  // of the page, and ProfileEditor can edit it. Onboarding just never asked, so
  // every new shop went live with a blank About section.
  const [description, setDescription] = useState("");
  const [broadcastRadius, setBroadcastRadius] = useState(5);
  const [address, setAddress] = useState("");
  // Deliberately blank, not "Pune". It's filled from the location picker's
  // reverse-geocode (below) and is editable. Hardcoding a default meant a shop
  // whose geocode failed — or whose owner never touched the field — was filed
  // under Pune regardless of where it actually is. Harmless while Pune was the
  // only market; wrong the moment Bangalore is in scope, and city is what
  // discovery and the admin review both read.
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  // Same per-day, multi-shift editor as the real Hours page (HoursEditor.tsx) â€”
  // so what's set at onboarding is the exact control the owner will edit later,
  // not a coarser preset picker that forces an immediate follow-up trip to Settings.
  const [hoursRaw, setHoursRaw] = useState(() =>
    serializeHoursValue(expandPatternToWeekly(DEFAULT_ONBOARD_DAYS_PATTERN, DEFAULT_START_TIME, DEFAULT_ONBOARD_END_TIME, 30))
  );
  const [photos, setPhotos] = useState<DraftPhoto[]>([]);
  const uploadQueueRef = useRef<Promise<void>>(Promise.resolve());
  const sessionUploadedUrlsRef = useRef<Set<string>>(new Set());
  const createdIdRef = useRef<string | null>(null);
  const [phone, setPhone] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);
  // #13 — WhatsApp is how most local commerce here actually gets done, and both
  // columns already existed on the table. Defaulted to the contact number,
  // which is the true answer for nearly every shop.
  const [whatsapp, setWhatsapp] = useState("");
  const [whatsappTouched, setWhatsappTouched] = useState(false);
  const [whatsappSame, setWhatsappSame] = useState(true);
  const [email, setEmail] = useState("");
  const [openDate, setOpenDate] = useState("");
  const [offer, setOffer] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  // #9 — the reverse geocode fired on every pin nudge and overwrote City and
  // Pincode unconditionally, wiping a correction the owner had just typed by
  // hand. Once either field is touched it belongs to them; the geocode only
  // fills what's still untouched.
  const cityTouched = useRef(false);
  const pincodeTouched = useRef(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  createdIdRef.current = createdId;
  // One id per registration attempt, kept with the draft, so a retry can't create a second listing (ISSUE-006).
  const [submissionId, setSubmissionId] = useState(newSubmissionId);
  // State updates are async, so a second tap can arrive before the button disables; the ref closes that window.
  const submitLock = useRef(false);
  // A retried submit must not propose the same new category again.
  const proposedCategory = useRef<{ name: string; id?: string; label: string } | null>(null);
  const [duplicateOf, setDuplicateOf] = useState<Business | null>(null);
  const [accountState, setAccountState] = useState<"syncing" | "ready" | "failed">("syncing");

  // #1 — a signed-out visitor could fill in all four steps and only discover
  // it at submit, as a 401 with no route back. Bounced at the door, carrying a
  // return path so signing in resumes here.
  useEffect(() => {
    if (authReady && !isAuthed) {
      nav("/login", { replace: true, state: { next: "/onboard/business" } });
    }
  }, [authReady, isAuthed, nav]);

  // #2 — the cap is enforced by a BEFORE INSERT trigger, so without this the
  // sixth business failed on submit, after the photos had already uploaded.
  const atBusinessCap = ownedEntitiesLoaded && ownedBusinessIds.length >= MAX_BUSINESSES_PER_OWNER;

  // Revoke any local blob previews on unmount.
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => {
    photosRef.current.forEach((photo) => {
      if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl);
    });
  }, []);

  function runPhotoUpload(photoId: string, file: File) {
    uploadQueueRef.current = uploadQueueRef.current.then(async () => {
      // Skip if the user already removed this tile while earlier items were uploading.
      if (!photosRef.current.some((p) => p.id === photoId)) return;
      try {
        const url = await uploadService.upload(file, "business-photo");
        if (!photosRef.current.some((p) => p.id === photoId)) {
          void uploadService.remove(url).catch(() => false);
          return;
        }
        sessionUploadedUrlsRef.current.add(url);
        setPhotos((prev) =>
          prev.map((p) => {
            if (p.id !== photoId) return p;
            if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
            return { id: p.id, url, status: "done" };
          })
        );
      } catch (err) {
        const msg = err instanceof Error && err.message ? err.message : t("bon_photo_upload_failed");
        setPhotos((prev) =>
          prev.map((p) => (p.id === photoId ? { ...p, status: "error", errorMsg: msg, file } : p))
        );
        showToast(msg);
      }
    });
  }

  function addPhotos(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    const remainingSlots = Math.max(0, MAX_ONBOARD_PHOTOS - photosRef.current.length);
    const accepted: DraftPhoto[] = [];
    for (const file of incoming) {
      if (accepted.length >= remainingSlots) break;
      if (!isImageFile(file)) {
        showToast(t("bon_not_an_image"));
        continue;
      }
      if (file.size > MAX_RAW_PHOTO_BYTES) {
        showToast(tf("bon_photo_too_big", { size: (file.size / 1024 / 1024).toFixed(1) }));
        continue;
      }
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const previewUrl = URL.createObjectURL(file);
      accepted.push({ id, previewUrl, status: "uploading", file });
    }
    if (accepted.length === 0) return;
    setPhotos((prev) => [...prev, ...accepted].slice(0, MAX_ONBOARD_PHOTOS));
    accepted.forEach((item) => {
      if (item.file) runPhotoUpload(item.id, item.file);
    });
  }

  function retryPhoto(photo: DraftPhoto) {
    if (!photo.file) return;
    const file = photo.file;
    setPhotos((prev) => prev.map((p) => (p.id === photo.id ? { ...p, status: "uploading", errorMsg: undefined } : p)));
    runPhotoUpload(photo.id, file);
  }

  function removePhoto(photo: DraftPhoto) {
    if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl);
    if (photo.url && sessionUploadedUrlsRef.current.has(photo.url) && !createdIdRef.current) {
      sessionUploadedUrlsRef.current.delete(photo.url);
      void uploadService.remove(photo.url).catch(() => false);
    }
    setPhotos((prev) => prev.filter((x) => x.id !== photo.id));
  }

  const cats = (categories ?? []).sort((a, b) => a.slug === "other" ? 1 : b.slug === "other" ? -1 : 0);
  const selectedCat = cats.find((c) => c.id === cat);
  // Business Packages — the suggested package, recomputed live as
  // sub-category chips are toggled, same [subCategory, categoryName]
  // precedence used everywhere else this is resolved. Pure derivation here
  // (not resolvePackage) since there's no entity yet to carry an explicit
  // packageKey override — that only exists once the confirm step (Phase 2)
  // lets the owner pick one, which then rides along in the submit payload.
  const subNamesLive = sub
    .map((subId) => selectedCat?.children?.find((c) => c.id === subId)?.name)
    .filter((n): n is string => !!n)
    .join(", ");
  const bizThemeKey = getBusinessTheme(selectedCat?.name, subNamesLive, selectedCat?.id, selectedCat?.slug);
  const bizTheme = BUSINESS_PACKAGES[bizThemeKey];
  // Phase 2 — the owner's own explicit pick, once they've opened the confirm
  // card's picker (PackageConfirmCard). Null = "still following the live
  // suggestion", which is what makes changing category before that point
  // keep re-suggesting instead of sticking to a stale choice.
  const [packageOverride, setPackageOverride] = useState<BusinessPackageKey | null>(null);
  const effectivePackageKey = packageOverride ?? bizThemeKey;
  const [featureSelection, setFeatureSelection] = useState<SellerFeature[] | null>(null);
  const wantsCatalog = ["shop", "dining", "takeaway", "stay"].includes(effectivePackageKey);
  const isStay = effectivePackageKey === "stay";
  const defaultFeatures: SellerFeature[] = [
    ...(effectivePackageKey === "salon" ? (["queue", "portfolio"] as const) : []),
    ...(["homeservice", "professional", "events", "generic"].includes(effectivePackageKey) ? (["leads", "portfolio"] as const) : []),
    ...(BUSINESS_PACKAGES[effectivePackageKey].bookingsDefault ? (["bookings"] as const) : []),
    ...(wantsCatalog ? (["catalog"] as const) : []),
    ...(isStay ? (["residents", "payments", "qna", "portfolio"] as const) : []),
  ];
  const enabledFeatures = (featureSelection ?? defaultFeatures).filter(feature => eligibleFeature("business", feature, effectivePackageKey));
  const wantsBookings = enabledFeatures.includes("bookings");

  const uploadedPhotoUrls = photos
    .filter((p) => p.status === "done" && Boolean(p.url))
    .map((p) => p.url as string);
  const hasUploadingPhotos = photos.some((p) => p.status === "uploading");

  // Uploaded photo URLs are serializable strings, so they survive Android
  // gallery/camera switches and WebView reloads cleanly inside the draft.
  const draftSnapshot = {
    step, name, cat, newCat, sub, description, broadcastRadius, address, city, pincode,
    hoursRaw, phone, whatsapp, whatsappSame, email, openDate, offer, lat, lng,
    packageOverride, featureSelection, uploadedPhotoUrls, submissionId,
  };
  const { restored, acknowledge, discard: discardDraft, clear: clearDraft } = useFormDraft({
    // Namespaced per user for the same reason `ob_beat` had to be: a shared
    // phone must not hand one person's half-written listing to the next.
    key: user.id ? `biz_onboard_draft:${user.id}` : null,
    snapshot: draftSnapshot,
    isEmpty: (v) =>
      !v.name?.trim() &&
      !v.cat &&
      !v.address?.trim() &&
      !v.description?.trim() &&
      !v.phone?.trim() &&
      (!Array.isArray(v.uploadedPhotoUrls) || v.uploadedPhotoUrls.length === 0),
    onRestore: (v) => {
      const legacyDraft = !Object.prototype.hasOwnProperty.call(v, "featureSelection");
      setStep(typeof v.step === "number" ? Math.min(Math.max(legacyDraft && v.step > 0 ? 1 : v.step, 0), 4) : 0);
      if (typeof v.submissionId === "string" && v.submissionId) setSubmissionId(v.submissionId);
      setName(v.name ?? "");
      setCat(v.cat ?? null);
      setNewCat(v.newCat ?? "");
      setSub(Array.isArray(v.sub) ? v.sub : []);
      setDescription(v.description ?? "");
      setBroadcastRadius(v.broadcastRadius ?? 5);
      setAddress(v.address ?? "");
      setCity(v.city ?? "");
      setPincode(v.pincode ?? "");
      if (v.hoursRaw) setHoursRaw(v.hoursRaw);
      setPhone(v.phone ?? "");
      setWhatsapp(v.whatsapp ?? "");
      setWhatsappSame(v.whatsappSame !== false);
      setEmail(v.email ?? "");
      setOpenDate(v.openDate ?? "");
      setOffer(v.offer ?? "");
      setLat(v.lat ?? null);
      setLng(v.lng ?? null);
      setPackageOverride(v.packageOverride ?? null);
      setFeatureSelection(Array.isArray(v.featureSelection) ? v.featureSelection : null);
      if (Array.isArray(v.uploadedPhotoUrls) && v.uploadedPhotoUrls.length > 0) {
        const restoredPhotos: DraftPhoto[] = v.uploadedPhotoUrls
          .filter((u): u is string => typeof u === "string" && u.length > 0)
          .slice(0, MAX_ONBOARD_PHOTOS)
          .map((url, idx) => {
            sessionUploadedUrlsRef.current.add(url);
            return { id: `restored_${idx}_${Date.now()}`, url, status: "done" };
          });
        setPhotos(restoredPhotos);
      }
      // A restored city/pincode is the owner's own typing, so the reverse
      // geocode must not treat it as free to overwrite (#9).
      if (v.city) cityTouched.current = true;
      if (v.pincode) pincodeTouched.current = true;
    },
  });


  const phoneProblem = contactNumberProblem(phone);
  // WhatsApp is optional, but a number typed there has to be reachable.
  const whatsappProblem = !whatsappSame && whatsapp.trim() ? contactNumberProblem(whatsapp) : null;
  const scheduleProblem = findScheduleProblem(hoursRaw);
  const canNext = [
    name.trim().length > 1 && (!!cat || newCat.trim().length > 2),
    true,
    // City is now required to leave the Location step. It drives discovery and
    // it's what an admin checks at review, so an empty or wrong one is worse
    // than an extra field to fill.
    address.trim().length > 4 && city.trim().length > 1 && lat !== null && lng !== null,
    true,
    !phoneProblem && !whatsappProblem && !scheduleProblem,
  ][step];

  // #8 — the button used to just go grey. A disabled control with no stated
  // reason is indistinguishable from a broken one, and "drop a pin" is the
  // least guessable of these because the map already looks filled in.
  const blockedReason: string | null = canNext ? null : [
    name.trim().length > 1 ? "Pick a category, or propose one" : "Add your business name",
    null,
    lat === null || lng === null
      ? "Drop a pin on the map so customers can find your shop"
      : address.trim().length <= 4
        ? "Add your street address"
        : "Add your city",
    null,
    phoneProblem
      ? t(CONTACT_PROBLEM_KEYS[phoneProblem])
      : whatsappProblem
        ? t("whatsapp_number_invalid")
        : t("whe_schedule_invalid"),
  ][step];

  /** Grants the owner role and reloads ownership. The listing already exists, so a failure here never hides that. */
  async function finishAccountSetup() {
    setAccountState("syncing");
    try {
      // #19 — awaited. addRole used to fire its database write without waiting,
      // so the refreshUser() below read roles back before the write landed and
      // reset them to ['customer'], stripping the owner role the user had just
      // earned.
      await addRole("business_owner");
      await refreshUser({ throwOnError: true });
      setAccountState("ready");
    } catch {
      setAccountState("failed");
    }
  }

  async function createListing(): Promise<string> {
    const finalPhotoUrls = photosRef.current
      .filter((p) => p.status === "done" && Boolean(p.url))
      .map((p) => p.url as string);
    const subNames = sub.map(id => selectedCat?.children?.find(ch => ch.id === id)?.name || id);

    // #15 — the proposed row's own id and name are used when the insert
    // succeeded. The service falls back to a synthetic "prop_" id if RLS
    // refuses; that is deliberately never written as a foreign key, but the
    // typed name still goes in as categoryName so the shop is findable by
    // what it says it is rather than by nothing. (Same handling as the
    // provider flow, whose version of this wrote NULL for both.)
    let categoryId: string | undefined = cat ?? undefined;
    let categoryName: string | undefined = selectedCat?.name || undefined;
    if (!cat && newCat.trim()) {
      if (proposedCategory.current?.name !== newCat.trim()) {
        const proposed = await catalogService.proposeCategory(newCat.trim(), null, "BUSINESS") as any;
        proposedCategory.current = {
          name: newCat.trim(),
          id: proposed?.id && String(proposed.id).startsWith("cat_") ? proposed.id : undefined,
          label: proposed?.name || newCat.trim(),
        };
      }
      categoryId = proposedCategory.current.id;
      categoryName = proposedCategory.current.label;
    }

    // #11 — hours used to be dropped entirely when bookings were off, so a
    // retail shop or cafe that didn't take reservations was filed with NULL
    // hours and its listing showed none. When you're open is public
    // information regardless; only `bookingsEnabled` decides whether those
    // hours can be reserved against.
    const hoursValue = hoursRaw || undefined;
    // #20 — this was a flat `isOpenNow: true`, so a shop submitted at
    // midnight was published as open. Derived from the hours just entered,
    // which is the same function the badge itself reads.
    const openNow = evaluateProviderAvailability(hoursValue).isOpenNow;
    const contactNumber = normalizePhone(phone);

    const biz = await businessService.create({
      name,
      categoryId,
      subCategory: subNames.join(", ") || undefined,
      categoryName,
      description: description.trim() || undefined,
      addressLine1: address,
      city,
      pincode,
      phone: contactNumber,
      whatsapp: whatsappSame ? contactNumber : whatsapp.trim() ? normalizePhone(whatsapp) : undefined,
      email: email.trim() || undefined,
      openingDate: openDate || undefined,
      offerText: offer || undefined,
      bookingsEnabled: wantsBookings,
      enabledFeatures,
      featuresConfigured: true,
      operatingModel: configuredOperatingModel(effectivePackageKey, enabledFeatures.includes("catalog")),
      hours: hoursValue,
      isOpenNow: openNow,
      coverImage: finalPhotoUrls[0] || undefined,
      gallery: finalPhotoUrls.length > 0 ? finalPhotoUrls : undefined,
      broadcastRadius,
      lat: lat!,
      lng: lng!,
      locationPublic: true,
      // The owner's confirmed/overridden package (PackageConfirmCard,
      // shown below step 3) — resolvePackage() reads this first from here
      // on, ahead of re-deriving from category.
      packageKey: effectivePackageKey,
    }, { submissionId });
    // #22 — the submitForReview() call that used to live here was redundant
    // AND non-atomic: businessService.create already inserts with
    // status 'PENDING', so this second round trip re-set the same value, and
    // when it failed the business existed anyway while the owner saw an error
    // and (reasonably) retried, creating a duplicate listing.
    if (!biz?.id) throw new Error(t("listing_unconfirmed"));
    return biz.id;
  }

  async function submit(options: { allowDuplicate?: boolean } = {}) {
    if (submitLock.current) return;
    if (photosRef.current.some((p) => p.status === "uploading")) {
      showToast(t("bon_photo_wait_submit"));
      return;
    }
    submitLock.current = true;
    setSubmitting(true);
    try {
      let bizId = createdId;
      if (!bizId) {
        const mine = await businessService.mine();
        // An earlier attempt whose response never arrived has already created this listing.
        bizId = mine.find((b) => b.clientSubmissionId === submissionId)?.id ?? null;
        if (!bizId && !options.allowDuplicate) {
          const duplicate = findLikelyDuplicate(mine, { name, addressLine1: address, city, lat, lng });
          if (duplicate) {
            setDuplicateOf(duplicate);
            return;
          }
        }
        bizId ??= await createListing();
      }
      setCreatedId(bizId);
      sessionUploadedUrlsRef.current.clear();
      clearDraft(); // the draft has become a listing; keeping it would re-offer it
      // Confirm before the follow-up writes: the listing exists whether or not they succeed (ISSUE-006).
      setDone(true);
      void finishAccountSetup();
    } catch (e) {
      // Keep already-uploaded photos in state + draft so tapping Retry never
      // discards the owner's uploaded photos on a transient failure.
      const msg = e instanceof Error && e.message ? e.message : "Couldn't submit. Try again.";
      showToast(msg);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  if (atBusinessCap && !done) {
    return (
      <div className="screen">
        <AppBar title={t("bon_title")} onBack={() => nav(-1)} />
        <div className="screen-scroll col center page-pad" style={{ paddingTop: 60, textAlign: "center" }}>
          <div style={{ width: 84, height: 84, borderRadius: "50%", background: "var(--ink-100)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Store size={40} color="var(--ink-500)" />
          </div>
          <h1 className="bold h1" style={{ marginTop: 22 }}>You're at {MAX_BUSINESSES_PER_OWNER} businesses</h1>
          <p className="muted" style={{ marginTop: 8, lineHeight: 1.5, maxWidth: 300 }}>
            That's the limit for one account. Manage an existing shop, or remove
            one you no longer run, to make room for another.
          </p>
        </div>
        <div className="page-pad col gap-10">
          <button className="btn btn-primary btn-block" onClick={() => nav("/manage")}>{t("bon_manage_businesses")}</button>
          <button className="btn btn-ghost btn-block" onClick={() => nav("/home", { replace: true })}>{t("bon_back_home")}</button>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="screen">
        <div className="screen-scroll col center page-pad" style={{ paddingTop: 70, textAlign: "center" }}>
          <div style={{ width: 96, height: 96, borderRadius: "50%", background: "var(--green-100)", display: "flex", alignItems: "center", justifyContent: "center", animation: "pop 0.4s ease" }}>
            <CheckCircle2 size={52} color="var(--green-500)" />
          </div>
          <h1 className="bold h1" style={{ marginTop: 24 }}>{t("bon_submitted")}</h1>
          {/* #17 — "3,247 nearby users" was a hardcoded literal shown to every
              owner in every city, including the first shop in a new market with
              no users at all. A promise the app can't keep is worse than no
              number, and there's no cheap honest count to put here. */}
          <p className="muted" style={{ marginTop: 8, lineHeight: 1.5, maxWidth: 290 }}>
            {broadcastRadius >= WORLD_RADIUS_KM
              ? t("bon_success_desc_world")
              : tf("bon_success_desc", { radius: formatRadius(broadcastRadius, t("radius_world_label")) })}
          </p>
          <div className="card" style={{ marginTop: 24, width: "100%", textAlign: "left" }}>
            <div className="row gap-10"><Store size={20} color="var(--orange-500)" /><div><div className="semi small">{name || "Your business"}</div><div className="tiny muted">{selectedCat?.name} • Under review</div></div></div>
          </div>
        </div>
        <div className="page-pad col gap-10">
          {accountState === "failed" && (
            <div className="card col gap-8" role="alert" style={{ padding: 12 }}>
              <span className="tiny muted">{t("listing_setup_failed")}</span>
              <button className="btn btn-outline btn-sm" style={{ width: "fit-content" }} onClick={() => void finishAccountSetup()}>{t("retry")}</button>
            </div>
          )}
          <button
            className="btn btn-primary btn-block"
            disabled={accountState === "syncing"}
            onClick={() => {
              // Switch hat only on leaving the confirmation screen; doing it in
              // submit() invalidates this entry while navigationType is still POP
              // on a direct load, bouncing straight past "Submitted for review".
              if (createdId) setContext({ type: "business", id: createdId, name });
              nav(createdId ? `/business/${createdId}/manage` : "/manage");
            }}
          >
            {accountState === "syncing" ? t("listing_setting_up") : "Go to dashboard"}
          </button>
          {planApiEnabled && createdId && accountState === "ready" && <button className="btn btn-outline btn-block" onClick={() => {
            setContext({ type: "business", id: createdId, name });
            nav(`/business/${createdId}/manage/features#plans`);
          }}>{t("plan_compare")}</button>}
          <button className="btn btn-ghost btn-block" onClick={() => nav("/home", { replace: true })}>{t("bon_back_home")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <AppBar title={t("bon_title")} subtitle={tf("bon_step_of", { n: step + 1, total: stepKeys.length, name: t(stepKeys[step]) })} onBack={() => (step === 0 ? nav(-1) : setStep(step - 1))} />

      {/* Progress */}
      <div
        className="row gap-4 page-pad"
        style={{ paddingTop: 12, paddingBottom: 4 }}
        role="progressbar"
        aria-valuenow={step + 1}
        aria-valuemin={1}
        aria-valuemax={stepKeys.length}
        aria-valuetext={tf("bon_step_of", { n: step + 1, total: stepKeys.length, name: t(stepKeys[step]) })}
      >
        {stepKeys.map((_, i) => (
          <div key={i} style={{ flex: 1, height: 5, borderRadius: 4, background: i <= step ? "var(--brand-600)" : "var(--ink-200)" }} />
        ))}
      </div>

      <div className="screen-scroll page-pad col gap-16" style={{ paddingBottom: "calc(90px + var(--safe-area-bottom))" }}>
        {restored && (
          <div className="row between center-v" style={{ padding: "9px 12px", background: "var(--amber-50)", border: "1px solid var(--amber-200)", borderRadius: 12 }}>
            <span className="tiny semi" style={{ color: "var(--amber-800)", lineHeight: 1.4 }}>
              Picked up where you left off.{photos.length === 0 ? " Photos need choosing again." : ""}
            </span>
            <div className="row gap-8 center-v" style={{ flexShrink: 0 }}>
              <button
                type="button"
                className="tiny semi"
                style={{ color: "var(--amber-800)", background: "none", border: "none", cursor: "pointer", padding: "8px 12px", minHeight: 44, display: "inline-flex", alignItems: "center" }}
                onClick={() => setConfirmDiscardDraft(true)}
              >
                Start over
              </button>
              <button type="button" className="icon-btn" aria-label={t("dismiss_word")} style={{ width: 44, height: 44, minWidth: 44, minHeight: 44 }} onClick={acknowledge}>
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        <ConfirmDialog
          isOpen={confirmDiscardDraft}
          onClose={() => setConfirmDiscardDraft(false)}
          onConfirm={() => {
            setConfirmDiscardDraft(false);
            discardDraft();
            photosRef.current.forEach((p) => { if (p.previewUrl) URL.revokeObjectURL(p.previewUrl); });
            sessionUploadedUrlsRef.current.forEach((url) => { void uploadService.remove(url).catch(() => false); });
            sessionUploadedUrlsRef.current.clear();
            setPhotos([]);
            setStep(0); setName(""); setCat(null); setNewCat(""); setSub([]); setDescription("");
            setAddress(""); setCity(""); setPincode(""); setPhone(""); setWhatsapp(""); setEmail("");
            setOpenDate(""); setOffer(""); setLat(null); setLng(null);
            setPackageOverride(null); setFeatureSelection(null);
            setSubmissionId(newSubmissionId()); proposedCategory.current = null;
            cityTouched.current = false; pincodeTouched.current = false;
          }}
          title="Discard saved draft?"
          description="This will clear all details you entered and start a fresh onboarding form. This cannot be undone."
          confirmLabel="Discard and start over"
          cancelLabel="Keep draft"
          destructive
        />
        <ConfirmDialog
          isOpen={Boolean(duplicateOf)}
          onClose={() => setDuplicateOf(null)}
          onConfirm={() => { setDuplicateOf(null); void submit({ allowDuplicate: true }); }}
          title={t("listing_duplicate_title")}
          description={tf("listing_duplicate_desc", { name: duplicateOf?.name ?? "" })}
          confirmLabel={t("listing_duplicate_confirm")}
          cancelLabel={t("cancel")}
        />
        {step === 0 && (
          <>
            <Assistant mode="newBusiness" categories={cats} apply={(d,key)=>{if(!name.trim()) setName(d.name.slice(0,80)); if(!description.trim()) setDescription(d.description.slice(0,500)); if(!cat && !newCat && key){setCat(key);setSub([]);}
              if (!address.trim() && d.address) setAddress(d.address.slice(0,240));
              if (!city.trim() && d.city) setCity(d.city.slice(0,80));
              if (!pincode && d.pin && /^[1-9]\d{5}$/.test(d.pin)) setPincode(d.pin);}} />

            <div className="field">
              <label htmlFor="businessonboard-business-name">{t("bon_business_name")}</label>
              <input id="businessonboard-business-name" className="input" placeholder={t("bon_name_placeholder")} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </div>
            <div className="field">
              <label>{t("category_required_label")}</label>
              {catError ? (
                <div className="card col gap-8" style={{ padding: 12, border: "1px solid var(--red-500)" }}>
                  <span className="tiny" style={{ color: "var(--red-600)" }}>Couldn't load categories: {catError.message || "network error"}</span>
                  <button className="btn btn-outline btn-sm" style={{ width: "fit-content" }} onClick={refetchCats}>{t("retry")}</button>
                </div>
              ) : catLoading && cats.length === 0 ? (
                <div className="tiny muted">{t("loading_categories")}</div>
              ) : cats.length === 0 ? (
                <div className="tiny muted">{t("no_categories_available")} <button className="semi" style={{ color: "var(--brand-700)" }} onClick={refetchCats}>{t("reload_word")}</button></div>
              ) : (
                <div className="row wrap gap-8">
                  {cats.map((c) => (
                    <button key={c.id} className={`chip ${cat === c.id ? "active" : ""}`} onClick={() => { setCat(c.id); setSub([]); }}>
                      {c.icon} {c.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="field">
              <label htmlFor="businessonboard-don-t-see-your-line-of-work-propose-a-ca">{t("bon_propose_category")}</label>
              <div className="row" style={{ border: "1.5px solid var(--ink-200)", borderRadius: 10, padding: "0 12px", background: "#fff" }}>
                <Plus size={16} color="var(--ink-400)" />
                <input id="businessonboard-don-t-see-your-line-of-work-propose-a-ca"
                  className="input"
                  style={{ border: "none" }}
                  placeholder={t("bon_new_category_placeholder")}
                  value={newCat}
                  onChange={(e) => { setNewCat(e.target.value); if (e.target.value.trim()) { setCat(null); setSub([]); } }}
                />
              </div>
              {newCat.trim() && <span className="tiny muted">{t("bon_category_review_note")}</span>}
            </div>
            <div className="field">
              <label htmlFor="businessonboard-about-your-business">{t("bon_about")}</label>
              <textarea id="businessonboard-about-your-business"
                className="input"
                style={{ minHeight: 80 }}
                placeholder={t("bon_about_placeholder")}
                value={description}
                maxLength={600}
                onChange={(e) => setDescription(e.target.value)}
              />
              <span className="tiny muted">{t("bon_about_hint")}</span>
            </div>
            {selectedCat?.children && (
              <div className="field">
                <label>{t("bon_subcategories")}</label>
                <div className="row wrap gap-8">
                  {selectedCat.children.map((c) => {
                    const active = sub.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`chip ${active ? "active" : ""}`}
                        onClick={() => {
                          if (active) {
                            setSub(sub.filter((id) => id !== c.id));
                          } else {
                            setSub([...sub, c.id]);
                          }
                        }}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
                {bizTheme.onboardSubcategoryHint && (
                  <span className="tiny muted" style={{ marginTop: 6, display: "block" }}>
                    {bizTheme.onboardSubcategoryHint}
                  </span>
                )}
              </div>
            )}
            <div className="field" style={{ marginTop: 14 }}>
              <RadiusSelector
                value={broadcastRadius}
                onChange={setBroadcastRadius}
                accentColor="var(--brand-600)"
                label={t("bset_service_radius")}
                description={t("bon_radius_hint")}
              />
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <PackageConfirmCard suggested={bizThemeKey} selected={effectivePackageKey} onChange={setPackageOverride} accentColor="var(--brand-600)" />
            {isStay && (
              <div className="card tiny muted" style={{ padding: "10px 12px", background: "var(--brand-50)", borderColor: "var(--brand-200)", color: "var(--brand-800)", lineHeight: 1.45 }}>
                {t("bon_stay_features_note")}
              </div>
            )}
            <SellerFeaturePicker kind="business" layout={effectivePackageKey} value={enabledFeatures} onChange={setFeatureSelection} />
          </>
        )}

        {step === 2 && (
          <>
            <LocationPicker
              lat={lat}
              lng={lng}
              storedLat={user.lat}
              storedLng={user.lng}
              pinColor="var(--orange-500)"
              height={190}
              onChange={async (newLat, newLng) => {
                setLat(newLat);
                setLng(newLng);
                try {
                  const res = await reverseGeocodeFull(newLat, newLng);
                  if (res) {
                    // #9 — only fills what the owner hasn't typed into. This
                    // used to overwrite unconditionally on every pin nudge,
                    // silently reverting a hand-corrected city or pincode.
                    if (res.city && !cityTouched.current) setCity(res.city);
                    if (res.pincode && !pincodeTouched.current) setPincode(res.pincode);
                  }
                } catch {
                  /* ignore */
                }
              }}
              onError={(msg) => showToast(msg)}
            />
            <div className="field">
              <label htmlFor="businessonboard-address">{t("bon_address")}</label>
              <textarea id="businessonboard-address" className="input" placeholder={t("bon_address_placeholder")} value={address} onChange={(e) => setAddress(e.target.value)} style={{ minHeight: 70 }} />
            </div>
            <div className="row gap-10">
              <div className="field grow"><label htmlFor="businessonboard-city">{t("bon_city")}</label><input id="businessonboard-city" className="input" placeholder={t("bon_city_placeholder")} value={city} onChange={(e) => { cityTouched.current = true; setCity(e.target.value); }} /></div>
              <div className="field grow"><label htmlFor="businessonboard-pincode">{t("bon_pincode")}</label><input id="businessonboard-pincode" className="input" placeholder="411001" inputMode="numeric" value={pincode} onChange={(e) => { pincodeTouched.current = true; setPincode(e.target.value.replace(/\D/g, "")); }} /></div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="field">
              <label>{t("bon_add_photos")}</label>
              <span className="tiny muted">
                {bizTheme.onboardPhotoHint ?? "A great cover photo gets 3x more views."}
              </span>
              {hasUploadingPhotos && (
                <div className="row gap-6 center-v tiny semi" style={{ marginTop: 6, color: "var(--brand-700)" }}>
                  <Loader size={14} className="spin" /> {t("bon_photo_uploading")}
                </div>
              )}
              <div className="row gap-8 wrap" style={{ marginTop: 10 }}>
                {photos.map((ph, idx) => {
                  const thumbSrc = ph.previewUrl || ph.url || "";
                  return (
                    <div key={ph.id} style={{ position: "relative", width: 96, height: 96 }}>
                      <img src={thumbSrc} alt={idx === 0 ? "Cover photo" : `Shop photo ${idx + 1}`} className="thumb" style={{ width: 96, height: 96, borderRadius: 12, objectFit: "cover", opacity: ph.status === "uploading" ? 0.65 : 1 }} />
                      {ph.status === "uploading" && (
                        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 12, background: "rgba(0,0,0,0.35)", color: "#fff" }}>
                          <Loader size={20} className="spin" />
                        </div>
                      )}
                      {ph.status === "error" && (
                        <button
                          type="button"
                          onClick={() => retryPhoto(ph)}
                          style={{
                            position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                            gap: 4, borderRadius: 12, background: "rgba(180,35,24,0.82)", color: "#fff", border: "none", cursor: "pointer", padding: 4,
                          }}
                        >
                          <RefreshCw size={16} />
                          <span className="tiny semi">{t("bon_photo_retry")}</span>
                        </button>
                      )}
                      {ph.status === "done" && idx === 0 && photos.length > 1 && (
                        <span className="tiny semi" style={{ position: "absolute", bottom: 4, left: 4, background: "rgba(0,0,0,0.68)", color: "#fff", borderRadius: 6, padding: "1px 6px", fontSize: 9.5 }}>{t("pedit_gallery_cover_badge")}</span>
                      )}
                      {ph.status === "done" && idx > 0 && (
                        <button
                          type="button"
                          className="tiny semi"
                          aria-label={`Make photo ${idx + 1} the cover`}
                          onClick={() => setPhotos((prev) => {
                            const next = [...prev];
                            const [moved] = next.splice(idx, 1);
                            return [moved, ...next];
                          })}
                          style={{
                            position: "absolute", bottom: 4, left: 4, background: "rgba(0,0,0,0.68)", color: "#fff",
                            border: "none", borderRadius: 6, padding: "2px 7px", fontSize: 9.5, cursor: "pointer",
                            display: "flex", alignItems: "center", gap: 3,
                          }}
                        >
                          <Check size={9} /> {t("pedit_gallery_cover_badge")}
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove photo ${idx + 1}`}
                        onClick={() => removePhoto(ph)}
                        style={{
                          position: "absolute", top: -6, right: -6, width: 24, height: 24, borderRadius: "50%",
                          background: "var(--ink-900)", color: "#fff", border: "2px solid var(--surface)",
                          display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0,
                        }}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
              {photos.length < MAX_ONBOARD_PHOTOS && (
                <div className="row gap-8" style={{ marginTop: 10 }}>
                  <label className="btn btn-outline btn-sm grow row center gap-6" style={{ cursor: "pointer" }}>
                    <ImageIcon size={16} />
                    <span>{t("bon_photo_gallery_btn")}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      style={{ display: "none" }}
                      onChange={(e) => {
                        if (e.target.files) addPhotos(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <label className="btn btn-outline btn-sm grow row center gap-6" style={{ cursor: "pointer" }}>
                    <Camera size={16} />
                    <span>{t("bon_photo_camera_btn")}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      style={{ display: "none" }}
                      onChange={(e) => {
                        if (e.target.files) addPhotos(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              )}
            </div>
            <div className="field">
              <label htmlFor="businessonboard-opening-offer-optional">{t("bon_opening_offer")}</label>
              <input id="businessonboard-opening-offer-optional" className="input" placeholder={t("bon_offer_placeholder")} value={offer} onChange={(e) => setOffer(e.target.value)} />
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <div className="field">
              <label htmlFor="businessonboard-contact-number">{t("bon_contact_number")}</label>
              <div className="row" style={{ border: `1.5px solid ${(phoneTouched || phone.trim().length > 0) && phoneProblem ? "var(--red-500)" : "var(--ink-200)"}`, borderRadius: 10, padding: "0 12px", background: "#fff" }}>
                <Phone size={16} color="var(--ink-400)" />
                {/* Keep what is typed: cutting to the last ten digits turned a mistyped number into a different one
                    without saying so. normalizePhone drops a country code or trunk 0 when it is saved. */}
                <input
                  id="businessonboard-contact-number"
                  className="input"
                  style={{ border: "none" }}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={18}
                  aria-invalid={Boolean((phoneTouched || phone.trim().length > 0) && phoneProblem)}
                  placeholder={t("contact_number_placeholder")}
                  value={phone}
                  onBlur={() => setPhoneTouched(true)}
                  onChange={(e) => setPhone(e.target.value.replace(/[^\d+\s()-]/g, ""))}
                />
              </div>
              {(phoneTouched || phone.trim().length > 0) && phoneProblem && (
                <span className="tiny semi" role="alert" style={{ color: "var(--red-600)" }}>{t(CONTACT_PROBLEM_KEYS[phoneProblem])}</span>
              )}
            </div>
            <div className="field">
              <label>WhatsApp</label>
              <button
                type="button"
                className="row gap-8 center-v"
                onClick={() => setWhatsappSame((v) => !v)}
                aria-pressed={whatsappSame}
                style={{ background: "none", border: "none", padding: "2px 0 8px", cursor: "pointer", textAlign: "left" }}
              >
                <span style={{
                  width: 20, height: 20, borderRadius: 6, flexShrink: 0,
                  border: whatsappSame ? "none" : "2px solid var(--ink-300)",
                  background: whatsappSame ? "var(--brand-600)" : "transparent",
                  color: "#fff", display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  {whatsappSame && <Check size={13} />}
                </span>
                <span className="small">{t("bon_same_as_contact")}</span>
              </button>
              {!whatsappSame && (
                <>
                  <div className="row" style={{ border: `1.5px solid ${(whatsappTouched || whatsapp.trim().length > 0) && whatsappProblem ? "var(--red-500)" : "var(--ink-200)"}`, borderRadius: 10, padding: "0 12px", background: "#fff" }}>
                    <Phone size={16} color="var(--ink-400)" />
                    <input
                      className="input"
                      style={{ border: "none" }}
                      type="tel"
                      inputMode="tel"
                      maxLength={18}
                      aria-label={t("bon_whatsapp_placeholder")}
                      aria-invalid={Boolean(whatsappProblem)}
                      placeholder={t("bon_whatsapp_placeholder")}
                      value={whatsapp}
                      onBlur={() => setWhatsappTouched(true)}
                      onChange={(e) => setWhatsapp(e.target.value.replace(/[^\d+\s()-]/g, ""))}
                    />
                  </div>
                  {(whatsappTouched || whatsapp.trim().length > 0) && whatsappProblem && (
                    <span className="tiny semi" role="alert" style={{ color: "var(--red-600)" }}>{t("whatsapp_number_invalid")}</span>
                  )}
                </>
              )}
            </div>
            <div className="field">
              <label htmlFor="businessonboard-business-email-optional">{t("bon_business_email")}</label>
              <div className="row" style={{ border: "1.5px solid var(--ink-200)", borderRadius: 10, padding: "0 12px", background: "#fff" }}>
                <Mail size={16} color="var(--ink-400)" />
                <input id="businessonboard-business-email-optional"
                  className="input"
                  style={{ border: "none" }}
                  inputMode="email"
                  autoCapitalize="none"
                  placeholder={t("bon_email_placeholder")}
                  value={email}
                  onChange={(e) => setEmail(e.target.value.trim())}
                />
              </div>
              <span className="tiny muted">{t("bon_email_hint")}</span>
            </div>
            <div className="field">
              <label htmlFor="businessonboard-opening-date">{t("bon_opening_date")}</label>
              {/* A real date input, not free text. This used to be a plain
                  text field with placeholder "e.g. 30 May 2026" writing into
                  businesses.opening_date, which is a genuine `date` column —
                  so anything unparseable was silently lost on submit.
                  min/max keep it to a sane window: a shop can have opened in
                  the past, but not be scheduled decades out. */}
              <div className="row" style={{ border: "1.5px solid var(--ink-200)", borderRadius: 10, padding: "0 12px", background: "#fff" }}>
                <Calendar size={16} color="var(--ink-400)" />
                <input
                  id="businessonboard-opening-date"
                  type="date"
                  className="input"
                  style={{ border: "none" }}
                  value={openDate}
                  min={OPENING_DATE_MIN}
                  max={OPENING_DATE_MAX}
                  onChange={(e) => setOpenDate(e.target.value)}
                />
              </div>
            </div>
            {/* #11 — shown whether or not bookings are on. Opening hours are
                what a customer checks before walking over; hiding the editor
                behind the bookings toggle filed every non-booking shop with
                NULL hours and an empty listing. */}
            <div className="card col gap-14" style={{ padding: 16 }}>
              <div className="bold small row gap-6 center-v" style={{ color: "var(--ink-900)" }}>
                <Clock size={18} color="var(--brand-700)" /> {bizThemeKey === "generic" ? "Working Hours (Availability Timing)" : bizTheme.hoursLabel}
              </div>
              <span className="tiny muted">
                {wantsBookings
                  ? "Set your real working hours — this is exactly what customers will book against."
                  : "Set your real opening hours — customers see these on your listing and in the \"Open now\" badge."}
              </span>
              <WeeklyHoursEditor initialRaw={hoursRaw} onChange={setHoursRaw} />
              <div className="tiny muted">
                Holiday hours, "open right now" and booking capacity can be set
                any time from Business → Settings once you're live.
              </div>
            </div>

          </>
        )}

      </div>

      <div className="action-bar">
        {blockedReason && (
          <p className="tiny muted center" style={{ marginBottom: 8 }} role="status">{blockedReason}</p>
        )}
        <button
          className="btn btn-primary btn-block"
          disabled={!canNext || submitting || (step === 3 && hasUploadingPhotos)}
          onClick={() => (step < 4 ? setStep(step + 1) : void submit())}
        >
          {step < 4 ? (step === 3 && hasUploadingPhotos ? t("bon_photo_uploading") : "Continue") : submitting ? "Submitting…" : "Submit for review"}
        </button>
      </div>
    </div>
  );
}
