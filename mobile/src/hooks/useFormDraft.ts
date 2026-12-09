import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { syncStore } from "@/core/adapters/storage";

export interface UseFormDraftResult {
  restored: boolean;
  acknowledge: () => void;
  discard: () => void;
  clear: () => void;
}

/**
 * Autosave for multi-step native forms (BusinessOnboard, ProviderOnboard, AskCompose, CommunityCompose).
 * Mirrors `src/hooks/useFormDraft.ts` using synchronous `syncStore` + AppState background flush.
 */
export function useFormDraft<T extends object>({
  key,
  snapshot,
  onRestore,
  isEmpty,
  debounceMs = 600,
}: {
  key: string | null;
  snapshot: T;
  onRestore: (saved: T) => void;
  isEmpty: (value: T) => boolean;
  debounceMs?: number;
}): UseFormDraftResult {
  const [restored, setRestored] = useState(false);
  const loadedKey = useRef<string | null>(null);
  const clearedKey = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const keyRef = useRef(key);
  keyRef.current = key;
  const isEmptyRef = useRef(isEmpty);
  isEmptyRef.current = isEmpty;
  const onRestoreRef = useRef(onRestore);
  onRestoreRef.current = onRestore;

  const write = useCallback((k: string, value: T) => {
    if (clearedKey.current === k) return;
    try {
      if (isEmptyRef.current(value)) syncStore.removeItem(k);
      else syncStore.setItem(k, JSON.stringify(value));
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!key || loadedKey.current === key) return;
    loadedKey.current = key;
    try {
      const raw = syncStore.getItem(key);
      if (!raw) return;
      const parsed = JSON.parse(raw) as T;
      if (parsed && typeof parsed === "object" && !isEmptyRef.current(parsed)) {
        onRestoreRef.current(parsed);
        setRestored(true);
      }
    } catch {
      syncStore.removeItem(key);
    }
  }, [key]);

  useEffect(() => {
    if (!key || loadedKey.current !== key) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => write(key, snapshot), debounceMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [key, snapshot, debounceMs, write]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active" && keyRef.current) {
        if (timer.current) clearTimeout(timer.current);
        write(keyRef.current, snapshotRef.current);
      }
    });
    return () => {
      sub.remove();
      if (timer.current) clearTimeout(timer.current);
      if (keyRef.current) write(keyRef.current, snapshotRef.current);
    };
  }, [write]);

  const acknowledge = useCallback(() => setRestored(false), []);

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    const k = keyRef.current;
    if (!k) return;
    clearedKey.current = k;
    try {
      syncStore.removeItem(k);
    } catch {
      // ignore
    }
  }, []);

  const discard = useCallback(() => {
    clear();
    clearedKey.current = null;
    setRestored(false);
  }, [clear]);

  return { restored, acknowledge, discard, clear };
}

