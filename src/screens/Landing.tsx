import { Capacitor } from "@capacitor/core";
import { Link } from "react-router-dom";
import BrandLockup from "@/components/BrandLockup";
import StreetScene from "@/components/StreetScene";
import { ArrowRight, Download, ExternalLink, MapPin, ShieldCheck, Sparkles, Store } from "@/components/Icons";
import { APK_DOWNLOAD_URL, APK_FILENAME } from "@/lib/apkDownload";
import { LEGAL_ROUTES } from "@/lib/legal";
import { useI18n, type Lang } from "@/lib/i18n";

const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=in.stryt.app";

export default function Landing() {
  const { t, lang, setLang } = useI18n();

  const features = [
    { icon: <Store size={22} />, titleKey: "landing_feat_shops_title", descKey: "landing_feat_shops_desc" },
    { icon: <Sparkles size={22} />, titleKey: "landing_feat_pros_title", descKey: "landing_feat_pros_desc" },
    { icon: <MapPin size={22} />, titleKey: "landing_feat_asks_title", descKey: "landing_feat_asks_desc" },
    { icon: <ShieldCheck size={22} />, titleKey: "landing_feat_live_title", descKey: "landing_feat_live_desc" },
  ] as const;

  const languages: { code: Lang; label: string }[] = [
    { code: "en", label: "EN" },
    { code: "hi", label: "हिं" },
    { code: "mr", label: "म" },
  ];

  return (
    <div className="landing-page">
      <header className="landing-hero">
        <StreetScene />
        <div className="landing-hero-inner">
          <nav className="landing-topbar" aria-label={t("landing_nav_label")}>
            <div className="landing-brand">
              <BrandLockup glow={0.85} size={28} ariaLabel={t("landing_brand_aria")} />
            </div>
            <div className="landing-topbar-actions">
              <div className="landing-lang-switch" role="group" aria-label={t("landing_lang_label")}>
                {languages.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    className={`landing-lang-btn ${lang === opt.code ? "is-active" : ""}`}
                    aria-pressed={lang === opt.code}
                    onClick={() => setLang(opt.code)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <Link to="/guide" className="landing-nav-link">
                {t("landing_footer_guide")}
              </Link>
              <Link to="/login" className="landing-nav-login">
                {t("landing_login_cta")}
              </Link>
            </div>
          </nav>

          <div className="landing-hero-copy">
            <p className="landing-eyebrow">{t("landing_hero_eyebrow")}</p>
            <h1 className="landing-title">{t("landing_hero_title")}</h1>
            <p className="landing-subtitle">{t("landing_hero_sub")}</p>

            <div className="landing-ctas">
              <Link to="/login" className="landing-btn-primary">
                <span>{t("landing_login_cta")}</span>
                <ArrowRight size={18} />
              </Link>
              <a
                href={PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="landing-btn-secondary"
              >
                <span>{t("landing_play_cta")}</span>
                <ExternalLink size={16} />
              </a>
              {!Capacitor.isNativePlatform() && (
                <a href={APK_DOWNLOAD_URL} download={APK_FILENAME} className="landing-btn-apk">
                  <Download size={16} />
                  <span>{t("landing_apk_cta")}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="landing-main">
        <section className="landing-section" aria-labelledby="landing-how-heading">
          <h2 id="landing-how-heading" className="landing-section-title">
            {t("landing_how_heading")}
          </h2>
          <p className="landing-section-sub">{t("landing_how_sub")}</p>

          <div className="landing-grid">
            {features.map((feat) => (
              <article key={feat.titleKey} className="landing-card">
                <div className="landing-card-icon" aria-hidden="true">
                  {feat.icon}
                </div>
                <h3 className="landing-card-title">{t(feat.titleKey)}</h3>
                <p className="landing-card-desc">{t(feat.descKey)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-band" aria-labelledby="landing-access-heading">
          <div className="landing-band-copy">
            <h2 id="landing-access-heading" className="landing-band-title">
              {t("landing_access_heading")}
            </h2>
            <p className="landing-band-sub">{t("landing_access_sub")}</p>
          </div>
          <Link to="/login" className="landing-btn-primary">
            <span>{t("landing_login_cta")}</span>
            <ArrowRight size={18} />
          </Link>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <nav className="landing-footer-links" aria-label={t("landing_footer_legal_index")}>
            <Link to="/guide">{t("landing_footer_guide")}</Link>
            <Link to={LEGAL_ROUTES.terms}>{t("landing_footer_terms")}</Link>
            <Link to={LEGAL_ROUTES.privacy}>{t("landing_footer_privacy")}</Link>
            <Link to={LEGAL_ROUTES.accountDeletion}>{t("landing_footer_deletion")}</Link>
            <Link to={LEGAL_ROUTES.index}>{t("landing_footer_legal_index")}</Link>
          </nav>
          <p className="landing-footer-copy">{t("landing_footer_copy")}</p>
        </div>
      </footer>
    </div>
  );
}
