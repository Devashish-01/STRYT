import AiAdmin from "@/features/ai/AiAdmin";
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AppBar } from "@/components/common";
import { adminService } from "@/services/core/adminService";
import { Shield } from "@/components/Icons";
import { useApp } from "@/store";
import { errorMessage } from "@/lib/errorMessage";
import type { Tab } from "./types";

import { AdminAccount } from "./tabs/AdminAccount";
import { AdminPlans } from "./tabs/AdminPlans";
import { AdminDashboard } from "./tabs/AdminDashboard";
import { AdminQueue } from "./tabs/AdminQueue";
import { AdminVerificationQueue } from "./tabs/AdminVerificationQueue";
import { AdminLocationChanges } from "./tabs/AdminLocationChanges";
import { AdminReports } from "./tabs/AdminReports";
import { AdminBugs } from "./tabs/AdminBugs";
import { AdminSupport } from "./tabs/AdminSupport";
import { AdminDisputes } from "./tabs/AdminDisputes";
import { AdminAppeals } from "./tabs/AdminAppeals";
import { AdminProfiles } from "./tabs/AdminProfiles";
import { AdminDeliveries } from "./tabs/AdminDeliveries";

const TABS: [Tab, string][] = [
  ["dashboard", "Overview"],
  ["plans", "Product & Plans"],
  ["queue", "Queue"],
  ["verification", "Verification"],
  ["location", "Location changes"],
  ["disputes", "Disputes"],
  ["appeals", "Appeals"],
  ["reports", "Reports"],
  ["bugs", "Bugs"],
  ["support", "Support"],
  ["profiles", "Profiles"],
  ["deliveries", "Deliveries"],
  ["account", "Account"],
];

export default function AdminPanel() {
  const nav = useNavigate();
  const { user, showToast, refreshUser } = useApp();
  const [tab, setTab] = useState<Tab>("dashboard");
  const [claiming, setClaiming] = useState(false);
  const tabListRef = useRef<HTMLDivElement>(null);

  const isAdmin =
    (user.roles as string[]).includes("admin") ||
    (user.roles as string[]).includes("super_admin");

  useEffect(() => {
    const btn = tabListRef.current?.querySelector<HTMLButtonElement>(`#admin-tab-${tab}`);
    btn?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  }, [tab]);

  function handleKeyDown(e: React.KeyboardEvent) {
    const currentIndex = TABS.findIndex(([t]) => t === tab);
    if (currentIndex === -1) return;
    let nextIndex = currentIndex;
    if (e.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = TABS.length - 1;
    } else {
      return;
    }
    e.preventDefault();
    const nextTab = TABS[nextIndex][0];
    setTab(nextTab);
    const btn = tabListRef.current?.querySelector<HTMLButtonElement>(`#admin-tab-${nextTab}`);
    btn?.focus();
  }

  async function claimFirstAdmin() {
    setClaiming(true);
    try {
      await adminService.claimFirstAdmin("admin");
      showToast("Admin access granted — welcome!");
      // Re-fetch the profile so the new admin role flows into the store and the
      // panel re-renders in place — no jarring full-page reload.
      await refreshUser();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't claim admin access."));
    } finally {
      setClaiming(false);
    }
  }

  if (!isAdmin) {
    return (
      <div className="screen">
        <div className="screen-scroll col center page-pad" style={{ paddingTop: 100, textAlign: "center" }}>
          <div style={{ width: 80, height: 80, borderRadius: 20, background: "var(--ink-200)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Shield size={40} color="var(--red-600)" />
          </div>
          <h1 className="bold h1" style={{ marginTop: 20 }}>Access Denied</h1>
          <p className="muted small" style={{ marginTop: 8 }}>Only verified administrators can access this console.</p>

          <div className="col gap-8" style={{ marginTop: 24, width: "100%", maxWidth: 280 }}>
            <button className="btn btn-primary" onClick={() => nav("/admin/login")}>
              Sign in as admin
            </button>
            {import.meta.env.DEV && (
              <>
                <button className="btn btn-outline" disabled={claiming} onClick={claimFirstAdmin}>
                  {claiming ? "Claiming…" : "Claim first-admin access (dev only)"}
                </button>
                <p className="tiny muted" style={{ lineHeight: 1.5 }}>
                  Dev builds only — bootstrap production admins out-of-band before launch.
                </p>
              </>
            )}
          </div>

          <button className="btn btn-dark" style={{ marginTop: 16, width: "100%", maxWidth: 200 }} onClick={() => nav("/home")}>Back to Home</button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <AppBar title="Admin Console" subtitle="Moderation & ops" onBack={() => nav("/profile")} />
      <div
        ref={tabListRef}
        role="tablist"
        aria-label="Admin console sections"
        onKeyDown={handleKeyDown}
        className="row chip-fade"
        style={{ borderBottom: "1px solid var(--line)", background: "var(--surface)", overflowX: "auto" }}
      >
        {TABS.map(([t, label]) => {
          const selected = tab === t;
          return (
            <button
              key={t}
              id={`admin-tab-${t}`}
              role="tab"
              aria-selected={selected}
              aria-controls={`admin-panel-${t}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTab(t)}
              className="semi"
              style={{
                flex: "1 0 auto",
                padding: "12px 14px",
                fontSize: 13.5,
                color: selected ? "var(--brand-700)" : "var(--ink-500)",
                borderBottom: selected ? "2.5px solid var(--brand-700)" : "2.5px solid transparent",
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
      <div
        className="screen-scroll"
        role="tabpanel"
        id={`admin-panel-${tab}`}
        aria-labelledby={`admin-tab-${tab}`}
      >
        {tab === "dashboard" && <>{import.meta.env.VITE_STRYT_AI === "true" && <AiAdmin />}<AdminDashboard /></>}
        {tab === "queue" && <AdminQueue />}
        {tab === "verification" && <AdminVerificationQueue />}
        {tab === "location" && <AdminLocationChanges />}
        {tab === "disputes" && <AdminDisputes />}
        {tab === "appeals" && <AdminAppeals />}
        {tab === "reports" && <AdminReports />}
        {tab === "bugs" && <AdminBugs />}
        {tab === "support" && <AdminSupport />}
        {tab === "profiles" && <AdminProfiles />}
        {tab === "deliveries" && <AdminDeliveries />}
        {tab === "account" && <AdminAccount />}
        {tab === "plans" && <AdminPlans userId={user.id} />}
      </div>
    </div>
  );
}
