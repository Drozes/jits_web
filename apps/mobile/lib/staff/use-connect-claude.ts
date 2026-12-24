/**
 * The Connect Claude code entry and confirm flow (jr_be spec 027, contracts
 * 12.2): type the code, `staff_link_lookup`, confirm, `staff_link_approve` or
 * `staff_link_deny`.
 *
 * The code lives only in this screen's state, is cleared on leaving the screen
 * and once the lookup succeeds, and is never stored, logged or reported.
 * Approve and deny call the server directly (never the offline queue) and
 * success is shown only after it answers. A synchronous ref stops a double tap.
 *
 * The last successful lookup is kept in memory until the request expires, so
 * leaving and reopening the screen shows the confirm screen again (switch off):
 * typing the same code again would count as a wrong code. It is dropped on
 * approve, deny, expiry, sign-out and user change.
 *
 * An approve or deny whose answer is lost may still have reached the server, so
 * nothing then says that nothing changed. The kept lookup carries that doubt,
 * and it outlives the screen. A later refusal ends it unless the server gives
 * that refusal before it looks for an earlier approve of the same request.
 */
import * as React from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import {
  approveStaffLink,
  denyStaffLink,
  lookupStaffLink,
  type DomainErrorCode,
  type StaffLinkRequest,
} from "@jits/shared/api";
import { useAuth } from "@/lib/auth/hooks";
import { supabase } from "@/lib/supabase/client";
import { haptics } from "@/lib/motion/haptics";
import {
  CODE_LENGTH,
  CONNECT_CLAUDE_COPY,
  cleanCode,
  connectedText,
  formatCode,
  isUnconfirmed,
  staffLinkMessage,
} from "./connect-claude-copy";

export interface PendingLink {
  userId: string;
  request: StaffLinkRequest;
  fetchedAt: number;
  /** An approve of this request has had no definite answer: the computer may be connected. */
  unconfirmed?: boolean;
}

/** `unconfirmed` picks its words where it is shown; anything else is already words. */
type Failure = { unconfirmed: true } | { unconfirmed: false; message: string };

/**
 * Approve refusals the server gives before its replay check (amendment 5): they
 * say nothing about an earlier approve, so they keep its doubt and never make one.
 */
const REFUSED_BEFORE_REPLAY: ReadonlySet<DomainErrorCode> = new Set<DomainErrorCode>([
  "STAFF_LINK_NOT_ALLOWED",
  "STAFF_LINK_SIGN_IN_METHOD",
  "STAFF_LINK_ACCOUNT_CHECK",
  "STAFF_LINK_UPDATE_APP",
]);

let pending: PendingLink | null = null;
let watchingAuth = false;

function watchSignOut() {
  if (watchingAuth) return;
  watchingAuth = true;
  // Synchronous on purpose: the callback runs inside the auth lock.
  supabase.auth?.onAuthStateChange?.((_event, session) => {
    if (pending && session?.user?.id !== pending.userId) pending = null;
  });
}

/** The kept lookup of this user, while it has not expired. */
export function pendingLinkFor(userId: string | null, now: number = Date.now()): PendingLink | null {
  if (!pending) return null;
  if (pending.userId !== userId || now >= pending.fetchedAt + pending.request.expires_in_seconds * 1000) {
    pending = null;
  }
  return pending;
}

export function __resetPendingLinkForTests(): void {
  pending = null;
  watchingAuth = false;
}

export type ConnectBusy = "lookup" | "approve" | "not_now" | "not_me";

export function useConnectClaude(onChanged: () => void) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [code, setCodeState] = React.useState("");
  const [shown, setShown] = React.useState<PendingLink | null>(() => pendingLinkFor(userId));
  const [confirmed, setConfirmed] = React.useState(false);
  const [busy, setBusy] = React.useState<ConnectBusy | null>(null);
  const [failure, setFailure] = React.useState<Failure | null>(() =>
    pendingLinkFor(userId)?.unconfirmed ? { unconfirmed: true } : null,
  );
  const [notice, setNotice] = React.useState<string | null>(null);
  const busyRef = React.useRef(false);

  useFocusEffect(
    React.useCallback(() => {
      setShown(pendingLinkFor(userId));
      return () => {
        setCodeState("");
        setConfirmed(false);
        // What was said earlier is not restated on return: it may no longer be
        // so. The doubt about a lost approve stays until something answers it.
        setNotice(null);
        setFailure((previous) => (previous?.unconfirmed ? previous : null));
      };
    }, [userId]),
  );

  // The switch says "just now": it does not stay on through a trip out of the app.
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") setConfirmed(false);
    });
    return () => sub.remove();
  }, []);

  // Never another user's request, whatever is still in state.
  const current = shown && shown.userId === userId ? shown : null;

  const setCode = React.useCallback((typed: string) => {
    setCodeState(formatCode(typed));
    setFailure(null);
    setNotice(null);
  }, []);

  /** Drop what an earlier action said, once the user has acted on something else. */
  const clearMessages = React.useCallback(() => {
    setFailure(null);
    setNotice(null);
  }, []);

  const begin = (kind: ConnectBusy): boolean => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(kind);
    setFailure(null);
    setNotice(null);
    return true;
  };
  const end = () => {
    busyRef.current = false;
    setBusy(null);
  };

  const drop = () => {
    pending = null;
    setShown(null);
    setConfirmed(false);
  };

  const fail = (message: string) => {
    haptics.error();
    setFailure({ unconfirmed: false, message });
  };

  const failUnconfirmed = () => {
    haptics.error();
    setFailure({ unconfirmed: true });
  };

  const canSubmit = cleanCode(code).length === CODE_LENGTH && busy === null;

  const submit = async () => {
    const typed = cleanCode(code);
    if (!userId || typed.length !== CODE_LENGTH || !begin("lookup")) return;
    const res = await lookupStaffLink(supabase, typed);
    end();
    if (res.ok) {
      pending = { userId, request: res.data, fetchedAt: Date.now() };
      watchSignOut();
      setCodeState("");
      setConfirmed(false);
      setShown(pending);
    } else {
      fail(staffLinkMessage(res.error.code));
      onChanged();
    }
  };

  /** A request that can no longer be answered leaves the confirm screen. */
  const ended = (code: string) => code === "STAFF_LINK_REQUEST_GONE" || code === "STAFF_LINK_COMPUTER_GONE";

  const approve = async () => {
    if (!current || !confirmed || !begin("approve")) return;
    const asked = current;
    const wasInDoubt = asked.unconfirmed === true;
    // In doubt from the moment it is sent: a screen reopened meanwhile must see that.
    asked.unconfirmed = true;
    const res = await approveStaffLink(supabase, asked.request.request_id);
    end();
    if (res.ok) {
      drop();
      haptics.resultRecorded();
      setNotice(connectedText(res.data.expires_at));
    } else if (isUnconfirmed(res.error.code)) {
      failUnconfirmed();
    } else {
      const reason = res.error.code;
      const inDoubt = wasInDoubt && REFUSED_BEFORE_REPLAY.has(reason);
      asked.unconfirmed = inDoubt;
      if (ended(reason)) drop();
      // The usual account check words say nothing was connected.
      fail(
        inDoubt && reason === "STAFF_LINK_ACCOUNT_CHECK"
          ? CONNECT_CLAUDE_COPY.unconfirmed.accountCheck
          : staffLinkMessage(reason),
      );
    }
    onChanged();
  };

  /** Leave the confirm screen while an approve is still in doubt. */
  const leaveInDoubt = () => {
    drop();
    setNotice(CONNECT_CLAUDE_COPY.mayBeConnected);
  };

  const notNow = async () => {
    if (!current || !begin("not_now")) return;
    const asked = current;
    // A failed deny still goes back: an unapproved request lapses on its own.
    await denyStaffLink(supabase, asked.request.request_id, false);
    end();
    if (asked.unconfirmed) leaveInDoubt();
    else drop();
    onChanged();
  };

  const notMe = async () => {
    if (!current || !begin("not_me")) return;
    // Rejecting takes back "I started this just now", whatever the server answers.
    setConfirmed(false);
    const asked = current;
    const res = await denyStaffLink(supabase, asked.request.request_id, true);
    end();
    if (res.ok) {
      drop();
      setNotice(CONNECT_CLAUDE_COPY.refused);
    } else if (res.error.code === "STAFF_LINK_REQUEST_GONE" && asked.unconfirmed) {
      // Gone because the lost approve went through, or for another reason.
      leaveInDoubt();
    } else if (isUnconfirmed(res.error.code)) {
      // Never claim an alert that was not sent.
      failUnconfirmed();
    } else {
      if (ended(res.error.code)) drop();
      fail(staffLinkMessage(res.error.code));
    }
    onChanged();
  };

  const error = !failure
    ? null
    : !failure.unconfirmed
      ? failure.message
      : current
        ? CONNECT_CLAUDE_COPY.unconfirmed.confirm
        : CONNECT_CLAUDE_COPY.unconfirmed.elsewhere;

  return {
    code,
    setCode,
    canSubmit,
    submit,
    pending: current,
    confirmed,
    setConfirmed,
    approve,
    notNow,
    notMe,
    busy,
    error,
    notice,
    clearMessages,
  };
}
