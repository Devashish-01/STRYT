import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { Capacitor } from "@capacitor/core";
import { Link } from "react-router-dom";
import StreetScene from "@/components/StreetScene";
import {
  ArrowRight,
  MessageCircle,
  Download,
  ExternalLink,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Store,
} from "@/components/Icons";
import { APK_DOWNLOAD_URL, APK_FILENAME } from "@/lib/apkDownload";
import { LEGAL_ROUTES } from "@/lib/legal";
import { useI18n, type Lang } from "@/lib/i18n";

const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=in.stryt.app";
/** Lamp + STRYT lockup cut from the brand master (`npm run brand:assets`). */
const LOCKUP_SRC = "/brand/stryt-lockup.png";
const SCREENS = ["/brand/screen-1.webp", "/brand/screen-2.webp", "/brand/screen-3.webp", "/brand/screen-4.webp"];

/**
 * Adds `is-in` to every `[data-reveal]` element inside `root` the first time it
 * scrolls into view, so sections rise in as the visitor walks down the page.
 * Without IntersectionObserver everything is shown at once.
 */
function useReveal(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (typeof IntersectionObserver === "undefined") {
      items.forEach((n) => n.classList.add("is-in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    items.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [root]);
}

export default function Landing() {
  const { t, lang, setLang } = useI18n();
  const pageRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const frame = useRef(0);
  const [scrolled, setScrolled] = useState(false);
  useReveal(pageRef);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.55);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame.current);
    };
  }, []);

  // The street light follows the pointer across the hero (mouse/pen only).
  const onHeroPointer = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === "touch") return;
    const hero = heroRef.current;
    if (!hero) return;
    const { clientX, clientY } = e;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const r = hero.getBoundingClientRect();
      hero.style.setProperty("--mx", `${(((clientX - r.left) / r.width) * 100).toFixed(1)}%`);
      hero.style.setProperty("--my", `${(((clientY - r.top) / r.height) * 100).toFixed(1)}%`);
    });
  };

  // Deterministic star field: same sky on every render and in every test.
  const stars = useMemo(
    () =>
      Array.from({ length: 56 }, (_, i) => {
        const rand = (n: number) => {
          const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
          return x - Math.floor(x);
        };
        return { left: rand(1) * 100, top: rand(2) * 64, size: 1 + Math.round(rand(3) * 2), delay: rand(4) * 4 };
      }),
    [],
  );

  const features = [
    { icon: <Store size={22} />, titleKey: "landing_feat_shops_title", descKey: "landing_feat_shops_desc" },
    { icon: <Sparkles size={22} />, titleKey: "landing_feat_pros_title", descKey: "landing_feat_pros_desc" },
    { icon: <MapPin size={22} />, titleKey: "landing_feat_asks_title", descKey: "landing_feat_asks_desc" },
    { icon: <ShieldCheck size={22} />, titleKey: "landing_feat_live_title", descKey: "landing_feat_live_desc" },
  ] as const;

  const steps = [
    { icon: <Phone size={22} />, titleKey: "landing_step1_title", descKey: "landing_step1_desc" },
    { icon: <MessageCircle size={22} />, titleKey: "landing_step2_title", descKey: "landing_step2_desc" },
    { icon: <Store size={22} />, titleKey: "landing_step3_title", descKey: "landing_step3_desc" },
  ] as const;

  const languages: { code: Lang; label: string }[] = [
    { code: "en", label: "EN" },
    { code: "hi", label: "हिं" },
    { code: "mr", label: "म" },
  ];

  const marquee = t("landing_marquee").split("|");
  const titleWords = t("landing_hero_title").split(" ");

  return (
    <div className="lp" ref={pageRef}>
      <nav className={`lp-nav ${scrolled ? "is-scrolled" : ""}`} aria-label={t("landing_nav_label")}>
        <Link to="/" className="lp-nav-brand" aria-label={t("landing_brand_aria")}>
          <img src={LOCKUP_SRC} alt="" width={1200} height={685} />
        </Link>
        <div className="lp-nav-actions">
          <div className="lp-lang" role="group" aria-label={t("landing_lang_label")}>
            {languages.map((opt) => (
              <button
                key={opt.code}
                type="button"
                className={`lp-lang-btn ${lang === opt.code ? "is-active" : ""}`}
                aria-pressed={lang === opt.code}
                onClick={() => setLang(opt.code)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <Link to="/guide" className="lp-nav-link">
            {t("landing_footer_guide")}
          </Link>
          <Link to="/login" className="lp-nav-login">
            {t("landing_login_cta")}
          </Link>
        </div>
      </nav>

      <header className="lp-hero" ref={heroRef} onPointerMove={onHeroPointer}>
        <div className="lp-sky" aria-hidden="true">
          {stars.map((s, i) => (
            <span
              key={i}
              className="lp-star"
              style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s` } as CSSProperties}
            />
          ))}
        </div>
        <div className="lp-spot" aria-hidden="true" />

        <div className="lp-hero-body">
          <div className="lp-lockup">
            <span className="lp-lamp-glow" aria-hidden="true" />
            <img src={LOCKUP_SRC} alt="STRYT" width={1200} height={685} className="lp-lockup-img" {...{ fetchpriority: "high" }} />
          </div>

          <p className="lp-eyebrow lp-in" style={{ "--d": "1.5s" } as CSSProperties}>
            {t("landing_hero_eyebrow")}
          </p>
          <h1 className="lp-title">
            {titleWords.map((w, i) => (
              <span key={`${w}-${i}`} className="lp-word" style={{ "--d": `${1.65 + i * 0.12}s` } as CSSProperties}>
                {w}{" "}
              </span>
            ))}
          </h1>
          <p className="lp-sub lp-in" style={{ "--d": "2.2s" } as CSSProperties}>
            {t("landing_hero_sub")}
          </p>

          <div className="lp-ctas lp-in" style={{ "--d": "2.4s" } as CSSProperties}>
            <Link to="/login" className="lp-btn lp-btn-primary">
              <span>{t("landing_login_cta")}</span>
              <ArrowRight size={18} />
            </Link>
            <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" className="lp-btn lp-btn-glass">
              <span>{t("landing_play_cta")}</span>
              <ExternalLink size={16} />
            </a>
            {!Capacitor.isNativePlatform() && (
              <a href={APK_DOWNLOAD_URL} download={APK_FILENAME} className="lp-btn lp-btn-ghost">
                <Download size={16} />
                <span>{t("landing_apk_cta")}</span>
              </a>
            )}
          </div>

          <ul className="lp-chips lp-in" style={{ "--d": "2.6s" } as CSSProperties}>
            <li>{t("landing_chip_direct")}</li>
            <li>{t("landing_chip_local")}</li>
            <li>{t("landing_chip_lang")}</li>
          </ul>
        </div>

        <StreetScene className="lp-street" style={{ height: 170 }} />
        <a href="#lp-features" className="lp-cue" aria-label={t("landing_scroll_cue")}>
          <span className="lp-cue-dot" />
        </a>
      </header>

      <div className="lp-marquee" aria-hidden="true">
        <div className="lp-marquee-track">
          {[...marquee, ...marquee].map((m, i) => (
            <span key={i} className="lp-marquee-item">
              {m}
            </span>
          ))}
        </div>
      </div>

      <main className="lp-main">
        <section id="lp-features" className="lp-section" aria-labelledby="lp-how-heading">
          <div className="lp-head" data-reveal>
            <h2 id="lp-how-heading" className="lp-h2">
              {t("landing_how_heading")}
            </h2>
            <p className="lp-lead">{t("landing_how_sub")}</p>
          </div>
          <div className="lp-grid">
            {features.map((feat, i) => (
              <article key={feat.titleKey} className="lp-card" data-reveal style={{ "--i": i } as CSSProperties}>
                <div className="lp-card-icon" aria-hidden="true">
                  {feat.icon}
                </div>
                <h3 className="lp-card-title">{t(feat.titleKey)}</h3>
                <p className="lp-card-desc">{t(feat.descKey)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="lp-section" aria-labelledby="lp-steps-heading">
          <div className="lp-head" data-reveal>
            <h2 id="lp-steps-heading" className="lp-h2">
              {t("landing_steps_heading")}
            </h2>
          </div>
          <ol className="lp-steps" data-reveal>
            {steps.map((s, i) => (
              <li key={s.titleKey} className="lp-step" style={{ "--i": i } as CSSProperties}>
                <span className="lp-step-num" aria-hidden="true">
                  {s.icon}
                </span>
                <h3 className="lp-card-title">{t(s.titleKey)}</h3>
                <p className="lp-card-desc">{t(s.descKey)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="lp-section" aria-labelledby="lp-show-heading">
          <div className="lp-head" data-reveal>
            <h2 id="lp-show-heading" className="lp-h2">
              {t("landing_showcase_heading")}
            </h2>
            <p className="lp-lead">{t("landing_showcase_sub")}</p>
          </div>
          <div className="lp-shots">
            {SCREENS.map((src, i) => (
              <figure key={src} className="lp-shot" data-reveal style={{ "--i": i } as CSSProperties}>
                <img src={src} alt={t("landing_screen_alt")} width={540} height={960} loading="lazy" decoding="async" />
              </figure>
            ))}
          </div>
        </section>

        <section className="lp-final" aria-labelledby="lp-final-heading" data-reveal>
          <span className="lp-final-glow" aria-hidden="true" />
          <h2 id="lp-final-heading" className="lp-h2">
            {t("landing_final_title")}
          </h2>
          <p className="lp-lead">{t("landing_final_sub")}</p>
          <div className="lp-ctas lp-ctas-center">
            <Link to="/login" className="lp-btn lp-btn-primary">
              <span>{t("landing_login_cta")}</span>
              <ArrowRight size={18} />
            </Link>
            <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" className="lp-btn lp-btn-glass">
              <span>{t("landing_play_cta")}</span>
              <ExternalLink size={16} />
            </a>
          </div>
          <p className="lp-final-note">
            <strong>{t("landing_access_heading")}</strong> {t("landing_access_sub")}
          </p>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <img src={LOCKUP_SRC} alt="" width={1200} height={685} className="lp-footer-logo" loading="lazy" />
          <nav className="lp-footer-links" aria-label={t("landing_footer_legal_index")}>
            <Link to="/guide">{t("landing_footer_guide")}</Link>
            <Link to={LEGAL_ROUTES.terms}>{t("landing_footer_terms")}</Link>
            <Link to={LEGAL_ROUTES.privacy}>{t("landing_footer_privacy")}</Link>
            <Link to={LEGAL_ROUTES.accountDeletion}>{t("landing_footer_deletion")}</Link>
            <Link to={LEGAL_ROUTES.index}>{t("landing_footer_legal_index")}</Link>
          </nav>
          <p className="lp-footer-copy">{t("landing_footer_copy")}</p>
        </div>
      </footer>
    </div>
  );
}
