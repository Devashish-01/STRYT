/**
 * Central legal version & URLs for the clickwrap acceptance gate.
 * Keep `LEGAL_VERSION` synchronized with `src/lib/legal.ts`.
 */
export const LEGAL_VERSION = "2026-12-06.1";

export const LEGAL_TERMS_URL: string =
  process.env.EXPO_PUBLIC_TERMS_URL || "https://stryt.in/legal/terms-and-conditions";

export const LEGAL_PRIVACY_URL: string =
  process.env.EXPO_PUBLIC_PRIVACY_URL || "https://stryt.in/legal/privacy-policy";

export const LEGAL_ROUTES = {
  index: "/legal",
  terms: "/legal/terms-and-conditions",
  privacy: "/legal/privacy-policy",
  accountDeletion: "/legal/account-deletion",
} as const;
