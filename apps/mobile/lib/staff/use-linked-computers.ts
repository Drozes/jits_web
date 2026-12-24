/**
 * Disconnecting a linked computer (jr_be spec 027, contracts 12.2): confirm,
 * call the server directly (never the offline queue), and remove the row only
 * after the server says so. A lost answer says neither that it happened nor
 * that it did not.
 */
import * as React from "react";
import { Alert } from "react-native";
import {
  revokeAllStaffLinks,
  revokeStaffLink,
  type DomainErrorCode,
  type LinkedComputer,
} from "@jits/shared/api";
import { supabase } from "@/lib/supabase/client";
import { haptics } from "@/lib/motion/haptics";
import { CONNECT_CLAUDE_COPY as COPY, isUnconfirmed, staffLinkMessage } from "./connect-claude-copy";

/** The busy marker of "Disconnect all". */
export const ALL_COMPUTERS = "all";

/** `mine` places the line with the rows it is about. */
export interface DisconnectError {
  message: string;
  mine: boolean;
}

export function useLinkedComputers(
  computers: LinkedComputer[],
  onChanged: () => void,
  onDisconnect?: () => void,
  readAgain = 0,
) {
  const [gone, setGone] = React.useState<ReadonlySet<string>>(() => new Set());
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<DisconnectError | null>(null);
  const busyRef = React.useRef(false);

  // The list just read answers a disconnect whose answer was lost. It says
  // nothing about a lost approve, whose line is not held here.
  React.useEffect(() => {
    setError((e) => (e?.message === COPY.disconnectUnconfirmed ? null : e));
  }, [readAgain]);

  const visible = computers.filter((c) => !gone.has(c.link_id));

  const run = async (
    id: string,
    removed: string[],
    mine: boolean,
    call: () => Promise<{ ok: true } | { ok: false; error: { code: DomainErrorCode } }>,
  ) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(id);
    setError(null);
    onDisconnect?.();
    const res = await call();
    busyRef.current = false;
    setBusyId(null);
    if (res.ok) {
      setGone((previous) => new Set([...previous, ...removed]));
    } else {
      haptics.error();
      const { code } = res.error;
      setError({ message: isUnconfirmed(code) ? COPY.disconnectUnconfirmed : staffLinkMessage(code), mine });
    }
    onChanged();
  };

  const ask = (title: string, body: string, action: string, go: () => void) => {
    Alert.alert(title, body, [
      { text: COPY.cancel, style: "cancel" },
      { text: action, style: "destructive", onPress: go },
    ]);
  };

  const disconnect = (computer: LinkedComputer) => {
    ask(COPY.disconnectOne.title, COPY.disconnectOne.body, COPY.disconnect, () => {
      void run(computer.link_id, [computer.link_id], computer.mine, () =>
        revokeStaffLink(supabase, computer.link_id),
      );
    });
  };

  const disconnectAll = () => {
    const mine = visible.filter((c) => c.mine).map((c) => c.link_id);
    const { title, body, othersStay } = COPY.disconnectEvery;
    const others = visible.some((c) => !c.mine);
    ask(title, others ? `${body} ${othersStay}` : body, COPY.disconnectAll, () => {
      void run(ALL_COMPUTERS, mine, true, () => revokeAllStaffLinks(supabase));
    });
  };

  return { computers: visible, busyId, error, disconnect, disconnectAll };
}
