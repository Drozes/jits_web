import * as React from "react";
import { Pressable, Text, View } from "react-native";
import type { TimekeeperCandidateCard } from "@jits/shared/api/timekeeper";
import { Avatar32, LivePill } from "@/components/ui/elo-system";
import { selectionSurface } from "@/components/ui/elo-system/selection";
import { cn } from "@/lib/cn";
import { useScreenFocused } from "@/lib/navigation/use-screen-focused";
import { shortName } from "@/lib/match-flow/short-name";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { prePickSublines } from "@/lib/arena/pre-pick";
import { usePrePicks } from "@/lib/arena/use-pre-picks";

/** Dynamic Type cap, as the Arena strips. */
const MAX_SCALE = 1.4;

export interface PrePickListProps {
  challengeId: string;
  /** The challenged athlete's full name. */
  opponentName: string;
}

/**
 * The pre-pick list on the sent-challenge screen (P-TKS-01 frame 1, D-15,
 * PM-TKS-64): "Pick your timekeeper now.", RECENT TIMEKEEPERS, HERE NOW
 * (UPDATES LIVE) and FRIENDS (PM-TKS-65; no search before the match
 * exists), each row a tick box with its pick order, and the footer naming
 * who is asked first. No rating anywhere (X-02); the ticks are the selected
 * surface, never red. Nothing draws until the first read lands, or once the
 * challenge is no longer pending; an empty section hides.
 */
export function PrePickList({ challengeId, opponentName }: PrePickListProps) {
  const focused = useScreenFocused();
  const pre = usePrePicks(challengeId, focused);
  if (pre.gone || !pre.sections) return null;
  const { recent, hereNow, friends } = pre.sections;
  const opp = shortName(opponentName);
  const first = pre.picks[0] ? pre.nameOf(pre.picks[0]) : "";
  const row = (c: TimekeeperCandidateCard) => (
    <PrePickRow
      key={c.athleteId}
      card={c}
      order={pre.picks.indexOf(c.athleteId) + 1}
      disabled={pre.saving}
      onPress={() => pre.toggle(c.athleteId)}
    />
  );
  return (
    <View testID="arena-pre-pick" className="gap-3">
      <View className="gap-1">
        <Text testID="arena-pre-pick-title" maxFontSizeMultiplier={MAX_SCALE} className="font-heading text-subhead text-ink">
          {C["TKS-009"]}
        </Text>
        <Text testID="arena-pre-pick-lead" maxFontSizeMultiplier={MAX_SCALE} className="font-body text-body text-ink-2">
          {C["TKS-010"]({ athleteB: opp })}
        </Text>
      </View>
      {recent.length > 0 ? (
        <View testID="arena-pre-pick-recent" className="gap-2">
          <SectionHeader label={C["TKS-011"]} />
          {recent.map(row)}
        </View>
      ) : null}
      {hereNow.length > 0 ? (
        <View testID="arena-pre-pick-here-now" className="gap-2">
          <SectionHeader label={C["TKS-019"]} right={C["TKS-020"]} />
          {hereNow.map(row)}
        </View>
      ) : null}
      {friends.length > 0 ? (
        <View testID="arena-pre-pick-friends" className="gap-2">
          <SectionHeader label={C["TK-P5"]} />
          {friends.map(row)}
        </View>
      ) : null}
      {first ? (
        <Text
          testID="arena-pre-pick-footer"
          maxFontSizeMultiplier={MAX_SCALE}
          className="text-center font-mono-bold text-micro uppercase tracking-caps text-ink-3 tabular-nums"
        >
          {C["TKS-022"]({ timekeeper: shortName(first), athleteB: opp })}
        </Text>
      ) : null}
    </View>
  );
}

function SectionHeader({ label, right }: { label: string; right?: string }) {
  return (
    <View className="flex-row items-center justify-between">
      <Text maxFontSizeMultiplier={MAX_SCALE} className="font-mono-bold text-micro uppercase tracking-caps-l text-ink-3 tabular-nums">
        {label}
      </Text>
      {right ? (
        <Text maxFontSizeMultiplier={MAX_SCALE} className="font-mono-bold text-micro uppercase tracking-caps-l text-ink-3 tabular-nums">
          {right}
        </Text>
      ) : null}
    </View>
  );
}

/** One person: avatar, name, where they are and how often they timed for me, LIVE, and the tick with its order. */
function PrePickRow({
  card,
  order,
  disabled,
  onPress,
}: {
  card: TimekeeperCandidateCard;
  /** 1 or 2 while ticked, else 0. */
  order: number;
  disabled: boolean;
  onPress: () => void;
}) {
  const ticked = order > 0;
  const name = shortName(card.displayName);
  return (
    <Pressable
      testID={`arena-pre-pick-row-${card.athleteId}`}
      accessibilityRole="checkbox"
      accessibilityLabel={C["TKS-A004"]({ timekeeper: name })}
      accessibilityState={{ checked: ticked, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn("flex-row items-center gap-3 rounded-sm border px-3 py-3", selectionSurface(ticked))}
    >
      <Avatar32 name={card.displayName} photoUrl={card.profilePhotoUrl ?? card.avatarUrl} />
      <View className="flex-1 gap-0.5">
        <Text maxFontSizeMultiplier={MAX_SCALE} numberOfLines={1} className="font-heading text-callout text-ink">
          {name}
        </Text>
        {prePickSublines(card).map((line) => (
          <Text
            key={line}
            maxFontSizeMultiplier={MAX_SCALE}
            numberOfLines={1}
            className="font-mono text-micro uppercase tracking-caps text-ink-3 tabular-nums"
          >
            {line}
          </Text>
        ))}
      </View>
      {card.isLive ? <LivePill /> : null}
      <View
        testID={`arena-pre-pick-tick-${card.athleteId}`}
        className={cn(
          "h-6 w-6 items-center justify-center rounded-xs border",
          ticked ? "border-ink bg-surface-4" : "border-hairline-strong",
        )}
      >
        {ticked ? (
          <Text className="font-mono-bold text-small text-ink tabular-nums" style={{ fontVariant: ["tabular-nums"] }}>
            {String(order)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
