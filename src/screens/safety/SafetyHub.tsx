import { useNavigate } from "react-router-dom";
import { AppBar, SafeImg } from "@/components/common";
import { ListSkeleton } from "@/components/states";
import { useQuery } from "@/hooks/useApi";
import { useApp } from "@/store";
import { useLiveShare } from "@/features/live-share/useLiveShare";
import { emergencyService, type ContactUser } from "@/services/engagement/emergencyService";
import { MapPin, ChevronRight, Users, X, Shield } from "@/components/Icons";
import { useI18n } from "@/lib/i18n";

/**
 * My People — start/stop sharing your live location with your emergency
 * contacts, and jump to managing them. The primary entry point is now the
 * header toggle on Home (tap = instant share/stop, long-press = here); this
 * page is the fallback control + hub, also reached from the account menu.
 */
export default function SafetyHub() {
  const nav = useNavigate();
  const { showToast } = useApp();
  const { t } = useI18n();
  const { activeShareId, busy, start, stop } = useLiveShare();

  const { data: contacts, loading } = useQuery<ContactUser[]>(
    () => emergencyService.listContacts(), []
  );
  const list = contacts ?? [];
  const sharing = !!activeShareId;

  // Previously no way to see who's actually receiving an active share, or to
  // drop just one of them — only an all-or-nothing stop (flow-completeness
  // audit, workflow 10).
  const { data: recipients, refetch: refetchRecipients } = useQuery(
    () => (sharing ? emergencyService.myShareRecipients() : Promise.resolve([])),
    [sharing],
    sharing ? "safety:share-recipients" : undefined
  );

  async function onStart() {
    if (list.length === 0) {
      nav("/safety/contacts");
      return;
    }
    try {
      // start() explains each failure itself (no contacts, no GPS fix) and returns null quietly when the
      // person declines the background-location disclosure, so only success needs a message here.
      const id = await start();
      if (id) showToast("Live location shared with My People");
    } catch (err: any) {
      showToast(err?.message || "Failed to start location sharing — try again");
    }
  }

  async function onStop() {
    try {
      await stop();
      showToast("Live location sharing stopped");
    } catch (err: any) {
      showToast(err?.message || "Failed to stop location sharing — try again");
    }
  }

  async function onRevokeRecipient(userId: string, name: string) {
    try {
      await emergencyService.revokeShareRecipient(userId);
      showToast(`Stopped sharing with ${name}`);
      refetchRecipients();
    } catch {
      showToast("Couldn't update — try again");
    }
  }

  return (
    <div className="screen">
      <AppBar title="My People" onBack={() => nav(-1)} />

      <div className="screen-scroll page-pad col gap-16 scroll-pad-end" style={{ paddingTop: 16 }}>
        {/* Hero: the big share control */}
        <div
          className="card"
          style={{
            padding: 20, textAlign: "center",
            background: sharing
              ? "linear-gradient(160deg, var(--accent-500), var(--pink-500))"
              : "linear-gradient(160deg, var(--brand-500), var(--brand-700))",
            color: "#fff",
          }}
        >
          <div style={{
            width: 60, height: 60, borderRadius: "50%", margin: "0 auto 12px",
            background: "rgba(255,255,255,0.16)", display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <MapPin size={28} color="#fff" />
          </div>
          <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 4 }}>
            {sharing ? "You're sharing live location" : "Share your live location"}
          </div>
          <div style={{ fontSize: 13, opacity: 0.85, lineHeight: 1.5, marginBottom: 18 }}>
            {sharing
              ? "My People can follow you on the map even if STRYT is in the background — until you stop."
              : "Sharing continues in the background with a notification. Tip: tap My People on Home to share instantly — hold it to open this hub."}
          </div>
          <button
            onClick={() => void (sharing ? onStop() : onStart())}
            disabled={busy}
            style={{
              width: "100%", padding: "14px", borderRadius: 14, border: "none",
              background: "#fff", color: sharing ? "var(--pink-600)" : "var(--brand-700)",
              fontWeight: 800, fontSize: 15, cursor: busy ? "default" : "pointer", opacity: busy ? 0.7 : 1,
            }}
          >
            {busy ? "…" : sharing ? "Stop sharing" : "Start sharing"}
          </button>
        </div>

        {/* Who's currently receiving this share — per-person stop, not just
            all-or-nothing. */}
        {sharing && (recipients ?? []).length > 0 && (
          <div className="card" style={{ padding: 14 }}>
            <div className="small semi muted" style={{ marginBottom: 10 }}>Sharing with</div>
            <div className="col gap-8">
              {(recipients ?? []).map((r) => (
                <div key={r.userId} className="row gap-10 center-v">
                  <SafeImg src={r.avatar ?? undefined} variant="avatar" style={{ width: 34, height: 34 }} />
                  <span className="small grow ellipsis">{r.name}</span>
                  <button
                    className="btn btn-block btn-sm"
                    style={{ width: "auto", padding: "6px 10px", background: "none", color: "var(--red-600)" }}
                    onClick={() => onRevokeRecipient(r.userId, r.name)}
                  >
                    <X size={13} /> Stop
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Contacts summary → manage */}
        <button
          className="card row gap-12"
          onClick={() => nav("/safety/contacts")}
          style={{ alignItems: "center", padding: 14, textAlign: "left", width: "100%", cursor: "pointer" }}
        >
          <div style={{
            width: 40, height: 40, borderRadius: 12, background: "var(--brand-50)",
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
          }}>
            <Users size={20} color="var(--brand-600)" />
          </div>
          <div className="grow">
            <div className="semi">Emergency contacts</div>
            <div className="tiny muted">
              {loading ? "Loading…" : list.length === 0 ? "None yet — add someone you trust" : `${list.length} contact${list.length > 1 ? "s" : ""}`}
            </div>
          </div>
          <ChevronRight size={18} color="var(--ink-400)" />
        </button>

        {/* Avatar row preview */}
        {loading ? (
          <ListSkeleton />
        ) : list.length > 0 && (
          <div className="row gap-8" style={{ flexWrap: "wrap" }}>
            {list.map((c) => (
              <div key={c.id} className="col center" style={{ gap: 6, width: 76 }}>
                <SafeImg src={c.avatar} variant="avatar" className="avatar" style={{ width: 52, height: 52, border: "2px solid var(--surface)", boxShadow: "var(--shadow-sm)" }} />
                <span className="tiny semi" style={{ textAlign: "center", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 72, color: "var(--ink-700)" }}>{c.name}</span>
              </div>
            ))}
          </div>
        )}

        <div className="card row gap-10" style={{ padding: 12, alignItems: "flex-start", background: "var(--ink-50)" }}>
          <Shield size={16} color="var(--ink-600)" style={{ flexShrink: 0, marginTop: 2 }} />
          <p className="tiny muted" style={{ margin: 0, lineHeight: 1.5 }}>{t("safety_emergency_note")}</p>
        </div>
      </div>
    </div>
  );
}
