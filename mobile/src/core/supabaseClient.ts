import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AppState, type AppStateStatus } from "react-native";
import { appStorage } from "./adapters/storage";
import { config } from "./config";
import type { Database } from "./types/database.types";

let _client: SupabaseClient<Database> | null = null;

export const hasSupabaseEnv = Boolean(config.supabaseUrl && config.supabaseAnonKey);

export function getSupabase(): SupabaseClient<Database> {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    throw new Error(
      "Supabase env not set. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY " +
        "(or EXPO_PUBLIC_SUPABASE_ANON_KEY) to mobile/.env.",
    );
  }
  if (!_client) {
    _client = createClient<Database>(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        storage: appStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        flowType: "pkce",
      },
    });
  }
  return _client;
}

export function attachSupabaseAppStateRefresh(): () => void {
  if (!hasSupabaseEnv) return () => {};
  const sub = AppState.addEventListener("change", (state: AppStateStatus) => {
    const sb = getSupabase();
    if (state === "active") {
      sb.auth.startAutoRefresh();
    } else {
      sb.auth.stopAutoRefresh();
    }
  });
  return () => sub.remove();
}

export function clearSupabaseSession(sb: SupabaseClient<Database>): Promise<void> {
  return (sb.auth as unknown as { _removeSession(): Promise<void> })._removeSession();
}

export async function currentUserId(): Promise<string | null> {
  const sb = getSupabase();
  const { data } = await sb.auth.getSession();
  return data.session?.user?.id ?? null;
}
