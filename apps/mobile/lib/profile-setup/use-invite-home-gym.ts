import * as React from "react";
import { getMyInviterGym, type InviterGym } from "@jits/shared/api/gyms";
import { supabase } from "@/lib/supabase/client";

/**
 * How long Save waits for a lookup still in flight before it falls back to
 * today's free agent (the athlete has usually spent far longer on the form).
 */
export const INVITER_GYM_WAIT_MS = 3000;

export type InviterGymLookup =
  /** Not started yet (attribution still running) or in flight. */
  | { status: "pending"; inviter: null }
  /** Settled: the inviter's gym, or null (none, or an error: today's free agent). */
  | { status: "done"; inviter: InviterGym | null };

const PENDING: InviterGymLookup = { status: "pending", inviter: null };

/**
 * Invite setup's `get_my_inviter_gym` (spec 5.2, jits-6mk1.4). The screen
 * calls `lookup()` once attribution is recorded, so the server can see the
 * inviter. Any error settles as no gym: the screen keeps today's free agent.
 * `settle(ms)` waits for the lookup (started or not) at most `ms`.
 */
export function useInviteHomeGym() {
  const [state, setState] = React.useState<InviterGymLookup>(PENDING);
  const stateRef = React.useRef(state);
  stateRef.current = state;
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);

  // Resolves when the lookup settles, whether Save asks before or after it starts.
  const settled = React.useRef<{ promise: Promise<InviterGymLookup>; resolve: (v: InviterGymLookup) => void } | null>(
    null,
  );
  if (!settled.current) {
    let resolve!: (v: InviterGymLookup) => void;
    const promise = new Promise<InviterGymLookup>((r) => (resolve = r));
    settled.current = { promise, resolve };
  }
  const started = React.useRef(false);

  const lookup = React.useCallback(() => {
    if (started.current) return;
    started.current = true;
    void getMyInviterGym(supabase)
      .then(
        (res) => (res.ok ? res.data : null),
        () => null,
      )
      .then((inviter) => {
        const next: InviterGymLookup = { status: "done", inviter };
        settled.current!.resolve(next);
        if (mounted.current) setState(next);
      });
  }, []);

  const settle = React.useCallback(async (ms: number): Promise<InviterGymLookup> => {
    if (stateRef.current.status === "done") return stateRef.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<InviterGymLookup>((r) => {
      timer = setTimeout(() => r(PENDING), ms);
    });
    try {
      return await Promise.race([settled.current!.promise, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }, []);

  return { ...state, lookup, settle };
}
