// Many cards ask about their provider at once; this turns them into one provider_content_context call.
import { liveSpotService, type ProviderContext } from "@/services/engagement/liveSpotService";

const TTL_MS = 60_000;
const BATCH_MS = 30;

const cache = new Map<string, { at: number; value: ProviderContext | undefined }>();
let queue = new Map<string, { lat: number; lng: number; waiters: Array<(v: ProviderContext | undefined) => void> }>();
let timer: ReturnType<typeof setTimeout> | null = null;

const keyOf = (providerId: string, lat: number, lng: number) => `${providerId}|${lat.toFixed(2)}|${lng.toFixed(2)}`;

async function flush() {
  const batch = queue;
  queue = new Map();
  timer = null;
  const entries = [...batch.entries()];
  if (entries.length === 0) return;
  // One viewer, one position: take the first entry's coordinates for the whole batch.
  const { lat, lng } = entries[0][1];
  let result = new Map<string, ProviderContext>();
  try {
    result = await liveSpotService.context(entries.map(([id]) => id), lat, lng);
  } catch {
    // The labels are optional.
  }
  for (const [id, item] of entries) {
    const value = result.get(id);
    cache.set(keyOf(id, item.lat, item.lng), { at: Date.now(), value });
    item.waiters.forEach((done) => done(value));
  }
}

export function loadProviderContext(providerId: string, lat: number, lng: number, fresh = false): Promise<ProviderContext | undefined> {
  const hit = cache.get(keyOf(providerId, lat, lng));
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.value);
  return new Promise((resolve) => {
    const item = queue.get(providerId) ?? { lat, lng, waiters: [] };
    item.waiters.push(resolve);
    queue.set(providerId, item);
    timer ??= setTimeout(() => void flush(), BATCH_MS);
  });
}

/** Test helper. */
export function resetProviderContextForTests(): void {
  cache.clear();
  queue = new Map();
  if (timer) clearTimeout(timer);
  timer = null;
}
