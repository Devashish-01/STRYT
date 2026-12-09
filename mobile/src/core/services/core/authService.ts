import { EVENTS, resetAnalyticsSession, track } from "@/core/lib/analytics";
import { tokenStore } from "@/core/lib/auth";
import { OtpError, otpErrorKey, providerErrorLabel } from "@/core/lib/authErrors";
import { canSendOtp, recordOtpSent } from "@/core/lib/otpThrottle";
import { isValidPhone, normalizePhone } from "@/core/lib/phone";
import { finishProviderSignOut } from "@/core/lib/providerSignOut";
import { toApiError } from "@/core/lib/apiError";
import {
  isNativePlatform,
  nativeFinishPhoneSignIn,
  nativeGoogleSignInViaFirebase,
  nativeSendPhoneOtp,
  nativeSignOut,
  nativeVerifyPhoneOtp,
} from "@/core/native/nativeAuth";
import { clearSupabaseSession, getSupabase } from "@/core/supabaseClient";

let pendingSignOut: Promise<void> | undefined;

async function awaitProviderSignOut(): Promise<void> {
  await pendingSignOut;
}

function mirrorSession(accessToken?: string | null, refreshToken?: string | null): void {
  if (accessToken && refreshToken) tokenStore.set(accessToken, refreshToken);
}

async function edgeFailure(
  edgeErr: unknown,
  edgeData: { code?: string; message?: string } | null,
): Promise<OtpError> {
  const ctx = (edgeErr as { context?: unknown } | null)?.context;
  if (ctx && typeof (ctx as Response).json === "function") {
    try {
      const body = (await (ctx as Response).clone().json()) as { code?: string } | null;
      return new OtpError(otpErrorKey({ code: body?.code }), undefined, { cause: edgeErr });
    } catch {
      // fall through
    }
  }
  if (edgeData?.code) return new OtpError(otpErrorKey({ code: edgeData.code }), undefined, { cause: edgeErr });
  if ((edgeErr as { name?: string } | null)?.name === "FunctionsFetchError") {
    return new OtpError("otp_err_network", undefined, { cause: edgeErr });
  }
  return new OtpError("otp_err_generic", undefined, { cause: edgeErr });
}

export async function ensureProfile(
  userId?: string,
  phone?: string | null,
  email?: string | null,
  fullName?: string | null,
): Promise<void> {
  if (!userId) return;
  const sb = getSupabase();
  const name = fullName || "New user";
  const { error } = await sb
    .from("users")
    .upsert(
      { id: userId, name, phone: phone ?? null, email: email ?? null, roles: ["customer"] },
      { onConflict: "id", ignoreDuplicates: true },
    );
  if (error) console.warn("ensureProfile:", error.message);
}

export const authService = {
  async sendOtp(phone: string, opts: { resend?: boolean } = {}) {
    await awaitProviderSignOut();
    const normalized = normalizePhone(phone);
    if (!isValidPhone(normalized)) throw new OtpError("otp_err_invalid_phone");

    const gate = canSendOtp(normalized);
    if (!gate.ok) {
      throw gate.reason === "limit"
        ? new OtpError("otp_send_limit")
        : new OtpError("otp_cooldown_wait", { n: gate.seconds });
    }

    try {
      const { autoVerified } = await nativeSendPhoneOtp(normalized, opts);
      recordOtpSent(normalized);
      track(EVENTS.OTP_SENT, { is_native: isNativePlatform(), is_resend: opts.resend === true });
      return { ok: true, ttl: 300, autoVerified };
    } catch (e) {
      console.warn("sendOtp failed:", e);
      const key = otpErrorKey(e);
      track(EVENTS.OTP_FAILED, {
        step: "send",
        error_code: key,
        provider_error_code: providerErrorLabel(e),
        is_native: isNativePlatform(),
      });
      throw new OtpError(key, undefined, { cause: e });
    }
  },

  async verifyOtp(rawPhone: string, otp: string | null) {
    await awaitProviderSignOut();
    const sb = getSupabase();
    const phone = normalizePhone(rawPhone);

    let idToken: string;
    try {
      ({ idToken } = await nativeVerifyPhoneOtp(otp));
    } catch (e) {
      console.warn("verifyOtp (firebase) failed:", e);
      const key = otpErrorKey(e);
      track(EVENTS.OTP_FAILED, {
        step: "verify",
        error_code: key,
        provider_error_code: providerErrorLabel(e),
        is_native: isNativePlatform(),
      });
      throw new OtpError(key, undefined, { cause: e });
    }
    if (!idToken) throw new OtpError("otp_err_generic");

    let edgeData: { session?: { access_token: string; refresh_token: string; user?: { id?: string } }; user?: { id?: string }; code?: string; message?: string } | null;
    let edgeErr: unknown;
    try {
      const res = await sb.functions.invoke("firebase-phone-auth", {
        body: { idToken },
      });
      edgeData = res.data;
      edgeErr = res.error;
    } catch (invokeErr) {
      void nativeFinishPhoneSignIn();
      throw invokeErr;
    }
    if (edgeErr || !edgeData?.session) {
      void nativeFinishPhoneSignIn();
      const failure = await edgeFailure(edgeErr, edgeData);
      track(EVENTS.OTP_FAILED, { step: "bridge", error_code: failure.key });
      throw failure;
    }

    const session = edgeData.session;
    const { error: sessionError } = await sb.auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    if (sessionError) {
      track(EVENTS.OTP_FAILED, { step: "session", error_code: "otp_err_generic" });
      throw new OtpError("otp_err_generic", undefined, { cause: sessionError });
    }

    mirrorSession(session.access_token, session.refresh_token);

    const user = edgeData.user || session.user;
    if (user?.id) {
      await ensureProfile(user.id, phone, null, null);
    }

    track(EVENTS.OTP_VERIFIED, { is_native: isNativePlatform(), is_auto_verified: otp === null });
    void nativeFinishPhoneSignIn();

    return {
      access_token: session.access_token ?? "",
      refresh_token: session.refresh_token ?? "",
      user,
    };
  },

  async signInWithPassword(email: string, password: string) {
    const sb = getSupabase();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw toApiError(error);
    mirrorSession(data.session?.access_token, data.session?.refresh_token);
    return {
      access_token: data.session?.access_token ?? "",
      refresh_token: data.session?.refresh_token ?? "",
      user: data.user,
      hasSession: !!data.session,
    };
  },

  async signInWithGoogle(): Promise<void> {
    await awaitProviderSignOut();
    await nativeGoogleSignInViaFirebase();
  },

  async logout(): Promise<{ ok: true }> {
    resetAnalyticsSession();
    const sb = getSupabase();
    const access = tokenStore.access;
    pendingSignOut = finishProviderSignOut(nativeSignOut);
    tokenStore.clear();
    await clearSupabaseSession(sb);
    if (access) {
      void sb.auth.admin
        .signOut(access, "local")
        .then(({ error }) => {
          if (error) console.warn("[auth] Remote session revocation failed", error.name);
        })
        .catch(() => console.warn("[auth] Remote session revocation unavailable"));
    }
    return { ok: true };
  },
};

