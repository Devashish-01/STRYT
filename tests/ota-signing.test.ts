import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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

  it("configures a valid RSA PKCS#1 public key in capacitor.config.ts and restricts ota-release.yml to manual dispatch", () => {
    const capConfig = readFileSync(resolve(process.cwd(), "capacitor.config.ts"), "utf8");
    expect(capConfig).toContain("-----BEGIN RSA PUBLIC KEY-----");
    expect(capConfig).toContain("-----END RSA PUBLIC KEY-----");

    const workflow = readFileSync(resolve(process.cwd(), ".github/workflows/ota-release.yml"), "utf8");
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain("environment: production-ota");
    expect(workflow).toContain("CAPGO_PRIVATE_KEY");
    expect(workflow).not.toMatch(/^\s*push:\s*$/m);
  });
});
