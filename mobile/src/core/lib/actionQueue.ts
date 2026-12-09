import { syncStore } from "@/core/adapters/storage";
import { isNetworkError } from "./retry";

/**
 * A small persistent outbox for actions that must not be lost when the connection drops — a rider with no signal in a lift
 * still needs "picked up" and "arrived" to reach the shop once they are back online.
 *
 * It only holds actions that never reached the server (a network failure), keeps them in order, and survives the app being
 * closed. Replay is one at a time, oldest first, because a later step (arrived) is meaningless before an earlier one
 * (on the way). Anything the server *answered* is never retried: a refusal would only repeat itself.
 */

export interface QueuedAction {
  id: string;
  kind: string;
  /** What the action is about (a delivery id) — used to mark that card as waiting and to keep one action's steps in order. */
  subject: string;
  args: Record<string, unknown>;
  queuedAt: number;
}

/** What replaying one action turned out to mean. */
export type Verdict =
  /** Never reached the server (still offline): keep it and stop here, later actions depend on this one. */
  | "retry"
  /** The server says it is already in that state (or no longer applies) — nothing left to do. */
  | "already"
  /** The server refused it for good. Drop it and tell the person. */
  | "failed";

export interface FlushResult {
  sent: number;
  already: number;
  failed: { action: QueuedAction; error: unknown }[];
  /** Replay stopped early because the network was still down. */
  stalled: boolean;
}

export interface ActionQueueOptions {
  /** Storage key; include the user id so a shared device never replays one person's actions as another. */
  key: string;
  run: (action: QueuedAction) => Promise<void>;
  classify?: (error: unknown) => Verdict;
  storage?: Pick<Storage, "getItem" | "setItem"> & Partial<Pick<Storage, "key" | "length" | "removeItem">>;
  /** Anything queued longer than this is dropped rather than replayed into a situation that has long since changed. */
  maxAgeMs?: number;
  now?: () => number;
}

export interface ActionQueue {
  enqueue(kind: string, subject: string, args?: Record<string, unknown>): QueuedAction | null;
  /** Stable between changes, so it can back useSyncExternalStore. */
  list(): readonly QueuedAction[];
  subjects(): Set<string>;
  flush(): Promise<FlushResult>;
  subscribe(listener: () => void): () => void;
  clear(): void;
}

const DEFAULT_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export function defaultVerdict(error: unknown): Verdict {
  if (isNetworkError(error)) return "retry";
  const msg = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : String(error ?? "");
  return /INVALID_TRANSITION|ALREADY_/i.test(msg) ? "already" : "failed";
}

export function createActionQueue(opts: ActionQueueOptions): ActionQueue {
  const now = opts.now ?? (() => Date.now());
  const maxAge = opts.maxAgeMs ?? DEFAULT_MAX_AGE_MS;
  const classify = opts.classify ?? defaultVerdict;
  const storage = opts.storage ?? (() => {
    try { return syncStore; } catch { return undefined; }
  })();
  const listeners = new Set<() => void>();
  const entryPrefix = `${opts.key}:entry:`;
  const individuallyStored = typeof storage?.key === "function" && typeof storage.removeItem === "function";
  const tabId = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  let seq = 0;
  let items: readonly QueuedAction[] = [];
  const unsaved = new Map<string, QueuedAction>();

  function isAction(value: unknown): value is QueuedAction {
    const a = value as Partial<QueuedAction> | null;
    return !!a && typeof a.id === "string" && typeof a.kind === "string" &&
      typeof a.subject === "string" && typeof a.queuedAt === "number";
  }

  function legacyActions(): QueuedAction[] {
    try {
      const raw = storage?.getItem(opts.key);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(isAction) : [];
    } catch { return []; }
  }

  function sync() {
    const entries = new Map(legacyActions().map((action) => [action.id, action]));
    if (individuallyStored && storage?.key) {
      try {
        for (let i = 0, length = storage.length ?? 0; i < length; i++) {
          const key = storage.key(i);
          if (!key?.startsWith(entryPrefix)) continue;
          const raw = storage.getItem(key);
          if (!raw) continue;
          try {
            const action: unknown = JSON.parse(raw);
            if (isAction(action)) entries.set(action.id, action);
          } catch { /* A corrupt entry must not hide the rest. */ }
        }
      } catch { /* Read any entries already collected. */ }
    }
    for (const action of unsaved.values()) entries.set(action.id, action);
    const next = [...entries.values()].sort((a, b) => a.queuedAt - b.queuedAt || a.id.localeCompare(b.id));
    if (next.length === items.length && next.every((action, index) => action.id === items[index].id)) return;
    items = next;
    listeners.forEach((listener) => listener());
  }

  function remove(actions: readonly QueuedAction[]) {
    const gone = new Set(actions.map((action) => action.id));
    for (const id of gone) unsaved.delete(id);
    try {
      if (individuallyStored) for (const id of gone) storage?.removeItem?.(entryPrefix + id);
      const legacy = legacyActions();
      const remaining = legacy.filter((action) => !gone.has(action.id));
      if (remaining.length !== legacy.length) storage?.setItem(opts.key, JSON.stringify(remaining));
    } catch { /* Storage may be temporarily unavailable. */ }
    sync();
  }

  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key === opts.key || event.key.startsWith(entryPrefix)) sync();
  }
  sync();

  let flushing: Promise<FlushResult> | null = null;

  async function replay(): Promise<FlushResult> {
    sync();
    const result: FlushResult = { sent: 0, already: 0, failed: [], stalled: false };
    // Expired actions go first, without being run.
    const expired = items.filter((action) => now() - action.queuedAt > maxAge);
    for (const action of expired) result.failed.push({ action, error: new Error("EXPIRED") });
    if (expired.length) remove(expired);

    // Snapshot of what to attempt: actions added while replaying wait for the next pass, so order is never reshuffled.
    for (const action of [...items]) {
      try {
        await opts.run(action);
        result.sent++;
      } catch (error) {
        const verdict = classify(error);
        if (verdict === "retry") {
          result.stalled = true;
          return result;
        }
        if (verdict === "already") result.already++;
        else result.failed.push({ action, error });
      }
      remove([action]);
    }
    return result;
  }

  return {
    enqueue(kind, subject, args = {}) {
      sync();
      const sig = JSON.stringify(args);
      // Tapping the same button twice while offline must not send it twice.
      if (items.some((a) => a.kind === kind && a.subject === subject && JSON.stringify(a.args) === sig)) return null;
      const queuedAt = now();
      const action: QueuedAction = {
        id: `${queuedAt.toString(36)}-${tabId}-${(seq++).toString(36).padStart(6, "0")}`, kind, subject, args, queuedAt,
      };
      try {
        if (!storage) unsaved.set(action.id, action);
        else if (individuallyStored) storage.setItem(entryPrefix + action.id, JSON.stringify(action));
        else storage.setItem(opts.key, JSON.stringify([...legacyActions(), action]));
      } catch { unsaved.set(action.id, action); }
      sync();
      return action;
    },
    list: () => items,
    subjects: () => new Set(items.map((a) => a.subject)),
    flush() {
      // One replay at a time: online + focus + a timer can all ask at once, and a double replay would send everything twice.
      if (!flushing) {
        const locks = individuallyStored ? globalThis.navigator?.locks : undefined;
        const run = locks
          ? (async (): Promise<FlushResult> => await locks.request(`stryt-outbox:${opts.key}`, replay))()
          : replay();
        flushing = run.finally(() => { flushing = null; });
      }
      return flushing;
    },
    subscribe(listener) {
      if (listeners.size === 0) globalThis.window?.addEventListener("storage", onStorage);
      listeners.add(listener);
      sync();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) globalThis.window?.removeEventListener("storage", onStorage);
      };
    },
    clear() {
      sync();
      remove(items);
    },
  };
}
