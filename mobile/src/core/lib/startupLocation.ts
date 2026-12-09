import { syncStore } from "@/core/adapters/storage";
const KEY = "stryt_startup_loc_prompted";
let claimed = false;
let selectionRevision = 0;

export function noteManualLocationChoice(): void {
  selectionRevision += 1;
}

export function locationSelectionRevision(): number {
  return selectionRevision;
}

// Shared by onboarding and the main shell so returning from onboarding or
// switching accounts does not repeat the automatic permission request.
export function claimStartupLocation(): boolean {
  if (claimed) return false;
  claimed = true;
  try {
    if (syncStore.getItem(KEY) === "1") return false;
    syncStore.setItem(KEY, "1");
  } catch { /* The in-memory guard also works when storage is disabled. */ }
  return true;
}
