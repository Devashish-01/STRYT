import { useState } from "react";

/** Asks for the reason before an account is suspended; the reason is shown to the person on the suspended screen. */
export function SuspendAccountSheet({ name, onCancel, onConfirm }: { name: string; onCancel: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <div className="overlay" data-back-close onClick={onCancel}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="suspend-title">
        <div className="sheet-grab" />
        <h3 id="suspend-title" className="h3">Suspend {name || "this account"}?</h3>
        <p className="small muted" style={{ marginTop: 4 }}>
          They are signed out on every device and can't sign in until an admin lifts it. Their open reports are closed.
          They see the reason below.
        </p>
        <label htmlFor="suspend-reason" className="tiny semi" style={{ display: "block", marginTop: 12 }}>Reason</label>
        <textarea
          id="suspend-reason"
          className="input"
          rows={3}
          maxLength={500}
          placeholder="e.g. Repeated harassment of other members, reported several times"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          style={{ width: "100%", marginTop: 6 }}
        />
        <div className="row gap-8" style={{ marginTop: 14 }}>
          <button type="button" className="btn btn-outline grow" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn-red grow" disabled={reason.trim().length < 5} onClick={() => onConfirm(reason.trim())}>
            Suspend
          </button>
        </div>
      </div>
    </div>
  );
}
