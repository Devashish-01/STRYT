import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const marketingDir = path.resolve(__dirname, "..");
const outRoot = path.join(marketingDir, "posts");
const bgDir = path.join(__dirname, "bg");
const iconPath = path.join(marketingDir, "reference-assets", "brand", "stryt-icon-512.png");

function toDataUri(filePath, mime) {
  return `data:${mime};base64,${fs.readFileSync(filePath).toString("base64")}`;
}

const iconDataUrl = toDataUri(iconPath, "image/png");
const bgStreet = toDataUri(path.join(bgDir, "hero_street_dusk.jpg"), "image/jpeg");
const bgSalon = toDataUri(path.join(bgDir, "hero_salon_queue.jpg"), "image/jpeg");
const bgShop = toDataUri(path.join(bgDir, "hero_local_shop.jpg"), "image/jpeg");
const bgPin = toDataUri(path.join(bgDir, "hero_brand_pin.jpg"), "image/jpeg");

const WIDTH = 1080;
const HEIGHT = 1350;

const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800;900&display=swap');
  :root {
    --brand-400: #a575fb;
    --brand-500: #8b47f5;
    --brand-600: #7c2fe8;
    --accent-400: #ffba2b;
    --accent-500: #ff9500;
    --green-400: #4ade80;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    overflow: hidden;
    font-family: 'Outfit', 'Segoe UI', system-ui, -apple-system, sans-serif;
    background: #14052c;
    color: #ffffff;
    -webkit-font-smoothing: antialiased;
  }
  .ad {
    position: relative;
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    background-color: #14052c;
  }
  .bg-img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    z-index: 0;
  }
  .scrim {
    position: absolute;
    inset: 0;
    z-index: 1;
  }
  .layer {
    position: relative;
    z-index: 3;
    height: 100%;
    display: flex;
    flex-direction: column;
    padding: 46px 56px 42px;
  }
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 16px;
    position: relative;
  }
  .brand-mark-wrap {
    width: 56px;
    height: 56px;
    border-radius: 15px;
    overflow: hidden;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45), 0 0 0 1.5px rgba(255, 255, 255, 0.22);
    flex-shrink: 0;
  }
  .brand-word-stack {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 3px;
  }
  .brand-word {
    font-family: 'Outfit', 'Segoe UI', system-ui, sans-serif;
    font-size: 36px;
    font-weight: 900;
    line-height: 0.92;
    letter-spacing: -0.02em;
    color: #ffffff;
  }
  .brand-tag {
    font-family: 'Outfit', 'Segoe UI', system-ui, sans-serif;
    font-size: 11.5px;
    font-weight: 700;
    line-height: 1;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: rgba(255, 210, 110, 0.92);
  }
  .eyebrow-pill {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 9px 18px;
    border-radius: 999px;
    background: rgba(18, 6, 40, 0.56);
    border: 1px solid rgba(255, 255, 255, 0.22);
    backdrop-filter: blur(14px);
    font-size: 16px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: rgba(255, 255, 255, 0.94);
  }
  .live-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--green-400);
    box-shadow: 0 0 0 4px rgba(74, 222, 128, 0.24);
  }
  .headline-block {
    margin-top: 34px;
  }
  .headline {
    font-size: 74px;
    font-weight: 800;
    line-height: 0.98;
    letter-spacing: -0.035em;
    text-shadow: 0 12px 36px rgba(10, 3, 24, 0.55);
  }
  .headline .amber {
    color: var(--accent-400);
  }
  .subhead {
    margin-top: 18px;
    font-size: 25px;
    font-weight: 500;
    line-height: 1.34;
    color: rgba(255, 255, 255, 0.86);
    max-width: 760px;
    text-shadow: 0 4px 18px rgba(10, 3, 24, 0.6);
  }
  .glass-card {
    background: rgba(18, 7, 40, 0.70);
    border: 1.5px solid rgba(255, 255, 255, 0.22);
    backdrop-filter: blur(22px);
    border-radius: 22px;
    box-shadow: 0 24px 56px rgba(8, 2, 20, 0.54), inset 0 1px 0 rgba(255, 255, 255, 0.16);
  }
  .bottom-cta-dock {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .lower-stack {
    margin-top: auto;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .cta-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 16px 18px 16px 26px;
    border-radius: 22px;
    background: rgba(16, 6, 36, 0.78);
    border: 1.5px solid rgba(255, 255, 255, 0.22);
    backdrop-filter: blur(24px);
    box-shadow: 0 24px 54px rgba(0, 0, 0, 0.45);
  }
  .cta-pill {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    padding: 16px 28px;
    border-radius: 15px;
    background: linear-gradient(95deg, #985eff 0%, #7c2fe8 100%);
    color: #ffffff;
    font-size: 25px;
    font-weight: 800;
    letter-spacing: -0.01em;
    white-space: nowrap;
    box-shadow: 0 10px 26px rgba(124, 47, 232, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.28);
  }
  .footer-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 18px;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.74);
    letter-spacing: 0.01em;
  }
  .dots { display: flex; align-items: center; gap: 9px; }
  .dot { width: 9px; height: 9px; border-radius: 999px; background: rgba(255,255,255,0.28); }
  .dot.active { width: 28px; background: var(--accent-400); }
`;

function appMarkSvg(size = 56) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 64 64" style="display:block;">
      <defs>
        <linearGradient id="strytMarkGrad" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#a575fb"/>
          <stop offset="100%" stop-color="#6b21cc"/>
        </linearGradient>
      </defs>
      <rect width="64" height="64" fill="url(#strytMarkGrad)"/>
      <path d="M32 13 C23 13 16 20 16 28.8 C16 39.5 32 52 32 52 C32 52 48 39.5 48 28.8 C48 20 41 13 32 13 Z" fill="#ffffff"/>
      <path d="M32 39 C25 34 39 24 32 19" stroke="#7c2fe8" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M32 39 C25 34 39 24 32 19" stroke="#ff9500" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-dasharray="0.5 3.6"/>
    </svg>
  `;
}

function headerBar(tag) {
  return `
    <div class="topbar">
      <div class="brand">
        <div class="brand-mark-wrap">${appMarkSvg(56)}</div>
        <div class="brand-word-stack">
          <div class="brand-word">STRYT</div>
          <div class="brand-tag">Your Street. Your People.</div>
        </div>
      </div>
      <div class="eyebrow-pill">
        <span class="live-dot"></span>
        <span>${tag}</span>
      </div>
    </div>
  `;
}

function ctaDock(title, sub, pillText, footerLeft, footerRight, carouselStep = null) {
  const rightContent = carouselStep
    ? `<div style="display:flex;align-items:center;gap:14px;"><div class="dots">${Array.from({ length: carouselStep.total }, (_, i) => `<span class="dot ${i + 1 === carouselStep.step ? "active" : ""}"></span>`).join("")}</div><span>${carouselStep.step} / ${carouselStep.total}</span></div>`
    : `<span>${footerRight}</span>`;
  return `
    <div class="bottom-cta-dock">
      <div class="cta-bar">
        <div>
          <div style="font-size:24px; font-weight:800; line-height:1.18; color:#fff;">${title}</div>
          <div style="font-size:18px; font-weight:500; color:rgba(255,255,255,0.74); margin-top:3px;">${sub}</div>
        </div>
        <div class="cta-pill">${pillText}</div>
      </div>
      <div class="footer-meta">
        <span>${footerLeft}</span>
        ${rightContent}
      </div>
    </div>
  `;
}

const ad1AskStreet = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="ad">
    <img class="bg-img" src="${bgStreet}" style="object-position: center 55%;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, rgba(16,5,36,0.90) 0%, rgba(22,8,48,0.72) 30%, rgba(16,5,36,0.06) 54%, rgba(14,4,30,0.88) 88%, rgba(12,3,26,0.96) 100%);
    "></div>
    <div class="layer">
      ${headerBar("Android Closed Test")}
      <div class="headline-block">
        <h1 class="headline">Stop asking <span class="amber">5 groups</span><br/>for a local pro.</h1>
        <p class="subhead">Post your need once within 1–5 km. Get direct quotes from verified nearby shops &amp; pros.</p>
      </div>

      <div class="lower-stack">
        <div class="glass-card" style="width: 590px; padding: 20px 24px;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom: 10px;">
            <span style="font-size:13px; font-weight:800; letter-spacing:0.08em; text-transform:uppercase; color:var(--accent-400);">Ask Your Street · 0.8 km away</span>
            <span style="background:rgba(74,222,128,0.18); color:#86efac; padding:4px 11px; border-radius:999px; font-size:13px; font-weight:700;">2 Quotes In</span>
          </div>
          <div style="font-size:21px; font-weight:700; color:#fff; margin-bottom:12px;">“Need split AC service today evening”</div>
          <div style="display:flex; align-items:center; justify-content:space-between; background:rgba(255,255,255,0.09); border:1px solid rgba(255,255,255,0.14); border-radius:14px; padding:12px 16px;">
            <div>
              <div style="font-size:17px; font-weight:800;">Kulkarni Cooling Works</div>
              <div style="font-size:14px; color:rgba(255,255,255,0.72);">Arrives 5:30 PM · Direct UPI</div>
            </div>
            <div style="font-size:24px; font-weight:800; color:var(--accent-400);">₹599</div>
          </div>
        </div>

        ${ctaDock(
          "Get your Google Play invite in DM",
          "Keep installed 14 days to help us launch.",
          "Comment “STRYT”",
          "@strytindia · stryt.in",
          "Your street. Your people."
        )}
      </div>
    </div>
  </div>
</body></html>`;

const ad2SkipWait = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="ad">
    <img class="bg-img" src="${bgSalon}" style="object-position: center 48%;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, rgba(16,4,36,0.88) 0%, rgba(22,6,48,0.46) 32%, rgba(16,4,36,0.04) 56%, rgba(13,3,29,0.88) 88%, rgba(11,2,24,0.96) 100%);
    "></div>
    <div class="layer">
      ${headerBar("Live Storefront Pulse")}
      <div class="headline-block">
        <h1 class="headline">Why walk in just to<br/>wait <span class="amber">45 minutes?</span></h1>
        <p class="subhead">See live salon &amp; shop queues before you step out. Grab your digital token remotely.</p>
      </div>

      <div class="lower-stack">
        <div class="glass-card" style="width: 470px; padding: 18px 22px;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
            <span style="display:inline-flex; align-items:center; gap:7px; font-size:13px; font-weight:800; color:#86efac; letter-spacing:0.06em; text-transform:uppercase;">
              <span class="live-dot" style="width:8px;height:8px;"></span> Open Now · 0.4 km
            </span>
            <span style="font-size:14px; font-weight:700; color:var(--accent-400);">~12 min wait</span>
          </div>
          <div style="font-size:21px; font-weight:800; margin-bottom:10px;">Style Up Hair Studio</div>
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <span style="font-size:16px; color:rgba(255,255,255,0.82); font-weight:600;">2 people ahead in queue</span>
            <span style="background:rgba(139,71,245,0.88); color:#fff; padding:7px 14px; border-radius:10px; font-size:14px; font-weight:800;">Join Queue →</span>
          </div>
        </div>

        ${ctaDock(
          "Try live queues in our Android closed test",
          "We’ll send your private Play invite in DM.",
          "Comment “STRYT”",
          "@strytindia · stryt.in",
          "Live Pulse · Zero Waiting"
        )}
      </div>
    </div>
  </div>
</body></html>`;

const ad3ZeroCommission = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="ad">
    <img class="bg-img" src="${bgShop}" style="object-position: center 45%;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, #160530 0%, #160530 19%, rgba(22,5,48,0.84) 28%, rgba(22,5,48,0.06) 44%, rgba(18,4,40,0.06) 66%, rgba(16,4,34,0.92) 77%, #130428 100%);
    "></div>
    <div class="layer">
      ${headerBar("For Local Shops & Solo Pros")}
      <div class="headline-block" style="margin-top: 26px;">
        <h1 class="headline">Apps take 30%.<br/>STRYT takes <span class="amber">0%.</span></h1>
        <p class="subhead">Direct UPI payments. Real customers within 1–5 km. Live orders, slots &amp; walk-in queues.</p>
      </div>

      <!-- Placed cleanly below counter top so the shop owner & pastries stay completely unobstructed -->
      <div class="lower-stack">
        <div style="display: flex; gap: 12px; justify-content: space-between;">
          <div class="glass-card" style="padding: 13px 18px; border-radius: 15px; font-size: 17.5px; font-weight: 700;">
            <span style="color:var(--accent-400); margin-right:6px;">₹0</span> Direct UPI Settlement
          </div>
          <div class="glass-card" style="padding: 13px 18px; border-radius: 15px; font-size: 17.5px; font-weight: 700;">
            <span style="color:var(--green-400); margin-right:6px;">●</span> 1–5 km Local Requests
          </div>
          <div class="glass-card" style="padding: 13px 18px; border-radius: 15px; font-size: 17.5px; font-weight: 700;">
            Kirana · Cafe · Salon · Pro
          </div>
        </div>
        ${ctaDock(
          "Onboard your shop free during closed testing",
          "DM sent automatically with Play early access.",
          "Comment “STRYT”",
          "@strytindia · stryt.in",
          "Built for Indian Streets"
        )}
      </div>
    </div>
  </div>
</body></html>`;

const ad4BrandPoster = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="ad">
    <img class="bg-img" src="${bgPin}" style="object-position: center center;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, rgba(16,4,36,0.88) 0%, rgba(20,5,44,0.45) 30%, rgba(16,4,36,0.02) 55%, rgba(13,3,30,0.88) 88%, rgba(11,2,25,0.97) 100%);
    "></div>
    <div class="layer">
      ${headerBar("Android Closed Test")}
      <div class="headline-block">
        <h1 class="headline">Your street.<br/><span class="amber">Alive</span> in one app.</h1>
        <p class="subhead">Open shops, live walk-in wait times, and direct local quotes—without middlemen.</p>
      </div>

      <div style="margin-top: auto; margin-bottom: 22px; display: flex; flex-direction: column; gap: 12px; width: 386px;">
        <div class="glass-card" style="padding: 15px 20px; border-radius: 16px;">
          <div style="font-size:18px; font-weight:800; color:#fff;">Ask Your Street</div>
          <div style="font-size:15px; color:rgba(255,255,255,0.74);">Post a need → get quotes within 1–5 km</div>
        </div>
        <div class="glass-card" style="padding: 15px 20px; border-radius: 16px;">
          <div style="font-size:18px; font-weight:800; color:#fff;">Live Queues &amp; Slots</div>
          <div style="font-size:15px; color:rgba(255,255,255,0.74);">See wait times before stepping out</div>
        </div>
        <div class="glass-card" style="padding: 15px 20px; border-radius: 16px;">
          <div style="font-size:18px; font-weight:800; color:var(--accent-400);">0% Commission UPI</div>
          <div style="font-size:15px; color:rgba(255,255,255,0.74);">Pay shops &amp; skilled pros directly</div>
        </div>
      </div>

      ${ctaDock(
        "Join our 14-day Android closed test",
        "No public email needed — we DM your invite privately.",
        "Comment “STRYT”",
        "@strytindia · stryt.in",
        "Your street. Your people."
      )}
    </div>
  </div>
</body></html>`;

const carouselSlide1 = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="ad">
    <img class="bg-img" src="${bgStreet}" style="object-position: center 55%;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, rgba(16,5,36,0.90) 0%, rgba(22,8,48,0.72) 30%, rgba(16,5,36,0.06) 54%, rgba(14,4,30,0.88) 88%, rgba(12,3,26,0.96) 100%);
    "></div>
    <div class="layer">
      ${headerBar("Android Closed Test")}
      <div class="headline-block">
        <h1 class="headline">Stop asking <span class="amber">5 groups</span><br/>for a local pro.</h1>
        <p class="subhead">Post your need once within 1–5 km. Get direct quotes from verified nearby shops &amp; pros.</p>
      </div>

      <div class="lower-stack">
        <div class="glass-card" style="width: 590px; padding: 20px 24px;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom: 10px;">
            <span style="font-size:13px; font-weight:800; letter-spacing:0.08em; text-transform:uppercase; color:var(--accent-400);">Ask Your Street · 0.8 km away</span>
            <span style="background:rgba(74,222,128,0.18); color:#86efac; padding:4px 11px; border-radius:999px; font-size:13px; font-weight:700;">2 Quotes In</span>
          </div>
          <div style="font-size:21px; font-weight:700; color:#fff; margin-bottom:12px;">“Need split AC service today evening”</div>
          <div style="display:flex; align-items:center; justify-content:space-between; background:rgba(255,255,255,0.09); border:1px solid rgba(255,255,255,0.14); border-radius:14px; padding:12px 16px;">
            <div>
              <div style="font-size:17px; font-weight:800;">Kulkarni Cooling Works</div>
              <div style="font-size:14px; color:rgba(255,255,255,0.72);">Arrives 5:30 PM · Direct UPI</div>
            </div>
            <div style="font-size:24px; font-weight:800; color:var(--accent-400);">₹599</div>
          </div>
        </div>

        <div class="bottom-cta-dock">
          <div class="footer-meta" style="border-top: 1px solid rgba(255,255,255,0.18); padding-top: 20px;">
            <span>Swipe to see how STRYT works →</span>
            <div style="display:flex;align-items:center;gap:14px;">
              <div class="dots"><span class="dot active"></span><span class="dot"></span><span class="dot"></span><span class="dot"></span></div>
              <span>1 / 4</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</body></html>`;

const carouselSlide2 = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="ad">
    <img class="bg-img" src="${bgSalon}" style="object-position: center 48%;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, rgba(16,4,36,0.88) 0%, rgba(22,6,48,0.46) 32%, rgba(16,4,36,0.04) 56%, rgba(13,3,29,0.88) 88%, rgba(11,2,24,0.96) 100%);
    "></div>
    <div class="layer">
      ${headerBar("Live Street Pulse")}
      <div class="headline-block">
        <h1 class="headline">Why walk in just to<br/>wait <span class="amber">45 minutes?</span></h1>
        <p class="subhead">See live salon &amp; shop queues before you step out. Grab your digital token remotely.</p>
      </div>

      <div class="lower-stack">
        <div class="glass-card" style="width: 470px; padding: 18px 22px;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
            <span style="display:inline-flex; align-items:center; gap:7px; font-size:13px; font-weight:800; color:#86efac; letter-spacing:0.06em; text-transform:uppercase;">
              <span class="live-dot" style="width:8px;height:8px;"></span> Open Now · 0.4 km
            </span>
            <span style="font-size:14px; font-weight:700; color:var(--accent-400);">~12 min wait</span>
          </div>
          <div style="font-size:21px; font-weight:800; margin-bottom:10px;">Style Up Hair Studio</div>
          <div style="display:flex; align-items:center; justify-content:space-between;">
            <span style="font-size:16px; color:rgba(255,255,255,0.82); font-weight:600;">2 people ahead in queue</span>
            <span style="background:rgba(139,71,245,0.88); color:#fff; padding:7px 14px; border-radius:10px; font-size:14px; font-weight:800;">Join Queue →</span>
          </div>
        </div>

        <div class="bottom-cta-dock">
          <div class="footer-meta" style="border-top: 1px solid rgba(255,255,255,0.18); padding-top: 20px;">
            <span>Swipe →</span>
            <div style="display:flex;align-items:center;gap:14px;">
              <div class="dots"><span class="dot"></span><span class="dot active"></span><span class="dot"></span><span class="dot"></span></div>
              <span>2 / 4</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</body></html>`;

const carouselSlide3 = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="ad">
    <img class="bg-img" src="${bgShop}" style="object-position: center 45%;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, #160530 0%, #160530 19%, rgba(22,5,48,0.84) 28%, rgba(22,5,48,0.06) 44%, rgba(18,4,40,0.06) 66%, rgba(16,4,34,0.92) 77%, #130428 100%);
    "></div>
    <div class="layer">
      ${headerBar("For Shops & Solo Pros")}
      <div class="headline-block" style="margin-top: 26px;">
        <h1 class="headline">Apps take 30%.<br/>STRYT takes <span class="amber">0%.</span></h1>
        <p class="subhead">Direct UPI payments. Real customers within 1–5 km. Storefront, orders &amp; queues in one app.</p>
      </div>

      <div class="lower-stack">
        <div style="display: flex; gap: 12px; justify-content: space-between;">
          <div class="glass-card" style="padding: 13px 18px; border-radius: 15px; font-size: 17.5px; font-weight: 700;">
            <span style="color:var(--accent-400); margin-right:6px;">₹0</span> Direct UPI Settlement
          </div>
          <div class="glass-card" style="padding: 13px 18px; border-radius: 15px; font-size: 17.5px; font-weight: 700;">
            <span style="color:var(--green-400); margin-right:6px;">●</span> 1–5 km Local Requests
          </div>
          <div class="glass-card" style="padding: 13px 18px; border-radius: 15px; font-size: 17.5px; font-weight: 700;">
            Kirana · Cafe · Salon · Pro
          </div>
        </div>
        <div class="bottom-cta-dock">
          <div class="footer-meta" style="border-top: 1px solid rgba(255,255,255,0.18); padding-top: 20px;">
            <span>Swipe to join the closed test →</span>
            <div style="display:flex;align-items:center;gap:14px;">
              <div class="dots"><span class="dot"></span><span class="dot"></span><span class="dot active"></span><span class="dot"></span></div>
              <span>3 / 4</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</body></html>`;

const carouselSlide4 = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="ad">
    <img class="bg-img" src="${bgPin}" style="object-position: center center;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, rgba(16,4,36,0.88) 0%, rgba(20,5,44,0.45) 30%, rgba(16,4,36,0.02) 55%, rgba(13,3,30,0.90) 88%, rgba(11,2,25,0.97) 100%);
    "></div>
    <div class="layer">
      ${headerBar("14-Day Android Closed Test")}
      <div class="headline-block">
        <h1 class="headline">Help us test <span class="amber">STRYT</span><br/>on your street.</h1>
        <p class="subhead">Be one of our early Android testers and shape what gets built before public Play Store launch.</p>
      </div>

      <div style="margin-top: auto; margin-bottom: 24px; width: 386px;">
        <div class="glass-card" style="padding: 18px 22px; border-radius: 20px;">
          <div style="font-size:14px; font-weight:800; color:var(--accent-400); letter-spacing:0.06em; text-transform:uppercase; margin-bottom:6px;">How It Works</div>
          <div style="font-size:18px; font-weight:700; line-height:1.42; color:#fff;">
            1. Comment “STRYT” below<br/>
            2. Get Play test steps in DM<br/>
            3. Keep installed 14 days
          </div>
        </div>
      </div>

      ${ctaDock(
        "Get your Google Play invite privately",
        "No public email comments needed.",
        "Comment “STRYT”",
        "@strytindia · stryt.in",
        "",
        { step: 4, total: 4 }
      )}
    </div>
  </div>
</body></html>`;

const jobs = [
  { out: path.join(outRoot, "01_Ad_Ask_Your_Street.png"), html: ad1AskStreet },
  { out: path.join(outRoot, "02_Ad_Skip_The_Wait.png"), html: ad2SkipWait },
  { out: path.join(outRoot, "03_Ad_Zero_Commission_Shops.png"), html: ad3ZeroCommission },
  { out: path.join(outRoot, "04_Ad_Brand_Poster_Closed_Test.png"), html: ad4BrandPoster },
  { out: path.join(outRoot, "01_Ask_Your_Street_Carousel", "Slide_01.png"), html: carouselSlide1 },
  { out: path.join(outRoot, "01_Ask_Your_Street_Carousel", "Slide_02.png"), html: carouselSlide2 },
  { out: path.join(outRoot, "01_Ask_Your_Street_Carousel", "Slide_03.png"), html: carouselSlide3 },
  { out: path.join(outRoot, "01_Ask_Your_Street_Carousel", "Slide_04.png"), html: carouselSlide4 },
];

async function run() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    for (const job of jobs) {
      fs.mkdirSync(path.dirname(job.out), { recursive: true });
      await page.setContent(job.html, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: job.out, type: "png" });
      console.log("Rendered:", path.relative(marketingDir, job.out));
    }
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
