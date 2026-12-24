/**
 * Connected computers: live links only, newest first as the server sends them.
 * An owner also sees other staff members' computers, named. "Disconnect all"
 * is about the caller's own. Disconnect confirms first and the row leaves only
 * after the server answers.
 */
import * as React from "react";
import { Text, View } from "react-native";
import type { LinkedComputer } from "@jits/shared/api";
import { Plate, GroupErrorLine } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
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
}

export function LinkedComputerList({ computers: all, onChanged }: LinkedComputerListProps) {
  const { computers, busyId, error, disconnect, disconnectAll } = useLinkedComputers(all, onChanged);

  return (
    <View className="gap-2" testID="connect-claude-list">
      <Text
        accessibilityRole="header"
        className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l px-1"
      >
        {COPY.listTitle}
      </Text>

      {computers.length === 0 ? (
        <Plate>
          <Text className="font-body text-body text-ink-2">{COPY.listEmpty}</Text>
        </Plate>
      ) : (
        computers.map((computer) => {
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
        })
      )}

      <GroupErrorLine testID="connect-claude-list-error" message={error} />

      {computers.some((c) => c.mine) ? (
        <Button
          testID="connect-claude-disconnect-all"
          label={COPY.disconnectAll}
          variant="destructive"
          height={44}
          onPress={disconnectAll}
          disabled={busyId !== null && busyId !== ALL_COMPUTERS}
          busy={busyId === ALL_COMPUTERS}
          className="mt-2 w-full"
        />
      ) : null}

      <Text className="font-body text-small leading-relaxed text-ink-3 px-1">{COPY.listFooter}</Text>
    </View>
  );
}
