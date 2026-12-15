import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { ChevronRight } from "lucide-react-native";
import { OutcomeTag } from "./ui/elo-system";
import { cn } from "../lib/cn";
import { athletePhotoSource } from "../lib/athlete-photo";
import { useThemedTokens } from "../lib/theme/use-theme";
import { formatRelativeDate, getInitials } from "@jits/shared/utils";
import { MATCH_OUTCOME, type MatchOutcome } from "@jits/shared/constants";

interface MatchCardProps {
  type?: "match" | "challenge";
  opponentName: string;
  opponentPhotoUrl?: string | null;
  result?: MatchOutcome | null;
  status?: string;
  direction?: "incoming" | "sent";
  eloDelta?: number;
  date: string;
  onPress?: () => void;
  /** Defaults to "Open match vs <opponentName>" when `onPress` is set. */
  accessibilityLabel?: string;
}

const outcomeMap: Record<MatchOutcome, "win" | "loss" | "draw"> = {
  [MATCH_OUTCOME.WIN]: "win",
  [MATCH_OUTCOME.LOSS]: "loss",
  [MATCH_OUTCOME.DRAW]: "draw",
};

/**
 * A challenge's state tag. `accent` (incoming, accepted) steps up to the
 * plate-bright surface with an `ink` label; it is a state, not a call to act
 * or a loss, so it is never Signal Red (WP2, R3 CO-7).
 */
function ChallengePill({ children, accent }: { children: React.ReactNode; accent?: boolean }) {
  return (
    <View
      className={cn(
        "px-2 py-1 border border-hairline-strong rounded-xs",
        accent && "bg-surface-4",
      )}
    >
      <Text
        className={cn(
          "font-mono-bold tabular-nums text-micro uppercase tracking-caps-l",
          accent ? "text-ink" : "text-ink-2",
        )}
      >
        {children}
      </Text>
    </View>
  );
}

function CardInner({ type = "match", opponentName, opponentPhotoUrl, result, status, direction, eloDelta, date, onPress }: MatchCardProps) {
  const tokens = useThemedTokens();
  const photoSrc = athletePhotoSource(opponentPhotoUrl);
  // Every match is ranked, so the row carries no "· Ranked" suffix (P-Profile-Stats).
  const subtitle = formatRelativeDate(date);

  return (
    <View className="flex-row items-center justify-between gap-3 bg-surface-3 border border-hairline-faint rounded-xs px-4 py-3">
      <View className="flex-row items-center gap-3 flex-1 min-w-0">
        <View className="h-9 w-9 items-center justify-center rounded-xs bg-surface-4 border border-hairline-strong overflow-hidden">
          {photoSrc ? (
            <Image source={{ uri: photoSrc }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
          ) : (
            <Text className="font-mono-bold tabular-nums text-ink text-micro tracking-caps-l">{getInitials(opponentName)}</Text>
          )}
        </View>
        <View className="flex-1 min-w-0">
          <Text className="font-heading text-callout text-ink" numberOfLines={1}>{opponentName}</Text>
          <Text className="font-mono tabular-nums text-caption text-ink-3 mt-[2px]" numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </View>

      <View className="flex-row items-center gap-2 ml-2">
        {type === "match" && eloDelta != null ? (
          <Text
            testID="match-card-delta"
            className={cn(
              "font-mono-bold text-subhead tabular-nums",
              eloDelta > 0 && "text-positive",
              // A draw is not a loss: the favourite's small give-back is amber (`attention`).
              eloDelta < 0 && (result === MATCH_OUTCOME.DRAW ? "text-attention" : "text-negative"),
              eloDelta === 0 && "text-ink-3",
            )}
          >
            {eloDelta > 0 ? "+" : ""}{eloDelta}
          </Text>
        ) : null}

        {type === "match" && result ? (
          <OutcomeTag outcome={outcomeMap[result]} />
        ) : null}

        {type === "challenge" && direction ? (
          <ChallengePill accent={direction === "incoming"}>
            {direction === "incoming" ? "Incoming" : "Sent"}
          </ChallengePill>
        ) : null}

        {type === "challenge" && !direction ? (
          <ChallengePill accent={status === "Accepted"}>{status ?? "Pending"}</ChallengePill>
        ) : null}

        {onPress ? <ChevronRight size={16} color={tokens.textSecondary} /> : null}
      </View>
    </View>
  );
}

export function MatchCard(props: MatchCardProps) {
  if (props.onPress) {
    return (
      <Pressable
        onPress={props.onPress}
        accessibilityRole="button"
        accessibilityLabel={props.accessibilityLabel ?? `Open match vs ${props.opponentName}`}
        className="active:opacity-80"
      >
        <CardInner {...props} />
      </Pressable>
    );
  }

  return <CardInner {...props} />;
}
