import { useCallback, useMemo, useSyncExternalStore } from "react";
import { createActionQueue, defaultVerdict, type ActionQueue, type FlushResult, type QueuedAction } from "@/core/lib/actionQueue";
import { deliveryService, type DeliveryLiveStatus } from "@/core/services/engagement/deliveryService";

export type RiderActionKind = "pickup" | "status" | "cash";

const queues = new Map<string, ActionQueue>();
const sessionEnded = new Error("RIDER_SESSION_ENDED");

export function suspendRiderQueue(userId: string): void {
  queues.delete(userId);
}

export function riderQueue(userId: string): ActionQueue {
  let q = queues.get(userId);
  if (!q) {
    q = createActionQueue({
      key: `stryt_rider_queue_v1:${userId}`,
      run: (action) => runRiderAction(action, () => {
        if (queues.get(userId) !== q) throw sessionEnded;
      }),
      classify: (error) => (error === sessionEnded ? "retry" : defaultVerdict(error)),
    });
    queues.set(userId, q);
  }
  return q;
}

async function runRiderAction(a: QueuedAction, assertCurrentSession: () => void): Promise<void> {
  assertCurrentSession();
  switch (a.kind as RiderActionKind) {
    case "pickup":
      await deliveryService.markPickedUp(a.subject);
      return;
    case "status":
      await deliveryService.updateStatus(
        a.subject,
        a.args.next as DeliveryLiveStatus,
        a.args.lat as number | undefined,
        a.args.lng as number | undefined,
      );
      return;
    case "cash":
      await deliveryService.collectCash(a.subject);
      if (a.args.handoffVerified === true) {
        assertCurrentSession();
        await deliveryService.updateStatus(a.subject, "DONE");
      }
      return;
    default:
      throw new Error(`UNKNOWN_ACTION:${a.kind}`);
  }
}

export interface RiderQueueView {
  pending: readonly QueuedAction[];
  waiting: Set<string>;
  enqueue: (kind: RiderActionKind, deliveryId: string, args?: Record<string, unknown>) => void;
  flush: () => Promise<FlushResult>;
}

export function useRiderQueue(userId: string): RiderQueueView {
  const q = riderQueue(userId);
  const pending = useSyncExternalStore(q.subscribe, q.list, q.list);
  const waiting = useMemo(() => new Set(pending.map((a) => a.subject)), [pending]);
  const enqueue = useCallback(
    (kind: RiderActionKind, deliveryId: string, args?: Record<string, unknown>) => {
      q.enqueue(kind, deliveryId, args);
    },
    [q],
  );
  const flush = useCallback(() => q.flush(), [q]);
  return { pending, waiting, enqueue, flush };
}
