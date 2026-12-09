import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase, hasSupabaseEnv } from "@/core/supabaseClient";

export function useRealtimeInserts(
  tableName: string,
  opts: { filter?: string; enabled?: boolean } = {},
): { newIds: string[]; reset: () => void } {
  const { filter, enabled = true } = opts;
  const [newIds, setNewIds] = useState<string[]>([]);
  const seen = useRef<Set<string>>(new Set());

  const reset = useCallback(() => {
    seen.current = new Set();
    setNewIds([]);
  }, []);

  useEffect(() => {
    if (!hasSupabaseEnv || !enabled) return;

    let active = true;
    const sb = getSupabase();
    const uniqueId = Math.random().toString(36).slice(2, 9);
    let channelName = `rt-ins:${tableName}:${uniqueId}`;
    if (filter) channelName += `:${filter}`;

    const channel = sb
      .channel(channelName)
      .on(
        "postgres_changes" as any,
        { event: "INSERT", schema: "public", table: tableName, ...(filter ? { filter } : {}) },
        (payload: any) => {
          if (!active) return;
          const id = payload?.new?.id;
          if (typeof id !== "string" || seen.current.has(id)) return;
          seen.current.add(id);
          setNewIds((prev) => [...prev, id]);
        },
      )
      .subscribe();

    return () => {
      active = false;
      sb.removeChannel(channel);
    };
  }, [tableName, filter, enabled]);

  return { newIds, reset };
}
