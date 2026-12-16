import { config } from "@/config";

export interface AdminLoginResult {
  ok: boolean;
  accessToken?: string;
  refreshToken?: string;
  message?: string;
}

/** Authenticates an admin ID + password via the server-side admin-login
 *  Edge Function so admin email addresses are never exposed to browsers and
 *  IP + per-ID rate limits are enforced together (SEC-21). */
export async function signInAdmin(loginId: string, password: string): Promise<AdminLoginResult> {
  const cleanId = loginId.trim().toLowerCase();
  if (!cleanId || !password) {
    return { ok: false, message: "Invalid admin ID or password." };
  }
  const url = config.supabaseUrl;
  const key = config.supabaseAnonKey;
  if (!url || !key) {
    return { ok: false, message: "Admin auth service unavailable." };
  }
  try {
    const res = await fetch(`${url}/functions/v1/admin-login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: key,
      },
      body: JSON.stringify({ loginId: cleanId, password }),
    });
    const body = await res.json().catch(() => null);
    const session = body?.session;
    if (res.ok && body?.ok && typeof session?.access_token === "string" && typeof session?.refresh_token === "string") {
      return {
        ok: true,
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
      };
    }
    return {
      ok: false,
      message: typeof body?.message === "string" && body.message.trim()
        ? body.message.trim()
        : "Invalid admin ID or password.",
    };
  } catch {
    return { ok: false, message: "Invalid admin ID or password." };
  }
}
