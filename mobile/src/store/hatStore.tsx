import React, { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { config } from "../core/config";

export type ContextType = "customer" | "business" | "provider" | "delivery";

export interface ActiveContext {
  type: ContextType;
  id: string | null;
  name: string;
}

interface HatContextValue {
  activeContext: ActiveContext;
  setContext: (ctx: ActiveContext) => void;
  resetToCustomer: () => void;
  area: string;
  city: string;
  setArea: (area: string) => void;
}

const DEFAULT_CUSTOMER_CONTEXT: ActiveContext = {
  type: "customer",
  id: null,
  name: "Customer",
};

const HatContext = createContext<HatContextValue | null>(null);

export function HatProvider({ children }: { children: ReactNode }) {
  const [activeContext, setActiveContext] = useState<ActiveContext>(DEFAULT_CUSTOMER_CONTEXT);
  const [area, setArea] = useState<string>("Koregaon Park");
  const [city] = useState<string>(config.defaultCountry === "IN" ? "Pune" : "Local");

  const value = useMemo<HatContextValue>(
    () => ({
      activeContext,
      setContext: setActiveContext,
      resetToCustomer: () => setActiveContext(DEFAULT_CUSTOMER_CONTEXT),
      area,
      city,
      setArea,
    }),
    [activeContext, area, city],
  );

  return <HatContext.Provider value={value}>{children}</HatContext.Provider>;
}

export function useHat(): HatContextValue {
  const ctx = useContext(HatContext);
  if (!ctx) throw new Error("useHat must be used within HatProvider");
  return ctx;
}
