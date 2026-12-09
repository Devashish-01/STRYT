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
const bgPhone = toDataUri(path.join(bgDir, "hero_phone_hand.jpg"), "image/jpeg");
const bgPin = toDataUri(path.join(bgDir, "hero_brand_pin.jpg"), "image/jpeg");
const bgStreet = toDataUri(path.join(bgDir, "hero_street_dusk.jpg"), "image/jpeg");

const SHARED_CSS = `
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
    overflow: hidden;
    font-family: 'Outfit', 'Segoe UI', system-ui, -apple-system, sans-serif;
    background: #14052c;
    color: #ffffff;
    -webkit-font-smoothing: antialiased;
  }
  .ad {
    position: relative;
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
  .scrim { position: absolute; inset: 0; z-index: 1; }
  .layer {
    position: relative;
    z-index: 3;
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  .topbar { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 16px; position: relative; }
  .brand-mark-wrap {
    width: 56px; height: 56px; border-radius: 15px; overflow: hidden; flex-shrink: 0;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45), 0 0 0 1.5px rgba(255, 255, 255, 0.22);
  }
  .brand-word-stack { display: flex; flex-direction: column; justify-content: center; gap: 3px; }
  .brand-word {
    font-family: 'Outfit', 'Segoe UI', system-ui, sans-serif;
    font-size: 36px; font-weight: 900; line-height: 0.92; letter-spacing: -0.02em; color: #ffffff;
  }
  .brand-tag {
    font-family: 'Outfit', 'Segoe UI', system-ui, sans-serif;
    font-size: 11.5px; font-weight: 700; line-height: 1; letter-spacing: 0.16em;
    text-transform: uppercase; color: rgba(255, 210, 110, 0.92);
  }
  .eyebrow-pill {
    display: inline-flex; align-items: center; gap: 9px; padding: 9px 18px; border-radius: 999px;
    background: rgba(18, 6, 40, 0.58); border: 1px solid rgba(255, 255, 255, 0.22);
    backdrop-filter: blur(14px); font-size: 16px; font-weight: 700; letter-spacing: 0.08em;
    text-transform: uppercase; color: rgba(255, 255, 255, 0.94);
  }
  .live-dot {
    width: 9px; height: 9px; border-radius: 50%; background: var(--green-400);
    box-shadow: 0 0 0 4px rgba(74, 222, 128, 0.24);
  }
  .headline {
    font-weight: 800; line-height: 0.98; letter-spacing: -0.035em;
    text-shadow: 0 12px 36px rgba(10, 3, 24, 0.62);
  }
  .headline .amber { color: var(--accent-400); }
  .subhead {
    margin-top: 18px; font-weight: 500; line-height: 1.34;
    color: rgba(255, 255, 255, 0.88); text-shadow: 0 4px 18px rgba(10, 3, 24, 0.65);
  }
  .glass-card {
    background: rgba(18, 7, 40, 0.72); border: 1.5px solid rgba(255, 255, 255, 0.22);
    backdrop-filter: blur(22px); border-radius: 22px;
    box-shadow: 0 24px 56px rgba(8, 2, 20, 0.54), inset 0 1px 0 rgba(255, 255, 255, 0.16);
  }
  .lower-stack { margin-top: auto; display: flex; flex-direction: column; gap: 18px; }
  .cta-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 20px;
    padding: 16px 18px 16px 26px; border-radius: 22px;
    background: rgba(16, 6, 36, 0.78); border: 1.5px solid rgba(255, 255, 255, 0.22);
    backdrop-filter: blur(24px); box-shadow: 0 24px 54px rgba(0, 0, 0, 0.45);
  }
  .cta-pill {
    display: inline-flex; align-items: center; gap: 12px; padding: 16px 28px; border-radius: 15px;
    background: linear-gradient(95deg, #985eff 0%, #7c2fe8 100%); color: #ffffff;
    font-size: 25px; font-weight: 800; letter-spacing: -0.01em; white-space: nowrap;
    box-shadow: 0 10px 26px rgba(124, 47, 232, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.28);
  }
  .footer-meta {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 18px; font-weight: 600; color: rgba(255, 255, 255, 0.76);
  }
  .dots { display: flex; align-items: center; gap: 9px; }
  .dot { width: 9px; height: 9px; border-radius: 999px; background: rgba(255,255,255,0.28); }
  .dot.active { width: 28px; background: var(--accent-400); }
  .step-num {
    width: 58px; height: 58px; border-radius: 16px; flex-shrink: 0;
    background: linear-gradient(135deg, rgba(255,186,43,0.22), rgba(139,71,245,0.28));
    border: 1.5px solid rgba(255,186,43,0.45);
    display: flex; align-items: center; justify-content: center;
    font-size: 23px; font-weight: 800; color: var(--accent-400);
  }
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

function carouselDots(step, total) {
  return `<div style="display:flex;align-items:center;gap:14px;"><div class="dots">${Array.from({ length: total }, (_, i) => `<span class="dot ${i + 1 === step ? "active" : ""}"></span>`).join("")}</div><span>${step} / ${total}</span></div>`;
}

// ============================================================================
// CAROUSEL 02: TESTER OPT-IN CAROUSEL (1080x1350, 3 SLIDES)
// ============================================================================
const optInSlide1 = `<!doctype html><html><head><meta charset="utf-8"><style>${SHARED_CSS}</style></head><body>
  <div class="ad" style="width:1080px;height:1350px;">
    <img class="bg-img" src="${bgPhone}" style="object-position: center 46%;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, rgba(16,5,36,0.92) 0%, rgba(20,6,44,0.70) 32%, rgba(16,5,36,0.12) 55%, rgba(12,4,26,0.86) 86%, rgba(10,3,22,0.96) 100%);
    "></div>
    <div class="layer" style="padding: 46px 56px 42px;">
      ${headerBar("14-Day Closed Test")}
      <div style="margin-top: 30px;">
        <h1 class="headline" style="font-size: 72px;">Help unlock <span class="amber">STRYT</span><br/>on Google Play.</h1>
        <p class="subhead" style="font-size: 25px; max-width: 780px;">Google requires 12+ Android testers opted in for 14 days before public launch. Takes 30 seconds to join.</p>
      </div>

      <!-- Subtle glowing vector app icon aligned cleanly inside the held phone screen -->
      <div style="position:absolute; left: 486px; top: 604px; transform: rotate(2.5deg); display:flex; flex-direction:column; align-items:center; gap:10px; pointer-events:none;">
        <div style="width:94px; height:94px; border-radius:24px; overflow:hidden; box-shadow:0 12px 34px rgba(139,71,245,0.65), 0 0 0 1.5px rgba(255,255,255,0.22);">${appMarkSvg(94)}</div>
        <div style="font-size:20px; font-weight:900; letter-spacing:0.06em; color:rgba(255,255,255,0.92);">STRYT</div>
      </div>

      <div class="lower-stack">
        <div class="glass-card" style="width: 495px; padding: 18px 22px;">
          <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
            <span style="font-size:13px; font-weight:800; color:var(--accent-400); letter-spacing:0.08em; text-transform:uppercase;">Official Google Play Build</span>
            <span style="background:rgba(74,222,128,0.18); color:#86efac; padding:3px 10px; border-radius:999px; font-size:12.5px; font-weight:700;">Android</span>
          </div>
          <div style="font-size:20px; font-weight:800;">Become a Founding Tester</div>
          <div style="font-size:15.5px; color:rgba(255,255,255,0.78); margin-top:3px;">Official Play Store opt-in — zero sketchy APKs.</div>
        </div>

        <div class="footer-meta" style="border-top: 1px solid rgba(255,255,255,0.18); padding-top: 20px;">
          <span>Swipe for the 30-second opt-in steps →</span>
          ${carouselDots(1, 3)}
        </div>
      </div>
    </div>
  </div>
</body></html>`;

const optInSlide2 = `<!doctype html><html><head><meta charset="utf-8"><style>${SHARED_CSS}</style></head><body>
  <div class="ad" style="width:1080px;height:1350px;">
    <img class="bg-img" src="${bgPin}" style="object-position: center center; opacity: 0.45;" />
    <div class="scrim" style="background:
      linear-gradient(165deg, rgba(20,5,44,0.92) 0%, rgba(34,11,72,0.84) 55%, rgba(16,4,36,0.95) 100%);
    "></div>
    <div class="layer" style="padding: 46px 56px 42px;">
      ${headerBar("30-Second Opt-In")}
      <div style="margin-top: 32px;">
        <h1 class="headline" style="font-size: 66px;">3 steps to <span class="amber">opt in</span><br/>without errors.</h1>
        <p class="subhead" style="font-size: 24px; max-width: 780px;">Follow this exact order so Google Play counts your 14 days properly.</p>
      </div>

      <div style="margin-top: 44px; display: flex; flex-direction: column; gap: 24px;">
        <div class="glass-card" style="padding: 30px 32px; display:flex; align-items:center; gap:24px;">
          <div class="step-num" style="width:64px;height:64px;font-size:24px;">01</div>
          <div>
            <div style="font-size:26px; font-weight:800; margin-bottom:5px;">Comment “STRYT” on this post</div>
            <div style="font-size:19.5px; color:rgba(255,255,255,0.82); line-height:1.38;">We’ll DM your invite steps privately—never post your Gmail publicly in comments.</div>
          </div>
        </div>

        <div class="glass-card" style="padding: 30px 32px; display:flex; align-items:center; gap:24px;">
          <div class="step-num" style="width:64px;height:64px;font-size:24px;">02</div>
          <div>
            <div style="font-size:26px; font-weight:800; margin-bottom:5px;">Open with your Play Store Gmail &amp; tap “Become a tester”</div>
            <div style="font-size:19.5px; color:rgba(255,255,255,0.82); line-height:1.38;">Make sure the Google account in your browser matches your Android Play Store app.</div>
          </div>
        </div>

        <div class="glass-card" style="padding: 30px 32px; display:flex; align-items:center; gap:24px;">
          <div class="step-num" style="width:64px;height:64px;font-size:24px;">03</div>
          <div>
            <div style="font-size:26px; font-weight:800; margin-bottom:5px;">Install STRYT &amp; keep it for 14 days</div>
            <div style="font-size:19.5px; color:rgba(255,255,255,0.82); line-height:1.38;">Try nearby discovery or Ask Your Street, and don’t opt out before Day 14.</div>
          </div>
        </div>

        <div style="background:rgba(255,186,43,0.12); border:1.5px solid rgba(255,186,43,0.34); border-radius:20px; padding:22px 28px; display:flex; align-items:center; justify-content:space-between; gap:18px;">
          <div>
            <div style="font-size:19px; font-weight:800; color:var(--accent-400); margin-bottom:3px;">Why 14 continuous days?</div>
            <div style="font-size:17.5px; color:rgba(255,255,255,0.86);">Google Play requires 12+ testers to stay opted in for 14 full days before approving public release.</div>
          </div>
        </div>
      </div>

      <div class="lower-stack">
        <div class="footer-meta" style="border-top: 1px solid rgba(255,255,255,0.18); padding-top: 20px;">
          <span>Swipe to grab your invite →</span>
          ${carouselDots(2, 3)}
        </div>
      </div>
    </div>
  </div>
</body></html>`;

const optInSlide3 = `<!doctype html><html><head><meta charset="utf-8"><style>${SHARED_CSS}</style></head><body>
  <div class="ad" style="width:1080px;height:1350px;">
    <img class="bg-img" src="${bgStreet}" style="object-position: center 55%;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, rgba(16,5,36,0.92) 0%, rgba(22,8,48,0.74) 32%, rgba(16,5,36,0.12) 55%, rgba(14,4,30,0.90) 84%, rgba(11,2,25,0.97) 100%);
    "></div>
    <div class="layer" style="padding: 46px 56px 42px;">
      ${headerBar("Join Closed Testing")}
      <div style="margin-top: 32px;">
        <h1 class="headline" style="font-size: 70px;">Test your street.<br/><span class="amber">Shape</span> what ships.</h1>
        <p class="subhead" style="font-size: 25px; max-width: 760px;">Explore open local shops, check live wait times &amp; Ask Your Street—and tell us every bug you spot.</p>
      </div>

      <div class="lower-stack">
        <div style="display:flex; gap:14px;">
          <div class="glass-card" style="flex:1; padding:18px 22px; border-radius:18px;">
            <div style="font-size:18px; font-weight:800; color:var(--accent-400); margin-bottom:4px;">Direct Founder Access</div>
            <div style="font-size:15.5px; color:rgba(255,255,255,0.80); line-height:1.35;">Your feedback fixes real bugs before public launch.</div>
          </div>
          <div class="glass-card" style="flex:1; padding:18px 22px; border-radius:18px;">
            <div style="font-size:18px; font-weight:800; color:#86efac; margin-bottom:4px;">0% Commission Shops</div>
            <div style="font-size:15.5px; color:rgba(255,255,255,0.80); line-height:1.35;">Got a shop or skill? List free during closed testing.</div>
          </div>
        </div>

        <div class="cta-bar">
          <div>
            <div style="font-size:24px; font-weight:800; line-height:1.18; color:#fff;">Ready to join the 14-day test?</div>
            <div style="font-size:18px; font-weight:500; color:rgba(255,255,255,0.74); margin-top:3px;">We’ll DM your Google Play invite in seconds.</div>
          </div>
          <div class="cta-pill">Comment “STRYT”</div>
        </div>

        <div class="footer-meta">
          <span>@strytindia · stryt.in</span>
          ${carouselDots(3, 3)}
        </div>
      </div>
    </div>
  </div>
</body></html>`;

// ============================================================================
// STORIES (1080x1920, 9:16 VERTICAL — RESPECTS IG TOP 220px & BOTTOM 340px SAFE ZONES)
// ============================================================================
const story1TapToJoin = `<!doctype html><html><head><meta charset="utf-8"><style>${SHARED_CSS}</style></head><body>
  <div class="ad" style="width:1080px;height:1920px;">
    <img class="bg-img" src="${bgPhone}" style="object-position: center center;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, rgba(16,5,36,0.92) 0%, rgba(20,6,44,0.72) 28%, rgba(16,5,36,0.12) 48%, rgba(14,4,30,0.40) 68%, rgba(12,3,26,0.92) 86%, rgba(10,2,22,0.98) 100%);
    "></div>
    <div class="layer" style="padding: 210px 64px 310px;">
      ${headerBar("14-Day Android Closed Test")}
      <div style="margin-top: 42px;">
        <h1 class="headline" style="font-size: 82px;">Got an Android?<br/>Help us launch <span class="amber">STRYT.</span></h1>
        <p class="subhead" style="font-size: 30px; max-width: 860px;">Google requires 14 days of closed testing before public Play Store launch. Opt in in 30 seconds.</p>
      </div>

      <!-- Subtle glowing vector app icon aligned inside held phone -->
      <div style="position:absolute; left: 500px; top: 916px; transform: rotate(2.5deg); display:flex; flex-direction:column; align-items:center; gap:12px; pointer-events:none;">
        <div style="width:104px; height:104px; border-radius:26px; overflow:hidden; box-shadow:0 14px 36px rgba(139,71,245,0.68), 0 0 0 1.5px rgba(255,255,255,0.22);">${appMarkSvg(104)}</div>
        <div style="font-size:22px; font-weight:900; letter-spacing:0.06em; color:rgba(255,255,255,0.92);">STRYT</div>
      </div>

      <div class="lower-stack" style="gap: 24px;">
        <div class="glass-card" style="padding: 26px 32px; text-align:center;">
          <div style="font-size: 20px; font-weight: 800; color: var(--accent-400); letter-spacing: 0.06em; text-transform: uppercase; margin-bottom: 8px;">Your Street · Your People</div>
          <div style="font-size: 30px; font-weight: 800; line-height: 1.25;">Tap the link below or reply “STRYT” ↓</div>
          <div style="font-size: 21px; color: rgba(255,255,255,0.78); margin-top: 8px;">Use your Play Store Gmail &amp; keep installed 14 days</div>
        </div>
      </div>
    </div>
  </div>
</body></html>`;

const story2Steps = `<!doctype html><html><head><meta charset="utf-8"><style>${SHARED_CSS}</style></head><body>
  <div class="ad" style="width:1080px;height:1920px;">
    <img class="bg-img" src="${bgPin}" style="object-position: center center; opacity: 0.42;" />
    <div class="scrim" style="background:
      linear-gradient(175deg, rgba(18,5,40,0.92) 0%, rgba(34,11,72,0.84) 52%, rgba(12,3,28,0.96) 100%);
    "></div>
    <div class="layer" style="padding: 210px 64px 310px;">
      ${headerBar("How To Opt In")}
      <div style="margin-top: 42px;">
        <h1 class="headline" style="font-size: 78px;">30-second<br/><span class="amber">tester</span> checklist.</h1>
        <p class="subhead" style="font-size: 29px;">Do these 3 quick steps so Play Store activates your access:</p>
      </div>

      <div style="margin-top: 52px; display:flex; flex-direction:column; gap:26px;">
        <div class="glass-card" style="padding: 32px; display:flex; align-items:center; gap:24px;">
          <div class="step-num" style="width:68px;height:68px;font-size:26px;">01</div>
          <div>
            <div style="font-size:29px; font-weight:800; margin-bottom:6px;">Open link with Play Gmail</div>
            <div style="font-size:22px; color:rgba(255,255,255,0.82); line-height:1.35;">Use the exact Google account signed into Play Store.</div>
          </div>
        </div>

        <div class="glass-card" style="padding: 32px; display:flex; align-items:center; gap:24px;">
          <div class="step-num" style="width:68px;height:68px;font-size:26px;">02</div>
          <div>
            <div style="font-size:29px; font-weight:800; margin-bottom:6px;">Tap “Become a tester”</div>
            <div style="font-size:22px; color:rgba(255,255,255,0.82); line-height:1.35;">Then tap the Google Play download link to install STRYT.</div>
          </div>
        </div>

        <div class="glass-card" style="padding: 32px; display:flex; align-items:center; gap:24px;">
          <div class="step-num" style="width:68px;height:68px;font-size:26px;">03</div>
          <div>
            <div style="font-size:29px; font-weight:800; margin-bottom:6px;">Keep installed for 14 days</div>
            <div style="font-size:22px; color:rgba(255,255,255,0.82); line-height:1.35;">Don’t opt out early—drop any bugs in our DMs!</div>
          </div>
        </div>

        <div style="background:rgba(255,186,43,0.12); border:1.5px solid rgba(255,186,43,0.34); border-radius:22px; padding:26px 32px;">
          <div style="font-size:22px; font-weight:800; color:var(--accent-400); margin-bottom:5px;">Troubleshooting “Item not found”?</div>
          <div style="font-size:20px; color:rgba(255,255,255,0.86); line-height:1.38;">Switch Google Play to the exact Gmail you joined with, or reply “STRYT” in DM for instant help.</div>
        </div>
      </div>

      <div class="lower-stack">
        <div style="text-align:center; font-size:26px; font-weight:800; color:var(--accent-400);">
          Tap the closed-test link sticker below ↓
        </div>
      </div>
    </div>
  </div>
</body></html>`;

const story3Poll = `<!doctype html><html><head><meta charset="utf-8"><style>${SHARED_CSS}</style></head><body>
  <div class="ad" style="width:1080px;height:1920px;">
    <img class="bg-img" src="${bgStreet}" style="object-position: center 58%;" />
    <div class="scrim" style="background:
      linear-gradient(180deg, rgba(16,5,36,0.92) 0%, rgba(22,8,48,0.74) 30%, rgba(16,5,36,0.14) 52%, rgba(14,4,30,0.88) 84%, rgba(10,2,22,0.97) 100%);
    "></div>
    <div class="layer" style="padding: 210px 64px 310px;">
      ${headerBar("14-Day Closed Test")}
      <div style="margin-top: 42px;">
        <h1 class="headline" style="font-size: 78px;">Want <span class="amber">STRYT</span><br/>on your phone?</h1>
        <p class="subhead" style="font-size: 29px; max-width: 840px;">Live shop queues, nearby skilled pros &amp; 0%-fee direct UPI—testing now on Android.</p>
      </div>

      <div class="lower-stack">
        <div class="glass-card" style="padding: 36px 36px 34px; text-align:center;">
          <div style="font-size: 19px; font-weight: 800; color: var(--accent-400); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 10px;">Google Play Launch Goal</div>
          <div style="font-size: 34px; font-weight: 800; line-height: 1.15; margin-bottom: 12px;">12+ Android testers for 14 days</div>
          <div style="font-size: 21px; color: rgba(255,255,255,0.82); margin-bottom: 24px;">Google requires 12 continuous opted-in testers before we can unlock public download.</div>
          <div style="background: linear-gradient(95deg, #985eff 0%, #7c2fe8 100%); border-radius: 18px; padding: 22px 28px; display:flex; align-items:center; justify-content:space-between; box-shadow: 0 12px 30px rgba(124,47,232,0.48), inset 0 1px 0 rgba(255,255,255,0.28);">
            <span style="font-size: 29px; font-weight: 800; color: #fff;">Reply “STRYT” to join</span>
            <span style="font-size: 20px; font-weight: 700; background: rgba(255,255,255,0.18); padding: 8px 16px; border-radius: 10px;">Get Play Link ↗</span>
          </div>
          <div style="font-size: 18px; color: rgba(255,255,255,0.70); margin-top: 14px;">Takes 30 sec · Official Google Play build</div>
        </div>
      </div>
    </div>
  </div>
</body></html>`;

const jobs = [
  { out: path.join(outRoot, "02_Tester_Opt_In_Carousel", "Slide_01.png"), html: optInSlide1, w: 1080, h: 1350 },
  { out: path.join(outRoot, "02_Tester_Opt_In_Carousel", "Slide_02.png"), html: optInSlide2, w: 1080, h: 1350 },
  { out: path.join(outRoot, "02_Tester_Opt_In_Carousel", "Slide_03.png"), html: optInSlide3, w: 1080, h: 1350 },
  { out: path.join(outRoot, "03_Tester_Opt_In_Stories", "Story_01_Tap_To_Join.png"), html: story1TapToJoin, w: 1080, h: 1920 },
  { out: path.join(outRoot, "03_Tester_Opt_In_Stories", "Story_02_3_Steps_Checklist.png"), html: story2Steps, w: 1080, h: 1920 },
  { out: path.join(outRoot, "03_Tester_Opt_In_Stories", "Story_03_Poll_Sticker_Card.png"), html: story3Poll, w: 1080, h: 1920 },
];

async function run() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
    for (const job of jobs) {
      fs.mkdirSync(path.dirname(job.out), { recursive: true });
      await page.setViewportSize({ width: job.w, height: job.h });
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
