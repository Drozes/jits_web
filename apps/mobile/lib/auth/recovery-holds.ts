/**
 * The holders behind the auth context's `recoveryInProgress` (S8 review
 * follow-up). Each focused reset password screen takes a hold and releases
 * it when it blurs or unmounts; the flag is on while any hold is out. A hold
 * is a token, so two reset screens on the stack never clear each other: a
 * stale release (one already dropped by `clear()`) changes nothing.
 */
export type RecoveryHolds = {
  /** Take a hold; the returned release drops this hold only, once. */
  hold: () => () => void;
  /** Drop every hold (the full sign-out). */
  clear: () => void;
};

export function createRecoveryHolds(onChange: (active: boolean) => void): RecoveryHolds {
  const holds = new Set<symbol>();
  return {
    hold() {
      const token = Symbol("recovery");
      holds.add(token);
      onChange(true);
      return () => {
        if (holds.delete(token)) onChange(holds.size > 0);
      };
    },
    clear() {
      if (holds.size === 0) return;
      holds.clear();
      onChange(false);
    },
  };
}
