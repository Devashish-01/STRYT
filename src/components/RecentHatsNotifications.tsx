import { useEffect, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useAccountOptions } from "@/hooks/useAccountOptions";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";
import { useApp } from "@/store";
import type { LiveNotificationAlert } from "@/store/useNotificationBadges";
import { notificationService, type RecentNotificationDigest, type RecentNotificationGroup } from "@/services/engagement/notificationService";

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
  const [marking, setMarking] = useState(false);
  const showing = useRef(false);
  const digestWindow = useRef<RecentNotificationDigest | undefined>(undefined);
  const { options } = useAccountOptions();
  const { refreshNotifBadges, showToast } = useApp();

  useEffect(() => {
    if (!userId || open === false) return;
    let current = true;
    if (open === true) {
      void notificationService.listRecentAcrossHats(true).then((result) => {
        if (current) setGroups(result);
      }).catch(() => {
        if (current) setFailed(true);
      });
      return () => { current = false; };
    }

    let requesting = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const onForeground = () => {
      if (!current || requesting || retryTimer || showing.current || document.visibilityState === "hidden") return;
      requesting = true;
      void notificationService.claimRecentDigest(userId).then((result) => {
        if (!current || !result) return;
        if ("retryAfterSeconds" in result) {
          retryTimer = setTimeout(() => {
            retryTimer = undefined;
            onForeground();
          }, Math.min(30, Math.max(1, result.retryAfterSeconds)) * 1000);
          return;
        }
        if (!result.groups.length) return;
        digestWindow.current = result;
        showing.current = true;
        setGroups(result.groups);
      }).catch(() => {
        // Leave the permanent inbox available and retry on the next open.
      }).finally(() => { requesting = false; });
    };
    onForeground();
    document.addEventListener("visibilitychange", onForeground);
    const handle = Capacitor.isNativePlatform()
      ? CapApp.addListener("appStateChange", ({ isActive }) => { if (isActive) onForeground(); })
      : null;
    return () => {
      current = false;
      clearTimeout(retryTimer);
      document.removeEventListener("visibilitychange", onForeground);
      if (handle) void handle.then((listener) => listener.remove()).catch(() => {});
    };
  }, [userId, open, retry]);

  useEffect(() => {
    const digest = digestWindow.current;
    if (open === false || !groups?.length || !digest) return;
    const frame = requestAnimationFrame(() => {
      if (document.visibilityState !== "hidden") notificationService.confirmRecentDigestDisplayed(digest);
    });
    return () => cancelAnimationFrame(frame);
  }, [open, groups]);

  function close() {
    showing.current = false;
    digestWindow.current = undefined;
    setGroups(undefined);
    onClose?.();
  }

  async function markSeen() {
    setMarking(true);
    try {
      await notificationService.markRecentRead(digestWindow.current);
      refreshNotifBadges();
      close();
    } catch {
      showToast("Couldn't mark notifications as read");
    } finally {
      setMarking(false);
    }
  }

  if (open === false || (open === undefined && !groups?.length)) return null;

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
