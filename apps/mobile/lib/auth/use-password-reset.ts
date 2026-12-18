import * as React from "react";
import type { AuthError, Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";
import { recoveryLinkKey, type RecoveryLink } from "./recovery-link";

/** Today's password rule, the same as Sign in and signup (specs/signup-gk G-10). */
export const PASSWORD_MIN_LENGTH = 8;

/** verifying: the link is being turned into a session; invalid: expired, used or missing. */
export type ResetPhase = "verifying" | "ready" | "invalid";

export type SaveResult = { ok: true } | { ok: false; expired: boolean; message: string };

export const SAVE_FAILED_COPY = "Couldn't save your password. Try again.";

/**
 * One attempt per link in this app run, shared by every mount. A PKCE code
 * or a token hash works only once, so a remounted screen (or React's dev
 * double mount) must join the first attempt, never spend the link again. A
 * failed attempt is forgotten, so opening the screen again can retry it.
 */
const linkAttempts = new Map<string, Promise<boolean>>();

/** Test seam: forget the links tried so far. */
export function __resetRecoveryLinkAttempts(): void {
  linkAttempts.clear();
}

/** Auth errors that mean the recovery session is gone (the link must be sent again). */
const SESSION_GONE = new Set(["session_not_found", "session_expired", "bad_jwt", "no_authorization", "refresh_token_not_found"]);

/** The auth call that turns this kind of link into a session. */
function establish(link: RecoveryLink) {
  switch (link.kind) {
    case "tokens":
      return supabase.auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken });
    case "code":
      return supabase.auth.exchangeCodeForSession(link.code);
    case "token_hash":
      return supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: "recovery" });
    default:
      return null;
  }
}

async function attempt(link: RecoveryLink): Promise<boolean> {
  const call = establish(link);
  if (!call) return false;
  const { data, error } = await call;
  return !error && Boolean(data.session);
}

async function sessionFromLink(link: RecoveryLink): Promise<Session | null> {
  const key = recoveryLinkKey(link);
  if (!key) return null;
  let pending = linkAttempts.get(key);
  if (!pending) {
    pending = attempt(link).catch(() => false);
    linkAttempts.set(key, pending);
  }
  if (!(await pending)) {
    linkAttempts.delete(key);
    return null;
  }
  return (await supabase.auth.getSession()).data.session;
}

/**
 * The reset password screen's state (specs/signup-gk 5.3): turns the
 * recovery link into a signed-in session once, then saves the new password
 * with `updateUser`. The session stays signed in afterwards.
 */
export function usePasswordReset(link: RecoveryLink) {
  const key = recoveryLinkKey(link);
  const [phase, setPhase] = React.useState<ResetPhase>(key ? "verifying" : "invalid");
  const [email, setEmail] = React.useState<string | null>(null);
  const linkRef = React.useRef(link);
  linkRef.current = link;

  React.useEffect(() => {
    if (!key) {
      setPhase("invalid");
      return;
    }
    let cancelled = false;
    setPhase("verifying");
    sessionFromLink(linkRef.current)
      .catch(() => null)
      .then((session) => {
        if (cancelled) return;
        setEmail(session?.user.email ?? null);
        setPhase(session ? "ready" : "invalid");
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  const save = React.useCallback(async (password: string): Promise<SaveResult> => {
    let error: AuthError | null;
    try {
      ({ error } = await supabase.auth.updateUser({ password }));
    } catch {
      return { ok: false, expired: false, message: SAVE_FAILED_COPY };
    }
    if (!error) return { ok: true };
    if ((error.code && SESSION_GONE.has(error.code)) || error.status === 401) {
      setPhase("invalid");
      return { ok: false, expired: true, message: error.message };
    }
    return { ok: false, expired: false, message: error.message || SAVE_FAILED_COPY };
  }, []);

  return { phase, email, save };
}
