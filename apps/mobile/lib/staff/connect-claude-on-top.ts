/**
 * Whether Settings > Connect Claude is the screen on top. A tapped staff
 * computer push then reads its list again instead of stacking a second copy
 * of the screen (`lib/notifications/handlers.ts`).
 */
let reloadOnTop: (() => void) | null = null;

/** The screen calls this while it has focus, and the returned cleanup on blur. */
export function markConnectClaudeOnTop(reload: () => void): () => void {
  reloadOnTop = reload;
  return () => {
    if (reloadOnTop === reload) reloadOnTop = null;
  };
}

/** Reads the screen on top again; false when it is not on top. */
export function reloadConnectClaudeOnTop(): boolean {
  if (!reloadOnTop) return false;
  reloadOnTop();
  return true;
}
