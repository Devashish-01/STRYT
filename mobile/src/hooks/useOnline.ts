import { useEffect, useState } from "react";
import { isOnline, subscribeOnline } from "@/core/native/network";

export function useOnline(): boolean {
  const [online, setOnline] = useState<boolean>(isOnline);
  useEffect(() => subscribeOnline(setOnline), []);
  return online;
}
