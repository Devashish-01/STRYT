import { Bell, Bookmark, ChevronRight, Flag, Share2 } from "@/components/Icons";
import AccessibleSheet from "@/components/ui/AccessibleSheet";
import { useI18n } from "@/lib/i18n";

export default function StorefrontMoreSheet({
  isOpen,
  onClose,
  title,
  onShare,
  onAddToList,
  notifyOption,
  reportLabel,
  onReport,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  onShare?: () => void;
  onAddToList?: () => void;
  notifyOption?: { active: boolean; onToggle: () => void };
  reportLabel?: string;
  onReport?: () => void;
}) {
  const { t } = useI18n();

  return (
    <AccessibleSheet isOpen={isOpen} onClose={onClose} title={title}>
      <div className="pf-menu-list" style={{ marginBottom: 8 }}>
        {onShare && (
          <button
            type="button"
            className="pf-menu-row"
            onClick={() => {
              onClose();
              onShare();
            }}
          >
            <span className="pf-menu-icon"><Share2 size={17} /></span>
            <span className="semi small grow" style={{ textAlign: "left" }}>{t("share_word")}</span>
            <ChevronRight size={16} color="var(--ink-300)" />
          </button>
        )}

        {onAddToList && (
          <button
            type="button"
            className="pf-menu-row"
            onClick={() => {
              onClose();
              onAddToList();
            }}
          >
            <span className="pf-menu-icon"><Bookmark size={17} /></span>
            <span className="semi small grow" style={{ textAlign: "left" }}>{t("save_word")}</span>
            <ChevronRight size={16} color="var(--ink-300)" />
          </button>
        )}

        {notifyOption && (
          <button
            type="button"
            className="pf-menu-row"
            onClick={() => {
              onClose();
              notifyOption.onToggle();
            }}
          >
            <span className="pf-menu-icon">
              <Bell size={17} weight={notifyOption.active ? "fill" : "regular"} />
            </span>
            <span className="semi small grow" style={{ textAlign: "left" }}>
              {notifyOption.active ? t("alerts_on") : t("notify_me")}
            </span>
            <ChevronRight size={16} color="var(--ink-300)" />
          </button>
        )}

        {onReport && reportLabel && (
          <button
            type="button"
            className="pf-menu-row pf-menu-row--danger"
            onClick={() => {
              onClose();
              onReport();
            }}
          >
            <span className="pf-menu-icon"><Flag size={17} color="var(--red-600)" /></span>
            <span className="semi small grow" style={{ textAlign: "left" }}>{reportLabel}</span>
            <ChevronRight size={16} color="var(--ink-300)" />
          </button>
        )}
      </div>
    </AccessibleSheet>
  );
}
