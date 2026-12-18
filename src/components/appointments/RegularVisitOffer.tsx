import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Repeat } from "@/components/Icons";
import RegularVisitSheet from "@/components/appointments/RegularVisitSheet";
import { useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { visitPlanService, type VisitTargetType } from "@/services/engagement/visitPlanService";

type Props = {
  targetType: VisitTargetType;
  targetId: string;
  targetName: string;
  services?: { id: string; name: string }[];
  disabled?: boolean;
};

/** On a seller's profile: "Takes regular visits" with the request sheet. Renders nothing while the seller doesn't offer them. */
export default function RegularVisitOffer({ targetType, targetId, targetName, services, disabled }: Props) {
  const nav = useNavigate();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const { data } = useQuery(() => visitPlanService.getSettings(targetType, targetId), [targetType, targetId], `visit-settings:${targetType}:${targetId}`);
  if (!data?.enabled) return null;

  return (
    <>
      <div className="card row gap-12 center-v" style={{ padding: "12px 14px", border: "1px solid var(--brand-200)", background: "var(--brand-50)" }}>
        <Repeat size={22} color="var(--brand-700)" />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="semi small">{t("rv_offer_badge")}</div>
          <div className="tiny muted">{data.note || t("rv_offer_badge_hint")}</div>
        </div>
        <button type="button" className="btn btn-green btn-sm" disabled={disabled} onClick={() => setOpen(true)}>
          {t("rv_request_cta")}
        </button>
      </div>
      {open && (
        <RegularVisitSheet
          targetType={targetType}
          targetId={targetId}
          targetName={targetName}
          services={services}
          sellerNote={data.note}
          onDone={() => { setOpen(false); nav("/visits"); }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
