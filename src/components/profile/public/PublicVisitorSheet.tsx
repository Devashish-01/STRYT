import { Ban, ChevronRight, Flag, Share2 } from "@/components/Icons";
import AccessibleSheet from "@/components/ui/AccessibleSheet";
import { useI18n } from "@/lib/i18n";

export default function PublicVisitorSheet({
  isOpen,
  onClose,
  targetName,
  blocked,
  busyBlock,
  onOpenShare,
  onToggleBlock,
  onOpenReport,
}: {
  isOpen: boolean;
  onClose: () => void;
  targetName: string;
  blocked: boolean;
  busyBlock: boolean;
  onOpenShare: () => void;
  onToggleBlock: () => void;
  onOpenReport: () => void;
}) {
  const { t } = useI18n();

  return (
    <AccessibleSheet isOpen={isOpen} onClose={onClose} title={targetName}>
      <div className="pf-menu-list" style={{ marginBottom: 8 }}>
        <button
          type="button"
          className="pf-menu-row"
          onClick={() => {
            onClose();
            onOpenShare();
          }}
        >
          <span className="pf-menu-icon"><Share2 size={17} /></span>
          <span className="semi small grow" style={{ textAlign: "left" }}>{t("prof_ig_share")}</span>
          <ChevronRight size={16} color="var(--ink-300)" />
        </button>

        <button
          type="button"
          className="pf-menu-row"
          disabled={busyBlock}
          onClick={() => {
            onClose();
            onToggleBlock();
          }}
        >
          <span className="pf-menu-icon"><Ban size={17} /></span>
          <span className="semi small grow" style={{ textAlign: "left" }}>
            {blocked ? t("pub_ig_unblock_user") : t("pub_ig_block_user")}
          </span>
          <ChevronRight size={16} color="var(--ink-300)" />
        </button>

        <button
          type="button"
          className="pf-menu-row pf-menu-row--danger"
          onClick={() => {
            onClose();
            onOpenReport();
          }}
        >
          <span className="pf-menu-icon"><Flag size={17} color="var(--red-600)" /></span>
          <span className="semi small grow" style={{ textAlign: "left" }}>
            {t("pub_ig_report_user")}
          </span>
          <ChevronRight size={16} color="var(--ink-300)" />
        </button>
      </div>
    </AccessibleSheet>
  );
}
