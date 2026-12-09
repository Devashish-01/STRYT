import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { ApiError } from "@/core/lib/apiError";
import { isOnline } from "@/core/native/network";
import { getSupabase, hasSupabaseEnv } from "@/core/supabaseClient";
import { useApp } from "@/store";

interface QueryState<T> {
  data: T | undefined;
  loading: boolean;
  error: ApiError | null;
  refetch: () => void;
}

const MAX_QUERY_ENTRIES = 160;
const QUERY_TTL_MS = 5 * 60_000;
const queryCache = new Map<string, { value: unknown; expiresAt: number }>();
const cacheWriters = new Map<string, symbol>();

function getCacheEntry(key: string) {
  const entry = queryCache.get(key);
  if (!entry) return undefined;
  queryCache.delete(key);
  if (entry.expiresAt <= Date.now()) return undefined;
  queryCache.set(key, entry);
  return entry;
}

function setCacheEntry(key: string, value: unknown) {
  queryCache.delete(key);
  queryCache.set(key, { value, expiresAt: Date.now() + QUERY_TTL_MS });
  if (queryCache.size > MAX_QUERY_ENTRIES) {
    const oldest = queryCache.keys().next().value;
    if (oldest !== undefined) queryCache.delete(oldest);
  }
}

let queryCacheEpoch = 0;

export function clearQueryCache(): void {
  queryCacheEpoch += 1;
  queryCache.clear();
  cacheWriters.clear();
}

export function invalidateQueryCache(key: string, bustInflight?: () => void) {
  queryCache.delete(key);
  cacheWriters.delete(key);
  bustInflight?.();
}

export function invalidateQueryCacheByPrefix(prefix: string) {
  for (const key of queryCache.keys()) {
    if (key.startsWith(prefix)) queryCache.delete(key);
  }
  for (const key of cacheWriters.keys()) {
    if (key.startsWith(prefix)) cacheWriters.delete(key);
  }
}

export function hasQueryCache(key: string): boolean {
  return getCacheEntry(key) !== undefined;
}

export function peekQueryCache<T>(key: string): T | undefined {
  return getCacheEntry(key)?.value as T | undefined;
}

export function findInQueryCacheByPrefix<T>(
  prefix: string,
  picker: (value: unknown) => T | undefined,
): T | undefined {
  for (const key of Array.from(queryCache.keys())) {
    if (!key.startsWith(prefix)) continue;
    const entry = getCacheEntry(key);
    if (!entry) continue;
    const hit = picker(entry.value);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

export function useQuery<T>(fn: () => Promise<T>, deps: unknown[] = [], cacheKey?: string): QueryState<T> {
  const epoch = queryCacheEpoch;
  const [data, setData] = useState<T | undefined>(() => (cacheKey ? peekQueryCache<T>(cacheKey) : undefined));
  const [loading, setLoading] = useState(() => !cacheKey || !hasQueryCache(cacheKey));
  const [resultKey, setResultKey] = useState(cacheKey);
  const [resultEpoch, setResultEpoch] = useState(epoch);
  const request = useRef(0);
  const cancelRequests = useCallback(() => { request.current += 1; }, []);
  const [error, setError] = useState<ApiError | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const keyRef = useRef(cacheKey);
  keyRef.current = cacheKey;
  const isFirstRun = useRef(true);
  const { showToast } = useApp();

  const run = useCallback((isInitial = false) => {
    const requestId = ++request.current;
    const requestEpoch = queryCacheEpoch;
    const key = keyRef.current;
    const fetchData = fnRef.current;
    const isCurrent = () =>
      requestId === request.current && requestEpoch === queryCacheEpoch && key === keyRef.current;
    const entry = key ? getCacheEntry(key) : undefined;
    setResultKey(key);
    setResultEpoch(requestEpoch);
    if (entry) {
      setData(entry.value as T);
      setLoading(false);
    } else {
      setData(undefined);
      setLoading(true);
    }
    setError(null);

    const execute = () => {
      if (!isCurrent()) return;
      const writer = Symbol();
      if (key) {
        cacheWriters.delete(key);
        cacheWriters.set(key, writer);
        if (cacheWriters.size > MAX_QUERY_ENTRIES) {
          const oldest = cacheWriters.keys().next().value;
          if (oldest !== undefined) cacheWriters.delete(oldest);
        }
      }
      Promise.resolve()
        .then(fetchData)
        .then((res) => {
          if (isCurrent()) {
            setData(res);
            if (key && cacheWriters.get(key) === writer) setCacheEntry(key, res);
          }
        })
        .catch((e) => {
          const err = e instanceof ApiError ? e : new ApiError(0, { code: "INTERNAL", message: String(e) });
          if (isCurrent()) {
            setError(err);
            if (err.status === 401 || err.code === "UNAUTHENTICATED") {
              showToast("Session expired — sign in again to continue");
            } else if (!isOnline()) {
              showToast("You're offline — reconnect to load this");
            } else {
              showToast("Couldn't load — check your connection and try again");
            }
          }
        })
        .finally(() => {
          if (key && cacheWriters.get(key) === writer) cacheWriters.delete(key);
          if (isCurrent()) setLoading(false);
        });
    };

    if (isInitial && !entry) return setTimeout(execute, 120);
    execute();
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = run(isFirstRun.current);
    isFirstRun.current = false;
    return () => {
      cancelRequests();
      if (timer !== undefined) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey, epoch, cancelRequests, ...deps]);

  const refetch = useCallback(() => { run(false); }, [run]);
  const relevant = resultKey === cacheKey && resultEpoch === epoch;
  return {
    data: relevant ? data : undefined,
    loading: !relevant || loading,
    error: relevant ? error : null,
    refetch,
  };
}

export function useQueryWithRealtime<T>(
  fn: () => Promise<T>,
  tableName: string | null,
  deps: unknown[] = [],
  filter?: string,
  cacheKey?: string,
): QueryState<T> {
  const state = useQuery(fn, deps, cacheKey);
  const refetchRef = useRef(state.refetch);
  refetchRef.current = state.refetch;

  useEffect(() => {
    if (!hasSupabaseEnv || !tableName) return;
    const table = tableName;
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const fallbackPoll = setInterval(() => {
      if (active && AppState.currentState === "active") {
        refetchRef.current();
      }
    }, 30_000);

    const sb = getSupabase();
    let currentChannel: ReturnType<typeof sb.channel> | null = null;

    function subscribe() {
      if (!active) return;
      const uniqueId = Math.random().toString(36).slice(2, 9);
      let channelName = `rt:${table}:${uniqueId}`;
      if (filter) channelName += `:${filter}`;

      const channel = sb
        .channel(channelName)
        .on(
          "postgres_changes" as any,
          {
            event: "*",
            schema: "public",
            table,
            ...(filter ? { filter } : {}),
          },
          () => {
            if (active) refetchRef.current();
          },
        )
        .subscribe((status) => {
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            sb.removeChannel(channel);
            if (currentChannel === channel) currentChannel = null;
            if (active) {
              refetchRef.current();
              retryTimer = setTimeout(subscribe, 5_000);
            }
          }
        });
      currentChannel = channel;
    }

    subscribe();

    return () => {
      active = false;
      clearInterval(fallbackPoll);
      if (retryTimer != null) clearTimeout(retryTimer);
      if (currentChannel) sb.removeChannel(currentChannel);
    };
  }, [tableName, filter]);

  return state;
}

/** Convenience alias returning `{ data, loading, error: string | null, reload }` over `useQuery`. */
export function useApi<T>(fn: () => Promise<T>, deps: unknown[] = [], cacheKey?: string) {
  const q = useQuery<T>(fn, deps, cacheKey);
  return {
    data: q.data,
    loading: q.loading,
    error: q.error?.message ?? null,
    reload: q.refetch,
  };
}

interface MutationState<TArgs, TResult> {
  mutate: (args: TArgs) => Promise<TResult | undefined>;
  pending: boolean;
  error: ApiError | null;
  reset: () => void;
}

export function useMutation<TArgs, TResult>(
  fn: (args: TArgs) => Promise<TResult>,
  opts?: { onSuccess?: (r: TResult) => void; onError?: (e: ApiError) => void },
): MutationState<TArgs, TResult> {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const mutate = useCallback(async (args: TArgs) => {
    setPending(true);
    setError(null);
    try {
      const r = await fnRef.current(args);
      optsRef.current?.onSuccess?.(r);
      return r;
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, { code: "INTERNAL", message: String(e) });
      setError(err);
      optsRef.current?.onError?.(err);
      return undefined;
    } finally {
      setPending(false);
    }
  }, []);

  return { mutate, pending, error, reset: () => setError(null) };
}
