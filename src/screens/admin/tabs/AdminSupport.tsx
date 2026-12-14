import { useState } from "react";
import { EmptyState } from "@/components/common";
import { adminService, type AdminSupportTicket } from "@/services/core/adminService";
import { useQueryWithRealtime } from "@/hooks/useApi";
import { ListSkeleton, ErrorView } from "@/components/states";
import { errorMessage } from "@/lib/errorMessage";
import { useApp } from "@/store";

// Only a plain address goes into a mailto link, so a crafted one cannot add headers such as bcc.
const PLAIN_EMAIL = /^[^\s?&#,;]+@[^\s?&#,;]+$/;

export function AdminSupport() {
  const { data, loading, error, refetch } = useQueryWithRealtime(() => adminService.supportTickets(), "support_tickets", [], undefined, "admin:support-tickets");
  const { showToast } = useApp();
  const [showClosed, setShowClosed] = useState(false);

  async function close(id: string, status: AdminSupportTicket["status"]) {
    try {
      await adminService.resolveSupportTicket(id, status);
      showToast(status === "RESOLVED" ? "Marked resolved" : "Dismissed");
      refetch();
    } catch (e) {
      showToast(errorMessage(e, "Failed to update the ticket"));
    }
  }

  const tickets = data ?? [];
  const open = tickets.filter((t) => t.status === "OPEN" || t.status === "REVIEWING");
  const items = showClosed ? tickets.filter((t) => !open.includes(t)) : open;

  return (
    <div className="page-pad col gap-12">
      <div className="row gap-8">
        <button type="button" className={`chip ${showClosed ? "" : "active"}`} onClick={() => setShowClosed(false)}>Open ({open.length})</button>
        <button type="button" className={`chip ${showClosed ? "active" : ""}`} onClick={() => setShowClosed(true)}>Closed ({tickets.length - open.length})</button>
      </div>

      {loading && <ListSkeleton count={3} />}
      {!loading && error && <ErrorView error={error} onRetry={refetch} />}
      {!loading && !error && items.length === 0 && <EmptyState emoji="✉️" title="No tickets" text="Messages sent from Help & Support appear here." />}
      {!loading && !error && items.map((t) => (
        <div key={t.id} className="card">
          <div className="row between">
            <span className="badge badge-gray">{t.category}</span>
            <span className="tiny muted">{t.time}</span>
          </div>
          <div className="semi" style={{ marginTop: 8 }}>{t.subject}</div>
          <p className="small" style={{ marginTop: 4, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{t.message}</p>
          <div className="tiny muted" style={{ marginTop: 6, overflowWrap: "anywhere" }}>{t.userName} · {t.email}</div>
          <div className="row gap-8" style={{ marginTop: 12 }}>
            {PLAIN_EMAIL.test(t.email) && (
              <a className="btn btn-outline grow btn-sm" href={`mailto:${t.email}?subject=${encodeURIComponent(`Re: ${t.subject}`)}`}>Reply</a>
            )}
            {(t.status === "OPEN" || t.status === "REVIEWING") && (
              <>
                <button type="button" className="btn btn-outline grow btn-sm" onClick={() => close(t.id, "DISMISSED")}>Dismiss</button>
                <button type="button" className="btn btn-sm grow" style={{ background: "var(--green-500)", color: "#fff" }} onClick={() => close(t.id, "RESOLVED")}>Mark resolved</button>
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
