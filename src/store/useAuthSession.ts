/**
 * useAuthSession.ts
 *
 * Single source of truth for the app's authentication state.
 *
 * Responsibilities
 * ────────────────
 *  • Bootstrap  — resolve the initial Supabase session on mount, then signal
 *                 authReady so the route guard can proceed.
 *  • Sync       — mirror every Supabase auth event (SIGNED_IN, TOKEN_REFRESHED,
 *                 SIGNED_OUT) into React state and the legacy tokenStore.
 *  • Realtime   — keep the Supabase Realtime socket's JWT in sync with the
 *                 current session so RLS-protected channels never go silent.
 *  • Foreground — on tab/app resume, proactively refresh the session before any
 *                 API call fires so expired tokens don't cascade into 401s.
 *
 * What this hook does NOT do
 * ──────────────────────────
 *  • It never navigates. Routing is the caller's responsibility.
 *  • It never shows UI. Errors are surfaced through authReady + isAuthed.
 *  • It never clears tokens on a network error. Only a confirmed SIGNED_OUT
 *    event from Supabase is authoritative.
 */

import { useEffect, useState } from "react";
import { App as CapApp }       from "@capacitor/app";
import { clearQueryCache } from "@/hooks/useApi";
import { tokenStore }          from "@/lib/auth";
import { clearSupabaseSession, getSupabase } from "@/lib/supabaseClient";
import { isAuthSessionDeadError } from "@/lib/sessionValidity";
import { setPushAccount, unregisterPush } from "@/lib/pushNotifications";
import {
  hasFirebaseWebConfig,
  hasPendingFirebaseRedirect,
  firebaseCompleteRedirect,
} from "@/lib/firebaseWeb";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/**
 * Maximum time to wait for the initial getSession() call before marking auth
 * as ready. Prevents the splash from hanging forever on a flaky network.
 */
const AUTH_READY_TIMEOUT_MS = 6_000;

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAuthSession() {
  const [isAuthed,  setIsAuthed]  = useState<boolean>(tokenStore.isAuthed);
  /**
   * False until the first Supabase session check resolves.
   * The route guard waits on this flag so OAuth / magic-link redirects
   * (which carry ?code= and are exchanged for a session asynchronously) are
   * never bounced to the login screen mid-callback.
   */
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [accountId, setAccountId] = useState<string | undefined>();

  useEffect(() => {
    // ── 1. Get the Supabase client ────────────────────────────────────────────
    let sb: ReturnType<typeof getSupabase>;
    try {
      sb = getSupabase();
    } catch (e) {
      // Supabase env vars are missing (e.g. running without .env).
      // Fall through to the login screen immediately.
      console.error("[auth] Supabase init failed:", e);
      setAuthReady(true);
      return;
    }

    // ── 2. Bootstrap safety net ───────────────────────────────────────────────
    // If getSession() stalls (e.g. Supabase is temporarily unreachable), mark
    // auth ready after a timeout so the user isn't trapped on the splash screen.
    const readyTimer = setTimeout(() => {
      console.warn("[auth] getSession() timed out — marking authReady to unblock routing.");
      setAuthReady(true);
    }, AUTH_READY_TIMEOUT_MS);

    // ── 3. Resolve the initial session ────────────────────────────────────────
    // With detectSessionInUrl=true, Supabase awaits the ?code= PKCE exchange
    // before getSession() resolves, so by this point we have a definitive answer.
    void (async () => {
      try {
        // 3a. If this page load is the return leg of a Firebase redirect
        // sign-in (the popup fallback), consume the pending credential and
        // bridge it to Supabase first. No-op when there's no pending redirect.
        // Only a load returning from Google can have a pending redirect; checking the marker first keeps the
        // Firebase SDK out of every other page load (P11.B).
        if (hasFirebaseWebConfig && hasPendingFirebaseRedirect()) {
          const bridged = await firebaseCompleteRedirect();
          if (bridged) {
            // onAuthStateChange fires with the new session and sets isAuthed.
            return;
          }
        }

        const { data } = await sb.auth.getSession();
        if (data.session) {
          tokenStore.set(data.session.access_token, data.session.refresh_token);
          // Hand the JWT to the Realtime socket. Without this, Realtime treats
          // the connection as `anon` and RLS-protected tables silently deliver
          // no rows.
          sb.realtime.setAuth(data.session.access_token);
          setIsAuthed(true);
          // Reconcile stale local JWTs against auth.users when online (T-SESSION);
          // transient offline errors are ignored so offline users stay signed in.
          void sb.auth.getUser().then(({ error }) => {
            if (isAuthSessionDeadError(error)) {
              return clearSupabaseSession(sb).finally(() => {
                tokenStore.clear();
                setIsAuthed(false);
              });
            }
            return undefined;
          }).catch(() => {});
          return;
        }

        // Do NOT call tokenStore.clear() here. getSession() returns null when
        // the network is unavailable during startup (Supabase can't refresh an
        // expired token). Clearing here would turn a transient network hiccup
        // into a permanent logout. The onAuthStateChange SIGNED_OUT event
        // (below) is the correct and authoritative path for credential clearing.
        setIsAuthed(false);
      } catch (e) {
        // Network error — leave stored tokens intact. The user stays in an
        // optimistically-authenticated state; the session will re-validate on
        // the next successful network request or foreground resume.
        console.warn("[auth] bootstrap session resolve failed (network?), keeping stored session:", e);
      } finally {
        clearTimeout(readyTimer);
        setAuthReady(true);
      }
    })();

    // ── 4. Subscribe to auth state changes ────────────────────────────────────
    let observedAccountId: string | undefined;
    let observedAccessToken: string | null = null;
    const { data: { subscription } } = sb.auth.onAuthStateChange(
      (event, session) => {
        const nextAccountId = session?.user.id;
        if (nextAccountId !== observedAccountId || event === "SIGNED_OUT") {
          setPushAccount(nextAccountId);
          // Direct sign-in can replace a signed-in account without calling
          // AppProvider.signOut(). Unbind the old account before registering
          // the next one and keep its authorization distinct.
          if (observedAccountId && nextAccountId && observedAccountId !== nextAccountId) {
            void unregisterPush(observedAccountId, observedAccessToken).catch(() => undefined);
          }
          observedAccountId = nextAccountId;
          clearQueryCache();
          setAccountId(observedAccountId);
        }
        observedAccessToken = session?.access_token ?? null;
        if (session) {
          // Any sign-in or silent token refresh — keep everything in sync.
          tokenStore.set(session.access_token, session.refresh_token);
          sb.realtime.setAuth(session.access_token);
          setIsAuthed(true);

        } else if (event === "SIGNED_OUT") {
          tokenStore.clear();
          sb.realtime.setAuth(null);
          setIsAuthed(false);
        }
        // For all other events (PASSWORD_RECOVERY, USER_UPDATED, etc.) we mark
        // auth as ready but do not change the isAuthed flag.
        setAuthReady(true);
      },
    );

    // ── 5. Foreground resume refresh ──────────────────────────────────────────
    // When the device sleeps, the JavaScript timer Supabase uses for auto-refresh
    // is frozen. On resume, the stored access token may already be expired. We
    // proactively refresh before any API call fires to prevent 401 cascades.
    //
    let foregroundCleanup: (() => void) | null = null;
    const handleForeground = () => {
      void sb.auth.refreshSession().then(({ error }) => {
        if (isAuthSessionDeadError(error)) {
          return clearSupabaseSession(sb).finally(() => {
            tokenStore.clear();
            setIsAuthed(false);
          });
        }
        return undefined;
      }).catch(() => {});
    };

    // Capacitor’s App plugin fires appStateChange on native; on the web the
    // plugin backs this with the Page Visibility API. If registering the
    // listener ever throws, fall back to the raw Page Visibility API directly.
    try {
      const handle = CapApp.addListener("appStateChange", ({ isActive }) => {
        if (isActive) void handleForeground();
      });
      foregroundCleanup = () => void handle.then((h) => h.remove()).catch(() => {});
    } catch {
      const onVisible = () => {
        if (document.visibilityState === "visible") void handleForeground();
      };
      document.addEventListener("visibilitychange", onVisible);
      foregroundCleanup = () => document.removeEventListener("visibilitychange", onVisible);
    }

    // ── Cleanup ───────────────────────────────────────────────────────────────
    return () => {
      clearTimeout(readyTimer);
      subscription.unsubscribe();
      foregroundCleanup?.();
    };
  }, []);

  return { isAuthed, setIsAuthed, authReady, accountId };
}
