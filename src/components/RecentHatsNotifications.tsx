import { useEffect, useState } from "react";
import { useAccountOptions } from "@/hooks/useAccountOptions";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";
import { useApp } from "@/store";
import type { LiveNotificationAlert } from "@/store/useNotificationBadges";
import { notificationService, type RecentNotificationGroup } from "@/services/engagement/notificationService";

interface Props {
  userId: string;
  onOpen: (alert: LiveNotificationAlert) => void;
  onClose?: () => void;
}

/**
 * The last 12 hours across every hat (personal, shop, provider, delivery), opened from the Notifications screen.
 * It used to also pop up by itself from the bottom whenever the app came to the front; the owner removed that on
 * 2026-12-18 (it felt cheap), so it now opens only when the user asks for it.
 */
export default function RecentHatsNotifications({ userId, onOpen, onClose }: Props) {
  const [groups, setGroups] = useState<RecentNotificationGroup[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [marking, setMarking] = useState(false);
  const { options } = useAccountOptions();
  const { refreshNotifBadges, showToast } = useApp();

  useEffect(() => {
    if (!userId) return;
    let current = true;
    void notificationService.listRecentAcrossHats(true).then((result) => {
      if (current) setGroups(result);
    }).catch(() => {
      if (current) setFailed(true);
    });
    return () => { current = false; };
  }, [userId, retry]);

  function close() {
    setGroups(undefined);
    onClose?.();
  }

  async function markSeen() {
    setMarking(true);
    try {
      await notificationService.markRecentRead();
      refreshNotifBadges();
      close();
    } catch {
      showToast("Couldn't mark notifications as read");
    } finally {
      setMarking(false);
    }
  }

  return (
    <AccessibleSheet isOpen onClose={close} variant="bottom-sheet" title="Last 12 hours across your hats">
      <div className="col gap-12">
        {failed && (
          <button type="button" className="btn btn-outline btn-sm" onClick={() => { setFailed(false); setRetry((value) => value + 1); }}>
            Retry loading notifications
          </button>
        )}
        {!groups && !failed && <p className="muted">Loading notifications…</p>}
        {groups?.length === 0 && <p className="muted">No notifications in the last 12 hours.</p>}
        {groups?.map(({ hat, items, unread }) => {
          const id = "id" in hat ? hat.id : undefined;
          const label = hat.scope === "CUSTOMER" ? "Personal" : hat.scope === "DELIVERY" ? "Delivery" : hat.scope === "BUSINESS" ? "Business" : "Provider";
          const match = options.find((option) => option.type === hat.scope.toLowerCase() && option.id === id);
          return (
            <div className="col gap-6" key={`${hat.scope}:${id ?? ""}`}>
              <h3 className="semi">{match?.name || label}{unread > 0 && <small className="muted"> · {unread} unread</small>}</h3>
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    close();
                    onOpen({ id: item.id, title: item.title, body: item.body ?? "", type: item.type, deepLink: item.deepLink || "/notifications", scope: hat.scope, entityId: id });
                  }}
                >
                  {item.title}
                </button>
              ))}
            </div>
          );
        })}
        {groups?.some(({ unread }) => unread > 0) && (
          <button type="button" className="btn btn-outline btn-sm" disabled={marking} onClick={() => void markSeen()}>Mark all seen</button>
        )}
      </div>
    </AccessibleSheet>
  );
}
