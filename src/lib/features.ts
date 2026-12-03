/**
 * Client feature flags.
 *
 * Flags let us land groundwork (types, DB migrations, dormant code) on `main`
 * without exposing an unfinished feature to users. Flip to `true` only when the
 * full flow is wired and tested.
 */

/**
 * Delivery Agent flow (archive/docs/plans/app-plans/09_delivery_boy_flow.md).
 *
 * Phase 1 (DB + scope groundwork), Phase 2 (Delivery hat + console), and
 * Phase 3 (assignment/tracking UI) are live for Line-1 public release across
 * web, staging, OTA, and Play builds. Explicitly set
 * VITE_DELIVERY_AGENT_ENABLED=false at build time to turn delivery off.
 *
 * The Play background-location declaration demonstrates delivery tracking;
 * the in-app disclosure and privacy policy also cover My People live sharing.
 */
export const DELIVERY_AGENT_ENABLED = (import.meta as any).env?.VITE_DELIVERY_AGENT_ENABLED !== "false";

/**
 * Hindi and Marathi.
 *
 * The translation itself is real and lives in src/lib/i18n/{hi,mr}.ts — but it is only part-done, and every
 * string still queued in archive/docs/i18n/REVIEW_QUEUE.md is a machine draft that no native speaker has read. A user
 * who picked Hindi today would get a screen half in Hindi and half in English, which reads as broken rather
 * than as "not translated yet".
 *
 * OFF for v1.0 hides the two places a user can switch language: the Language row in account settings and the
 * chips on the onboarding screen. Nothing else changes — a device whose system language is Hindi, or an account
 * with Hindi saved on its profile, still opens in Hindi. Flip to `true` once `npm run check-strings` reaches 0
 * and the review queue is signed off (decision D9).
 */
export const LANGUAGES_ENABLED = false;
