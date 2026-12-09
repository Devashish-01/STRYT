import { scrubEvent } from "./nativeUtils";
import { scrubErrorReport } from "./scrubPii";
import { getSupabase, hasSupabaseEnv } from "../supabaseClient";

export { scrubEvent };

let currentUserId: string | null = null;

export function setSentryUser(id: string | null): void {
  currentUserId = id;
}

export async function reportClientError(err: unknown, context?: string): Promise<void> {
  if (!hasSupabaseEnv) return;
  try {
    const rawMsg = err instanceof Error ? err.message : String(err ?? "Unknown error");
    const rawStack = err instanceof Error ? err.stack : undefined;
    const scrubbed = scrubErrorReport({
      message: rawMsg,
      stack: rawStack,
    });
    const sb = getSupabase();
    await sb.from("client_errors").insert({
      user_id: currentUserId,
      kind: "js_error",
      message: scrubbed.message ?? "Error",
      stack: scrubbed.stack ?? null,
      context: context ? { note: context } : null,
      user_agent: "STRYT-Android-RN",
    });
  } catch {
    // Error reporting must never throw.
  }
}
