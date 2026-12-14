import ListingCategoryChangeStatus from "@/components/console/ListingCategoryChangeStatus";
import { listingCategoryReviewService } from "@/services/marketplace/listingCategoryReviewService";
import { useI18n } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { AppBar } from "@/components/common";
import { Skeleton, ErrorView } from "@/components/states";
import { providerService, catalogService } from "@/services";
import { useQuery, invalidateQueryCache } from "@/hooks/useApi";
import { useApp } from "@/store";
import { X, Plus } from "@/components/Icons";
import RadiusSelector from "@/components/RadiusSelector";
import { SelectableChip } from "@/components/ui/SelectableChip";
import { contactNumberProblem, formatPhone, isSamplePhone, normalizePhone } from "@/lib/phone";


export default function ProviderProfileEditor() {
  const { id = "" } = useParams();
  const { data: p, loading, refetch } = useQuery(() => providerService.get(id), [id], `provider:${id}`);
  // Same top-level-only category source ProviderOnboard.tsx uses — a
  // provider was never given a way to change this after onboarding at all
  // (Business's own ProfileEditor.tsx at least had the chip picker, even
  // though — separately fixed — it wasn't actually being saved).
  const { data: categoriesData } = useQuery(() => catalogService.byKind("SERVICE"), [], "categories:SERVICE");
  const cats = categoriesData ?? [];
  const { showToast } = useApp();
  const { t } = useI18n();
  const { data: categoryChange, refetch: refetchCategoryChange } = useQuery(
    () => listingCategoryReviewService.get("provider", id), [id], `provider:${id}:category-change`,
  );
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [price, setPrice] = useState("");
  const [radius, setRadius] = useState(5);
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkill, setNewSkill] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!p) return;
    setDisplayName(p.displayName ?? "");
    setBio(p.bio);
    setPrice(p.startingPrice?.toString() ?? "");
    setRadius(p.serviceRadiusKm);
    setSkills(p.skills);
    setCat(p.categoryId);
    setPhone(formatPhone(p.phone ?? ""));
  }, [p]);

  // Only a number the provider changed is checked and sent, so an old entry can't block an unrelated edit.
  const phoneChanged = Boolean(p) && normalizePhone(phone) !== normalizePhone(p?.phone ?? "");
  const phoneProblem = phoneChanged ? contactNumberProblem(phone) : null;

  if (!id) {
    return (
      <div className="screen">
        <AppBar title="Edit profile" />
        <ErrorView error={{ code: "BAD_REQUEST", message: "Missing target ID parameter." } as any} />
      </div>
    );
  }

  async function save() {
    if (displayName.trim().length < 2) {
      showToast("Enter a display name");
      return;
    }
    if (phoneProblem) {
      showToast(t(phoneProblem === "required" ? "contact_number_required" : phoneProblem === "sample" ? "ob_phone_sample" : "contact_number_invalid"));
      return;
    }
    setSaving(true);
    try {
      const categoryChanged = Boolean(p && cat && cat !== p.categoryId);
      const updated = await providerService.update(id, {
        displayName: displayName.trim(),
        bio, startingPrice: Number(price), serviceRadiusKm: radius, skills,
        ...(phoneChanged ? { phone: normalizePhone(phone) } : {}),
        ...(categoryChanged && cat ? { categoryId: cat } : {}),
      });
      if (categoryChanged) setCat(updated.categoryId);
      // The public profile keeps a stale-while-revalidate copy; drop it so it doesn't flash the old details.
      invalidateQueryCache(`provider:${id}`);
      await Promise.all([refetch(), refetchCategoryChange()]);
      showToast(categoryChanged ? t("category_change_submitted") : "Profile saved");
    } catch (err) {
      showToast(err instanceof Error && err.message ? err.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="screen">
        <AppBar title="Edit profile" />
        <div className="page-pad col gap-12" style={{ marginTop: 12 }}>
          <Skeleton h={130} mb={0} />
          <Skeleton h={44} mb={0} />
          <Skeleton h={80} mb={0} />
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <AppBar title="Edit profile" subtitle={displayName || p?.displayName} />
      <div className="screen-scroll page-pad col gap-16" style={{ paddingBottom: "calc(90px + var(--safe-area-bottom))" }}>
        <div className="field">
          <label htmlFor="providerprofileeditor-display-name">Display name</label>
          <input
            id="providerprofileeditor-display-name"
            className="input"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={80}
            placeholder="What customers see"
          />
        </div>
        <div className="field">
          <label htmlFor="providerprofileeditor-bio">Short bio</label>
          <textarea
            id="providerprofileeditor-bio"
            className="input"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
          />
        </div>

        <div className="field">
          <label id="provider-category-label">Category</label>
          <ListingCategoryChangeStatus change={categoryChange} selectionChanged={Boolean(p && cat && cat !== p.categoryId)} />
          <div className="row wrap gap-8" role="radiogroup" aria-labelledby="provider-category-label">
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
          <label>Skills</label>
          <div className="row wrap gap-8">
            {skills.map((s) => (
              <span key={s} className="chip active" style={{ paddingRight: 6 }}>
                {s}
                <button
                  type="button"
                  aria-label={`Remove skill ${s}`}
                  onClick={() => setSkills((p) => p.filter((x) => x !== s))}
                  style={{ color: "#fff", marginLeft: 4, background: "none", border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center" }}
                >
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
          <div className="row gap-8" style={{ marginTop: 8 }}>
            <input
              id="providerprofileeditor-new-skill"
              aria-label="Add a skill"
              className="input grow"
              placeholder="Add a skill"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label="Add skill"
              disabled={!newSkill.trim()}
              onClick={() => { setSkills((p) => [...p, newSkill.trim()]); setNewSkill(""); }}
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        <div className="field">
          <label htmlFor="providerprofileeditor-phone">{t("bon_contact_number")}</label>
          <input
            id="providerprofileeditor-phone"
            className="input"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={18}
            aria-invalid={Boolean(phoneProblem)}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t("contact_number_placeholder")}
          />
          {phoneProblem && (
            <span className="tiny semi" role="alert" style={{ color: "var(--red-600)" }}>
              {t(phoneProblem === "required" ? "contact_number_required" : phoneProblem === "sample" ? "ob_phone_sample" : "contact_number_invalid")}
            </span>
          )}
          {!phoneChanged && p?.phone && isSamplePhone(p.phone) && (
            <span className="tiny" role="status" style={{ color: "var(--red-600)" }}>{t("contact_number_example_warning")}</span>
          )}
        </div>

        <div className="field">
          <label htmlFor="providerprofileeditor-starting-price">Starting price (₹)</label>
          <input id="providerprofileeditor-starting-price" className="input" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} />
        </div>

        <div className="field">
          <RadiusSelector
            value={radius}
            onChange={setRadius}
            accentColor="var(--green-500)"
            label="Service radius"
            description="How far you'll travel to serve, and how far your posts and stories reach nearby customers."
          />
        </div>

        <p className="tiny muted" style={{ lineHeight: 1.5 }}>
          Working days & hours are set separately in <span className="semi" style={{ color: "var(--green-600)" }}>Profile → Schedule</span>.
        </p>
      </div>
      <div className="action-bar">
        <button className="btn btn-green btn-block" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save changes"}</button>
      </div>
    </div>
  );
}
