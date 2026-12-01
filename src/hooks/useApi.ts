import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/apiClient";
import { getSupabase, hasSupabaseEnv } from "@/lib/supabaseClient";
import { useApp } from "@/store";

interface QueryState<T> {
  data: T | undefined;
  loading: boolean;
  error: ApiError | null;
  refetch: () => void;
}

// Module-level stale-while-revalidate cache, keyed by an explicit string the
// caller opts in with. Callers that omit `cacheKey` get the exact original
// behaviour (always loading=true on mount, no cache) — this is purely
// additive, so it's safe to roll out to call sites one at a time.
//
// On a cache hit: data + loading=false render on the very first paint (no
// skeleton flash), while a fresh fetch still runs in the background and
// silently replaces both the screen and the cache entry when it resolves —
// this is what makes navigating back to an already-visited screen feel
// instant instead of re-showing a skeleton every time.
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

/** Remove data fetched for the previous account before another user signs in. */
export function clearQueryCache(): void {
  queryCacheEpoch += 1;
  queryCache.clear();
  cacheWriters.clear();
}

/** Drop a cached entry (e.g. after a mutation). Optional bust clears in-flight
 *  coalesced GETs in businessService/providerService so refetch is fresh. */
export function invalidateQueryCache(key: string, bustInflight?: () => void) {
  queryCache.delete(key);
  cacheWriters.delete(key);
  bustInflight?.();
}

/** Drop every cached entry whose key starts with `prefix` (e.g. "notif:"). */
export function invalidateQueryCacheByPrefix(prefix: string) {
  for (const key of queryCache.keys()) {
    if (key.startsWith(prefix)) queryCache.delete(key);
  }
  for (const key of cacheWriters.keys()) {
    if (key.startsWith(prefix)) cacheWriters.delete(key);
  }
}

/** Read a query cache entry synchronously if present (distinguishing cached undefined via hasQueryCache). */
export function hasQueryCache(key: string): boolean {
  return getCacheEntry(key) !== undefined;
}

/** Read a query cache entry synchronously without triggering a fetch. */
export function peekQueryCache<T>(key: string): T | undefined {
  return getCacheEntry(key)?.value as T | undefined;
}

/** Find the first match across cached entries sharing a prefix (e.g. "my-businesses:"). */
export function findInQueryCacheByPrefix<T>(prefix: string, picker: (value: unknown) => T | undefined): T | undefined {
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
  const [data, setData] = useState<T | undefined>(() => cacheKey ? peekQueryCache<T>(cacheKey) : undefined);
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
  // Screens are free to also render their own <ErrorView>, but a query that
  // fails silently (no loading state left, no data, nothing on screen) was
  // a recurring complaint — this is the one place every fetch passes through,
  // so it's the one place a failure can never go unseen.
  const { showToast } = useApp();

  const run = useCallback((isInitial = false) => {
    const requestId = ++request.current;
    const requestEpoch = queryCacheEpoch;
    const key = keyRef.current;
    const fetchData = fnRef.current;
    const isCurrent = () => requestId === request.current && requestEpoch === queryCacheEpoch && key === keyRef.current;
    const entry = key ? getCacheEntry(key) : undefined;
    setResultKey(key);
    setResultEpoch(requestEpoch);
    if (entry) {
      // Revalidate silently — the screen already has (possibly stale) data
      // to show, so there's no reason to blank it out while refetching.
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
            // Distinguish "you got signed out" from generic network noise — a 401
            // mid-session otherwise looks like a random loading failure.
            if (err.status === 401 || err.code === "UNAUTHENTICATED") {
              showToast("Session expired — sign in again to continue");
            } else if (!navigator.onLine) {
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

    // Only stagger the very first fetch of a screen that has nothing cached
    // to show yet (avoids a same-tick flash of the skeleton on a fast
    // connection). Once there's something on screen — cached data, or any
    // refetch — there's no reason to add latency, so it runs immediately.
    if (isInitial && !entry) return setTimeout(execute, 150);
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
  cacheKey?: string
): QueryState<T> {
  const state = useQuery(fn, deps, cacheKey);
  const refetchRef = useRef(state.refetch);
  refetchRef.current = state.refetch;

  useEffect(() => {
    if (!hasSupabaseEnv || !tableName) return;
    const table = tableName;

    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    // Fallback: even when realtime is healthy, poll at a slow cadence so the
    // customer is never more than 30 s stale if they leave the tab and come back
    // or if the subscription silently drops an event.
    const fallbackPoll = setInterval(() => {
      if (active && typeof document !== "undefined" && document.visibilityState !== "hidden") {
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
          }
        )
        .subscribe((status) => {
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            // A silent failure here is exactly the "I must refresh to see changes"
            // symptom: the channel never delivers events. Log it, refetch once,
            // and retry the subscription after a short back-off so the customer
            // is not stuck until manual pull-to-refresh.
            console.warn(`[realtime] "${tableName}" subscription ${status} — retrying in 5 s.`);
            sb.removeChannel(channel);
            if (currentChannel === channel) currentChannel = null;
            if (active) {
              refetchRef.current(); // immediate catch-up fetch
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

interface MutationState<TArgs, TResult> {
  mutate: (args: TArgs) => Promise<TResult | undefined>;
  pending: boolean;
  error: ApiError | null;
  reset: () => void;
}

export function useMutation<TArgs, TResult>(
  fn: (args: TArgs) => Promise<TResult>,
  opts?: { onSuccess?: (r: TResult) => void; onError?: (e: ApiError) => void }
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
