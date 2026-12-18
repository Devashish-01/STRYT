import { readFileSync } from "node:fs";
import { verifySignedBundleChecksum } from "./ota-crypto.mjs";

// Shared with the installed Capacitor updater. Never take a service-key destination from a manifest.
export const ota = JSON.parse(readFileSync(new URL("./ota-config.json", import.meta.url), "utf8"));
export const BUCKET = "app-updates";

export function bundlePaths(version) {
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error("Invalid OTA version.");
  return { zip: `bundle-${version}.zip`, metadata: `bundle-${version}.json` };
}

export function verifiedManifest(version, bytes, checksum, publicKey = ota.publicKey) {
  if (!verifySignedBundleChecksum(bytes, checksum, publicKey)) {
    throw new Error("The bundle signature does not match the installed app key. The release pointer was left untouched.");
  }
  const { zip } = bundlePaths(version);
  return { version, url: `${ota.origin}/storage/v1/object/public/${BUCKET}/${zip}`, checksum };
}

export async function saveManifest(bucket, path, manifest) {
  const { error } = await bucket.upload(path, Buffer.from(JSON.stringify(manifest, null, 2)), {
    contentType: "application/json",
    cacheControl: "0",
    upsert: path === "latest.json",
  });
  if (error) throw new Error(`Could not publish ${path}: ${error.message}`);
}
