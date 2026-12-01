import { useNavigate } from "react-router-dom";
import { Bell, ChevronDown, Menu, MessageSquare, Plus } from "@/components/Icons";
import type { AmbientTheme } from "@/features/ambient/useAmbientTheme";
import { useI18n } from "@/lib/i18n";

interface ProfileTopBarProps {
  handleLabel: string;
  hasSellerRole: boolean;
  ambient: AmbientTheme;
  chatUnread: number;
  notifUnread: number;
  onOpenSwitcher: () => void;
  onOpenCreate: () => void;
  onOpenMenu: () => void;
  isDesktop?: boolean;
}

export default function ProfileTopBar({
  handleLabel,
  hasSellerRole,
  ambient,
  chatUnread,
  notifUnread,
  onOpenSwitcher,
  onOpenCreate,
  onOpenMenu,
  isDesktop = false,
}: ProfileTopBarProps) {
  const nav = useNavigate();
  const { t } = useI18n();

  return (
    <header className={isDesktop ? "pf-topbar pf-topbar--desktop" : "pf-topbar"}>
      <div className="pf-topbar-inner">
        <button
          type="button"
          className="pf-handle-btn"
          aria-label={t("prof_ig_switch_hat_aria")}
          onClick={onOpenSwitcher}
        >
          <span className="pf-handle-text ellipsis">{handleLabel}</span>
          {hasSellerRole && <span className="pf-handle-dot" aria-hidden="true" />}
          <ChevronDown size={14} color="var(--ink-600)" style={{ flexShrink: 0 }} />
        </button>

        {isDesktop && (
          <span className="pf-topbar-ambient tiny ellipsis">
            {ambient.greeting} · {ambient.ambientSubtitle.toLowerCase()}
          </span>
        )}

        <div className="pf-topbar-actions">
          <button
            type="button"
            className="icon-btn pf-top-icon-btn"
            aria-label={t("prof_ig_create_aria")}
            onClick={onOpenCreate}
          >
            <Plus size={18} />
          </button>
          <button
            type="button"
            className="icon-btn pf-top-icon-btn"
            style={{ position: "relative" }}
            aria-label={t("messages_header")}
            onClick={() => nav("/chats?scope=CUSTOMER")}
          >
            <MessageSquare size={17} />
            {chatUnread > 0 && (
              <span className="count-badge btn-badge">{chatUnread > 9 ? "9+" : chatUnread}</span>
            )}
          </button>
          <button
            type="button"
            className="icon-btn pf-top-icon-btn"
            style={{ position: "relative" }}
            aria-label={t("notifications")}
            onClick={() => nav("/notifications")}
          >
            <Bell size={17} />
            {notifUnread > 0 && (
              <span className="count-badge btn-badge count-badge-accent">
                {notifUnread > 9 ? "9+" : notifUnread}
              </span>
            )}
          </button>
          <button
            type="button"
            className="icon-btn pf-top-icon-btn"
            aria-label={t("prof_ig_menu_aria")}
            onClick={onOpenMenu}
          >
            <Menu size={18} />
          </button>
        </div>
      </div>
    </header>
  );
}
