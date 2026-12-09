/**
 * Key-value storage abstraction for React Native (`AsyncStorage`) with a synchronous
 * memory-mirrored layer (`syncStore`) hydrated at boot, plus a pure-memory fallback
 * for Node unit tests. Zero `localStorage` / `sessionStorage` dependencies.
 */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const memoryStore = new Map<string, string>();
const syncCache = new Map<string, string>();

const memoryStorage: KeyValueStorage = {
  async getItem(key) {
    return memoryStore.get(key) ?? null;
  },
  async setItem(key, value) {
    memoryStore.set(key, value);
  },
  async removeItem(key) {
    memoryStore.delete(key);
  },
};

type AsyncStorageLike = Partial<KeyValueStorage> & {
  default?: Partial<KeyValueStorage> & {
    getAllKeys?: () => Promise<readonly string[]>;
    multiGet?: (keys: readonly string[]) => Promise<readonly [string, string | null][]>;
  };
  getAllKeys?: () => Promise<readonly string[]>;
  multiGet?: (keys: readonly string[]) => Promise<readonly [string, string | null][]>;
};

let cachedNativeStorage: AsyncStorageLike | null = null;

function isBareNodeRuntime(): boolean {
  return (
    typeof window === "undefined" &&
    (typeof navigator === "undefined" || navigator.product !== "ReactNative")
  );
}

function resolveAsyncStorage(): AsyncStorageLike {
  if (cachedNativeStorage) return cachedNativeStorage;
  if (isBareNodeRuntime()) return memoryStorage;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@react-native-async-storage/async-storage") as AsyncStorageLike;
    const candidate = mod?.default ?? mod;
    if (
      candidate &&
      typeof candidate.getItem === "function" &&
      typeof candidate.setItem === "function" &&
      typeof candidate.removeItem === "function"
    ) {
      cachedNativeStorage = candidate;
      return candidate;
    }
  } catch {
    // Fallback to in-memory store when native module is absent.
  }
  return memoryStorage;
}

export const appStorage: KeyValueStorage = {
  getItem: (key) => resolveAsyncStorage().getItem!(key),
  setItem: (key, value) => resolveAsyncStorage().setItem!(key, value),
  removeItem: (key) => resolveAsyncStorage().removeItem!(key),
};

const KNOWN_SYNC_KEYS = [
  "naya_access",
  "naya_refresh",
  "naya_lang",
  "activeContext",
  "activeContextOwner",
  "activeRole",
  "dataSaver",
  "settings_radius",
  "settings_new_prov",
  "stryt_viewed_stories",
  "stryt_follows",
  "stryt_native_push_token",
  "stryt_recently_viewed",
  "stryt_dismissed_cards",
  "stryt_analytics_session",
  "stryt_otp_throttle",
  "stryt_slot_blocks",
] as const;

let hydrated = false;

/**
 * Preload persisted AsyncStorage keys into `syncCache` on cold start so legacy
 * synchronous helpers (`tokenStore`, `savedViewerRadius`, `loadSeen`) work immediately.
 */
export async function hydrateSyncStorage(extraKeys: string[] = []): Promise<void> {
  if (hydrated && extraKeys.length === 0) return;
  const store = resolveAsyncStorage();
  try {
    const allKeys = store.getAllKeys ? Array.from(await store.getAllKeys()) : [...KNOWN_SYNC_KEYS];
    const targetKeys = Array.from(new Set([...KNOWN_SYNC_KEYS, ...allKeys, ...extraKeys]));
    if (store.multiGet) {
      const pairs = await store.multiGet(targetKeys);
      for (const [k, v] of pairs) {
        if (v !== null) syncCache.set(k, v);
      }
    } else {
      await Promise.all(
        targetKeys.map(async (k) => {
          const v = await appStorage.getItem(k);
          if (v !== null) syncCache.set(k, v);
        }),
      );
    }
  } catch {
    // Best-effort hydration; syncStore gracefully reads empty values on failure.
  } finally {
    hydrated = true;
  }
}

export const syncStore = {
  get length(): number {
    return syncCache.size;
  },
  key(index: number): string | null {
    return Array.from(syncCache.keys())[index] ?? null;
  },
  getItem(key: string): string | null {
    return syncCache.get(key) ?? null;
  },
  setItem(key: string, value: string): void {
    syncCache.set(key, value);
    void appStorage.setItem(key, value).catch(() => {});
  },
  removeItem(key: string): void {
    syncCache.delete(key);
    void appStorage.removeItem(key).catch(() => {});
  },
  keys(): string[] {
    return Array.from(syncCache.keys());
  },
};
