#!/usr/bin/env node
// Publishes an OTA bundle for @capgo/capacitor-updater (self-hosted, no
// third-party update service). Zips dist/, uploads it plus an updated
// latest.json manifest to the public "app-updates" Supabase Storage bucket.
// The native plugin polls that manifest and compares the "version" field
// client-side — no server-side logic needed, a static file is enough.
//
// Usage:
//   npm run build
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/publish-ota-update.mjs
//
// Version comes from package.json — bump it before publishing.
//
// IMPORTANT: OTA only replaces JS/CSS/HTML (the web bundle). It can NEVER add
// a native permission, a new Capacitor plugin, or anything requiring a native
// rebuild — devices still on an older APK that lacks a plugin you now call
// will crash on that call. Only publish OTA updates that are pure web-layer
// changes; anything touching native code/plugins needs a new APK release.

import { createWriteStream, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import archiver from "archiver";
import { createClient } from "@supabase/supabase-js";
import { signBundleChecksum } from "./ota-crypto.mjs";

// Auto-load .env from project root so SUPABASE_SERVICE_ROLE_KEY works
// without needing to set it manually in the terminal every time.
try {
  const envPath = join(process.cwd(), ".env");
  if (existsSync(envPath)) {
    const lines = readFileSync(envPath, "utf8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (key && !(key in process.env)) process.env[key] = val;
    }
  }
} catch { /* ignore — env vars set in terminal still work */ }

const SUPABASE_URL = "https://gnswxlfmcwyhmzlfipql.supabase.co";
const BUCKET = "app-updates";
const DIST_DIR = join(process.cwd(), "dist");

async function main() {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    console.error("Missing SUPABASE_SERVICE_ROLE_KEY env var (Project Settings -> API -> service_role).");
    process.exit(1);
  }
  const signingKey = (process.env.CAPGO_PRIVATE_KEY ?? "").replace(/\\n/g, "\n").trim();
  if (!signingKey) {
    console.error("Missing CAPGO_PRIVATE_KEY env var (RSA-2048 private key PEM required for SEC-25 bundle signing).");
    process.exit(1);
  }

  if (!existsSync(DIST_DIR) || !existsSync(join(DIST_DIR, "index.html"))) {
    console.error(`dist/index.html not found. Run "npm run build" first.`);
    process.exit(1);
  }

  const pkg = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8"));
  const version = pkg.version;
  if (!version) {
    console.error("package.json has no version field.");
    process.exit(1);
  }
  console.log(`Publishing OTA bundle version ${version}...`);

  const zipPath = join(tmpdir(), `stryt-ota-${version}.zip`);
  await zipDir(DIST_DIR, zipPath);
  console.log(`Zipped dist/ -> ${zipPath}`);

  const zipBuffer = readFileSync(zipPath);
  const { sha256Hex, signedChecksum } = signBundleChecksum(zipBuffer, signingKey);
  console.log(`SHA256: ${sha256Hex}`);
  console.log(`RSA-2048 Signed Checksum: ${signedChecksum.slice(0, 24)}... (${signedChecksum.length} hex chars)`);

  const sb = createClient(SUPABASE_URL, serviceRoleKey);
  const bundleObjectPath = `bundle-${version}.zip`;

  const { error: uploadErr } = await sb.storage
    .from(BUCKET)
    .upload(bundleObjectPath, zipBuffer, { contentType: "application/zip", upsert: true });
  if (uploadErr) {
    console.error("Bundle upload failed:", uploadErr.message);
    process.exit(1);
  }
  console.log(`Uploaded ${bundleObjectPath} to bucket "${BUCKET}".`);

  const { data: pub } = sb.storage.from(BUCKET).getPublicUrl(bundleObjectPath);
  const manifest = { version, url: pub.publicUrl, checksum: signedChecksum };

  const { error: manifestErr } = await sb.storage
    .from(BUCKET)
    .upload("latest.json", Buffer.from(JSON.stringify(manifest, null, 2)), {
      contentType: "application/json",
      upsert: true,
    });
  if (manifestErr) {
    console.error("Manifest upload failed:", manifestErr.message);
    process.exit(1);
  }

  console.log("\nlatest.json now points to:");
  console.log(JSON.stringify(manifest, null, 2));
  console.log("\nDone. Devices will pick this up on their next foreground->background cycle.");
}

function zipDir(sourceDir, outPath) {
  return new Promise((resolve, reject) => {
    const output = createWriteStream(outPath);
    const archive = archiver("zip", { zlib: { level: 9 } });
    output.on("close", resolve);
    archive.on("error", reject);
    archive.pipe(output);
    // index.html must sit at the zip root per the plugin's contract.
    archive.directory(sourceDir, false);
    archive.finalize();
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
