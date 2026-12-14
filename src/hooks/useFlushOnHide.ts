import { useEffect, useRef } from "react";

/**
 * Calls `flush` when the page is hidden or about to go away. A reload, or the OS killing a backgrounded app,
 * never unmounts anything, so a debounced save has to run here or the last edits are lost.
 */
export function listenForPageHide(flush: () => void, win: EventTarget, doc: EventTarget & { visibilityState: string }): () => void {
  const onVisibility = () => {
    if (doc.visibilityState === "hidden") flush();
  };
  win.addEventListener("pagehide", flush);
  doc.addEventListener("visibilitychange", onVisibility);
  return () => {
    win.removeEventListener("pagehide", flush);
    doc.removeEventListener("visibilitychange", onVisibility);
  };
}

export function useFlushOnHide(flush: () => void): void {
  const latest = useRef(flush);
  latest.current = flush;
  useEffect(() => {
    if (typeof window === "undefined") return;
    return listenForPageHide(() => latest.current(), window, document);
  }, []);
}
