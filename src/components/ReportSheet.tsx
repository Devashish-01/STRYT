import { useState } from "react";
import { Flag } from "@/components/Icons";
import { useApp } from "@/store";
import type { BookmarkTarget } from "@/types";
import { adminService } from "@/services/core/adminService";
import { useI18n } from "@/lib/i18n";

const reasons = [
  ["SPAM", "Spam or misleading"],
  ["SCAM", "Looks like a scam"],
  ["OFFENSIVE", "Offensive content"],
  ["FAKE", "Fake listing"],
  ["WRONG_CATEGORY", "Wrong category"],
  ["OTHER", "Something else"],
];

export default function ReportSheet({
  targetType,
  targetId,
  name,
  onClose,
}: {
  targetType: BookmarkTarget | "PROPOSAL" | "USER" | "POST" | "RATING" | "COMMENT" | "QUESTION" | "STORY";
  targetId: string;
  name: string;
  onClose: () => void;
}) {
  const { showToast } = useApp();
  const { t } = useI18n();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" />
        <div className="row gap-8" style={{ marginBottom: 4 }}>
          <Flag size={20} color="var(--red-500)" />
          <h3 className="bold h2">Report {name}</h3>
        </div>
        <p className="small muted" style={{ marginBottom: 14 }}>
          Your report is anonymous and goes to our moderation team.
        </p>

        <div className="col gap-8">
          {reasons.map(([val, label]) => (
            <button
              key={val}
              className="row between"
              style={{
                padding: "13px 14px",
                borderRadius: 12,
                border: reason === val ? "2px solid var(--brand-600)" : "1.5px solid var(--ink-200)",
                background: reason === val ? "var(--brand-50)" : "#fff",
                textAlign: "left",
              }}
              onClick={() => setReason(val)}
            >
              <span className="semi small">{label}</span>
              <span
                style={{
                  width: 18, height: 18, borderRadius: "50%",
                  border: reason === val ? "5px solid var(--brand-600)" : "2px solid var(--ink-300)",
                }}
              />
            </button>
          ))}
        </div>

        <textarea
          className="input"
          style={{ marginTop: 12, minHeight: 70 }}
          placeholder="Add details (optional)"
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />

        <button
          className="btn btn-block"
          style={{ marginTop: 14, background: reason ? "var(--red-500)" : "var(--ink-200)", color: "#fff" }}
          disabled={!reason || submitting}
          onClick={async () => {
            if (submitting) return;
            setSubmitting(true);
            try {
              await adminService.submitReport({
                targetType,
                targetId,
                targetName: name,
                reason: reason!,
                details,
              });
              showToast("Report submitted. Thank you.");
            } catch (err: any){
              // One open report per person per item (20260990): a second tap is a duplicate, not a failure.
              if ((err as { code?: string } | null)?.code === "23505") {
                showToast(t("report_already_submitted"));
              } else {
                console.error("Error submitting report:", err);
                showToast("Error submitting report. Try again.");
              }
            }
            setSubmitting(false);
            onClose();
          }}
        >
          Submit report
        </button>
      </div>
    </div>
  );
}
