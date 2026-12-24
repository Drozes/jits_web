/**
 * Connected computers: live links only, newest first as the server sends them.
 * The caller's own come first, with "Disconnect all my computers" under them;
 * an owner then sees other staff members' computers, named, under their own
 * heading. Disconnect confirms first and the row leaves only after the server
 * answers. A kept list (`stale`) never says there are none.
 */
import * as React from "react";
import { Text, View } from "react-native";
import type { LinkedComputer } from "@jits/shared/api";
import { Plate, GroupErrorLine } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { Reveal } from "@/components/settings/connect-claude/reveal";
import {
  CONNECT_CLAUDE_COPY as COPY,
  computerUseLine,
  endsLine,
  ownerLine,
  safeComputerText,
} from "@/lib/staff/connect-claude-copy";
import { ALL_COMPUTERS, useLinkedComputers } from "@/lib/staff/use-linked-computers";

export interface LinkedComputerListProps {
  computers: LinkedComputer[];
  onChanged: () => void;
  /** The list may be out of date: its read failed or has not answered. */
  stale?: boolean;
  /** A disconnect was confirmed, so what was said before it may no longer be so. */
  onDisconnect?: () => void;
  /** Counts the times "Try again" read the list after a failed read. */
  readAgain?: number;
}

export function LinkedComputerList({
  computers: all,
  onChanged,
  stale = false,
  onDisconnect,
  readAgain,
}: LinkedComputerListProps) {
  const { computers, busyId, error, disconnect, disconnectAll } = useLinkedComputers(
    all,
    onChanged,
    onDisconnect,
    readAgain,
  );
  const mine = computers.filter((c) => c.mine);
  const others = computers.filter((c) => !c.mine);
  // A row's error stays with its section, or falls back to the first one if that section is gone.
  const othersError = error && !error.mine && others.length > 0 ? error.message : null;
  const mineError = error && !othersError ? error.message : null;
  // With an old, empty list there is nothing to put under the heading.
  const headed = mine.length > 0 || !stale || !!mineError;

  const row = (computer: LinkedComputer) => {
    const owner = ownerLine(computer);
    const name = safeComputerText(computer.name);
    return (
      <Plate key={computer.link_id} testID={`connect-claude-computer-${computer.link_id}`} className="gap-1">
        <Text numberOfLines={2} className="font-body-medium text-subhead text-ink">
          {name}
        </Text>
        {owner ? (
          <Text numberOfLines={2} className="font-body text-small text-ink-2">
            {safeComputerText(owner)}
          </Text>
        ) : null}
        <Text className="font-body text-small text-ink-3">{computerUseLine(computer)}</Text>
        <Text className="font-body text-small text-ink-3">{endsLine(computer)}</Text>
        <Button
          testID={`connect-claude-disconnect-${computer.link_id}`}
          label={COPY.disconnect}
          accessibilityLabel={`${COPY.disconnect} ${name}`}
          variant="destructive"
          height={44}
          onPress={() => disconnect(computer)}
          disabled={busyId !== null && busyId !== computer.link_id}
          busy={busyId === computer.link_id}
          className="mt-2 self-start"
        />
      </Plate>
    );
  };

  return (
    <View className="gap-2" testID="connect-claude-list">
      {headed ? <Heading>{COPY.listTitle}</Heading> : null}

      {mine.length > 0 ? (
        mine.map(row)
      ) : stale ? null : (
        <Plate>
          <Text className="font-body text-body text-ink-2">{COPY.listEmpty}</Text>
        </Plate>
      )}

      <Reveal message={mineError}>
        <GroupErrorLine testID="connect-claude-list-error" message={mineError} />
      </Reveal>

      {mine.length > 0 ? (
        <Button
          testID="connect-claude-disconnect-all"
          label={COPY.disconnectAllMine}
          variant="destructive"
          height={44}
          onPress={disconnectAll}
          disabled={busyId !== null && busyId !== ALL_COMPUTERS}
          busy={busyId === ALL_COMPUTERS}
          className="mt-2 w-full"
        />
      ) : null}

      {others.length > 0 ? (
        <View className="mt-4 gap-2" testID="connect-claude-others">
          <Heading>{COPY.otherTitle}</Heading>
          {others.map(row)}
          <Reveal message={othersError}>
            <GroupErrorLine testID="connect-claude-others-error" message={othersError} />
          </Reveal>
        </View>
      ) : null}

      <Text className="font-body text-small leading-relaxed text-ink-3 px-1">{COPY.listFooter}</Text>
    </View>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l px-1"
    >
      {children}
    </Text>
  );
}
