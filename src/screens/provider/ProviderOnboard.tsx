import Assistant from "@/features/ai/Assistant";
import { useEffect, useRef, useState } from "react";
import { isNetworkError } from "@/lib/retry";
import { useNavigate } from "react-router-dom";
import { AppBar } from "@/components/common";
import { catalogService, providerService, uploadService } from "@/services";
import { useQuery } from "@/hooks/useApi";
import { Camera, CheckCircle2, IndianRupee, Plus, Briefcase, Phone, X } from "@/components/Icons";
import { useApp } from "@/store";
import LocationPicker from "@/components/LocationPicker";
import RadiusSelector from "@/components/RadiusSelector";
import HoursSelector from "@/components/HoursSelector";
import { DEFAULT_ONBOARD_WORKING_HOURS, expandPatternToWeekly, parseAvailability, parseTimeToMinutes, serializeHoursValue } from "@/utils/availability";
import { getBusinessTheme, BUSINESS_PACKAGES, type BusinessPackageKey } from "@/lib/businessPackages";
import SellerFeaturePicker from "@/components/console/SellerFeaturePicker";
import { planApiEnabled } from "@/services/core/sellerPlanService";
import type { SellerFeature } from "@/lib/sellerFeatures";
import { PackageConfirmCard } from "@/components/PackageConfirmCard";
import { useFormDraft } from "@/hooks/useFormDraft";
import { useI18n } from "@/lib/i18n";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { contactNumberProblem, normalizePhone, type ContactNumberProblem } from "@/lib/phone";
import { formatRadius } from "@/lib/viewerRadius";
import { WORLD_RADIUS_KM } from "@/utils/constants";

const CONTACT_PROBLEM_KEYS: Record<ContactNumberProblem, string> = {
  required: "contact_number_required",
  invalid: "contact_number_invalid",
  sample: "ob_phone_sample",
};
/** Keys, resolved in the header so the step name reads in the viewer's language. */
const stepKeys = ["pon_step_skill", "bon_step_features", "pon_step_area_price", "pon_step_portfolio", "pon_step_photo"];

export default function ProviderOnboard() {
  const nav = useNavigate();
  const { user, addRole, showToast, refreshUser, ownedProviderId, isAuthed, authReady, setContext } = useApp();
  const { t, tf } = useI18n();
  const { data: serviceCatsData } = useQuery(() => catalogService.byKind("SERVICE"), [], "catalog:by-kind:SERVICE");

  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDiscardDraft, setConfirmDiscardDraft] = useState(false);

  const [displayName, setDisplayName] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [newCat, setNewCat] = useState("");
  const [radius, setRadius] = useState(5);
  const [price, setPrice] = useState("");
  const [bio, setBio] = useState("");
  const [availability, setAvailability] = useState(DEFAULT_ONBOARD_WORKING_HOURS);
  const [photos, setPhotos] = useState<{ file: File; previewUrl: string }[]>([]);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  // #1 — the public "Call" button reads providers.phone, which onboarding never
  // collected, so every profile created here shipped unreachable. Prefilled
  // from the account's own number, which is almost always the right one.
  const [phone, setPhone] = useState(user.phone ?? "");
  const [phoneTouched, setPhoneTouched] = useState(false);
  // #4 — a provider row that was created before a later step failed. The
  // one-provider-per-user unique index means a naive retry hits 23505 forever,
  // so the second attempt has to resume from here rather than re-create.
  const [createdId, setCreatedId] = useState<string | null>(null);
  // State updates are async, so a second tap can arrive before the button disables; the ref closes that window.
  const submitLock = useRef(false);
  const proposedCategory = useRef<{ name: string; id?: string; label: string } | null>(null);
  const [accountState, setAccountState] = useState<"syncing" | "ready" | "failed">("syncing");
  const avatarUpload = useRef<{ file: File; url: string } | null>(null);
  const savedPortfolioFiles = useRef(new Set<File>());

  // #5 — this form used to let a signed-out visitor fill in four steps and
  // only fail at submit, with a 401 and no way back. Bounced at the door
  // instead, carrying a return path so signing in resumes here.
  useEffect(() => {
    if (authReady && !isAuthed) {
      nav("/login", { replace: true, state: { next: "/onboard/provider" } });
    }
  }, [authReady, isAuthed, nav]);

  // Guard: if the user already owns a provider, go straight to manage.
  useEffect(() => {
    if (ownedProviderId && ownedProviderId !== createdId) {
      nav(`/provider/${ownedProviderId}/manage`, { replace: true });
    }
  }, [ownedProviderId, createdId, nav]);

  // #3 — object URLs are leaked otherwise: every preview holds its file in
  // memory for the life of the document, and onboarding can add six of them.
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => {
    photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
  }, []);
  useEffect(() => () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
  }, [photoPreview]);

  const serviceCats = (serviceCatsData ?? []).sort((a, b) => a.slug === "other" ? 1 : b.slug === "other" ? -1 : 0);
  const selectedCat = serviceCats.find((c) => c.id === cat);
  // Business Packages — same live-suggestion + explicit-override pattern as
  // BusinessOnboard.tsx. A proposed (not-yet-existing) category has no name
  // to derive from, so it correctly falls through to "generic" — nothing to
  // confirm there.
  const bizThemeKey = getBusinessTheme(selectedCat?.name);
  const [packageOverride, setPackageOverride] = useState<BusinessPackageKey | null>(null);
  const effectivePackageKey = packageOverride ?? bizThemeKey;
  const [featureSelection, setFeatureSelection] = useState<SellerFeature[] | null>(null);
  const wantsCatalog = true;
  const defaultFeatures: SellerFeature[] = [
    ...(["homeservice", "professional", "events", "generic"].includes(effectivePackageKey) ? (["leads", "portfolio"] as const) : []),
    ...(BUSINESS_PACKAGES[effectivePackageKey].bookingsDefault ? (["bookings"] as const) : []),
    ...(wantsCatalog ? (["catalog"] as const) : []),
  ];
  const enabledFeatures = featureSelection ?? defaultFeatures;
  const wantsBookings = enabledFeatures.includes("bookings");
  const wantsPortfolio = enabledFeatures.includes("portfolio");
  const progressSteps = wantsPortfolio ? stepKeys : stepKeys.filter((_, index) => index !== 3);
  const progressStep = step === 4 && !wantsPortfolio ? 3 : step;

  // #12 — everything except the two photo fields, which hold File objects that
  // can't be serialised. The restore banner says so rather than handing back a
  // form that looks finished but would fail its own photo requirement.
  const draftSnapshot = {
    step, displayName, cat, newCat, radius, price, bio, phone, availability,
    lat, lng, packageOverride, featureSelection,
  };
  const { restored, acknowledge, discard: discardDraft, clear: clearDraft } = useFormDraft({
    // Per user, for the same reason `ob_beat` had to be: a shared phone must
    // not hand one person's half-written profile to the next.
    key: user.id ? `provider_onboard_draft:${user.id}` : null,
    snapshot: draftSnapshot,
    isEmpty: (v) => !v.displayName?.trim() && !v.cat && !v.newCat?.trim() && !v.bio?.trim() && !v.price?.trim(),
    onRestore: (v) => {
      const legacyDraft = !Object.prototype.hasOwnProperty.call(v, "featureSelection");
      setStep(typeof v.step === "number" ? Math.min(Math.max(legacyDraft && v.step > 0 ? 1 : v.step, 0), 4) : 0);
      setDisplayName(v.displayName ?? "");
      setCat(v.cat ?? null);
      setNewCat(v.newCat ?? "");
      setRadius(v.radius ?? 5);
      setPrice(v.price ?? "");
      setBio(v.bio ?? "");
      setPhone(v.phone ?? "");
      if (v.availability) setAvailability(v.availability);
      setLat(v.lat ?? null);
      setLng(v.lng ?? null);
      setPackageOverride(v.packageOverride ?? null);
      setFeatureSelection(Array.isArray(v.featureSelection) ? v.featureSelection : null);
    },
  });

  // A clear face photograph (becomes the profile photo) is the only requirement.
  const verifyValid = !!photoFile;

  const phoneProblem = contactNumberProblem(phone);
  const parsedHours = parseAvailability(availability);
  const hoursProblem = parseTimeToMinutes(parsedHours.from) === parseTimeToMinutes(parsedHours.to)
    ? t("hours_same_start_end")
    : null;
  const canNext = [
    (!!cat || newCat.trim().length > 2) && displayName.trim().length > 1,
    true,
    !phoneProblem && !hoursProblem && (!enabledFeatures.includes("catalog") || price.replace(/\D/g, "").length > 1) && bio.trim().length > 5 && lat !== null && lng !== null,
    true,
    verifyValid,
  ][step];

  // #9 — the button used to just go grey. A disabled control with no stated
  // reason is indistinguishable from a broken one, and "pin your location" is
  // the least guessable of these because the map looks already-filled.
  const blockedReason: string | null = canNext ? null : [
    !displayName.trim() || displayName.trim().length <= 1
      ? "Add your professional name"
      : "Pick a service, or propose a new one",
    null,
    lat === null || lng === null
      ? "Drop a pin on the map so customers can find you"
      : phoneProblem
        ? t(CONTACT_PROBLEM_KEYS[phoneProblem])
        : hoursProblem
          ? hoursProblem
          : bio.trim().length <= 5
            ? "Write a short bio (a line or two)"
            : "Add your starting price",
    null,
    "Add a clear face photo to finish",
  ][step];

  /** Grants the provider role and reloads ownership. The profile already exists, so a failure never hides that. */
  async function finishAccountSetup() {
    setAccountState("syncing");
    try {
      // #6 — awaited. addRole used to fire its database write without waiting,
      // so the refreshUser() below read the roles back before the write landed
      // and reset them to ['customer'], stripping the provider role.
      await addRole("provider");
      await refreshUser({ throwOnError: true });
      setAccountState("ready");
    } catch {
      setAccountState("failed");
    }
  }

  async function submit() {
    if (submitLock.current) return;
    submitLock.current = true;
    setSubmitting(true);
    try {
      let providerId = createdId;
      let finalName = displayName.trim();

      if (!providerId) {
        // Recover an existing provider row if an earlier attempt saved while its response was lost.
        try {
          const existingMine = await providerService.mine();
          if (existingMine[0]?.id) {
            providerId = existingMine[0].id;
            finalName = existingMine[0].displayName || finalName;
            setCreatedId(providerId);
          }
        } catch {
          // Proceed to create if pre-check fails; create's error handler also checks mine().
        }
      }

      // #4 — everything up to and including the insert is skipped on a retry
      // that already got a row created. Re-running providerService.create would
      // hit idx_providers_one_per_user and fail forever, which is exactly how a
      // single failed portfolio upload used to brick the whole flow.
      if (!providerId) {
        // #2 — proposing a category used to be fire-and-forget: the result was
        // discarded and `categoryId: cat ?? undefined` then wrote NOTHING,
        // producing a provider with no category and no category name at all,
        // invisible to category-filtered discovery. Now the proposed row's own
        // id and name are used when the insert succeeded; when it didn't (the
        // service falls back to a synthetic "prop_" id on an RLS refusal) the
        // typed name is still written as categoryName, so the profile is at
        // least findable by what it says it does.
        let categoryId: string | undefined = cat ?? undefined;
        let categoryName: string | undefined = selectedCat?.name || undefined;
        if (!cat && newCat.trim()) {
          if (proposedCategory.current?.name !== newCat.trim()) {
            const proposed = await catalogService.proposeCategory(newCat.trim(), null, "SERVICE") as any;
            proposedCategory.current = {
              name: newCat.trim(),
              id: proposed?.id && String(proposed.id).startsWith("cat_") ? proposed.id : undefined,
              label: proposed?.name || newCat.trim(),
            };
          }
          categoryId = proposedCategory.current.id;
          categoryName = proposedCategory.current.label;
        }

        // A clear photograph becomes the provider's profile photo (avatar).
        const file = photoFile;
        if (!file) throw new Error("Add a profile photo before submitting.");
        const previousUpload = avatarUpload.current;
        const photoUrl = previousUpload?.file === file
          ? previousUpload.url
          : await uploadService.upload(file, "provider-photo");
        avatarUpload.current = { file, url: photoUrl };
        // Onboarding still picks hours via the lightweight day-group + single-range HoursSelector,
        // but writes storage in the new per-day format so the new hours editor / correct "open now"
        // badges apply immediately, without a legacy round-trip.
        const parsedAvailability = parseAvailability(availability);
        // #7 — this used to be `wantsBookings ? ... : undefined`, so a provider
        // who turned bookings off had their whole working schedule dropped and
        // their listing showed no hours at all. When you work is public
        // information whether or not you accept bookings through the app; only
        // `bookingsEnabled` should decide whether slots can be reserved.
        const availabilityValue = serializeHoursValue(
          expandPatternToWeekly(parsedAvailability.days, parsedAvailability.from, parsedAvailability.to, 30)
        );
        const created = await providerService.create({
          displayName: finalName,
          categoryId,
          // Was missing entirely — resolvePackage() (src/lib/businessPackages.ts)
          // and every themed screen read categoryName off the record, so with
          // only categoryId ever written, no provider could resolve a package.
          categoryName,
          bio,
          phone: normalizePhone(phone),
          startingPrice: enabledFeatures.includes("catalog") ? Number(price) : 0,
          serviceRadiusKm: radius,
          bookingsEnabled: wantsBookings,
          enabledFeatures,
          featuresConfigured: true,
          availabilityNote: availabilityValue,
          avatar: photoUrl,
          lat: lat!,
          lng: lng!,
          // The provider's confirmed/overridden package (PackageConfirmCard,
          // shown below step 3 when it isn't "generic").
          packageKey: effectivePackageKey,
        }).catch(async (error) => {
          // A network or 23505 failure can hide a successful insert; check mine() before cleaning up the upload.
          let mine;
          try { mine = await providerService.mine(); } catch { throw error; }
          const existing = mine.find((profile) => profile.avatar === photoUrl) ?? mine[0];
          if (existing) return existing;
          if (!isNetworkError(error)) {
            await uploadService.remove(photoUrl);
            avatarUpload.current = null;
          }
          throw error;
        });
        if (!created?.id) throw new Error("Couldn’t confirm that your profile was created.");
        providerId = created.id;
        avatarUpload.current = null;
        finalName = created?.displayName || finalName;
        setCreatedId(providerId);
      }

      // Upload each portfolio photo and persist it. Failures here are no longer
      // fatal to the whole submission — the profile exists and is live, and a
      // photo can be added from the console.
      if (providerId && wantsPortfolio && photos.length > 0) {
        const target = providerId;
        const outcomes = await Promise.allSettled(photos
          .filter(({ file }) => !savedPortfolioFiles.current.has(file))
          .map(async ({ file }) => {
            const url = await uploadService.upload(file, "portfolio");
            try {
              const item = await providerService.addPortfolio(target, { url, caption: "" });
              if (!item?.id) throw new Error("Couldn’t confirm that the portfolio photo was saved.");
              savedPortfolioFiles.current.add(file);
            } catch (error) {
              if (!isNetworkError(error)) await uploadService.remove(url);
              throw error;
            }
          }));
        if (outcomes.some((outcome) => outcome.status === "rejected")) showToast(t("pon_partial_upload"));
      }

      clearDraft(); // the draft has become a profile; keeping it would re-offer it
      // Confirm before the follow-up writes: the profile exists whether or not they succeed (ISSUE-006).
      setDisplayName(finalName);
      setDone(true);
      void finishAccountSetup();
    } catch (e) {
      const msg = e instanceof Error && e.message ? e.message : "Couldn't submit. Try again.";
      showToast(msg);
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  // Redirect is in-flight via the effect above — render nothing this frame.
  if (ownedProviderId && ownedProviderId !== createdId) return null;

  if (done) {
    return (
      <div className="screen">
        <div className="screen-scroll col center page-pad" style={{ paddingTop: 70, textAlign: "center" }}>
          <div style={{ width: 96, height: 96, borderRadius: "50%", background: "var(--green-100)", display: "flex", alignItems: "center", justifyContent: "center", animation: "pop 0.4s ease" }}>
            <CheckCircle2 size={52} color="var(--green-500)" />
          </div>
          {/* #10 — this said "almost live", "we'll verify shortly" and "once
              approved", none of which is true: providerService.create inserts
              with status ACTIVE and discovery shows ACTIVE immediately. The old
              copy had providers waiting for an approval that was never coming,
              and not promoting a profile that was already public. The blue tick
              is the separate thing that actually gets reviewed. */}
          <h1 className="bold h1" style={{ marginTop: 24 }}>{t("pon_youre_live")}</h1>
          <p className="muted" style={{ marginTop: 8, lineHeight: 1.5, maxWidth: 290 }}>
            {radius >= WORLD_RADIUS_KM
              ? t("pon_success_desc_world")
              : tf("pon_success_desc", { radius: formatRadius(radius, t("radius_world_label")) })}
          </p>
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
              // #11 — land in the provider's own hat rather than leaving them in customer mode looking at a dashboard
              // that isn't theirs. Switching on leaving the screen keeps the confirmation from being bounced past.
              if (createdId) setContext({ type: "provider", id: createdId, name: displayName.trim() });
              nav(createdId ? `/provider/${createdId}/manage` : "/manage");
            }}
          >
            {accountState === "syncing" ? t("listing_setting_up") : "Go to my dashboard"}
          </button>
          {planApiEnabled && createdId && accountState === "ready" && <button className="btn btn-outline btn-block"
            onClick={() => {
              setContext({ type: "provider", id: createdId, name: displayName.trim() });
              nav(`/provider/${createdId}/manage/features#plans`);
            }}>{t("plan_compare")}</button>}
          <button className="btn btn-ghost btn-block" onClick={() => nav("/home", { replace: true })}>{t("bon_back_home")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <AppBar title={t("pon_title")} subtitle={tf("bon_step_of", { n: progressStep + 1, total: progressSteps.length, name: t(stepKeys[step]) })} onBack={() => (step === 0 ? nav(-1) : setStep(step === 4 && !wantsPortfolio ? 2 : step - 1))} />

      <div
        className="row gap-4 page-pad"
        style={{ paddingTop: 12, paddingBottom: 4 }}
        role="progressbar"
        aria-valuenow={progressStep + 1}
        aria-valuemin={1}
        aria-valuemax={progressSteps.length}
        aria-valuetext={tf("bon_step_of", { n: progressStep + 1, total: progressSteps.length, name: t(stepKeys[step]) })}
      >
        {progressSteps.map((_, i) => (
          <div key={i} style={{ flex: 1, height: 5, borderRadius: 4, background: i <= progressStep ? "var(--green-500)" : "var(--ink-200)" }} />
        ))}
      </div>

      <div className="screen-scroll page-pad col gap-16" style={{ paddingBottom: "calc(90px + var(--safe-area-bottom))" }}>
        {restored && (
          <div className="row between center-v" style={{ padding: "9px 12px", background: "var(--amber-50)", border: "1px solid var(--amber-200)", borderRadius: 12 }}>
            <span className="tiny semi" style={{ color: "var(--amber-800)", lineHeight: 1.4 }}>
              Picked up where you left off.{!photoFile ? " Your photo needs choosing again." : ""}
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
            setStep(0); setDisplayName(""); setCat(null); setNewCat(""); setPrice("");
            setBio(""); setPhone(user.phone ?? ""); setLat(null); setLng(null);
            setPackageOverride(null); setFeatureSelection(null);
          }}
          title="Discard saved draft?"
          description="This will clear all details you entered and start a fresh onboarding form. This cannot be undone."
          confirmLabel="Discard and start over"
          cancelLabel="Keep draft"
          destructive
        />
        {step === 0 && (
          <>
            <Assistant mode="newProvider" categories={serviceCats} apply={(d,key)=>{if(!displayName.trim()) setDisplayName(d.name.slice(0,80)); if(!bio.trim()) setBio(d.description.slice(0,500)); if(!cat && !newCat && key) setCat(key);
              if (!price && d.price && /^[1-9]\d{0,5}$/.test(d.price)) setPrice(d.price);}} />
            <div className="field">
              <label htmlFor="provideronboard-your-professional-name">{t("pon_professional_name")}</label>
              <input id="provideronboard-your-professional-name"
                className="input"
                placeholder={t("pon_name_placeholder")}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                autoFocus
              />
              <span className="tiny muted">{t("pon_name_hint")}</span>
            </div>
            <div className="field">
              <label>{t("pon_what_service")}</label>
              <div className="row wrap gap-8">
                {serviceCats.map((c) => (
                  <button key={c.id} className={`chip ${cat === c.id ? "active" : ""}`} style={cat === c.id ? { background: "var(--green-500)", borderColor: "var(--green-500)" } : undefined} onClick={() => { setCat(c.id); setNewCat(""); }}>
                    {c.icon} {c.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label htmlFor="provideronboard-don-t-see-your-skill-propose-a-new-categ">{t("pon_propose_category")}</label>
              <div className="row" style={{ border: "1.5px solid var(--ink-200)", borderRadius: 10, padding: "0 12px", background: "#fff" }}>
                <Plus size={16} color="var(--ink-400)" />
                <input id="provideronboard-don-t-see-your-skill-propose-a-new-categ" className="input" style={{ border: "none" }} placeholder={t("pon_new_skill_placeholder")} value={newCat} onChange={(e) => { setNewCat(e.target.value); setCat(null); }} />
              </div>
              {newCat && <span className="tiny muted">{t("bon_category_review_note")}</span>}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <PackageConfirmCard suggested={bizThemeKey} selected={effectivePackageKey} onChange={setPackageOverride} accentColor="var(--green-500)" />
            <SellerFeaturePicker kind="provider" layout={effectivePackageKey} value={enabledFeatures} onChange={setFeatureSelection} />
          </>
        )}

        {step === 2 && (
          <>
            <LocationPicker
              lat={lat}
              lng={lng}
              storedLat={user.lat}
              storedLng={user.lng}
              pinColor="var(--green-500)"
              height={190}
              onChange={(newLat, newLng) => { setLat(newLat); setLng(newLng); }}
              onError={(msg) => showToast(msg)}
            />
            <div className="field">
              <label htmlFor="provideronboard-short-bio">{t("pon_short_bio")}</label>
              <textarea id="provideronboard-short-bio" className="input" placeholder={t("pon_bio_placeholder")} value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="provideronboard-contact-number">{t("bon_contact_number")}</label>
              <div className="row" style={{ border: `1.5px solid ${(phoneTouched || phone.trim().length > 0) && phoneProblem ? "var(--red-500)" : "var(--ink-200)"}`, borderRadius: 10, padding: "0 12px", background: "#fff" }}>
                <Phone size={16} color="var(--ink-400)" />
                <input id="provideronboard-contact-number"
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
              <span className="tiny muted">{t("pon_contact_hint")}</span>
            </div>
            {enabledFeatures.includes("catalog") && <div className="field">
              <label htmlFor="provideronboard-starting-price">{t("pon_starting_price")}</label>
              <div className="row" style={{ border: "1.5px solid var(--ink-200)", borderRadius: 10, padding: "0 12px", background: "#fff" }}>
                <IndianRupee size={16} color="var(--ink-400)" />
                <input id="provideronboard-starting-price" className="input" style={{ border: "none" }} inputMode="numeric" placeholder={t("pon_price_placeholder")} value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} />
              </div>
            </div>}
            <div className="field">
              <RadiusSelector
                value={radius}
                onChange={setRadius}
                accentColor="var(--green-500)"
                label={t("bset_service_radius")}
                description={t("pon_radius_hint")}
              />
            </div>
            {/* #7 — shown whether or not bookings are on. When you work is
                public information; only `bookingsEnabled` decides whether those
                hours can be reserved. Hiding this behind the toggle meant a
                provider who took calls but not app bookings published no hours
                at all. */}
            <div className="field">
              <HoursSelector
                value={availability}
                onChange={setAvailability}
                accentColor="var(--green-500)"
                label={t("pon_working_hours")}
                description={wantsBookings
                  ? "Specify when you are available for customer bookings"
                  : "Shown on your profile so customers know when to reach you"}
              />
            </div>
          </>
        )}

        {step === 3 && (
          <div className="field">
            <label>{t("pon_show_past_work")}</label>
            <span className="tiny muted">{t("pon_portfolio_hint")}</span>
            <div className="row gap-8 wrap" style={{ marginTop: 8 }}>
              {photos.map((ph, idx) => (
                <div key={ph.previewUrl} style={{ position: "relative", width: 96, height: 96 }}>
                  <img src={ph.previewUrl} alt={`Portfolio photo ${idx + 1}`} className="thumb" style={{ width: 96, height: 96, borderRadius: 12, objectFit: "cover" }} />
                  {/* #3 — there was no way to take a photo back out. The only
                      remedy for a wrong pick was restarting the whole form. */}
                  <button
                    type="button"
                    aria-label={`Remove portfolio photo ${idx + 1}`}
                    onClick={() => {
                      URL.revokeObjectURL(ph.previewUrl);
                      setPhotos((prev) => prev.filter((x) => x.previewUrl !== ph.previewUrl));
                    }}
                    style={{
                      position: "absolute", top: -6, right: -6, width: 24, height: 24, borderRadius: "50%",
                      background: "var(--ink-900)", color: "#fff", border: "2px solid var(--surface)",
                      display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0,
                    }}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              {photos.length < 5 && (
                <label className="col center" style={{ width: 96, height: 96, borderRadius: 12, border: "2px dashed var(--ink-300)", color: "var(--ink-500)", gap: 4, cursor: "pointer" }}>
                  <Camera size={22} /><span className="tiny">{t("bon_add")}</span>
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) setPhotos((p) => [...p, { file, previewUrl: URL.createObjectURL(file) }]);
                    }}
                  />
                </label>
              )}
            </div>
          </div>
        )}

        {step === 4 && (
          <>
            <div className="card row gap-10" style={{ padding: 12, background: "var(--green-100)", border: "1px solid var(--green-500)" }}>
              <Briefcase size={20} color="var(--green-500)" />
              <span className="tiny" style={{ color: "var(--green-600)", lineHeight: 1.4 }}>
                Add a clear face photo — it becomes your public profile photo so customers know who they're hiring.
              </span>
            </div>

            {/* Photograph (becomes profile photo) */}
            <div className="field">
              <label>{t("pon_your_photo")}</label>
              <label className="row gap-12" style={{ cursor: "pointer", alignItems: "center" }}>
                {photoPreview
                  ? <img src={photoPreview} alt={t("pon_photo_alt")} className="thumb" style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover" }} />
                  : <div className="col center" style={{ width: 72, height: 72, borderRadius: "50%", border: "2px dashed var(--ink-300)", color: "var(--ink-500)" }}><Camera size={22} /></div>}
                <span className="small semi" style={{ color: photoFile ? "var(--green-600)" : "var(--ink-600)" }}>
                  {photoFile ? "Photo added — tap to change" : "Add a clear face photo"}
                </span>
                <input type="file" accept="image/*" style={{ display: "none" }}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) { setPhotoFile(f); setPhotoPreview(URL.createObjectURL(f)); } }} />
              </label>
            </div>

          </>
        )}
      </div>

      <div className="action-bar">
        {blockedReason && (
          <p className="tiny muted center" style={{ marginBottom: 8 }} role="status">{blockedReason}</p>
        )}
        <button
          className="btn btn-block"
          style={{ background: canNext ? "var(--green-500)" : "var(--ink-200)", color: "#fff" }}
          disabled={!canNext || submitting}
          onClick={() => (step < 4 ? setStep(step === 2 && !wantsPortfolio ? 4 : step + 1) : submit())}
        >
          {step < 4 ? "Continue" : submitting ? "Submitting…" : "Submit profile"}
        </button>
      </div>
    </div>
  );
}
