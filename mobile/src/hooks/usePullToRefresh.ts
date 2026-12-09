import { useCallback, useState } from "react";

export function usePullToRefresh(refetch: () => void | Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.resolve(refetch());
    } finally {
      setTimeout(() => setRefreshing(false), 300);
    }
  }, [refetch]);

  return { refreshing, onRefresh };
}
