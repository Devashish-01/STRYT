import { useEffect } from "react";
import { Navigate, Outlet, useLocation, useParams } from "react-router-dom";
import { useBusinessAccess } from "@/lib/businessAccess";
import { useApp } from "@/store";

/**
 * Owner-only manage routes (settings, profile, payments, etc.). FULL delegates
 * and scoped team members are bounced — stricter than the old RequireScope()
 * with no scope, which allowed FULL access.
 */
export default function RequireOwner() {
  const { id = "" } = useParams();
  const { isOwner, hasScope } = useBusinessAccess();
  const { pathname } = useLocation();
  const { showToast } = useApp();
  const base = `/business/${id}/manage`;
  const transactionPage = pathname === base + "/payments"
    ? hasScope("appointments") ? "/appointments" : hasScope("queue") ? "/queue" : ""
    : "";

  useEffect(() => {
    if (!isOwner && !transactionPage) showToast("Only the business owner can open that section");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner, transactionPage]);

  if (!isOwner) return <Navigate to={base + transactionPage} replace />;
  return <Outlet />;
}
