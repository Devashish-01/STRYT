const STORAGE_KEY = "stryt_hat_history";

type HatHistory = { epoch: string; root: number };
type HistoryEntry = { idx?: number; key?: string; strytHatEpoch?: string };
let stampedDocument = false;

function entry(): HistoryEntry {
  return window.history.state ?? {};
}

function currentHat(): HatHistory | null {
  const stored = sessionStorage.getItem(STORAGE_KEY);
  if (!stored) return null;
  try {
    const value = JSON.parse(stored) as HatHistory | null;
    return typeof value?.epoch === "string" && Number.isInteger(value.root) ? value : null;
  } catch {
    return null;
  }
}

function documentNavigationType(): PerformanceNavigationTiming["type"] | undefined {
  const navigation = window.performance?.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  return navigation?.type;
}

export function isRestoredHistoryDocument(): boolean {
  return documentNavigationType() === "back_forward";
}

function isDirectDocumentEntry(state: HistoryEntry): boolean {
  return !stampedDocument && !state.key && !state.strytHatEpoch && documentNavigationType() === "navigate";
}

export function beginHatHistory(): void {
  const hat = { epoch: crypto.randomUUID(), root: entry().idx ?? 0 };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(hat));
}

export function resetHatHistory(): void {
  beginHatHistory();
}

/**
 * @param routerKey key of the location the router is rendering. A navigation reaches window.history before React
 * renders it, so a render in between (a message shown by the same tap) would judge the new entry with the previous
 * navigation type, and send the person home instead of where they tapped.
 */
export function isStaleHatEntry(isPop: boolean, routerKey?: string): boolean {
  const hat = currentHat();
  if (!isPop || !hat) return false;
  const state = entry();
  if (routerKey !== undefined && (state.key ?? "default") !== routerKey) return false;
  if (isDirectDocumentEntry(state)) return false;
  return state.strytHatEpoch !== undefined
    ? state.strytHatEpoch !== hat.epoch
    : isRestoredHistoryDocument() || (state.idx ?? 0) !== hat.root;
}

export function stampHatEntry(locationKey: string): void {
  const state = entry();
  if ((state.key ?? "default") !== locationKey) return;
  if (!currentHat() || isDirectDocumentEntry(state)) beginHatHistory();
  stampedDocument = true;
  const hat = currentHat();
  if (hat && state.strytHatEpoch !== hat.epoch) {
    window.history.replaceState({ ...state, strytHatEpoch: hat.epoch }, "");
  }
  if (hat && (state.idx ?? 0) < hat.root) {
    // Recovery replaced an older entry with the current hat's home. New
    // in-hat navigation starts here even if it truncates the original root.
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...hat, root: state.idx ?? 0 }));
  }
}

export function canGoBackInHat(): boolean {
  return (entry().idx ?? 0) > (currentHat()?.root ?? 0);
}
