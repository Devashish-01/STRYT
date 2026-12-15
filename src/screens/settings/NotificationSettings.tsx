import { useCallback, useEffect, useState } from "react";
import { AppBar } from "@/components/common";
import { SettingsSection, SettingsToggleRow } from "@/components/settings";
import { Moon, Volume2, Store, FileText, Tag, Megaphone, Bell, CheckCircle2, AlertTriangle, Settings } from "@/components/Icons";
import { useApp } from "@/store";
import { userService } from "@/services";
import RadiusSelector from "@/components/RadiusSelector";
import { useViewerRadius } from "@/hooks/useViewerRadius";
import { useI18n } from "@/lib/i18n";
import {
  getPushDeliveryStatus,
  openNativeNotificationSettings,
  registerPush,
  type PushDeliveryStatus,
} from "@/lib/pushNotifications";

/**
 * Everything about what you get told, and how loudly. Split out of the old
 * monolithic /settings so the "Notifications" row in the hub opens a screen
 * that is actually only about notifications.
 *
 * Note the "Show nearby providers" toggle that used to live in this section is
 * NOT here — it was never a notification preference; it filters your discovery
 * feed and map, so it moved to Discovery where it belongs.
 */
export default function NotificationSettings() {
  const { user, refreshUser, showToast } = useApp();

  const { radiusKm, setRadiusKm } = useViewerRadius();
  const { t } = useI18n();
  const [deliveryStatus, setDeliveryStatus] = useState<PushDeliveryStatus | null>(null);
  const [enablingPush, setEnablingPush] = useState(false);

  const refreshDeliveryStatus = useCallback(() => {
    void getPushDeliveryStatus().then((status) => setDeliveryStatus(status)).catch(() => {});
  }, []);

  useEffect(() => {
    refreshDeliveryStatus();
    const onFocus = () => refreshDeliveryStatus();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refreshDeliveryStatus]);

  async function handleEnablePush() {
    if (!user.id || enablingPush) return;
    setEnablingPush(true);
    try {
      await registerPush(user.id, { requestPermission: true });
      refreshDeliveryStatus();
    } finally {
      setEnablingPush(false);
    }
  }
  const [silent, setSilent] = useState(user.notifSilent === true);
  const [quiet, setQuiet] = useState(user.notifQuietHours === true);
  const [digestPush, setDigestPush] = useState(user.notifDigestPush === true);
  const [newBiz, setNewBiz] = useState(user.notifNewBusiness !== false);
  const [reqs, setReqs] = useState(user.notifNearbyRequests !== false);
  const [offers, setOffers] = useState(user.notifOffers !== false);
  const [nearbyAlerts, setNearbyAlerts] = useState(user.notifNearbyAlerts !== false);

  // Re-seed from the server profile once it lands (the initial state above runs
  // before `user` has hydrated on a cold open).
  useEffect(() => {
    setSilent(user.notifSilent === true);
    setQuiet(user.notifQuietHours === true);
    setDigestPush(user.notifDigestPush === true);
    setNewBiz(user.notifNewBusiness !== false);
    setReqs(user.notifNearbyRequests !== false);
    setOffers(user.notifOffers !== false);
    setNearbyAlerts(user.notifNearbyAlerts !== false);
  }, [user.notifSilent, user.notifQuietHours, user.notifDigestPush, user.notifNewBusiness, user.notifNearbyRequests, user.notifOffers, user.notifNearbyAlerts]);

  /** Optimistic + revert + toast, per DESIGN_PRINCIPLES §6. These write to the
   *  DB (not just localStorage as they used to) because send-push reads them
   *  at delivery time — a switch that persists nowhere the server can see it
   *  can't actually change what gets delivered. */
  function persist(
    patch: Record<string, boolean>,
    apply: (v: boolean) => void,
    next: boolean,
    onLabel: string,
    offLabel: string,
  ) {
    apply(next);
    userService.update(patch as any)
      .then(() => {
        void refreshUser();
        showToast(next ? onLabel : offLabel);
      })
      .catch(() => {
        apply(!next);
        showToast("Couldn't save — try again");
      });
  }

  return (
    <div className="screen screen-boxed">
      <AppBar title="Notifications" />
      <div className="screen-scroll page-pad col gap-16 scroll-pad-end" style={{ paddingTop: 14 }}>

        <RadiusSelector
          value={radiusKm}
          onChange={setRadiusKm}
          accentColor="var(--brand-600)"
          label={t("search_radius")}
          description={t("settings_radius_desc")}
        />

        {deliveryStatus && (
          <SettingsSection title={t("notif_delivery_section")}>
            <div className="row between center-v gap-10" style={{ padding: "12px 14px" }}>
              <div className="row gap-10 center-v" style={{ minWidth: 0 }}>
                {deliveryStatus.permission === "granted" && !deliveryStatus.channelBlocked && !deliveryStatus.channelSilent ? (
                  <CheckCircle2 size={18} color="var(--green-600)" style={{ flexShrink: 0 }} />
                ) : (
                  <AlertTriangle size={18} color="var(--amber-600)" style={{ flexShrink: 0 }} />
                )}
                <div className="col" style={{ gap: 2, minWidth: 0 }}>
                  <span className="small semi" style={{ color: "var(--ink-900)" }}>
                    {deliveryStatus.permission === "unsupported"
                      ? t("notif_status_unsupported")
                      : deliveryStatus.channelBlocked
                        ? (deliveryStatus.platform === "web" ? t("notif_status_denied_web") : t("notif_status_channel_blocked"))
                        : deliveryStatus.channelSilent
                          ? t("notif_status_muted_channel")
                          : deliveryStatus.permission === "granted"
                            ? t("notif_status_granted_sound")
                            : deliveryStatus.permission === "denied"
                              ? (deliveryStatus.platform === "web" ? t("notif_status_denied_web") : t("notif_status_channel_blocked"))
                              : t("notif_status_prompt")}
                  </span>
                  {(deliveryStatus.permission === "denied" || deliveryStatus.channelBlocked || deliveryStatus.channelSilent) && (
                    <span className="tiny muted">{t("notif_open_settings_hint")}</span>
                  )}
                </div>
              </div>
              {deliveryStatus.canRequestPermission && deliveryStatus.permission === "prompt" && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ flexShrink: 0 }}
                  disabled={enablingPush}
                  onClick={handleEnablePush}
                >
                  {t("notif_enable_btn")}
                </button>
              )}
              {deliveryStatus.canOpenNativeSettings && (deliveryStatus.permission === "denied" || deliveryStatus.channelBlocked || deliveryStatus.channelSilent) && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm row gap-4 center-v"
                  style={{ flexShrink: 0 }}
                  onClick={() => void openNativeNotificationSettings()}
                >
                  <Settings size={13} />
                  <span>{t("notif_open_device_settings_btn")}</span>
                </button>
              )}
            </div>
          </SettingsSection>
        )}

        <SettingsSection title="What you're told about">
          <SettingsToggleRow
            icon={<Store size={19} color="var(--orange-500)" />}
            label="New businesses nearby"
            hint="When a shop opens near you"
            on={newBiz}
            onChange={(v) => persist({ notifNewBusiness: v }, setNewBiz, v, "You'll hear about new shops", "New-shop alerts off")}
          />
          <SettingsToggleRow
            icon={<FileText size={19} color="var(--brand-700)" />}
            label="Nearby requests"
            hint="When a neighbour asks for something you could help with"
            on={reqs}
            onChange={(v) => persist({ notifNearbyRequests: v }, setReqs, v, "You'll hear about nearby asks", "Nearby-ask alerts off")}
          />
          <SettingsToggleRow
            icon={<Tag size={19} color="var(--pink-600)" />}
            label="Offers & deals"
            hint="Discounts from shops around you"
            on={offers}
            onChange={(v) => persist({ notifOffers: v }, setOffers, v, "You'll hear about offers", "Offer alerts off")}
          />
          {/* The one community notification that arrives unrequested, so it gets
              its own switch. Turning it off stops the notification being created
              at all, not just the sound. */}
          <SettingsToggleRow
            icon={<Megaphone size={19} color="var(--red-600)" />}
            label="Neighbourhood alerts"
            hint="Water cuts, road closures and safety notices near you"
            on={nearbyAlerts}
            onChange={(v) => persist({ notifNearbyAlerts: v }, setNearbyAlerts, v, "You'll hear about nearby alerts", "Neighbourhood alerts off")}
          />
        </SettingsSection>

        <SettingsSection title="How they arrive">
          <SettingsToggleRow
            icon={<Moon size={19} color="var(--ink-600)" />}
            label="Silent notifications"
            hint="Show them, but never make a sound"
            on={silent}
            onChange={(v) => persist({ notifSilent: v }, setSilent, v, "Notifications are silent", "Notification sound on")}
          />
          <SettingsToggleRow
            icon={<Volume2 size={19} color="var(--ink-600)" />}
            label="Quiet hours"
            hint="Silence sounds between 10 PM and 7 AM"
            on={quiet}
            onChange={(v) => persist({ notifQuietHours: v }, setQuiet, v, "Quiet hours on", "Quiet hours off")}
          />
          <SettingsToggleRow
            icon={<Bell size={19} color="var(--ink-600)" />}
            label="Recent activity reminders"
            hint="Send an Android reminder for new unread updates outside quiet hours"
            on={digestPush}
            onChange={(v) => persist({ notifDigestPush: v }, setDigestPush, v, "Recent activity reminders on", "Recent activity reminders off")}
          />
        </SettingsSection>

        <p className="tiny muted" style={{ padding: "0 2px", lineHeight: 1.5 }}>
          Bookings, queue updates, messages and payments arrive separately from recent activity reminders.
        </p>
      </div>
    </div>
  );
}
