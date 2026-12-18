#!/usr/bin/env node
// Builds every app icon, splash screen, web icon and the Play icon from the
// three approved brand masters in archive/brand/ (2000x2000 PNGs):
//   stryt-icon-master.png     lamp + light + S (app icon; owner's own image)
//   stryt-lockup-master.png   lamp lighting the STRYT word (splash, link preview)
//   stryt-wordmark-master.png STRYT on its own (small places; not used by the app yet)
// The masters are never redrawn or recoloured: each output only scales a master
// and places it on that master's own background colour. The in-app home-screen
// logo (src/components/HomeWordmark.tsx, BrandLockup.tsx) is deliberately not
// generated here.
//
// Run: npm run brand:assets            (everything)
//      npm run brand:assets -- favicon.ico   (only outputs with these file names)
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const brand = join(root, "archive", "brand");
const res = join(root, "android", "app", "src", "main", "res");

// The icon fills this share of the visible icon (owner's choice "B": the whole
// image with a little purple margin, so round and squircle masks cut nothing).
const ICON_SCALE = 0.78;
// Android adaptive icons show the centre 72dp of a 108dp foreground layer.
const ADAPTIVE_SCALE = ICON_SCALE * (72 / 108);

const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const SPLASH = {
  port: { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] },
  land: { mdpi: [480, 320], hdpi: [800, 480], xhdpi: [1280, 720], xxhdpi: [1600, 960], xxxhdpi: [1920, 1280] },
};

/** Each job: output path, master, size, layout. */
const jobs = [];
const icon = (out, size, opts = {}) => jobs.push({ out, master: "icon", w: size, h: size, kind: "icon", scale: ICON_SCALE, ...opts });
const lockup = (out, w, h, fw, fh, master = "lockup") => jobs.push({ out, master, w, h, kind: "fit", fw, fh });

// Android launcher (adaptive foreground + legacy square/round for API 24-25).
for (const [d, k] of Object.entries(DENSITIES)) {
  icon(join(res, `mipmap-${d}`, "ic_launcher_foreground.png"), Math.round(108 * k), { scale: ADAPTIVE_SCALE });
  icon(join(res, `mipmap-${d}`, "ic_launcher.png"), Math.round(48 * k), { shape: "rounded" });
  icon(join(res, `mipmap-${d}`, "ic_launcher_round.png"), Math.round(48 * k), { shape: "circle" });
}
// Android splash (Capacitor SplashScreen, CENTER_CROP).
for (const [orient, sizes] of Object.entries(SPLASH)) {
  for (const [d, [w, h]] of Object.entries(sizes)) {
    const [fw, fh] = orient === "port" ? [0.62, 0.3] : [0.42, 0.42];
    lockup(join(res, `drawable-${orient}-${d}`, "splash.png"), w, h, fw, fh);
  }
}
lockup(join(res, "drawable", "splash.png"), 480, 320, 0.42, 0.42);

// iOS (App Store icon must be opaque; splash is scaled to fill, so keep the lockup central).
icon(join(root, "ios", "App", "App", "Assets.xcassets", "AppIcon.appiconset", "AppIcon-512@2x.png"), 1024);
for (const f of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) {
  lockup(join(root, "ios", "App", "App", "Assets.xcassets", "Splash.imageset", f), 2732, 2732, 0.36, 0.3);
}

// Website / PWA.
icon(join(root, "public", "icon-192.png"), 192);
icon(join(root, "public", "icon-512.png"), 512);
icon(join(root, "public", "apple-touch-icon.png"), 180);
lockup(join(root, "public", "og-image.png"), 1200, 630, 0.55, 0.62);
// Transparent lockup for the website's landing page. The master's purple is
// un-blended out (least alpha that explains each pixel over that purple), so on
// the same purple it is pixel-identical and on darker skies the glow stays soft.
jobs.push({ out: join(root, "public", "brand", "stryt-lockup.png"), master: "lockup", kind: "cutout", width: 1200, margin: 0.08 });
// /favicon.ico is the address Google Search and older browsers ask for first; without it
// the site fallback answered with the HTML page and Google kept showing a stale icon.
for (const size of [16, 32, 48]) {
  jobs.push({ out: join(root, "public", "favicon.ico"), master: "icon", w: size, h: size, kind: "icon", scale: ICON_SCALE, shape: "rounded", ico: true });
}
jobs.push({ out: join(root, "public", "favicon.svg"), master: "icon", w: 128, h: 128, kind: "icon", scale: ICON_SCALE, shape: "rounded", svg: true });

// Google Play listing icon (uploaded by hand in Play Console). The feature
// graphic and screenshots there are kept as they are (owner, 2026-12-17).
icon(join(root, "archive", "playstore-assets", "graphics", "icon-512.png"), 512);
// Play developer page icon (Play Console > Developer page), opaque 24-bit PNG.
// Its header image (developer-header-4096x2304.png: lockup + tagline in Outfit)
// is a one-off design kept as a file, not generated here.
icon(join(root, "archive", "playstore-assets", "graphics", "developer-page", "developer-icon-512.png"), 512);

// marketing/ brand reference copies used by the post renderers.
const mkt = join(root, "marketing", "reference-assets", "brand");
icon(join(mkt, "stryt-icon-512.png"), 512);
lockup(join(mkt, "stryt-og-image.png"), 1200, 630, 0.55, 0.62);
jobs.push({ out: join(mkt, "stryt-favicon.svg"), master: "icon", w: 128, h: 128, kind: "icon", scale: ICON_SCALE, shape: "rounded", svg: true });

// ---------------------------------------------------------------------------

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
/** Encodes RGBA pixels as PNG; drops the alpha channel when every pixel is opaque. */
function encodePng(rgba, w, h) {
  let opaque = true;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 255) { opaque = false; break; }
  const ch = opaque ? 3 : 4;
  const raw = Buffer.alloc((w * ch + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * ch + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4, d = y * (w * ch + 1) + 1 + x * ch;
      raw[d] = rgba[s]; raw[d + 1] = rgba[s + 1]; raw[d + 2] = rgba[s + 2];
      if (ch === 4) raw[d + 3] = rgba[s + 3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = opaque ? 2 : 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Packs PNG images into one .ico file (PNG entries are valid in every current browser). */
function encodeIco(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ png, w, h }, i) => {
    const e = 6 + 16 * i;
    head[e] = w >= 256 ? 0 : w; head[e + 1] = h >= 256 ? 0 : h;
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(png.length, e + 8); head.writeUInt32LE(offset, e + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map((x) => x.png)]);
}

const only = process.argv.slice(2);
if (only.length) jobs.splice(0, jobs.length, ...jobs.filter((j) => only.includes(j.out.split(/[\\/]/).pop())));
const icoParts = new Map();

const masters = Object.fromEntries(
  ["icon", "lockup", "wordmark"].map((m) => [m, "data:image/png;base64," + readFileSync(join(brand, `stryt-${m}-master.png`)).toString("base64")]),
);

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent("<body></body>");
  await page.evaluate(async (masters) => {
    window.__m = {};
    for (const [name, src] of Object.entries(masters)) {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
      const bg = [d[(10 * W + 10) * 4], d[(10 * W + 10) * 4 + 1], d[(10 * W + 10) * 4 + 2]];
      let x0 = W, y0 = H, x1 = 0, y1 = 0;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const k = (j * W + i) * 4;
        if (Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]) > 40) {
          if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
        }
      }
      window.__m[name] = { img, bg, box: [x0, y0, x1 + 1, y1 + 1] };
    }
  }, masters);

  for (const job of jobs) {
    const rgbaB64 = await page.evaluate((job) => {
      const { img, bg, box } = window.__m[job.master];
      if (job.kind === "cutout") {
        const [x0, y0, x1, y1] = box;
        const mx = (x1 - x0) * job.margin, my = (y1 - y0) * job.margin;
        const sx = x0 - mx, sy = y0 - my, sw = x1 - x0 + 2 * mx, sh = y1 - y0 + 2 * my;
        const cw = job.width, ch = Math.round((job.width * sh) / sw);
        const o = document.createElement("canvas"); o.width = cw; o.height = ch;
        const x = o.getContext("2d", { willReadFrequently: true });
        x.imageSmoothingQuality = "high";
        x.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
        const id = x.getImageData(0, 0, cw, ch), d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          let a = 0;
          for (let c = 0; c < 3; c++) {
            const v = d[i + c], b = bg[c];
            // A channel with little headroom (the master's blue is 254) would turn
            // compression noise into solid specks, so only large steps count there.
            const up = 255 - b, down = b;
            const need = v > b ? (up < 40 ? 0 : (v - b) / up) : v < b ? (down < 40 ? 0 : (b - v) / down) : 0;
            if (need > a) a = need;
          }
          a = Math.min(1, a);
          if (a < 0.03) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; continue; }
          for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, Math.round((d[i + c] - (1 - a) * bg[c]) / a)));
          d[i + 3] = Math.round(a * 255);
        }
        let out = "";
        for (let i = 0; i < d.length; i += 0x8000) out += String.fromCharCode.apply(null, d.subarray(i, i + 0x8000));
        return { b64: btoa(out), w: cw, h: ch };
      }
      const { w, h } = job;
      const o = document.createElement("canvas"); o.width = w; o.height = h;
      const x = o.getContext("2d");
      x.imageSmoothingQuality = "high";
      if (job.shape) {
        x.beginPath();
        if (job.shape === "circle") x.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
        else x.roundRect(0, 0, w, h, w * 0.22);
        x.clip();
      }
      x.fillStyle = `rgb(${bg.join(",")})`; x.fillRect(0, 0, w, h);
      if (job.kind === "icon") {
        const s = (Math.min(w, h) * job.scale) / img.width;
        x.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
      } else {
        const [x0, y0, x1, y1] = box;
        const s = Math.min((w * job.fw) / (x1 - x0), (h * job.fh) / (y1 - y0));
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        x.drawImage(img, w / 2 - cx * s, h / 2 - cy * s, img.width * s, img.height * s);
      }
      const data = x.getImageData(0, 0, w, h).data;
      let out = "";
      for (let i = 0; i < data.length; i += 0x8000) out += String.fromCharCode.apply(null, data.subarray(i, i + 0x8000));
      return { b64: btoa(out), w, h };
    }, job);
    job.w = rgbaB64.w; job.h = rgbaB64.h;
    mkdirSync(dirname(job.out), { recursive: true });
    const png = encodePng(Buffer.from(rgbaB64.b64, "base64"), job.w, job.h);
    if (job.ico) {
      const parts = icoParts.get(job.out) ?? [];
      parts.push({ png, w: job.w, h: job.h });
      icoParts.set(job.out, parts);
      continue;
    }
    if (job.svg) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${job.w} ${job.h}" width="64" height="64">` +
        `<image width="${job.w}" height="${job.h}" href="data:image/png;base64,${png.toString("base64")}"/></svg>\n`;
      writeFileSync(job.out, svg);
    } else {
      writeFileSync(job.out, png);
    }
    console.log(`wrote ${job.out.slice(root.length + 1).replaceAll("\\", "/")} (${job.w}x${job.h})`);
  }
  for (const [out, parts] of icoParts) {
    writeFileSync(out, encodeIco(parts));
    console.log(`wrote ${out.slice(root.length + 1).replaceAll("\\", "/")} (${parts.map((p) => p.w).join(", ")})`);
  }
} finally {
  await browser.close();
}
