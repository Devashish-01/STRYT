import { useEffect, useState } from "react";
import { appointmentService } from "@/services";

/**
 * The signed-in customer's number at a shop for today (#7), fetched only while `enabled` — for
 * pay-first flows where the UPI note is shown before the order row exists. The order created right
 * after gets the same number (the database keeps one number per customer per shop per day).
 */
export function useMyDayNo(targetId: string | null | undefined, enabled: boolean): number | null {
  const [dayNo, setDayNo] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled || !targetId) return;
    let live = true;
    void appointmentService.myDayNoAt(targetId).then((n) => { if (live) setDayNo(n); });
    return () => { live = false; };
  }, [targetId, enabled]);
  return dayNo;
}
