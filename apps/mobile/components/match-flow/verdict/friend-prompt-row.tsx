/**
 * The verdict's inline friend prompt (PFA Track 3, board SHIP-FR-11). The
 * gating lives in `useFriendPrompt`; this draws the row: a NEW tag, the
 * opponent's face, `Add {first name} as a friend?`, a dismiss, and a
 * secondary `Add friend` (the verdict's red CTA stays Watch film).
 */
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { Check, UserPlus, X } from "lucide-react-native";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/elo-system/button";
import { useThemedTokens } from "@/lib/theme/use-theme";
import {
  promptFirstName,
  useFriendPrompt,
  type FriendPromptMatchGate,
} from "@/lib/match-flow/use-friend-prompt";

export interface FriendPromptOpponent {
  athleteId: string;
  displayName: string;
  photoUrl?: string | null;
}

interface Props extends FriendPromptMatchGate {
  opponent: FriendPromptOpponent;
}

export function FriendPromptRow({ opponent, bothConfirmed, disputed, timekeeperMode }: Props) {
  const tokens = useThemedTokens();
  const prompt = useFriendPrompt({ opponentId: opponent.athleteId, bothConfirmed, disputed, timekeeperMode });
  if (!prompt.visible) return null;
  const first = promptFirstName(opponent.displayName);
  const done = prompt.status === "requested" || prompt.status === "friends";

  return (
    <View testID="verdict-friend-prompt" className="mt-1 gap-3 rounded-md border border-hairline-strong bg-surface-2 p-3">
      <View className="absolute -top-2 left-3 rounded-xs bg-surface-2 px-1.5">
        <Text className="font-mono text-micro tabular-nums uppercase tracking-caps-l text-ink-3">New</Text>
      </View>
      <View className="flex-row items-start gap-3">
        <Avatar size={40} name={opponent.displayName} photoUrl={opponent.photoUrl ?? null} decorative />
        <View className="flex-1 min-w-0 gap-1">
          <Text accessibilityRole="header" className="font-heading text-callout text-ink" numberOfLines={2}>
            {`Add ${first} as a friend?`}
          </Text>
          <Text className="font-body text-small text-ink-2">Friends get a FRIEND tag on Home and show first in the Arena.</Text>
        </View>
        <Pressable
          testID="verdict-friend-prompt-dismiss"
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          hitSlop={8}
          onPress={prompt.dismiss}
          className="h-7 w-7 items-center justify-center rounded-sm active:bg-surface-4"
        >
          <X size={16} color={tokens.textTertiary} />
        </Pressable>
      </View>
      <View className="pl-[52px]">
        <Button
          testID="verdict-friend-prompt-add"
          variant="secondary"
          height={36}
          label={prompt.status === "friends" ? "Friends" : prompt.status === "requested" ? "Requested" : "Add friend"}
          busy={prompt.status === "sending"}
          disabled={done}
          icon={(c) => (done ? <Check size={14} color={c} /> : <UserPlus size={14} color={c} />)}
          onPress={prompt.add}
        />
      </View>
    </View>
  );
}
