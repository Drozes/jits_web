/**
 * One open friend request on the Friends screen (PFA Track 3, board
 * SHIP-FR-07). Incoming: a 40px face, name, rating and gym, the age, then
 * Accept (secondary, never the red CTA) and Decline (ghost; the caller opens
 * the Decline / Decline and block sheet). Outgoing: a 28px face, the name,
 * "Requested <age>" and Cancel. Tapping the athlete opens their profile.
 */
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { Check } from "lucide-react-native";
import type { FriendRequest } from "@jits/shared/api/friend-requests";
import { formatRelativeTime } from "@jits/shared/utils";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/elo-system/button";

/** "1612 ELO · Northside BJJ" (the gym only when known). */
export function requestMetaLine(r: Pick<FriendRequest, "currentElo" | "gymName">): string {
  return r.gymName ? `${r.currentElo} ELO · ${r.gymName}` : `${r.currentElo} ELO`;
}

/** "Requested 3d ago", "Requested just now", "Requested Jan 15". */
export function requestedAgo(createdAt: string): string {
  if (!createdAt || Number.isNaN(Date.parse(createdAt))) return "Requested";
  const rel = formatRelativeTime(createdAt);
  if (rel === "now") return "Requested just now";
  return /^\d+[mhd]$/.test(rel) ? `Requested ${rel} ago` : `Requested ${rel}`;
}

function ageLabel(createdAt: string): string {
  return createdAt && !Number.isNaN(Date.parse(createdAt)) ? formatRelativeTime(createdAt).toUpperCase() : "";
}

interface IncomingProps {
  request: FriendRequest;
  busy: boolean;
  onOpen: () => void;
  onAccept: () => void;
  onDecline: () => void;
}

export function IncomingRequestRow({ request: r, busy, onOpen, onAccept, onDecline }: IncomingProps) {
  return (
    <View testID={`friend-request-in-${r.athleteId}`} className="gap-3 rounded-sm bg-surface-2 p-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${r.displayName}'s profile`}
        onPress={onOpen}
        className="flex-row items-center gap-3 active:opacity-70"
      >
        <Avatar size={40} name={r.displayName} firstName={r.firstName} lastName={r.lastName} photoUrl={r.profilePhotoUrl} decorative />
        <View className="flex-1 min-w-0">
          <Text className="font-heading text-callout text-ink" numberOfLines={1}>{r.displayName}</Text>
          <Text className="font-mono text-small tabular-nums text-ink-3" numberOfLines={1}>{requestMetaLine(r)}</Text>
        </View>
        <Text className="self-start font-mono text-micro tabular-nums uppercase tracking-caps-l text-ink-3">{ageLabel(r.createdAt)}</Text>
      </Pressable>
      <View className="flex-row gap-2">
        <Button
          testID={`friend-request-accept-${r.athleteId}`}
          variant="secondary"
          height={36}
          className="flex-1"
          label="Accept"
          accessibilityLabel={`Accept ${r.displayName}'s friend request`}
          busy={busy}
          icon={(c) => <Check size={14} color={c} />}
          onPress={onAccept}
        />
        <Button
          testID={`friend-request-decline-${r.athleteId}`}
          variant="ghost"
          height={36}
          className="flex-1"
          label="Decline"
          accessibilityLabel={`Decline ${r.displayName}'s friend request`}
          disabled={busy}
          onPress={onDecline}
        />
      </View>
    </View>
  );
}

interface OutgoingProps {
  request: FriendRequest;
  busy: boolean;
  onOpen: () => void;
  onCancel: () => void;
}

export function OutgoingRequestRow({ request: r, busy, onOpen, onCancel }: OutgoingProps) {
  return (
    <View testID={`friend-request-out-${r.athleteId}`} className="flex-row items-center gap-3 rounded-sm bg-surface-2 px-3 py-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${r.displayName}'s profile`}
        onPress={onOpen}
        className="flex-1 flex-row items-center gap-3 active:opacity-70"
      >
        <Avatar size={28} name={r.displayName} firstName={r.firstName} lastName={r.lastName} photoUrl={r.profilePhotoUrl} decorative />
        <View className="flex-1 min-w-0">
          <Text className="font-heading text-callout text-ink" numberOfLines={1}>{r.displayName}</Text>
          <Text className="font-mono text-small tabular-nums text-ink-3">{requestedAgo(r.createdAt)}</Text>
        </View>
      </Pressable>
      <Pressable
        testID={`friend-request-cancel-${r.athleteId}`}
        accessibilityRole="button"
        accessibilityLabel={`Cancel request to ${r.displayName}`}
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        hitSlop={8}
        onPress={onCancel}
        className="px-2 py-1 active:opacity-70"
      >
        <Text className="font-heading text-caption uppercase tracking-caps-l text-ink-3">Cancel</Text>
      </Pressable>
    </View>
  );
}
