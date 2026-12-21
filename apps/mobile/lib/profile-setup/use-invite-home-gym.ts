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

type Deferred = { promise: Promise<InviterGymLookup>; resolve: (v: InviterGymLookup) => void };
function deferred(): Deferred {
  let resolve!: (v: InviterGymLookup) => void;
  const promise = new Promise<InviterGymLookup>((r) => (resolve = r));
  return { promise, resolve };
}

/**
 * Invite setup's `get_my_inviter_gym` (spec 5.2, jits-6mk1.4). The screen
 * calls `lookup()` once attribution is recorded, so the server can see the
 * inviter. Any error settles as no gym: the screen keeps today's free agent.
 * `settle(ms)` waits for the lookup (started or not) at most `ms`.
 * `reset()` forgets the lookup (another user signed in on the new signup's
 * provider): back to pending, and a reply still in flight for the last user
 * is dropped. It only touches this hook's own state, so it may run during
 * the owner's render.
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
  const settled = React.useRef<Deferred | null>(null);
  if (!settled.current) settled.current = deferred();
  const started = React.useRef(false);
  // Bumped by `reset`: a reply for an older generation is dropped.
  const generation = React.useRef(0);

  const lookup = React.useCallback(() => {
    if (started.current) return;
    started.current = true;
    const mine = generation.current;
    const waiters = settled.current!;
    void getMyInviterGym(supabase)
      .then(
        (res) => (res.ok ? res.data : null),
        () => null,
      )
      .then((inviter) => {
        if (generation.current !== mine) return;
        const next: InviterGymLookup = { status: "done", inviter };
        waiters.resolve(next);
        if (mounted.current) setState(next);
      });
  }, []);

  const reset = React.useCallback(() => {
    generation.current += 1;
    started.current = false;
    settled.current = deferred();
    stateRef.current = PENDING;
    setState(PENDING);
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

  return { ...state, lookup, settle, reset };
}
