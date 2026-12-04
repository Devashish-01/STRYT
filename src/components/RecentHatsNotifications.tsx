import { useEffect, useState } from "react";
import { useAccountOptions } from "@/hooks/useAccountOptions";
import type { LiveNotificationAlert } from "@/store/useNotificationBadges";
import { notificationService, type RecentNotificationGroup } from "@/services/engagement/notificationService";

interface Props {
  userId: string;
  onOpen: (alert: LiveNotificationAlert) => void;
  open?: boolean;
  onClose?: () => void;
}

export default function RecentHatsNotifications({ userId, onOpen, open, onClose }: Props) {
  const [groups, setGroups] = useState<RecentNotificationGroup[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const { options } = useAccountOptions();

  useEffect(() => {
    if (!userId || open === false) return;
    const key = `stryt_12h_digest_shown:${userId}`;
    if (open === undefined && sessionStorage.getItem(key)) return;
    let current = true;
    void notificationService.listRecentAcrossHats().then((result) => {
      if (!current) return;
      setGroups(result);
      if (open === undefined) sessionStorage.setItem(key, "1");
    }).catch(() => {
      if (current) setFailed(true);
    });
    return () => { current = false; };
  }, [userId, open, retry]);

  function close() {
    setDismissed(true);
    onClose?.();
  }

  if (open === false || dismissed || (open === undefined && !groups?.length)) return null;

  return (
    <div className="overlay" data-back-close onClick={close}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label="Last 12 hours" onClick={(event) => event.stopPropagation()}>
        <div className="row between center-v gap-8">
          <h2 className="h2">Last 12 hours across your hats</h2>
          <button type="button" className="btn btn-outline btn-sm" onClick={close}>Close</button>
        </div>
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
      </section>
    </div>
  );
}
