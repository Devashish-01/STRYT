import { useNavigate } from "react-router-dom";
import { Camera, ChevronRight, ListChecks, Megaphone, Store, Users } from "@/components/Icons";
import { ActionIconBadge } from "@/components/ActionIconBadge";
import AccessibleSheet from "@/components/ui/AccessibleSheet";
import { useI18n } from "@/lib/i18n";

export default function ProfileCreateSheet({
  isOpen,
  onClose,
  askReturnTo = "/profile?tab=activity",
}: {
  isOpen: boolean;
  onClose: () => void;
  askReturnTo?: string;
}) {
  const nav = useNavigate();
  const { t } = useI18n();

  const actions = [
    {
      id: "order",
      variant: "emerald" as const,
      icon: Store,
      title: t("prof_ig_create_order"),
      sub: t("prof_ig_create_order_sub"),
      to: "/explore?tab=business",
    },
    {
      id: "request",
      variant: "amber" as const,
      icon: Megaphone,
      title: t("create_request_title"),
      sub: t("create_request_sub"),
      to: `/ask?returnTo=${encodeURIComponent(askReturnTo)}`,
    },
    {
      id: "story",
      variant: "sunset" as const,
      icon: Camera,
      title: t("create_story_title"),
      sub: t("create_story_sub"),
      to: "/story/new",
    },
    {
      id: "post",
      variant: "emerald" as const,
      icon: Users,
      title: t("create_post_title"),
      sub: t("create_post_sub"),
      to: "/community/new",
    },
    {
      id: "list",
      variant: "violet" as const,
      icon: ListChecks,
      title: t("prof_ig_create_list"),
      sub: t("prof_ig_create_list_sub"),
      to: "/lists",
    },
  ];

  return (
    <AccessibleSheet isOpen={isOpen} onClose={onClose} title={t("prof_ig_create_title")}>
      <div className="col gap-10" style={{ paddingBottom: 8 }}>
        {actions.map((item) => (
          <button
            key={item.id}
            type="button"
            className="card action-hub-card row gap-14"
            style={{ padding: "12px 14px", textAlign: "left", alignItems: "center", minHeight: 52 }}
            onClick={() => {
              onClose();
              nav(item.to);
            }}
          >
            <ActionIconBadge variant={item.variant} icon={item.icon} size="md" />
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="semi small" style={{ color: "var(--ink-900)" }}>{item.title}</div>
              <div className="tiny muted">{item.sub}</div>
            </div>
            <ChevronRight size={18} color="var(--ink-300)" style={{ flexShrink: 0 }} />
          </button>
        ))}
      </div>
    </AccessibleSheet>
  );
}
