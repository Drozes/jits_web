/**
 * Disconnecting a linked computer (jr_be spec 027, contracts 12.2): confirm,
 * call the server directly (never the offline queue), and remove the row only
 * after the server says so.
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
import { CONNECT_CLAUDE_COPY as COPY, staffLinkMessage } from "./connect-claude-copy";

/** The busy marker of "Disconnect all". */
export const ALL_COMPUTERS = "all";

export function useLinkedComputers(computers: LinkedComputer[], onChanged: () => void) {
  const [gone, setGone] = React.useState<ReadonlySet<string>>(() => new Set());
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const busyRef = React.useRef(false);

  const visible = computers.filter((c) => !gone.has(c.link_id));

  const run = async (
    id: string,
    removed: string[],
    offline: string,
    call: () => Promise<{ ok: true } | { ok: false; error: { code: DomainErrorCode } }>,
  ) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusyId(id);
    setError(null);
    const res = await call();
    busyRef.current = false;
    setBusyId(null);
    if (res.ok) {
      setGone((previous) => new Set([...previous, ...removed]));
    } else {
      haptics.error();
      setError(res.error.code === "STAFF_LINK_OFFLINE" ? offline : staffLinkMessage(res.error.code));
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
      void run(computer.link_id, [computer.link_id], COPY.disconnectOne.offline, () =>
        revokeStaffLink(supabase, computer.link_id),
      );
    });
  };

  const disconnectAll = () => {
    const mine = visible.filter((c) => c.mine).map((c) => c.link_id);
    ask(COPY.disconnectEvery.title, COPY.disconnectEvery.body, COPY.disconnectAll, () => {
      void run(ALL_COMPUTERS, mine, COPY.disconnectEvery.offline, () => revokeAllStaffLinks(supabase));
    });
  };

  return { computers: visible, busyId, error, disconnect, disconnectAll };
}
