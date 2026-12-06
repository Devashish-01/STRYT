/**
 * Key-value storage abstraction so core modules (Supabase auth session,
 * hat context, offline preferences) run identically in React Native (AsyncStorage)
 * and Node unit tests (in-memory fallback) with zero `localStorage` dependency.
 */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const memoryStore = new Map<string, string>();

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

let cachedNativeStorage: KeyValueStorage | null = null;

function resolveStorage(): KeyValueStorage {
  if (cachedNativeStorage) return cachedNativeStorage;
  const isBareNodeRuntime =
    typeof window === "undefined" &&
    (typeof navigator === "undefined" || navigator.product !== "ReactNative");
  if (isBareNodeRuntime) {
    return memoryStorage;
  }
  try {
    // Dynamic require avoids loading AsyncStorage's browser shim inside pure Node tests.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@react-native-async-storage/async-storage") as {
      default?: KeyValueStorage;
    } & Partial<KeyValueStorage>;
    const candidate = mod?.default ?? mod;
    if (
      candidate &&
      typeof candidate.getItem === "function" &&
      typeof candidate.setItem === "function" &&
      typeof candidate.removeItem === "function"
    ) {
      cachedNativeStorage = {
        getItem: (k) => candidate.getItem!(k),
        setItem: (k, v) => candidate.setItem!(k, v),
        removeItem: (k) => candidate.removeItem!(k),
      };
      return cachedNativeStorage;
    }
  } catch {
    // Fallback to in-memory store when AsyncStorage native module is unavailable (e.g., Node tests).
  }
  return memoryStorage;
}

export const appStorage: KeyValueStorage = {
  getItem: (key) => resolveStorage().getItem(key),
  setItem: (key, value) => resolveStorage().setItem(key, value),
  removeItem: (key) => resolveStorage().removeItem(key),
};
