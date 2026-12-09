import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const marketingDir = path.resolve(__dirname, "..");
const outRoot = path.join(marketingDir, "reddit");
const bgDir = path.join(__dirname, "bg");

function toDataUri(filePath, mime) {
  return `data:${mime};base64,${fs.readFileSync(filePath).toString("base64")}`;
}

const bgPin = toDataUri(path.join(bgDir, "hero_brand_pin.jpg"), "image/jpeg");
const bgStreet = toDataUri(path.join(bgDir, "hero_street_dusk.jpg"), "image/jpeg");

const WIDTH = 1600;
const HEIGHT = 900;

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

const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800;900&display=swap');
  :root {
    --brand-400: #a575fb;
    --brand-500: #8b47f5;
    --brand-600: #7c2fe8;
    --accent-400: #ffba2b;
    --green-400: #4ade80;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden;
    font-family: 'Outfit', 'Segoe UI', system-ui, -apple-system, sans-serif;
    background: #14052c; color: #ffffff;
    -webkit-font-smoothing: antialiased;
  }
  .canvas {
    position: relative; width: ${WIDTH}px; height: ${HEIGHT}px;
    overflow: hidden; background: #14052c; display: flex;
  }
  .bg-right {
    position: absolute; right: 0; top: 0; bottom: 0; width: 66%;
    object-fit: cover; z-index: 0;
  }
  .scrim-lr {
    position: absolute; inset: 0; z-index: 1;
    background:
      linear-gradient(90deg, #14052c 0%, #170633 38%, rgba(20,5,44,0.84) 52%, rgba(20,5,44,0.18) 76%, rgba(16,4,34,0.38) 100%),
      linear-gradient(180deg, rgba(16,4,34,0.45) 0%, transparent 25%, transparent 78%, rgba(14,3,30,0.88) 100%);
  }
  .content {
    position: relative; z-index: 3; width: 100%; height: 100%;
    padding: 56px 68px; display: flex; flex-direction: column;
  }
  .topbar { display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 16px; }
  .brand-mark-wrap {
    width: 56px; height: 56px; border-radius: 15px; overflow: hidden; flex-shrink: 0;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45), 0 0 0 1.5px rgba(255, 255, 255, 0.22);
  }
  .brand-word-stack { display: flex; flex-direction: column; gap: 3px; }
  .brand-word { font-size: 36px; font-weight: 900; line-height: 0.92; letter-spacing: -0.02em; }
  .brand-tag {
    font-size: 11.5px; font-weight: 700; line-height: 1; letter-spacing: 0.16em;
    text-transform: uppercase; color: rgba(255, 210, 110, 0.92);
  }
  .eyebrow-pill {
    display: inline-flex; align-items: center; gap: 9px; padding: 10px 20px; border-radius: 999px;
    background: rgba(18, 6, 40, 0.65); border: 1px solid rgba(255, 255, 255, 0.22);
    backdrop-filter: blur(14px); font-size: 15px; font-weight: 700; letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .live-dot {
    width: 9px; height: 9px; border-radius: 50%; background: var(--green-400);
    box-shadow: 0 0 0 4px rgba(74, 222, 128, 0.24);
  }
  .main-grid {
    margin-top: 44px; display: grid; grid-template-columns: 790px 1fr; gap: 48px; align-items: center; flex: 1;
  }
  .headline {
    font-size: 70px; font-weight: 800; line-height: 1.00; letter-spacing: -0.035em;
    text-shadow: 0 10px 30px rgba(8, 2, 20, 0.55);
  }
  .headline .amber { color: var(--accent-400); }
  .subhead {
    margin-top: 20px; font-size: 24px; font-weight: 500; line-height: 1.38;
    color: rgba(255, 255, 255, 0.86); max-width: 720px;
  }
  .glass-card {
    background: rgba(18, 7, 40, 0.74); border: 1.5px solid rgba(255, 255, 255, 0.22);
    backdrop-filter: blur(22px); border-radius: 20px;
    box-shadow: 0 24px 56px rgba(8, 2, 20, 0.56), inset 0 1px 0 rgba(255, 255, 255, 0.16);
  }
  .pill-row { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 28px; }
  .feature-chip {
    padding: 12px 18px; border-radius: 14px; font-size: 18px; font-weight: 700;
    background: rgba(255, 255, 255, 0.09); border: 1px solid rgba(255, 255, 255, 0.18);
  }
  .footer-bar {
    margin-top: auto; padding-top: 22px; border-top: 1px solid rgba(255, 255, 255, 0.16);
    display: flex; align-items: center; justify-content: space-between;
    font-size: 19px; font-weight: 600; color: rgba(255, 255, 255, 0.82);
  }
`;

function topBar(tag) {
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

// 1. r/AndroidClosedTesting & r/TestersCommunity Banner (1600x900)
const redditClosedTestBanner = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="canvas">
    <img class="bg-right" src="${bgPin}" style="width: 58%; height: 124%; top: -165px; object-position: center center;" />
    <div class="scrim-lr"></div>
    <div class="content">
      ${topBar("14-Day Closed Test · Test-for-Test")}

      <div class="main-grid">
        <div>
          <h1 class="headline">Help test <span class="amber">STRYT</span><br/>on Android.</h1>
          <p class="subhead">Hyperlocal street discovery, live salon/shop walk-in queues, and reverse-bidding local requests. Drop your links in comments—I’ll test yours 14+ days back.</p>
          <div class="pill-row">
            <div class="feature-chip">Nearby Open Shops</div>
            <div class="feature-chip">Live Walk-in Queues</div>
            <div class="feature-chip">Ask Your Street Quotes</div>
            <div class="feature-chip" style="color:var(--accent-400);">0% Fee Direct UPI</div>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:18px; align-items:flex-end; justify-content:flex-end; height:100%; padding-bottom: 18px;">
          <div class="glass-card" style="width: 490px; padding: 24px 28px;">
            <div style="font-size:14px; font-weight:800; color:var(--accent-400); letter-spacing:0.08em; text-transform:uppercase; margin-bottom:10px;">30-Second Opt-In Flow</div>
            <div style="font-size:20px; font-weight:700; line-height:1.5; color:#fff;">
              1. Join Google Group link in post<br/>
              2. Tap “Become a tester” on Play<br/>
              3. Install &amp; comment your app links
            </div>
          </div>
        </div>
      </div>

      <div class="footer-bar">
        <span>Official Google Play Closed Beta · in.stryt.app</span>
        <span style="color:var(--accent-400);">stryt.in · Guest mode available</span>
      </div>
    </div>
  </div>
</body></html>`;

// 2. r/pune & Beta Feedback Showcase Banner (1600x900)
const redditLocalShowcase = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
  <div class="canvas">
    <img class="bg-right" src="${bgStreet}" style="width: 72%; object-position: center 54%;" />
    <div class="scrim-lr"></div>
    <div class="content">
      ${topBar("Early Beta · Looking for Honest Feedback")}

      <div class="main-grid">
        <div>
          <h1 class="headline">Your street, <span class="amber">live.</span><br/>Zero middlemen.</h1>
          <p class="subhead">Built to replace society WhatsApp chaos, 45-min barber waits, and 25–40% aggregator commissions for local shops &amp; skilled pros.</p>
          <div class="pill-row">
            <div class="feature-chip"><span style="color:var(--green-400);margin-right:6px;">●</span> 1–5 km Local Radius</div>
            <div class="feature-chip"><span style="color:var(--accent-400);margin-right:6px;">₹0</span> Direct UPI</div>
            <div class="feature-chip">Kirana · Cafe · Salon · Repair</div>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:18px; align-items:flex-end;">
          <div class="glass-card" style="width: 540px; padding: 22px 26px;">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
              <span style="font-size:13px; font-weight:800; letter-spacing:0.08em; text-transform:uppercase; color:var(--accent-400);">Ask Your Street · 0.8 km</span>
              <span style="background:rgba(74,222,128,0.18); color:#86efac; padding:4px 11px; border-radius:999px; font-size:13px; font-weight:700;">2 Quotes In</span>
            </div>
            <div style="font-size:20px; font-weight:700; margin-bottom:12px;">“Need split AC service today evening”</div>
            <div style="display:flex; align-items:center; justify-content:space-between; background:rgba(255,255,255,0.09); border:1px solid rgba(255,255,255,0.14); border-radius:12px; padding:12px 16px;">
              <div>
                <div style="font-size:17px; font-weight:800;">Kulkarni Cooling Works</div>
                <div style="font-size:14px; color:rgba(255,255,255,0.72);">Arrives 5:30 PM · Direct UPI</div>
              </div>
              <div style="font-size:24px; font-weight:800; color:var(--accent-400);">₹599</div>
            </div>
          </div>

          <div class="glass-card" style="width: 540px; padding: 18px 24px;">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
              <span style="display:inline-flex; align-items:center; gap:7px; font-size:13px; font-weight:800; color:#86efac; letter-spacing:0.06em; text-transform:uppercase;">
                <span class="live-dot" style="width:8px;height:8px;"></span> Open Now · 0.4 km
              </span>
              <span style="font-size:14px; font-weight:700; color:var(--accent-400);">~12 min wait</span>
            </div>
            <div style="display:flex; align-items:center; justify-content:space-between;">
              <div>
                <div style="font-size:20px; font-weight:800;">Style Up Hair Studio</div>
                <div style="font-size:15px; color:rgba(255,255,255,0.78);">2 people ahead in walk-in queue</div>
              </div>
              <span style="background:rgba(139,71,245,0.9); color:#fff; padding:8px 16px; border-radius:10px; font-size:14px; font-weight:800;">Join Queue →</span>
            </div>
          </div>
        </div>
      </div>

      <div class="footer-bar">
        <span>Android Play Closed Beta · Feedback Welcome</span>
        <span style="color:var(--accent-400);">stryt.in</span>
      </div>
    </div>
  </div>
</body></html>`;

const jobs = [
  { out: path.join(outRoot, "01_Reddit_Closed_Test_Banner.png"), html: redditClosedTestBanner },
  { out: path.join(outRoot, "02_Reddit_Local_Beta_Showcase.png"), html: redditLocalShowcase },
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
