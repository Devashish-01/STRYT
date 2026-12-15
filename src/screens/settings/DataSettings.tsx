import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AppBar } from "@/components/common";
import { SettingsSection, SettingsRow } from "@/components/settings";
import { Download, Trash2, Shield, AlertTriangle } from "@/components/Icons";
import { useApp } from "@/store";
import { profileControlService } from "@/services";
import { ACCOUNT_DELETION_GRACE_DAYS } from "@/lib/accountDeletion";
import { LEGAL_ROUTES } from "@/lib/legal";
import { useI18n } from "@/lib/i18n";
import { Capacitor } from "@capacitor/core";
import { errorMessage } from "@/lib/errorMessage";

/**
 * Your data — take a copy, or close the account.
 *
 * Delete used to live under a plural "Account Actions" heading containing a
 * single action, on a page whose adjacent copy ("Delete anytime from this
 * screen") was about location history, not the account. Both fixed here.
 */
export default function DataSettings() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { t } = useI18n();
  const { user, bookmarks, lists, follows, refreshUser, showToast, ownedBusinessIds, ownedProviderId } = useApp();

  const [exporting, setExporting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [submittingDelete, setSubmittingDelete] = useState(false);

  // `?action=delete` lets the hub's "Delete account" row open this screen with
  // the confirm already up, so that row costs one tap, not two.
  useEffect(() => {
    if (params.get("action") === "delete") setShowDeleteModal(true);
  }, [params]);

  /** Everything this account holds, as one JSON file. Reads go through the
   *  normal services, so RLS already scopes every row to this user. */
  async function exportData() {
    setExporting(true);
    try {
      // Everything the account holds, not just the parts with a screen (DEL-3): messages, reviews, deals, payments
      // and emergency contacts are in there too, straight from the tables this user is allowed to read.
      const bundle = await profileControlService.exportBundle();
      const payload = {
        exportedAt: new Date().toISOString(),
        profile: {
          id: user.id, name: user.name, alias: user.alias, email: user.email,
          phone: user.phone, area: user.area, language: user.language,
        },
        bookmarks, lists, follows,
        ...bundle,
      };
      const jsonText = JSON.stringify(payload, null, 2);
      const fileName = `stryt-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      if (Capacitor.isNativePlatform() && typeof navigator !== "undefined" && typeof navigator.share === "function") {
        const file = new File([jsonText], fileName, { type: "application/json" });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "STRYT account data" });
          showToast("Your data export is ready");
          return;
        }
      }
      const blob = new Blob([jsonText], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast("Your data has been downloaded");
    } catch {
      showToast("Couldn't build your export — try again");
    } finally {
      setExporting(false);
    }
  }

  async function handleSubmitDeleteRequest() {
    setSubmittingDelete(true);
    try {
      await profileControlService.requestDeletion("CUSTOMER", null, deleteReason);
      setShowDeleteModal(false);
      setDeleteReason("");
      setDeleteConfirm("");
      await refreshUser();
      showToast(`Account scheduled for deletion in ${ACCOUNT_DELETION_GRACE_DAYS} days`);
      nav("/auth/deletion-pending", { replace: true });
    } catch (err) {
      showToast(errorMessage(err, "Failed to schedule deletion"));
    } finally {
      setSubmittingDelete(false);
    }
  }

  return (
    <div className="screen screen-boxed">
      <AppBar title="Your data" />
      <div className="screen-scroll page-pad col gap-16 scroll-pad-end" style={{ paddingTop: 14 }}>

        <SettingsSection title="Take a copy">
          <SettingsRow
            icon={<Download size={19} color="var(--ink-600)" />}
            label={exporting ? "Preparing…" : "Download my data"}
            hint="Your profile, saved places, lists, bookings and requests as a JSON file"
            onClick={() => { if (!exporting) void exportData(); }}
          />
        </SettingsSection>

        <SettingsSection title="Close your account">
          <SettingsRow
            icon={<Trash2 size={19} color="var(--red-600)" />}
            label="Delete account"
            hint={`Scheduled ${ACCOUNT_DELETION_GRACE_DAYS} days out — sign back in before then to cancel`}
            danger
            onClick={() => setShowDeleteModal(true)}
          />
        </SettingsSection>

        <div className="card row gap-10" style={{ padding: 14, alignItems: "flex-start" }}>
          <Shield size={18} color="var(--green-600)" style={{ flexShrink: 0, marginTop: 1 }} />
          <p className="tiny muted" style={{ lineHeight: 1.5 }}>
            Your data is yours. We store only your last known location, never a trail of
            where you've been. Deleting your account removes it along with everything else.
          </p>
        </div>
      </div>

      {showDeleteModal && (
        <div className="overlay" onClick={() => !submittingDelete && setShowDeleteModal(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grab" />
            <h3 className="bold h2">Delete account?</h3>
            <p className="small muted" style={{ margin: "8px 0 10px", lineHeight: 1.5 }}>
              Your account will be scheduled for deletion in {ACCOUNT_DELETION_GRACE_DAYS} days.
              Sign back in before then and tap “Keep account &amp; continue” to cancel it — after that it's permanent.
            </p>
            <p className="tiny muted" style={{ margin: "0 0 14px", lineHeight: 1.45 }}>
              {t("deletion_retained_support_note")}
            </p>
            {((ownedBusinessIds && ownedBusinessIds.length > 0) || !!ownedProviderId) && (
              <div className="card row gap-8" style={{ padding: "10px 12px", background: "var(--amber-50)", border: "1px solid var(--amber-200)", marginBottom: 12, alignItems: "flex-start" }}>
                <AlertTriangle size={16} color="var(--amber-700)" style={{ flexShrink: 0, marginTop: 2 }} />
                <p className="tiny" style={{ color: "var(--amber-800)", lineHeight: 1.4 }}>
                  Your store and provider listings will be paused and hidden from search during the {ACCOUNT_DELETION_GRACE_DAYS}-day grace period.
                </p>
              </div>
            )}
            <textarea
              className="input"
              style={{ minHeight: 70 }}
              placeholder="Optional: why are you leaving? (helps us improve)"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
            />
            {/* One tap shouldn't end an account on a phone someone left unlocked (DEL-6) — the same typed
                confirmation the admin console asks for before it deletes a profile. */}
            <label className="tiny semi muted" style={{ display: "block", margin: "12px 0 6px" }}>
              Type <span className="bold" style={{ color: "var(--red-600)" }}>DELETE</span> to confirm
            </label>
            <input
              className="input"
              aria-label="Type DELETE to confirm"
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="DELETE"
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
            />
            {/* The same page we declare to Play/App Store as the public
                account-deletion URL, so what a user reads here and what a
                reviewer reads in a browser are one document. */}
            <button
              type="button"
              className="tiny"
              onClick={() => nav(LEGAL_ROUTES.accountDeletion)}
              style={{
                background: "none", border: "none", padding: "10px 0 0",
                color: "var(--brand-700)", fontWeight: 700, cursor: "pointer",
              }}
            >
              What gets deleted, and what's kept
            </button>
            <div className="row gap-10" style={{ marginTop: 14 }}>
              {/* Safe option first and visually dominant — DESIGN_PRINCIPLES §7. */}
              <button className="btn btn-outline grow" disabled={submittingDelete} onClick={() => setShowDeleteModal(false)}>
                Keep my account
              </button>
              <button className="btn btn-red grow" disabled={submittingDelete || deleteConfirm.trim().toUpperCase() !== "DELETE"} onClick={handleSubmitDeleteRequest}>
                {submittingDelete ? "Scheduling…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
