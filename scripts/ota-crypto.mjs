import { createHash, privateEncrypt, publicDecrypt, constants, createPublicKey } from "node:crypto";

/**
 * Computes raw 32-byte SHA-256 digest of a ZIP buffer and its lowercase hex representation.
 */
export function computeZipSha256(zipBuffer) {
  const digest = createHash("sha256").update(zipBuffer).digest();
  return {
    digest,
    hex: digest.toString("hex"),
  };
}

/**
 * Derives the PKCS#1 PEM public key string matching `@capgo/capacitor-updater`
 * CryptoCipher (`-----BEGIN RSA PUBLIC KEY----- ...`).
 */
export function exportPkcs1PublicKeyPem(privateKeyPem) {
  const pub = createPublicKey(privateKeyPem);
  return pub.export({ type: "pkcs1", format: "pem" }).toString();
}

/**
 * Signs a bundle ZIP buffer using Capgo's RSA PKCS#1 checksum format
 * (`privateEncrypt` over raw 32-byte SHA-256 digest, lowercase hex).
 */
export function signBundleChecksum(zipBuffer, privateKeyPem) {
  if (!privateKeyPem || !privateKeyPem.includes("PRIVATE KEY")) {
    throw new Error("Invalid CAPGO_PRIVATE_KEY PEM.");
  }
  const { digest, hex } = computeZipSha256(zipBuffer);
  const signedBytes = privateEncrypt(
    { key: privateKeyPem, padding: constants.RSA_PKCS1_PADDING },
    digest,
  );
  const signatureHex = signedBytes.toString("hex");
  return {
    sha256Hex: hex,
    signedChecksum: signatureHex,
  };
}

/**
 * Verifies a signed checksum against a ZIP buffer using the PKCS#1 public key,
 * matching native iOS (`CryptoCipher.swift`) and Android (`CryptoCipher.java`).
 */
export function verifySignedBundleChecksum(zipBuffer, signedChecksumHex, publicKeyPem) {
  if (!signedChecksumHex || !/^[0-9a-f]+$/i.test(signedChecksumHex) || signedChecksumHex.length !== 512) {
    return false;
  }
  try {
    const encrypted = Buffer.from(signedChecksumHex, "hex");
    const decrypted = publicDecrypt(
      { key: publicKeyPem, padding: constants.RSA_PKCS1_PADDING },
      encrypted,
    );
    const { hex } = computeZipSha256(zipBuffer);
    return decrypted.toString("hex").toLowerCase() === hex.toLowerCase();
  } catch {
    return false;
  }
}
