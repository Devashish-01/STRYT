import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import nativeConfig from "../capacitor.config";
import { bundlePaths, ota, saveManifest, verifiedManifest } from "../scripts/ota-storage.mjs";
import { generateKeyPairSync } from "node:crypto";
import {
  exportPkcs1PublicKeyPem,
  signBundleChecksum,
  verifySignedBundleChecksum,
} from "../scripts/ota-crypto.mjs";

describe("SEC-25 Capgo OTA bundle signing", () => {
  it("signs bundle SHA-256 checksums with RSA-2048 PKCS#1 and rejects tampered zips or wrong keys", () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "pkcs1", format: "pem" },
      privateKeyEncoding: { type: "pkcs1", format: "pem" },
    });
    const zipBuffer = Buffer.from("synthetic-stryt-bundle-zip-bytes");
    const { signedChecksum } = signBundleChecksum(zipBuffer, privateKey);

    expect(signedChecksum).toMatch(/^[0-9a-f]{512}$/);
    expect(verifySignedBundleChecksum(zipBuffer, signedChecksum, publicKey)).toBe(true);
    expect(exportPkcs1PublicKeyPem(privateKey).trim()).toBe(publicKey.trim());

    // Tampered bundle rejected
    expect(verifySignedBundleChecksum(Buffer.from("tampered-bundle"), signedChecksum, publicKey)).toBe(false);

    // Wrong public key rejected
    const other = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "pkcs1", format: "pem" },
      privateKeyEncoding: { type: "pkcs1", format: "pem" },
    });
    expect(verifySignedBundleChecksum(zipBuffer, signedChecksum, other.publicKey)).toBe(false);
  });

  it("requires a matching signed archive before moving the OTA pointer", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "pkcs1", format: "pem" },
      privateKeyEncoding: { type: "pkcs1", format: "pem" },
    });
    const bytes = Buffer.from("fixture");
    const { signedChecksum, sha256Hex } = signBundleChecksum(bytes, privateKey);
    expect(() => verifiedManifest("1.0.119", bytes, sha256Hex, publicKey)).toThrow();
    expect(() => verifiedManifest("1.0.119", bytes, signedChecksum)).toThrow();
    expect(() => verifiedManifest("1.0.119", Buffer.from("changed"), signedChecksum, publicKey)).toThrow();
    expect(() => bundlePaths("../latest")).toThrow();
    const manifest = verifiedManifest("1.0.119", bytes, signedChecksum, publicKey);
    expect(manifest.url).toBe("https://api.stryt.in/storage/v1/object/public/app-updates/bundle-1.0.119.zip");
    const uploads: [string, boolean][] = [];
    const bucket = {
      upload: async (name: string, payload: Buffer, options: { upsert: boolean }) => {
        uploads.push([name, options.upsert]);
        expect(JSON.parse(payload.toString()).checksum).toBe(signedChecksum);
        return { error: null };
      },
    };
    await saveManifest(bucket, bundlePaths(manifest.version).metadata, manifest);
    await saveManifest(bucket, "latest.json", manifest);
    expect(uploads).toEqual([["bundle-1.0.119.json", false], ["latest.json", true]]);
  });

  it("configures a valid RSA PKCS#1 public key in capacitor.config.ts and restricts ota-release.yml to manual dispatch", () => {
    const updater = nativeConfig.plugins?.CapacitorUpdater;
    expect(updater.publicKey).toBe(ota.publicKey);
    expect(ota.publicKey).toContain("-----BEGIN RSA PUBLIC KEY-----");
    expect(ota.publicKey).toContain("-----END RSA PUBLIC KEY-----");
    expect(updater.updateUrl).toBe("https://api.stryt.in/functions/v1/app-update");
    expect(updater.updateUrl).toBe(ota.origin + "/functions/v1/app-update");

    const workflow = readFileSync(resolve(process.cwd(), ".github/workflows/ota-release.yml"), "utf8");
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain("environment: production-ota");
    expect(workflow).toContain("CAPGO_PRIVATE_KEY");
    expect(workflow).not.toMatch(/^\s*push:\s*$/m);
  });
});
