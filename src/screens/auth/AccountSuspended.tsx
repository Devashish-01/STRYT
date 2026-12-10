import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "@/components/Icons";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";

const SUPPORT_EMAIL = "support@stryt.in";

/**
 * Shown when an admin has suspended the account (admin_suspend_user). Reached two ways: an open session finds its
 * suspension when the profile loads (accountGate → SUSPENDED), or sign-in is refused with account_suspended. Either
 * way the person ends up signed out here: auth refuses every new sign-in and token refresh while the suspension lasts.
 * Sits outside every layout so a signed-out visitor can still read it.
 */
export default function AccountSuspended() {
  const { user, isAuthed, signOut } = useApp();
  const { t } = useI18n();
  // Kept from the profile before signing out, which clears it.
  const [reason] = useState(() => user.suspensionReason ?? null);
  const signedOut = useRef(false);

  useEffect(() => {
    if (isAuthed && !signedOut.current) {
      signedOut.current = true;
      void signOut();
    }
  }, [isAuthed, signOut]);

  return (
    <div className="screen">
      <div className="screen-scroll page-pad col gap-16" style={{ paddingTop: 72, paddingBottom: 48, alignItems: "center", textAlign: "center" }}>
        <div
          aria-hidden="true"
          style={{ width: 72, height: 72, borderRadius: 24, background: "var(--red-500)", display: "flex", alignItems: "center", justifyContent: "center" }}
        >
          <AlertTriangle size={36} color="var(--white)" />
        </div>
        <h1 className="h1">{t("suspended_title")}</h1>
        <p className="muted" style={{ maxWidth: 340, lineHeight: 1.5 }}>{t("suspended_desc")}</p>
        {reason && (
          <div className="card" style={{ maxWidth: 340, width: "100%", textAlign: "left" }}>
            <div className="tiny semi muted">{t("suspended_reason")}</div>
            <div className="small" style={{ marginTop: 4 }}>{reason}</div>
          </div>
        )}
        <p className="small" style={{ maxWidth: 340, lineHeight: 1.5 }}>
          {t("suspended_contact")} <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </p>
        <Link to="/legal" className="tiny muted">{t("suspended_policies")}</Link>
      </div>
    </div>
  );
}
