import { useEffect } from "react";
import { useApp } from "@/store";
import { useQuery } from "@/hooks/useApi";
import { businessService, providerService } from "@/services";

/**
 * Fill in the name of the already selected console once access is verified.
 * Route changes cannot select an identity.
 */
export function useAdoptConsoleContext(type: "business" | "provider" | "delivery", id: string, enabled: boolean) {
  const { activeContext, setContext } = useApp();
  const entityId = type === "delivery" ? null : id;
  const { data } = useQuery<{ name?: string; displayName?: string } | undefined>(
    () =>
      type === "business" ? businessService.get(id)
      : type === "provider" ? providerService.get(id)
      : Promise.resolve(undefined),
    [type, id],
    type === "delivery" ? undefined : `${type}:${id}`,
  );
  const name =
    type === "delivery" ? "Delivery"
    : ((type === "business" ? data?.name : data?.displayName) ?? "");

  useEffect(() => {
    if (!enabled || (type !== "delivery" && !id)) return;
    const sameEntity = activeContext.type === type && activeContext.id === entityId;
    if (!sameEntity || activeContext.name || !name) return;
    setContext({ type, id: entityId, name });
  }, [enabled, type, id, entityId, name, activeContext.type, activeContext.id, activeContext.name, setContext]);
}
