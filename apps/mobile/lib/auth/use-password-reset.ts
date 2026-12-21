import * as React from "react";
import type { AuthError, Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";
import { useScreenFocused } from "@/lib/navigation/use-screen-focused";
import { useAuth } from "./hooks";
import { recoveryLinkKey, recoveryLinkUserId, type RecoveryLink } from "./recovery-link";

/** Today's password rule, the same as Sign in and signup (specs/signup-gk G-10). */
export const PASSWORD_MIN_LENGTH = 8;

/** verifying: the link is being turned into a session; invalid: expired, used or missing. */
export type ResetPhase = "verifying" | "ready" | "invalid";

export type SaveResult = { ok: true } | { ok: false; expired: boolean; message: string };

export const SAVE_FAILED_COPY = "Couldn't save your password. Try again.";
/** Supabase `same_password` (S8 review N2). */
export const SAME_PASSWORD_COPY = "Choose a password you haven't used before.";
/** Supabase `weak_password` (S8 review N2). */
export const WEAK_PASSWORD_COPY = "That password is too easy to guess. Try a longer one.";

/** Friendly copy for the save errors an athlete can fix by choosing again. */
const SAVE_ERROR_COPY: Record<string, string> = {
  same_password: SAME_PASSWORD_COPY,
  weak_password: WEAK_PASSWORD_COPY,
};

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

/** The app's full sign-out, keeping this screen's recovery hold (S1). */
type SignOutForLink = () => Promise<void>;

/**
 * Before the link's session replaces the current one: a different account
 * signed in on this device is signed out through the app's full sign-out
 * (uploads stopped, Arena offline, push unregistered, caches and the signup
 * latch cleared; S8 review S1). An implicit link names its account (the
 * token's `sub`); a code or token hash does not, so any session counts as
 * another account. The same account just carries on.
 */
async function signOutOtherAccount(link: RecoveryLink, signOut: SignOutForLink): Promise<void> {
  const current = (await supabase.auth.getSession()).data.session?.user.id ?? null;
  if (!current || current === recoveryLinkUserId(link)) return;
  // A failed sign-out still lets the link's session replace the old one.
  await signOut().catch(() => undefined);
}

async function attempt(link: RecoveryLink, signOut: SignOutForLink): Promise<boolean> {
  if (!recoveryLinkKey(link)) return false;
  await signOutOtherAccount(link, signOut);
  const call = establish(link);
  if (!call) return false;
  const { data, error } = await call;
  return !error && Boolean(data.session);
}

async function sessionFromLink(link: RecoveryLink, signOut: SignOutForLink): Promise<Session | null> {
  const key = recoveryLinkKey(link);
  if (!key) return null;
  let pending = linkAttempts.get(key);
  if (!pending) {
    pending = attempt(link, signOut).catch(() => false);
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
 *
 * While the screen is FOCUSED it holds the auth context's
 * `recoveryInProgress`, so the screens left underneath do not redirect when
 * the link signs the user in (or another account out). The hold is taken
 * before the link is used and released when the screen blurs or leaves: a
 * successful save leaves at once (releasing earlier would let those
 * redirects race the save's own exit), and a screen pushed over this one (a
 * deep link, a notification tap) gets working guards back. Only the focused
 * reset screen holds, so a second one on the stack never clears the first's.
 * Its own sign-outs keep the hold (`keepRecovery`), as it still owns
 * navigation then.
 */
export function usePasswordReset(link: RecoveryLink) {
  const { signOut, holdRecovery } = useAuth();
  const focused = useScreenFocused();
  const key = recoveryLinkKey(link);
  const [phase, setPhase] = React.useState<ResetPhase>(key ? "verifying" : "invalid");
  const [email, setEmail] = React.useState<string | null>(null);
  const linkRef = React.useRef(link);
  linkRef.current = link;
  const signOutRef = React.useRef(signOut);
  signOutRef.current = signOut;

  // Declared before the link effect below, so the hold is taken first.
  React.useEffect(() => {
    if (!focused) return;
    return holdRecovery();
  }, [focused, holdRecovery]);

  React.useEffect(() => {
    if (!key) {
      setPhase("invalid");
      return;
    }
    let cancelled = false;
    setPhase("verifying");
    sessionFromLink(linkRef.current, () => signOutRef.current({ keepRecovery: true }))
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
    if (!error) {
      // The link is spent: a later screen for it must not reuse this attempt (N4).
      if (key) linkAttempts.delete(key);
      return { ok: true };
    }
    if ((error.code && SESSION_GONE.has(error.code)) || error.status === 401) {
      setPhase("invalid");
      return { ok: false, expired: true, message: error.message };
    }
    const friendly = error.code ? SAVE_ERROR_COPY[error.code] : undefined;
    return { ok: false, expired: false, message: friendly ?? (error.message || SAVE_FAILED_COPY) };
  }, [key]);

  return { phase, email, save };
}
