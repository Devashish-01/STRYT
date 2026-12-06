/**
 * Client feature flags for React Native.
 * Mirrors `src/lib/features.ts`.
 */
export const DELIVERY_AGENT_ENABLED =
  process.env.EXPO_PUBLIC_DELIVERY_AGENT_ENABLED !== "false";

export const LANGUAGES_ENABLED = false;
