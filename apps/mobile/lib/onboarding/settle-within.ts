/**
 * How long a best-effort device write (the push hold in AsyncStorage) may
 * hold up a signup step before the step goes on without it.
 */
export const DEVICE_WRITE_BUDGET_MS = 1500;

/**
 * Waits for `work` to settle (resolved or rejected, either is fine) or for
 * `ms` to pass, whichever comes first. Never rejects. For side work that must
 * never trap the athlete on a screen: a hung AsyncStorage call resolves here
 * after the budget and the caller moves on.
 */
export function settleWithin(work: Promise<unknown>, ms: number = DEVICE_WRITE_BUDGET_MS): Promise<void> {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    work.then(done, done);
  });
}
