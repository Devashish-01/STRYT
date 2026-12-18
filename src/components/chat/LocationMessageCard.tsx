import { MapPin, Store } from "@/components/Icons";
import { openExternal } from "@/lib/openExternal";
import { useI18n } from "@/lib/i18n";
import { directionsUrl, mapsUrl, type LocationMeta } from "./locationMessage";

/** A location shared once in a chat: where it is, how exact, and buttons to open it in Maps. */
export default function LocationMessageCard({ loc, isMe }: { loc: LocationMeta; isMe: boolean }) {
  const { t, tf } = useI18n();
  const title = loc.source === "SHOP" ? t("chat_loc_shop_title") : isMe ? t("chat_loc_you_shared") : t("chat_loc_they_shared");
  return (
    <div
      className="card col gap-8"
      style={{ width: 240, maxWidth: "75%", padding: 12, border: isMe ? "1px solid var(--brand-200)" : "1px solid var(--ink-200)" }}
      data-testid="chat-location-card"
    >
      <div className="row gap-8 center-v">
        <span className="row center" style={{ width: 34, height: 34, borderRadius: "50%", background: "var(--brand-50)", flexShrink: 0 }}>
          {loc.source === "SHOP" ? <Store size={17} color="var(--brand-700)" /> : <MapPin size={17} color="var(--brand-700)" />}
        </span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="semi small">{title}</div>
          {loc.label && <div className="tiny muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{loc.label}</div>}
          {loc.accuracyM != null && <div className="tiny muted">{tf("chat_loc_accuracy", { m: loc.accuracyM })}</div>}
        </div>
      </div>
      <div className="row gap-6">
        <button type="button" className="btn btn-ghost btn-sm grow" onClick={() => openExternal(mapsUrl(loc))}>{t("chat_loc_open")}</button>
        {!isMe && (
          <button type="button" className="btn btn-green btn-sm grow" onClick={() => openExternal(directionsUrl(loc))}>{t("chat_loc_directions")}</button>
        )}
      </div>
    </div>
  );
}
