import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { hydrateSyncStorage } from "@/core/adapters/storage";
import { tokenStore } from "@/core/lib/auth";
import { setPushAccount, unregisterPush } from "@/core/native/pushNotifications";
import { getSupabase } from "@/core/supabaseClient";
import { clearQueryCache } from "@/hooks/useApi";

const AUTH_READY_TIMEOUT_MS = 6_000;

export function useAuthSession() {
  const [isAuthed, setIsAuthed] = useState<boolean>(false);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [accountId, setAccountId] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe: () => void } | null = null;
    let appStateSub: { remove: () => void } | null = null;

    const readyTimer = setTimeout(() => {
      if (active) setAuthReady(true);
    }, AUTH_READY_TIMEOUT_MS);

    void (async () => {
      await hydrateSyncStorage();
      if (!active) return;

      let sb: ReturnType<typeof getSupabase>;
      try {
        sb = getSupabase();
      } catch (e) {
        console.error("[auth] Supabase init failed:", e);
        clearTimeout(readyTimer);
        if (active) setAuthReady(true);
        return;
      }

      let observedAccountId: string | undefined;
      let observedAccessToken: string | null = null;

      const { data: subData } = sb.auth.onAuthStateChange((event, session) => {
        if (!active) return;
        const nextAccountId = session?.user.id;
        if (nextAccountId !== observedAccountId || event === "SIGNED_OUT") {
          setPushAccount(nextAccountId);
          if (observedAccountId && nextAccountId && observedAccountId !== nextAccountId) {
            void unregisterPush(observedAccountId, observedAccessToken).catch(() => undefined);
          }
          observedAccountId = nextAccountId;
          clearQueryCache();
          setAccountId(observedAccountId);
        }
        observedAccessToken = session?.access_token ?? null;
        if (session) {
          tokenStore.set(session.access_token, session.refresh_token);
          sb.realtime.setAuth(session.access_token);
          setIsAuthed(true);
        } else if (event === "SIGNED_OUT") {
          tokenStore.clear();
          sb.realtime.setAuth(null);
          setIsAuthed(false);
        }
        setAuthReady(true);
      });
      subscription = subData.subscription;

      appStateSub = AppState.addEventListener("change", (state) => {
        if (state === "active") {
          void sb.auth.refreshSession().catch(() => {});
        }
      });

      try {
        const { data } = await sb.auth.getSession();
        if (!active) return;
        if (data.session) {
          tokenStore.set(data.session.access_token, data.session.refresh_token);
          sb.realtime.setAuth(data.session.access_token);
          observedAccountId = data.session.user.id;
          observedAccessToken = data.session.access_token;
          setPushAccount(data.session.user.id);
          setAccountId(data.session.user.id);
          setIsAuthed(true);
        } else if (tokenStore.isAuthed) {
          setIsAuthed(true);
        } else {
          setIsAuthed(false);
        }
      } catch (e) {
        console.warn("[auth] bootstrap session resolve failed:", e);
        if (tokenStore.isAuthed) setIsAuthed(true);
      } finally {
        clearTimeout(readyTimer);
        if (active) setAuthReady(true);
      }
    })();

    return () => {
      active = false;
      clearTimeout(readyTimer);
      subscription?.unsubscribe();
      appStateSub?.remove();
    };
  }, []);

  return { isAuthed, setIsAuthed, authReady, accountId };
}
