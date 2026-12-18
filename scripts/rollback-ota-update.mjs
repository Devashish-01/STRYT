#!/usr/bin/env node
// Rolls the OTA "latest.json" pointer back to a previously-published bundle,
// without needing a fresh dist/ rebuild. publish-ota-update.mjs already
// uploads each version to its own object (bundle-<version>.zip, never
// overwritten by a later version — only latest.json moves), so a bad publish
// is recoverable: just repoint latest.json at an older bundle that's still
// sitting in Storage.
//
// Usage:
//   SUPABASE_SERVICE_ROLE_KEY=... node scripts/rollback-ota-update.mjs 0.1.15

import { existsSync, readFileSync } from "node:fs";
import { BUCKET, ota, bundlePaths, verifiedManifest, saveManifest } from "./ota-storage.mjs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

// Auto-load .env from project root, same as publish-ota-update.mjs.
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


async function main() {
  const version = process.argv[2];
  if (!version) {
    console.error("Usage: node scripts/rollback-ota-update.mjs <version>");
    console.error("Example: node scripts/rollback-ota-update.mjs 0.1.15");
    process.exit(1);
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    console.error("Missing SUPABASE_SERVICE_ROLE_KEY env var (Project Settings -> API -> service_role).");
    process.exit(1);
  }

  const sb = createClient(ota.origin, serviceRoleKey);
  const { zip: bundleObjectPath, metadata } = bundlePaths(version);

  console.log(`Looking for ${bundleObjectPath} in bucket "${BUCKET}"...`);
  const { data: downloaded, error: downloadErr } = await sb.storage.from(BUCKET).download(bundleObjectPath);
  if (downloadErr) {
    console.error(`Couldn't find/download ${bundleObjectPath}: ${downloadErr.message}`);
    console.error("Nothing was published for that version, or it's already been pruned — pick a version you know was published.");
    process.exit(1);
  }

  // Never sign an untrusted download. Verify the saved signature against the actual stored ZIP.
  const bucket = sb.storage.from(BUCKET);
  const { data: saved, error } = await bucket.download(metadata);
  if (error || !saved) throw new Error("No signed release manifest for this version. Select a signed release.");
  const archived = JSON.parse(await saved.text());
  if (archived.version !== version) throw new Error("Archived version mismatch.");
  const manifest = verifiedManifest(version, Buffer.from(await downloaded.arrayBuffer()), archived.checksum);
  await saveManifest(bucket, "latest.json", manifest);

  console.log(`\nRolled back. latest.json now points to:`);
  console.log(JSON.stringify(manifest, null, 2));
  console.log("\nNote: this only rolls back which bundle new update-checks are offered.");
  console.log("Devices already running a newer bundle are NOT downgraded automatically.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
