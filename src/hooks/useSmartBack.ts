import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { canGoBackInHat } from "@/lib/hatNavigation";
import { contextHomePath } from "@/lib/contextHome";
import { useApp } from "@/store";

/** Back navigation that falls back to a tab root when there is no history. */
export function useSmartBack(fallback = "/home") {
  const nav = useNavigate();
  const { activeContext } = useApp();
  const root = activeContext.type === "customer" ? fallback : contextHomePath(activeContext);
  return useCallback(() => {
    if (canGoBackInHat()) nav(-1);
    else nav(root, { replace: true });
  }, [nav, root]);
}
