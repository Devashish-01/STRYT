import { useCallback, useEffect, useMemo, useState } from "react";

export interface Page<T, C> {
  items: T[];
  /** Where the next page starts; null when this was the last one. */
  next: C | null;
}

/**
 * Appends further pages to a first page that a query (often a realtime one) owns. Whenever the first page is
 * refetched, the appended pages are dropped and paging starts again from its cursor, so a refresh never leaves
 * stale or duplicated rows below it. Rows are de-duplicated by id across pages.
 */
export function useLoadMore<T extends { id: string }, C>(
  first: Page<T, C> | undefined,
  fetchPage: (cursor: C) => Promise<Page<T, C>>,
) {
  const [extra, setExtra] = useState<T[]>([]);
  const [next, setNext] = useState<C | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setExtra([]);
    setNext(first?.next ?? null);
    setFailed(false);
  }, [first]);

  const items = useMemo(() => {
    const seen = new Set<string>();
    return [...(first?.items ?? []), ...extra].filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)));
  }, [first, extra]);

  const loadMore = useCallback(async () => {
    if (next === null || loadingMore) return;
    setLoadingMore(true);
    setFailed(false);
    try {
      const page = await fetchPage(next);
      setExtra((rows) => [...rows, ...page.items]);
      setNext(page.next);
    } catch {
      setFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }, [fetchPage, next, loadingMore]);

  return { items, hasMore: next !== null, loadingMore, failed, loadMore };
}
