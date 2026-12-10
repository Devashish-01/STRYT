/** Once per app session: returning to the Map tab must not yank the camera away from where the user panned. */
let autoLocatedThisSession = false;

/** Test hook: lets a test start a fresh "session". */
export function resetAutoLocateForTests(): void {
  autoLocatedThisSession = false;
}

/**
 * The on-open locate rule: at most once per session, and only when precise permission is already
 * granted. Reading the permission state never prompts, so opening the map never asks for anything;
 * the locate button is how someone opts in. Returns whether it located.
 */
export async function autoLocateOnce(
  readState: () => Promise<string>,
  locate: () => void | Promise<void>,
): Promise<boolean> {
  if (autoLocatedThisSession) return false;
  autoLocatedThisSession = true;
  if ((await readState()) !== "precise") return false;
  await locate();
  return true;
}
