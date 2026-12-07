import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Copy,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Users,
  Wallet,
  Wrench,
  X,
} from "@/components/Icons";
import { AppBar, EmptyState, PullToRefreshIndicator } from "@/components/common";
import { ErrorView, Skeleton } from "@/components/states";
import { PaymentStatusCard } from "@/components/PaymentStatusCard";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";
import ManageNav from "./ManageNav";
import PgSetupPanel from "@/components/business/PgSetupPanel";
import { useBusinessConsoleData } from "@/features/business-home/businessConsoleData";
import { invalidateQueryCacheByPrefix, useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useMessageUser } from "@/hooks/useMessageUser";
import { pgService, currentBillingMonth } from "@/services/marketplace/pgService";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { copyText } from "@/lib/clipboard";
import { errorMessage } from "@/lib/errorMessage";
import { inr } from "@/lib/format";
import { haptics } from "@/lib/haptics";
import type { PgRentDue, PgResident, PgResidentStatus, PgTicket } from "@/types";

type TabKey = "residents" | "rent" | "issues" | "setup";
type ResidentFilter = "ALL" | PgResidentStatus;

function parseTab(raw: string | null): TabKey {
  if (raw === "rent" || raw === "issues" || raw === "setup") return raw;
  return "residents";
}

function residentStatusBadge(status: PgResidentStatus, t: (k: string) => string) {
  if (status === "ACTIVE") return { cls: "badge-green", label: t("pg_status_active") };
  if (status === "NOTICE") return { cls: "badge-amber", label: t("pg_status_notice") };
  return { cls: "badge-gray", label: t("pg_status_moved") };
}

function ticketStatusBadge(status: PgTicket["status"]) {
  if (status === "RESOLVED") return { cls: "badge-green", label: "Resolved" };
  if (status === "IN_PROGRESS") return { cls: "badge-blue", label: "In progress" };
  return { cls: "badge-amber", label: "Open" };
}

export default function PgResidentsManager() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const { showToast } = useApp();
  const { t, tf } = useI18n();
  const messageUser = useMessageUser();
  const { shop: { data: business, refetch: refetchBusiness } } = useBusinessConsoleData();

  const [tab, setTab] = useState<TabKey>(() => parseTab(params.get("tab")));
  useEffect(() => {
    setTab(parseTab(params.get("tab")));
  }, [params]);

  function selectTab(next: TabKey) {
    setTab(next);
    const copy = new URLSearchParams(params);
    if (next === "residents") copy.delete("tab");
    else copy.set("tab", next);
    setParams(copy, { replace: true });
  }

  const [billingMonth, setBillingMonth] = useState(() => currentBillingMonth());
  const [resFilter, setResFilter] = useState<ResidentFilter>("ACTIVE");
  const [query, setQuery] = useState("");

  const {
    data: residentsData,
    loading: residentsLoading,
    error: residentsError,
    refetch: refetchResidents,
  } = useQueryWithRealtime(
    () => pgService.listResidents(id),
    "pg_residents",
    [id],
    `business_id=eq.${id}`,
    `pg:${id}:residents`,
  );

  const {
    data: duesData,
    loading: duesLoading,
    error: duesError,
    refetch: refetchDues,
  } = useQueryWithRealtime(
    () => pgService.listRentDues(id, billingMonth),
    "pg_rent_dues",
    [id, billingMonth],
    `business_id=eq.${id}`,
    `pg:${id}:dues:${billingMonth}`,
  );

  const {
    data: ticketsData,
    loading: ticketsLoading,
    error: ticketsError,
    refetch: refetchTickets,
  } = useQueryWithRealtime(
    () => pgService.listTickets(id),
    "pg_tickets",
    [id],
    `business_id=eq.${id}`,
    `pg:${id}:tickets`,
  );

  const { containerRef, pullDistance, refreshing, threshold } = usePullToRefresh<HTMLDivElement>(async () => {
    refetchResidents();
    refetchDues();
    refetchTickets();
  });

  // Resident form sheet
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PgResident | null>(null);
  const [resName, setResName] = useState("");
  const [resPhone, setResPhone] = useState("");
  const [roomLabel, setRoomLabel] = useState("");
  const [bedLabel, setBedLabel] = useState("");
  const [monthlyRent, setMonthlyRent] = useState("");
  const [depositAmount, setDepositAmount] = useState("");
  const [dueDay, setDueDay] = useState("5");
  const [catalogItemId, setCatalogItemId] = useState("");
  const [inviteAlias, setInviteAlias] = useState("");
  const [notes, setNotes] = useState("");
  const [savingResident, setSavingResident] = useState(false);

  // Extra due form sheet
  const [extraOpen, setExtraOpen] = useState(false);
  const [extraResidentId, setExtraResidentId] = useState("");
  const [extraTitle, setExtraTitle] = useState("");
  const [extraAmount, setExtraAmount] = useState("");
  const [savingExtra, setSavingExtra] = useState(false);

  // Action busy flags
  const [generatingRent, setGeneratingRent] = useState(false);
  const [busyDueId, setBusyDueId] = useState<string | null>(null);
  const [busyResidentId, setBusyResidentId] = useState<string | null>(null);
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);

  const residents = useMemo(() => residentsData ?? [], [residentsData]);
  const dues = useMemo(() => duesData ?? [], [duesData]);
  const tickets = useMemo(() => ticketsData ?? [], [ticketsData]);

  const activeResidents = useMemo(
    () => residents.filter((r) => r.status === "ACTIVE" || r.status === "NOTICE"),
    [residents],
  );
  const collectedTotal = useMemo(
    () => dues.filter((d) => d.status === "PAID").reduce((s, d) => s + d.amount, 0),
    [dues],
  );
  const pendingClaims = useMemo(
    () => dues.filter((d) => d.status === "PENDING_CONFIRM"),
    [dues],
  );
  const unpaidDues = useMemo(
    () => dues.filter((d) => d.status === "UNPAID"),
    [dues],
  );
  const settledDues = useMemo(
    () => dues.filter((d) => d.status === "PAID" || d.status === "WAIVED"),
    [dues],
  );
  const openTicketsCount = useMemo(
    () => tickets.filter((tk) => tk.status !== "RESOLVED").length,
    [tickets],
  );

  const filteredResidents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return residents.filter((r) => {
      if (resFilter !== "ALL" && r.status !== resFilter) return false;
      if (!q) return true;
      return (
        r.residentName.toLowerCase().includes(q) ||
        r.roomLabel.toLowerCase().includes(q) ||
        r.residentPhone.includes(q)
      );
    });
  }, [residents, resFilter, query]);

  const roomTiers = business?.catalog ?? [];
  const tierOccupiedCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of activeResidents) {
      if (r.catalogItemId) counts.set(r.catalogItemId, (counts.get(r.catalogItemId) ?? 0) + 1);
    }
    return counts;
  }, [activeResidents]);

  function openAddResident() {
    setEditing(null);
    setResName("");
    setResPhone("");
    setRoomLabel("");
    setBedLabel("");
    setMonthlyRent("");
    setDepositAmount(
      business?.stayProfile?.defaultDepositAmount != null
        ? String(business.stayProfile.defaultDepositAmount)
        : "",
    );
    setDueDay(String(business?.stayProfile?.defaultDueDay ?? 5));
    setCatalogItemId("");
    setInviteAlias("");
    setNotes("");
    setFormOpen(true);
  }

  function openEditResident(r: PgResident) {
    setEditing(r);
    setResName(r.residentName);
    setResPhone(r.residentPhone);
    setRoomLabel(r.roomLabel);
    setBedLabel(r.bedLabel ?? "");
    setMonthlyRent(String(r.monthlyRent));
    setDepositAmount(String(r.depositAmount ?? 0));
    setDueDay(String(r.dueDay ?? 5));
    setCatalogItemId(r.catalogItemId ?? "");
    setInviteAlias("");
    setNotes(r.notes ?? "");
    setFormOpen(true);
  }

  async function saveResident(e: React.FormEvent) {
    e.preventDefault();
    if (savingResident) return;
    const rentNum = Number(monthlyRent);
    if (!resName.trim() || !resPhone.trim() || !roomLabel.trim() || Number.isNaN(rentNum) || rentNum < 0) {
      showToast("Fill name, mobile, room and monthly rent");
      return;
    }
    setSavingResident(true);
    try {
      await pgService.upsertResident({
        businessId: id,
        residentId: editing?.id,
        residentName: resName.trim(),
        residentPhone: resPhone.trim(),
        roomLabel: roomLabel.trim(),
        bedLabel: bedLabel.trim() || undefined,
        monthlyRent: rentNum,
        depositAmount: Number(depositAmount || 0),
        dueDay: Number(dueDay || 5),
        catalogItemId: catalogItemId || undefined,
        inviteAlias: inviteAlias.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      haptics.success();
      showToast(t("pg_resident_saved"));
      setFormOpen(false);
      invalidateQueryCacheByPrefix(`pg:${id}:`);
      refetchResidents();
    } catch (err) {
      showToast(errorMessage(err, "Couldn't save resident"));
    } finally {
      setSavingResident(false);
    }
  }

  async function changeResidentStatus(r: PgResident, nextStatus: PgResidentStatus) {
    setBusyResidentId(r.id);
    try {
      await pgService.updateResidentStatus(r.id, nextStatus);
      haptics.selection();
      showToast(t("pg_status_updated"));
      invalidateQueryCacheByPrefix(`pg:${id}:`);
      refetchResidents();
    } catch (err) {
      showToast(errorMessage(err, "Couldn't update status"));
    } finally {
      setBusyResidentId(null);
    }
  }

  async function generateRent() {
    if (generatingRent) return;
    setGeneratingRent(true);
    try {
      const res = await pgService.generateMonthlyRent(id, billingMonth);
      haptics.success();
      showToast(
        res.generatedCount > 0
          ? tf("pg_generated_rent_toast", { count: res.generatedCount, month: res.billingMonth })
          : tf("pg_generated_none_toast", { month: res.billingMonth }),
      );
      invalidateQueryCacheByPrefix(`pg:${id}:`);
      refetchDues();
    } catch (err) {
      showToast(errorMessage(err, "Couldn't generate monthly rent"));
    } finally {
      setGeneratingRent(false);
    }
  }

  async function saveExtraDue(e: React.FormEvent) {
    e.preventDefault();
    if (savingExtra) return;
    const amt = Number(extraAmount);
    if (!extraResidentId || !extraTitle.trim() || Number.isNaN(amt) || amt <= 0) {
      showToast("Pick a resident, label and valid amount");
      return;
    }
    setSavingExtra(true);
    try {
      await pgService.createRentDue({
        residentId: extraResidentId,
        billingMonth,
        title: extraTitle.trim(),
        amount: amt,
      });
      haptics.success();
      showToast(t("pg_extra_saved"));
      setExtraOpen(false);
      setExtraTitle("");
      setExtraAmount("");
      invalidateQueryCacheByPrefix(`pg:${id}:`);
      refetchDues();
    } catch (err) {
      showToast(errorMessage(err, "Couldn't add charge"));
    } finally {
      setSavingExtra(false);
    }
  }

  async function handleDueAction(
    due: PgRentDue,
    action: "CONFIRM" | "REJECT" | "MARK_CASH_PAID" | "MARK_UPI_PAID" | "WAIVE",
  ) {
    setBusyDueId(due.id);
    try {
      await pgService.decideRentPayment(due.id, action);
      haptics.success();
      showToast(
        action === "REJECT"
          ? t("pg_rent_rejected_toast")
          : action === "WAIVE"
            ? t("pg_rent_waived_toast")
            : t("pg_rent_confirmed_toast"),
      );
      invalidateQueryCacheByPrefix(`pg:${id}:`);
      refetchDues();
    } catch (err) {
      showToast(errorMessage(err, "Couldn't update payment"));
    } finally {
      setBusyDueId(null);
    }
  }

  async function handleTicketStatus(ticket: PgTicket, status: PgTicket["status"]) {
    setBusyTicketId(ticket.id);
    try {
      await pgService.updateTicketStatus(ticket.id, status);
      haptics.success();
      showToast(t("pg_issue_updated"));
      invalidateQueryCacheByPrefix(`pg:${id}:`);
      refetchTickets();
    } catch (err) {
      showToast(errorMessage(err, "Couldn't update issue"));
    } finally {
      setBusyTicketId(null);
    }
  }

  async function openResidentChat(r: PgResident) {
    if (!r.userId || !business) return;
    await messageUser(
      r.userId,
      {
        type: "business",
        id: business.id,
        name: business.name,
        avatar: business.coverImage || "",
        ownerUserId: business.ownerUserId,
      },
      { fromSeller: true },
    );
  }

  if (!id) {
    return (
      <div className="screen">
        <AppBar title={t("pg_title")} />
        <ErrorView error={{ code: "BAD_REQUEST", message: "Missing business ID." } as any} />
      </div>
    );
  }

  const loading = residentsLoading && !residentsData;
  const error = residentsError || duesError || ticketsError;

  return (
    <div className="screen with-nav">
      <AppBar
        title={t("pg_title")}
        subtitle={t("pg_subtitle")}
        right={(
          <button type="button" className="btn btn-primary btn-sm row gap-4 center-v" onClick={openAddResident}>
            <Plus size={15} /> {t("pg_add_resident")}
          </button>
        )}
      />

      <div className="screen-scroll" ref={containerRef}>
        <PullToRefreshIndicator pullDistance={pullDistance} refreshing={refreshing} threshold={threshold} />

        <div className="page-pad col gap-14" style={{ paddingTop: 12 }}>
          {/* Summary KPI Strip */}
          <div className="row gap-8" style={{ flexWrap: "wrap" }}>
            <div className="card grow col center" style={{ padding: "10px 8px", minWidth: 74 }}>
              <span className="tiny muted">{t("pg_stat_occupied")}</span>
              <span className="bold" style={{ fontSize: 18 }}>{activeResidents.length}</span>
            </div>
            <div className="card grow col center" style={{ padding: "10px 8px", minWidth: 88, background: "var(--green-50)", borderColor: "var(--green-200)" }}>
              <span className="tiny" style={{ color: "var(--green-700)" }}>{t("pg_stat_collected")}</span>
              <span className="bold tabular-nums" style={{ fontSize: 17, color: "var(--green-700)" }}>{inr(collectedTotal)}</span>
            </div>
            <div className="card grow col center" style={{ padding: "10px 8px", minWidth: 74, background: pendingClaims.length ? "var(--amber-50)" : undefined }}>
              <span className="tiny muted">{t("pg_stat_pending")}</span>
              <span className="bold" style={{ fontSize: 18, color: pendingClaims.length ? "var(--amber-700)" : undefined }}>{pendingClaims.length}</span>
            </div>
            <div className="card grow col center" style={{ padding: "10px 8px", minWidth: 74 }}>
              <span className="tiny muted">{t("pg_stat_unpaid")}</span>
              <span className="bold" style={{ fontSize: 18 }}>{unpaidDues.length}</span>
            </div>
          </div>
          <div className="tiny muted">{t("pg_ledger_note")}</div>

          {/* Section Switcher */}
          <div className="seg" role="tablist" aria-label={t("pg_title")} style={{ flexWrap: "wrap" }}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "residents"}
              className={tab === "residents" ? "active" : ""}
              onClick={() => selectTab("residents")}
            >
              {t("pg_tab_residents")} ({residents.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "rent"}
              className={tab === "rent" ? "active" : ""}
              onClick={() => selectTab("rent")}
            >
              {t("pg_tab_rent")}{pendingClaims.length > 0 ? ` (${pendingClaims.length})` : ""}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "issues"}
              className={tab === "issues" ? "active" : ""}
              onClick={() => selectTab("issues")}
            >
              {t("pg_tab_issues")}{openTicketsCount > 0 ? ` (${openTicketsCount})` : ""}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "setup"}
              className={tab === "setup" ? "active" : ""}
              onClick={() => selectTab("setup")}
            >
              {t("pg_tab_setup")}
            </button>
          </div>

          {error && (
            <ErrorView
              error={error}
              onRetry={() => {
                refetchResidents();
                refetchDues();
                refetchTickets();
              }}
            />
          )}

          {loading && tab !== "setup" ? (
            <div className="col gap-10">
              <Skeleton h={88} r={16} mb={0} />
              <Skeleton h={88} r={16} mb={0} />
            </div>
          ) : tab === "setup" && business ? (
            <PgSetupPanel
              business={business}
              roomTiersCount={roomTiers.length}
              photosCount={business.gallery?.length ?? (business.coverImage ? 1 : 0)}
              onSaved={() => void refetchBusiness()}
              onManagePhotos={() => nav(`/business/${id}/manage/edit-profile#photos`)}
              onManageRooms={() => nav(`/business/${id}/manage/catalog`)}
            />
          ) : tab === "residents" ? (
            <div className="col gap-12">
              {business && !business.stayProfile?.pgType && (
                <button
                  type="button"
                  className="card row between center-v gap-10"
                  style={{ padding: 12, textAlign: "left", borderColor: "var(--brand-200)", background: "var(--brand-50)" }}
                  onClick={() => selectTab("setup")}
                >
                  <div className="col" style={{ gap: 2 }}>
                    <span className="semi small" style={{ color: "var(--brand-700)" }}>{t("pg_setup_title")}</span>
                    <span className="tiny muted">{t("pg_setup_sub")}</span>
                  </div>
                  <span className="badge badge-brand">{t("pg_tab_setup")}</span>
                </button>
              )}
              <div style={{ position: "relative" }}>
                <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ink-400)" }} />
                <input
                  className="input"
                  style={{ paddingLeft: 34 }}
                  aria-label={t("pg_search_residents")}
                  placeholder={t("pg_search_residents")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Clear"
                    style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)" }}
                    onClick={() => setQuery("")}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="row gap-6" style={{ flexWrap: "wrap" }}>
                {([
                  ["ACTIVE", t("pg_filter_active")],
                  ["NOTICE", t("pg_filter_notice")],
                  ["MOVED_OUT", t("pg_filter_moved")],
                  ["ALL", t("pg_filter_all")],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`chip ${resFilter === key ? "active" : ""}`}
                    onClick={() => setResFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {filteredResidents.length === 0 ? (
                <EmptyState
                  emoji=""
                  illustration={(
                    <div style={{ width: 52, height: 52, borderRadius: 16, background: "var(--blue-100)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Users size={26} color="var(--blue-500)" />
                    </div>
                  )}
                  title={t("pg_empty_residents")}
                  text={t("pg_empty_residents_sub")}
                  compact
                  action={(
                    <button type="button" className="btn btn-primary btn-sm" onClick={openAddResident}>
                      {t("pg_add_resident")}
                    </button>
                  )}
                />
              ) : (
                <div className="col gap-10">
                  {filteredResidents.map((r) => {
                    const st = residentStatusBadge(r.status, t);
                    const busy = busyResidentId === r.id;
                    return (
                      <div key={r.id} className="card col gap-10" style={{ padding: 14 }}>
                        <div className="row between gap-10" style={{ alignItems: "flex-start" }}>
                          <div className="col" style={{ gap: 2, minWidth: 0 }}>
                            <div className="row gap-6 center-v" style={{ flexWrap: "wrap" }}>
                              <span className="bold">{r.residentName}</span>
                              <span className={`badge ${st.cls}`}>{st.label}</span>
                              {r.linkStatus === "LINKED" ? (
                                <span className="badge badge-blue">{t("pg_link_linked")}</span>
                              ) : r.linkStatus === "INVITED" ? (
                                <span className="badge badge-purple">{t("pg_link_invited")}</span>
                              ) : r.inviteCode ? (
                                <span className="badge badge-gray">{tf("pg_link_unlinked", { code: r.inviteCode })}</span>
                              ) : null}
                            </div>
                            <div className="tiny muted">
                              {tf("pg_room_label", { room: r.roomLabel })}
                              {r.bedLabel ? ` · ${r.bedLabel}` : ""} · {inr(r.monthlyRent)}/mo · Due {r.dueDay}th
                            </div>
                            <div className="tiny muted">{r.residentPhone}</div>
                          </div>

                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={t("pg_edit_resident")}
                            onClick={() => openEditResident(r)}
                          >
                            <Pencil size={16} />
                          </button>
                        </div>

                        <div className="row gap-6" style={{ flexWrap: "wrap" }}>
                          {r.linkStatus !== "LINKED" && r.inviteCode && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm row gap-4 center-v"
                              onClick={async () => {
                                await copyText(r.inviteCode!);
                                showToast(tf("pg_code_copied", { code: r.inviteCode! }));
                              }}
                            >
                              <Copy size={13} /> {t("pg_copy_code")}
                            </button>
                          )}
                          {r.userId && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm row gap-4 center-v"
                              onClick={() => void openResidentChat(r)}
                            >
                              <MessageCircle size={13} /> {t("pg_message_resident")}
                            </button>
                          )}
                          {r.status === "ACTIVE" && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={busy}
                              onClick={() => void changeResidentStatus(r, "NOTICE")}
                            >
                              {t("pg_move_notice")}
                            </button>
                          )}
                          {r.status !== "MOVED_OUT" ? (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={busy}
                              onClick={() => void changeResidentStatus(r, "MOVED_OUT")}
                            >
                              {t("pg_move_out")}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={busy}
                              onClick={() => void changeResidentStatus(r, "ACTIVE")}
                            >
                              {t("pg_reactivate")}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : tab === "rent" ? (
            <div className="col gap-12">
              <div className="card col gap-10" style={{ padding: 14 }}>
                <div className="row gap-10 center-v" style={{ flexWrap: "wrap" }}>
                  <div className="grow" style={{ minWidth: 150 }}>
                    <label htmlFor="pg-billing-month" className="tiny semi muted" style={{ display: "block", marginBottom: 4 }}>
                      Billing month
                    </label>
                    <input
                      id="pg-billing-month"
                      type="month"
                      className="input"
                      value={billingMonth}
                      onChange={(e) => setBillingMonth(e.target.value || currentBillingMonth())}
                    />
                  </div>
                  <div className="row gap-8" style={{ alignSelf: "flex-end", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm row gap-4 center-v"
                      disabled={generatingRent || activeResidents.length === 0}
                      onClick={() => void generateRent()}
                    >
                      <Wallet size={14} />
                      {generatingRent ? t("pg_generating_rent") : tf("pg_generate_rent", { month: billingMonth })}
                    </button>
                    {activeResidents.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm row gap-4 center-v"
                        onClick={() => {
                          setExtraResidentId(activeResidents[0]?.id ?? "");
                          setExtraOpen(true);
                        }}
                      >
                        <Plus size={14} /> {t("pg_add_extra_due")}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {duesLoading && !duesData ? (
                <Skeleton h={96} r={16} mb={0} />
              ) : dues.length === 0 ? (
                <EmptyState
                  emoji=""
                  illustration={(
                    <div style={{ width: 52, height: 52, borderRadius: 16, background: "var(--blue-100)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Wallet size={26} color="var(--blue-500)" />
                    </div>
                  )}
                  title={tf("pg_empty_rent", { month: billingMonth })}
                  text={tf("pg_empty_rent_sub", { month: billingMonth })}
                  compact
                />
              ) : (
                <div className="col gap-12">
                  {pendingClaims.length > 0 && (
                    <section className="col gap-8">
                      <div className="small semi muted">Waiting for confirmation ({pendingClaims.length})</div>
                      {pendingClaims.map((d) => (
                        <div key={d.id} className="col gap-6">
                          <div className="tiny semi" style={{ paddingLeft: 2 }}>
                            {d.residentName ?? "Resident"} · {tf("pg_room_label", { room: d.roomLabel ?? "-" })} · {d.title}
                          </div>
                          <PaymentStatusCard
                            paymentStatus={d.status}
                            paymentMethod={d.paymentMethod}
                            paymentAmount={d.amount}
                            paymentReference={d.reference}
                            claimantName={d.residentName ?? "Resident"}
                            viewerIsPayer={false}
                            busy={busyDueId === d.id}
                            onConfirm={() => void handleDueAction(d, "CONFIRM")}
                            onReject={() => void handleDueAction(d, "REJECT")}
                          />
                        </div>
                      ))}
                    </section>
                  )}

                  {unpaidDues.length > 0 && (
                    <section className="col gap-8">
                      <div className="small semi muted">{t("pg_stat_unpaid")} ({unpaidDues.length})</div>
                      {unpaidDues.map((d) => (
                        <div key={d.id} className="card col gap-10" style={{ padding: 14 }}>
                          <div className="row between gap-10">
                            <div className="col" style={{ gap: 2 }}>
                              <span className="bold">{d.residentName ?? "Resident"}</span>
                              <span className="tiny muted">
                                {tf("pg_room_label", { room: d.roomLabel ?? "-" })} · {d.title} · Due {d.dueDate}
                              </span>
                            </div>
                            <span className="bold tabular-nums" style={{ color: "var(--amber-700)" }}>{inr(d.amount)}</span>
                          </div>
                          <div className="row gap-6" style={{ flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="btn btn-green btn-sm"
                              disabled={busyDueId === d.id}
                              onClick={() => void handleDueAction(d, "MARK_CASH_PAID")}
                            >
                              {t("pg_mark_cash_paid")}
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={busyDueId === d.id}
                              onClick={() => void handleDueAction(d, "MARK_UPI_PAID")}
                            >
                              {t("pg_mark_upi_paid")}
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={busyDueId === d.id}
                              onClick={() => void handleDueAction(d, "WAIVE")}
                            >
                              {t("pg_waive_due")}
                            </button>
                          </div>
                        </div>
                      ))}
                    </section>
                  )}

                  {settledDues.length > 0 && (
                    <section className="col gap-8">
                      <div className="small semi muted">{t("pg_stat_collected")} ({settledDues.length})</div>
                      {settledDues.map((d) => (
                        <div key={d.id} className="card row between center-v gap-10" style={{ padding: 12 }}>
                          <div className="col" style={{ gap: 2 }}>
                            <div className="row gap-6 center-v">
                              <CheckCircle2 size={14} color="var(--green-600)" />
                              <span className="semi small">{d.residentName ?? "Resident"}</span>
                              <span className="badge badge-green">{d.status === "WAIVED" ? "Waived" : d.paymentMethod ?? "Paid"}</span>
                            </div>
                            <span className="tiny muted">
                              {tf("pg_room_label", { room: d.roomLabel ?? "-" })} · {d.title}
                            </span>
                          </div>
                          <span className="bold small tabular-nums" style={{ color: "var(--green-700)" }}>{inr(d.amount)}</span>
                        </div>
                      ))}
                    </section>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="col gap-10">
              {ticketsLoading && !ticketsData ? (
                <Skeleton h={88} r={16} mb={0} />
              ) : tickets.length === 0 ? (
                <EmptyState
                  emoji=""
                  illustration={(
                    <div style={{ width: 52, height: 52, borderRadius: 16, background: "var(--blue-100)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Wrench size={26} color="var(--blue-500)" />
                    </div>
                  )}
                  title={t("pg_empty_issues")}
                  text={t("pg_empty_issues_sub")}
                  compact
                />
              ) : (
                tickets.map((tk) => {
                  const badge = ticketStatusBadge(tk.status);
                  const busy = busyTicketId === tk.id;
                  return (
                    <div key={tk.id} className="card col gap-8" style={{ padding: 14 }}>
                      <div className="row between gap-8">
                        <div className="col" style={{ gap: 2, minWidth: 0 }}>
                          <div className="row gap-6 center-v" style={{ flexWrap: "wrap" }}>
                            <span className="bold">{tk.title}</span>
                            <span className={`badge ${badge.cls}`}>{badge.label}</span>
                            <span className="badge badge-gray">{tk.category}</span>
                          </div>
                          <span className="tiny muted">
                            {tk.residentName ?? "Resident"} · {tf("pg_room_label", { room: tk.roomLabel ?? "-" })}
                          </span>
                        </div>
                      </div>
                      {tk.description && <p className="small" style={{ margin: 0 }}>{tk.description}</p>}
                      {tk.status !== "RESOLVED" && (
                        <div className="row gap-8">
                          {tk.status === "OPEN" && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={busy}
                              onClick={() => void handleTicketStatus(tk, "IN_PROGRESS")}
                            >
                              {t("pg_issue_start")}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-green btn-sm"
                            disabled={busy}
                            onClick={() => void handleTicketStatus(tk, "RESOLVED")}
                          >
                            {t("pg_issue_resolve")}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
        <div style={{ height: 24 }} />
      </div>

      <ManageNav bizId={id} />

      <AccessibleSheet
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t("pg_edit_resident") : t("pg_add_resident")}
      >
        <form className="col gap-12" onSubmit={(e) => void saveResident(e)}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="pg-res-name">{t("pg_field_name")}</label>
            <input
              id="pg-res-name"
              className="input"
              placeholder={t("pg_field_name_ph")}
              value={resName}
              onChange={(e) => setResName(e.target.value)}
              required
            />
          </div>

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="pg-res-phone">{t("pg_field_phone")}</label>
            <input
              id="pg-res-phone"
              className="input"
              inputMode="tel"
              placeholder={t("pg_field_phone_ph")}
              value={resPhone}
              onChange={(e) => setResPhone(e.target.value)}
              required
            />
          </div>

          <div className="row gap-10">
            <div className="field grow" style={{ marginBottom: 0 }}>
              <label htmlFor="pg-res-room">{t("pg_field_room")}</label>
              <input
                id="pg-res-room"
                className="input"
                placeholder={t("pg_field_room_ph")}
                value={roomLabel}
                onChange={(e) => setRoomLabel(e.target.value)}
                required
              />
            </div>
            <div className="field grow" style={{ marginBottom: 0 }}>
              <label htmlFor="pg-res-bed">{t("pg_field_bed")}</label>
              <input
                id="pg-res-bed"
                className="input"
                placeholder={t("pg_field_bed_ph")}
                value={bedLabel}
                onChange={(e) => setBedLabel(e.target.value)}
              />
            </div>
          </div>

          <div className="row gap-10">
            <div className="field grow" style={{ marginBottom: 0 }}>
              <label htmlFor="pg-res-rent">{t("pg_field_rent")}</label>
              <input
                id="pg-res-rent"
                className="input"
                type="number"
                min={0}
                value={monthlyRent}
                onChange={(e) => setMonthlyRent(e.target.value)}
                required
              />
            </div>
            <div className="field grow" style={{ marginBottom: 0 }}>
              <label htmlFor="pg-res-deposit">{t("pg_field_deposit")}</label>
              <input
                id="pg-res-deposit"
                className="input"
                type="number"
                min={0}
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
              />
            </div>
          </div>

          <div className="row gap-10">
            <div className="field grow" style={{ marginBottom: 0 }}>
              <label htmlFor="pg-res-due-day">{t("pg_field_due_day")}</label>
              <input
                id="pg-res-due-day"
                className="input"
                type="number"
                min={1}
                max={28}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
              />
            </div>
            {roomTiers.length > 0 && (
              <div className="field grow" style={{ marginBottom: 0 }}>
                <label htmlFor="pg-res-tier">{t("pg_field_room_tier")}</label>
                <select
                  id="pg-res-tier"
                  className="input"
                  value={catalogItemId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setCatalogItemId(nextId);
                    const picked = roomTiers.find((item) => item.id === nextId);
                    if (picked && (!editing || !monthlyRent)) setMonthlyRent(String(picked.price));
                  }}
                >
                  <option value="">{t("pg_field_room_tier_none")}</option>
                  {roomTiers.map((item) => {
                    const occ = tierOccupiedCount.get(item.id) ?? 0;
                    const free = item.inventoryType === "FINITE" && item.quantity != null
                      ? Math.max(0, item.quantity - occ)
                      : null;
                    return (
                      <option key={item.id} value={item.id}>
                        {item.name} ({inr(item.price)}){free != null ? ` · ${tf("pg_tier_beds_left", { left: free })}` : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
          </div>

          {(!editing || !editing.userId) && (
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="pg-res-alias">{t("pg_field_alias")}</label>
              <input
                id="pg-res-alias"
                className="input"
                autoCapitalize="none"
                placeholder={t("pg_field_alias_ph")}
                value={inviteAlias}
                onChange={(e) => setInviteAlias(e.target.value)}
              />
            </div>
          )}

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="pg-res-notes">{t("pg_field_notes")}</label>
            <input
              id="pg-res-notes"
              className="input"
              placeholder={t("pg_field_notes_ph")}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={savingResident}>
            {savingResident ? t("pg_saving") : t("pg_save_resident")}
          </button>
        </form>
      </AccessibleSheet>

      <AccessibleSheet isOpen={extraOpen} onClose={() => setExtraOpen(false)} title={t("pg_add_extra_due")}>
        <form className="col gap-12" onSubmit={(e) => void saveExtraDue(e)}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="pg-extra-resident">{t("pg_extra_resident")}</label>
            <select
              id="pg-extra-resident"
              className="input"
              value={extraResidentId}
              onChange={(e) => setExtraResidentId(e.target.value)}
            >
              {activeResidents.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.residentName} · {tf("pg_room_label", { room: r.roomLabel })}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="pg-extra-title">{t("pg_extra_title")}</label>
            <input
              id="pg-extra-title"
              className="input"
              placeholder={t("pg_extra_title_ph")}
              value={extraTitle}
              onChange={(e) => setExtraTitle(e.target.value)}
              required
            />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="pg-extra-amount">{t("pg_extra_amount")}</label>
            <input
              id="pg-extra-amount"
              className="input"
              type="number"
              min={1}
              value={extraAmount}
              onChange={(e) => setExtraAmount(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={savingExtra}>
            {savingExtra ? t("pg_saving") : t("pg_add_extra_due")}
          </button>
        </form>
      </AccessibleSheet>
    </div>
  );
}
