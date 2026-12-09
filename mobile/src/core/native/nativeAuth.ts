import { Platform } from "react-native";
import { syncStore } from "../adapters/storage";
import { getSupabase } from "../supabaseClient";

const VERIFICATION_TTL_MS = 10 * 60 * 1000;

export const isNativePlatform = (): boolean => Platform.OS === "android" || Platform.OS === "ios";

let _nativeVerificationId: string | null = null;
let _nativeAutoVerified = false;
let _confirmationConfirmFn: ((code: string) => Promise<{ user: { getIdToken: (forceRefresh?: boolean) => Promise<string> } }>) | null = null;
const _autoVerifyListeners = new Set<() => void>();

type FirebaseAuthModule = {
  default: (() => {
    currentUser: { getIdToken: (forceRefresh?: boolean) => Promise<string> } | null;
    signInWithCredential: (cred: unknown) => Promise<{ user: { getIdToken: (forceRefresh?: boolean) => Promise<string> } }>;
    signInWithPhoneNumber: (phone: string, forceResend?: boolean) => Promise<{
      verificationId: string;
      confirm: (code: string) => Promise<{ user: { getIdToken: (forceRefresh?: boolean) => Promise<string> } }>;
    }>;
    verifyPhoneNumber: (phone: string, autoVerifyTimeout?: number, forceResend?: boolean) => {
      on: (event: string, cb: (snapshot: { state: string; verificationId?: string; code?: string | null; error?: Error }) => void, errCb?: (err: Error) => void) => void;
    };
    signOut: () => Promise<void>;
  }) & {
    GoogleAuthProvider: { credential: (idToken: string) => unknown };
    PhoneAuthProvider: { credential: (verificationId: string, code: string) => unknown };
  };
};

function loadFirebaseAuth(): FirebaseAuthModule["default"] | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const appMod = require("@react-native-firebase/app") as { default?: { apps?: unknown[] } };
    const apps = appMod?.default?.apps ?? [];
    if (apps.length === 0) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const authMod = require("@react-native-firebase/auth") as FirebaseAuthModule;
    return authMod.default ?? null;
  } catch {
    return null;
  }
}

export function hasFirebaseNativeConfig(): boolean {
  return loadFirebaseAuth() !== null;
}

function clearNativeVerification(): void {
  _nativeVerificationId = null;
  _nativeAutoVerified = false;
  _confirmationConfirmFn = null;
  syncStore.removeItem("native_verification_id");
  syncStore.removeItem("native_verification_at");
  syncStore.removeItem("native_auto_verified_at");
}

export function onNativeAutoVerified(cb: () => void): () => void {
  _autoVerifyListeners.add(cb);
  return () => { _autoVerifyListeners.delete(cb); };
}

export const nativeWasAutoVerified = (): boolean => _nativeAutoVerified;

export async function nativeRestoreAutoVerification(): Promise<boolean> {
  if (_nativeAutoVerified) return true;
  const verifiedAt = Number(syncStore.getItem("native_auto_verified_at") ?? 0);
  if (!verifiedAt || Date.now() - verifiedAt > VERIFICATION_TTL_MS) return false;
  const fbAuth = loadFirebaseAuth();
  if (!fbAuth) return false;
  try {
    const token = await fbAuth().currentUser?.getIdToken();
    _nativeAutoVerified = !!token;
    return _nativeAutoVerified;
  } catch {
    return false;
  }
}

function storedVerificationId(): string | null {
  if (_nativeVerificationId) return _nativeVerificationId;
  const id = syncStore.getItem("native_verification_id");
  const at = Number(syncStore.getItem("native_verification_at") ?? 0);
  if (!id || !at || Date.now() - at > VERIFICATION_TTL_MS) return null;
  return id;
}

export const nativeHasPendingVerification = (): boolean =>
  _nativeAutoVerified || storedVerificationId() !== null;

export async function nativeGoogleSignInViaFirebase(): Promise<void> {
  const fbAuth = loadFirebaseAuth();
  if (!fbAuth) {
    throw new Error(
      "Google sign-in requires Firebase native config (google-services.json + Dev Build). Use staff email sign-in or add google-services.json and rebuild.",
    );
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { GoogleSignin } = require("@react-native-google-signin/google-signin") as {
    GoogleSignin: {
      configure: (opts: { webClientId?: string }) => void;
      hasPlayServices: (opts?: { showPlayServicesUpdateDialog?: boolean }) => Promise<boolean>;
      signIn: () => Promise<{ data?: { idToken?: string | null }; idToken?: string | null }>;
    };
  };

  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  GoogleSignin.configure(webClientId ? { webClientId } : {});
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  const response = await GoogleSignin.signIn();
  const googleIdToken = response.data?.idToken ?? response.idToken;
  if (!googleIdToken) {
    throw new Error("Google sign-in didn't return an ID token. Please try again.");
  }

  const sb = getSupabase();
  const { error } = await sb.auth.signInWithIdToken({
    provider: "google",
    token: googleIdToken,
  });
  if (error) {
    console.warn("[auth] Google signInWithIdToken failed:", error.message);
    throw error;
  }

  // Mirror into Firebase Auth best-effort; Supabase holds the canonical session.
  try {
    const credential = fbAuth.GoogleAuthProvider.credential(googleIdToken);
    await fbAuth().signInWithCredential(credential);
  } catch {
    // non-fatal
  }
}

export interface NativeSendResult {
  autoVerified: boolean;
}

export async function nativeSendPhoneOtp(
  phoneNumber: string,
  opts: { resend?: boolean } = {},
): Promise<NativeSendResult> {
  const fbAuth = loadFirebaseAuth();
  if (!fbAuth) {
    throw new Error(
      "Phone OTP requires Firebase native config (google-services.json + Dev Build).",
    );
  }
  clearNativeVerification();

  return new Promise<NativeSendResult>((resolve, reject) => {
    let settled = false;
    const listener = fbAuth().verifyPhoneNumber(phoneNumber, 60, opts.resend === true);

    listener.on(
      "state_changed",
      async (snapshot) => {
        if (snapshot.state === "sent" && snapshot.verificationId) {
          _nativeVerificationId = snapshot.verificationId;
          syncStore.setItem("native_verification_id", snapshot.verificationId);
          syncStore.setItem("native_verification_at", String(Date.now()));
          if (!settled) {
            settled = true;
            resolve({ autoVerified: false });
          }
        } else if (snapshot.state === "verified" && snapshot.verificationId) {
          try {
            if (snapshot.code) {
              const cred = fbAuth.PhoneAuthProvider.credential(
                snapshot.verificationId,
                snapshot.code,
              );
              await fbAuth().signInWithCredential(cred);
            } else if (!fbAuth().currentUser) {
              // On instant SIM verification without an SMS code, keep verificationId so user can retry/proceed cleanly.
              _nativeVerificationId = snapshot.verificationId;
              syncStore.setItem("native_verification_id", snapshot.verificationId);
              syncStore.setItem("native_verification_at", String(Date.now()));
              if (!settled) {
                settled = true;
                resolve({ autoVerified: false });
              }
              return;
            }
            _nativeAutoVerified = true;
            syncStore.setItem("native_auto_verified_at", String(Date.now()));
            _autoVerifyListeners.forEach((cb) => {
              try { cb(); } catch { /* ignore */ }
            });
            if (!settled) {
              settled = true;
              resolve({ autoVerified: true });
            }
          } catch (err) {
            if (!settled) {
              settled = true;
              reject(err);
            }
          }
        } else if (snapshot.state === "error" && snapshot.error) {
          if (!settled) {
            settled = true;
            reject(snapshot.error);
          }
        }
      },
      (err) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      },
    );
  });
}

export async function nativeVerifyPhoneOtp(code: string | null): Promise<{ idToken: string }> {
  const fbAuth = loadFirebaseAuth();
  if (!fbAuth) {
    throw new Error("Phone OTP requires Firebase native config (google-services.json + Dev Build).");
  }

  if (code === null || _nativeAutoVerified) {
    const current = fbAuth().currentUser;
    if (!current) throw new Error("Verification session expired. Please request a new code.");
    const idToken = await current.getIdToken(true);
    return { idToken };
  }

  if (_confirmationConfirmFn) {
    const cred = await _confirmationConfirmFn(code);
    const idToken = await cred.user.getIdToken(true);
    return { idToken };
  }

  const verificationId = storedVerificationId();
  if (!verificationId) {
    throw Object.assign(new Error("No verification session active."), {
      code: "auth/invalid-verification-id",
    });
  }
  const phoneCred = fbAuth.PhoneAuthProvider.credential(verificationId, code);
  const res = await fbAuth().signInWithCredential(phoneCred);
  const idToken = await res.user.getIdToken(true);
  return { idToken };
}

export async function nativeFinishPhoneSignIn(): Promise<void> {
  clearNativeVerification();
  const fbAuth = loadFirebaseAuth();
  if (fbAuth) {
    try { await fbAuth().signOut(); } catch { /* ignore */ }
  }
}

export async function nativeSignOut(): Promise<void> {
  clearNativeVerification();
  const fbAuth = loadFirebaseAuth();
  if (fbAuth) {
    try { await fbAuth().signOut(); } catch { /* ignore */ }
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { GoogleSignin } = require("@react-native-google-signin/google-signin") as {
      GoogleSignin: { signOut?: () => Promise<void> };
    };
    await GoogleSignin.signOut?.();
  } catch {
    // ignore when GoogleSignin native module isn't configured
  }
}

