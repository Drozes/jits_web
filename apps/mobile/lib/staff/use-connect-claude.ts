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
 */
import * as React from "react";
import { useFocusEffect } from "expo-router";
import { approveStaffLink, denyStaffLink, lookupStaffLink, type StaffLinkRequest } from "@jits/shared/api";
import { useAuth } from "@/lib/auth/hooks";
import { supabase } from "@/lib/supabase/client";
import { haptics } from "@/lib/motion/haptics";
import {
  CODE_LENGTH,
  CONNECT_CLAUDE_COPY,
  cleanCode,
  connectedText,
  formatCode,
  staffLinkMessage,
} from "./connect-claude-copy";

export interface PendingLink {
  userId: string;
  request: StaffLinkRequest;
  fetchedAt: number;
}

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
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const busyRef = React.useRef(false);

  useFocusEffect(
    React.useCallback(() => {
      setShown(pendingLinkFor(userId));
      return () => {
        setCodeState("");
        setConfirmed(false);
      };
    }, [userId]),
  );

  // Never another user's request, whatever is still in state.
  const current = shown && shown.userId === userId ? shown : null;

  const setCode = React.useCallback((typed: string) => {
    setCodeState(formatCode(typed));
    setError(null);
    setNotice(null);
  }, []);

  const begin = (kind: ConnectBusy): boolean => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(kind);
    setError(null);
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
    setError(message);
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
    const res = await approveStaffLink(supabase, current.request.request_id);
    end();
    if (res.ok) {
      drop();
      haptics.resultRecorded();
      setNotice(connectedText(res.data.expires_at));
    } else {
      if (ended(res.error.code)) drop();
      fail(staffLinkMessage(res.error.code));
    }
    onChanged();
  };

  const notNow = async () => {
    if (!current || !begin("not_now")) return;
    // Nothing was connected either way, so a failed deny still goes back: the
    // request lapses on its own.
    await denyStaffLink(supabase, current.request.request_id, false);
    end();
    drop();
    onChanged();
  };

  const notMe = async () => {
    if (!current || !begin("not_me")) return;
    const res = await denyStaffLink(supabase, current.request.request_id, true);
    end();
    if (res.ok) {
      drop();
      setNotice(CONNECT_CLAUDE_COPY.refused);
    } else {
      // Never claim an alert that was not sent.
      if (ended(res.error.code)) drop();
      fail(staffLinkMessage(res.error.code));
    }
    onChanged();
  };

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
  };
}
