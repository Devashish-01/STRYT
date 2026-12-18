import { QRCodeSVG } from "qrcode.react";
import { SafeImg } from "@/components/common";
import { Copy, Share2 } from "@/components/Icons";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { aliasName } from "@/lib/publicName";
import { copyText } from "@/lib/clipboard";
import { personQrUrl } from "@/lib/personQrUrl";

/** The "My QR" half of the scanner sheet: show this to someone and they scan it to open your public profile. */
export default function MyQrPanel() {
  const { user, showToast } = useApp();
  const { t } = useI18n();
  const url = personQrUrl(user.id);
  // The public alias rules decide the name shown here, same as the public profile.
  const name = aliasName(user);

  async function share() {
    if (typeof navigator !== "undefined" && navigator.share) {
      try { await navigator.share({ title: name, url }); } catch { /* dismissed */ }
      return;
    }
    if (await copyText(url)) showToast(t("qr_mine_copied"));
  }

  return (
    <div className="col center gap-12" style={{ paddingBottom: 8, textAlign: "center" }}>
      <div className="myqr-card">
        <QRCodeSVG value={url} size={200} level="M" marginSize={2} />
      </div>
      <div className="row gap-8 center-v">
        <SafeImg src={user.avatar} alt="" variant="avatar" className="mp-avatar" />
        <span className="semi" style={{ color: "#fff" }}>{name}</span>
      </div>
      <p className="tiny" style={{ color: "rgba(255,255,255,0.65)", maxWidth: 260, margin: 0 }}>{t("qr_mine_hint")}</p>
      <div className="row gap-8">
        <button type="button" className="btn row gap-6 center" onClick={async () => { if (await copyText(url)) showToast(t("qr_mine_copied")); }}>
          <Copy size={15} /> {t("qr_mine_copy")}
        </button>
        <button type="button" className="btn btn-primary row gap-6 center" onClick={() => void share()}>
          <Share2 size={15} /> {t("qr_mine_share")}
        </button>
      </div>
    </div>
  );
}
