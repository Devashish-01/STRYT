import NetInfo from "@react-native-community/netinfo";

let currentOnline = true;
const listeners = new Set<(online: boolean) => void>();
let initialized = false;

export function isOnline(): boolean {
  return currentOnline;
}

export function initNetworkListener(): () => void {
  if (initialized) return () => {};
  initialized = true;
  const unsub = NetInfo.addEventListener((state) => {
    const next = state.isConnected !== false && state.isInternetReachable !== false;
    if (next !== currentOnline) {
      currentOnline = next;
      listeners.forEach((cb) => {
        try { cb(next); } catch { /* ignore listener errors */ }
      });
    }
  });
  return () => {
    initialized = false;
    unsub();
  };
}

export function subscribeOnline(cb: (online: boolean) => void): () => void {
  listeners.add(cb);
  cb(currentOnline);
  return () => {
    listeners.delete(cb);
  };
}

