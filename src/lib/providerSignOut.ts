/**
 * Limit how long sign-in waits for provider cleanup. A cleanup still waiting
 * for SDK hydration must check this signal before touching provider state.
 */
export function finishProviderSignOut(signOut: (signal: AbortSignal) => Promise<void>, timeoutMs = 2500): Promise<void> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cleanup = Promise.resolve().then(() => signOut(controller.signal)).catch(() => undefined);
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve();
    }, timeoutMs);
  });
  return Promise.race([cleanup, deadline]).finally(() => clearTimeout(timer));
}
