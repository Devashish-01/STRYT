import { reportClientError } from "@/core/lib/sentry";

let installed = false;

interface ReactNativeErrorUtils {
  getGlobalHandler?: () => (error: unknown, isFatal?: boolean) => void;
  setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void;
}

/**
 * Attaches global unhandled JS exception + unhandled rejection reporting
 * (PII-scrubbed into Supabase `client_errors`), preserving any existing RN handler.
 */
export function installGlobalErrorTelemetry(): () => void {
  if (installed) return () => {};
  installed = true;

  const g = globalThis as unknown as {
    ErrorUtils?: ReactNativeErrorUtils;
    addEventListener?: (event: string, fn: (ev: { reason?: unknown }) => void) => void;
    removeEventListener?: (event: string, fn: (ev: { reason?: unknown }) => void) => void;
  };

  const errorUtils = g.ErrorUtils;
  const prevHandler = errorUtils?.getGlobalHandler?.();

  if (errorUtils?.setGlobalHandler) {
    errorUtils.setGlobalHandler((error, isFatal) => {
      void reportClientError(error, isFatal ? "fatal_js_exception" : "js_exception");
      prevHandler?.(error, isFatal);
    });
  }

  const onRejection = (ev: { reason?: unknown }) => {
    if (ev?.reason !== undefined) {
      void reportClientError(ev.reason, "unhandled_promise_rejection");
    }
  };
  g.addEventListener?.("unhandledrejection", onRejection);

  return () => {
    if (prevHandler && errorUtils?.setGlobalHandler) {
      errorUtils.setGlobalHandler(prevHandler);
    }
    g.removeEventListener?.("unhandledrejection", onRejection);
    installed = false;
  };
}

