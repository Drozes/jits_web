import * as React from "react";
import { useRouter, type Href } from "expo-router";
import { recordInviteAttribution } from "@jits/shared/api/invites";
import { claimFailureView } from "@jits/shared/utils";
import { captureException } from "@/lib/error-tracking/sentry";
import { supabase } from "@/lib/supabase/client";
import { invitePlatform } from "./platform";
import { clearPendingInvite, deferPushUntilFirstMatch, type PendingInvite } from "./pending-invite";

export const WRONG_CODE_COPY = "That code didn't match. Check it and try again.";

const inviteKey = (p: PendingInvite) => p.token ?? `code:${p.code}`;

interface Options {
  userId: string | null;
  pending: PendingInvite | null;
  /** The pending invite has been read (`usePendingInvite().loaded`). */
  loaded: boolean;
  /**
   * Runs once attribution is recorded (or there is nothing to attribute):
   * reads the inviter's gym. It gets the user id the call was made for, so a
   * caller can drop a reply that lands after another account signed in.
   */
  onAttributed: (userId: string) => void;
  /**
   * Optional: runs once the attribution call has finished, whichever way it
   * went (after `onAttributed` when that ran, or on the wrong-code redirect,
   * or an unexpected exception, which is reported, not rethrown). The new
   * signup's Where you train uses it to stop waiting for an inviter lookup
   * that will never start (S9).
   */
  onSettled?: (userId: string) => void;
}

/**
 * Invite setup's first step (jr_be spec 016, AC2.4; jits-6mk1.4).
 *
 * Attributes before anything else (idempotent server side, first write
 * wins), once per pending invite: a code attribution counts against the code
 * throttle, so it must not re-run on a token refresh or a remount. A wrong or
 * throttled code goes back to code entry before setup, so the claim never
 * counts the same wrong code a second time.
 *
 * `onAttributed` runs after attribution (also when it failed: an earlier
 * attribution may exist), or at once with no pending invite on this device.
 * It never runs once a wrong-code redirect has started, even if the pending
 * invite is cleared under it (review N2).
 */
export function useInviteAttribution({ userId, pending, loaded, onAttributed, onSettled }: Options): void {
  const router = useRouter();
  const attributedRef = React.useRef<string | null>(null);
  // The user a wrong-code redirect is running for, else null. Keyed by user so
  // a redirect abandoned for one user never holds back the next user's
  // `onAttributed` (jits-643p.9 review N-b).
  const redirectingRef = React.useRef<string | null>(null);
  const onSettledRef = React.useRef(onSettled);
  onSettledRef.current = onSettled;
  // The wrong-code redirect lands after an await: it must not navigate once
  // the hook's user changed or it unmounted (jits-643p.9 review N1). Refs, not
  // the effect's cleanup, because clearing the invite re-runs that effect.
  const userIdRef = React.useRef(userId);
  userIdRef.current = userId;
  const mountedRef = React.useRef(true);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  React.useEffect(() => {
    if (userId && loaded && !pending && redirectingRef.current !== userId) onAttributed(userId);
  }, [userId, loaded, pending, onAttributed]);

  React.useEffect(() => {
    if (!userId || !pending) return;
    const key = `${userId}:${inviteKey(pending)}`;
    if (attributedRef.current === key) return;
    attributedRef.current = key;
    void deferPushUntilFirstMatch();
    void (async () => {
      let res: Awaited<ReturnType<typeof recordInviteAttribution>>;
      try {
        res = await recordInviteAttribution(supabase, {
          token: pending.token,
          code: pending.code,
          gateway: pending.gateway,
          platform: invitePlatform(),
          firstTouchAt: pending.first_touch_at,
        });
      } catch (e) {
        // `recordInviteAttribution` returns a Result and does not throw (an
        // offline call comes back as `ok: false` above). This catch is only
        // for an unexpected exception (a client bug): settle so no screen
        // waits on it, and report it rather than leave an unhandled rejection
        // (S10).
        onSettledRef.current?.(userId);
        captureException(e, { where: "recordInviteAttribution" });
        return;
      }
      const r = pending.code && res.ok ? res.data : null;
      const throttled = !!r && !r.ok && r.code === "throttled";
      if (!r || (!throttled && !(r.ok && r.result === "invalid"))) {
        if (redirectingRef.current !== userId) onAttributed(userId);
        onSettledRef.current?.(userId);
        return;
      }
      redirectingRef.current = userId;
      onSettledRef.current?.(userId);
      const retryAfterS = !r.ok ? r.retry_after_s : null;
      const msg = throttled ? claimFailureView("throttled", { retryAfterS }).message : WRONG_CODE_COPY;
      await clearPendingInvite();
      if (!mountedRef.current || userIdRef.current !== userId) {
        // Abandoned: release the hold so this user, if they come back, is
        // attributed normally (N-b).
        if (redirectingRef.current === userId) redirectingRef.current = null;
        return;
      }
      router.replace({
        pathname: "/invite-code",
        params: { msg, ...(retryAfterS ? { until: String(Date.now() + retryAfterS * 1000) } : {}) },
      } as Href);
    })();
  }, [userId, pending, router, onAttributed]);
}
