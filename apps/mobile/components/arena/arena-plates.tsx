/**
 * The Arena's non-roster surfaces: waiting, capped, failed, empty.
 *
 * Every one of these is a state the screen can actually reach, and each says
 * what happened and what to do next. None of them is a spinner that never
 * resolves or a toast thrown over a list that is lying about its contents.
 */
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { DISABLED_OPACITY } from "@/components/ui/elo-system/button";
import { Plate, LivePill } from "@/components/ui/elo-system";

function OutlineButton({
  label,
  onPress,
  disabled,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      className="mt-4 min-h-[44px] items-center justify-center rounded-sm border border-hairline-strong px-5 active:bg-surface-4"
      style={disabled ? { opacity: DISABLED_OPACITY } : undefined}
    >
      <Text className="font-heading text-small text-ink-2 uppercase tracking-caps">
        {label}
      </Text>
    </Pressable>
  );
}

/** Section heading with its own count, so the split stays readable at zero. */
export function SectionLabel({
  label,
  count,
}: {
  label: string;
  count: number;
}) {
  return (
    <View className="flex-row items-baseline justify-between">
      <Text className="font-mono-bold tabular-nums text-micro text-ink-2 uppercase tracking-caps-xl">
        {label}
      </Text>
      <Text
        className="font-mono-bold text-micro text-ink uppercase tracking-caps-xl"
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {count}
      </Text>
    </View>
  );
}

/** "Waiting for {name}": the sent challenge's title (this plate, and the timekeeper-mode sent screen, P-TKS-01 frame 1). */
export function waitingForText(name: string): string {
  return `Waiting for ${name}`;
}

/** The challenger's cancel, as every sent-challenge surface words it. */
export const CANCEL_CHALLENGE = "Cancel challenge";

/** Shown to the challenger while the opponent decides. */
export function WaitingPlate({
  name,
  onCancel,
  disabled,
}: {
  name: string;
  onCancel: () => void;
  disabled: boolean;
}) {
  return (
    <Plate variant="live" testID="arena-waiting-plate">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <Text className="font-heading text-subhead text-ink">
            {waitingForText(name)}
          </Text>
          <Text className="mt-1 font-body text-body text-ink-2">
            You&apos;ll both drop into the match the moment they accept.
          </Text>
        </View>
        <LivePill label="Sent" pace="fixed" />
      </View>
      <OutlineButton
        label="Cancel"
        onPress={onCancel}
        disabled={disabled}
        accessibilityLabel={CANCEL_CHALLENGE}
      />
    </Plate>
  );
}

/** A degraded state's rail (spec 3): 3px ink-3, never Signal Red. */
const DEGRADED_RAIL = "border-l-[3px] border-l-ink-3";

/**
 * The server's cap, stated plainly.
 *
 * `can_create_challenge()` allows at most 3 non-expired pending outgoing
 * challenges and it runs inside the `challenges_insert` RLS WITH CHECK, so the
 * fourth insert is refused by the database. That is a rule, not a hiccup, and
 * it gets a standing explanation rather than a toast that scrolls away.
 *
 * By the time it shows, the challenge hook has already withdrawn the
 * athlete's own stale (over 10 minutes) challenges and retried once
 * (jits-celf), so the three still counted are recent ones. The athlete can
 * only see one of them, so the copy does not ask them to cancel one; it says
 * when the slots come back.
 */
export function CapPlate({ onDismiss }: { onDismiss: () => void }) {
  return (
    // Neutral ink-3 rail, not Signal Red: red is only for "someone wants
    // you" and the one CTA (spec 3); a notice is a degraded state.
    <Plate testID="arena-cap-plate" className={DEGRADED_RAIL}>
      <Text className="font-mono-bold tabular-nums text-micro text-ink-2 uppercase tracking-caps-xl">
        Challenge limit
      </Text>
      <Text className="mt-1 font-heading text-subhead text-ink">
        You have 3 challenges out
      </Text>
      <Text className="mt-1 font-body text-body text-ink-2">
        That is the limit. Unanswered challenges clear automatically after 10
        minutes, so try again shortly.
      </Text>
      <OutlineButton label="Got it" onPress={onDismiss} />
    </Plate>
  );
}

/**
 * A gentle notice: title and body on the neutral rail, no button, nothing to
 * answer (jr_be spec 023 section 8.4, the incoming challenge's "Maybe a
 * different mat"). Read by VoiceOver as one element (`accessibilityLabel`).
 * Never Signal Red: it informs, it does not block.
 */
export function InfoPlate({
  title,
  body,
  accessibilityLabel,
  testID,
  maxFontSizeMultiplier,
  bodyNumberOfLines,
}: {
  title: string;
  body: string;
  accessibilityLabel: string;
  testID?: string;
  maxFontSizeMultiplier?: number;
  /** Caps the drawn body (ellipsis); the accessibility label keeps the full text. */
  bodyNumberOfLines?: number;
}) {
  return (
    <Plate
      testID={testID}
      className={DEGRADED_RAIL}
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
    >
      <Text
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        className="font-mono-bold tabular-nums text-micro text-ink-2 uppercase tracking-caps-xl"
      >
        {title}
      </Text>
      <Text
        numberOfLines={bodyNumberOfLines}
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        className="mt-1 font-body text-body text-ink-2"
      >
        {body}
      </Text>
    </Plate>
  );
}

/** The roster read failed. Distinct from an empty roster, on purpose. */
export function RosterErrorPlate({ onRetry }: { onRetry: () => void }) {
  return (
    <Plate testID="arena-roster-error-plate" className={DEGRADED_RAIL}>
      <Text className="font-mono-bold tabular-nums text-micro text-ink-2 uppercase tracking-caps-xl">
        Couldn&apos;t load
      </Text>
      <Text className="mt-1 font-body text-body text-ink">
        We couldn&apos;t reach the lobby, so this list is not showing who is
        actually here.
      </Text>
      <OutlineButton label="Retry" onPress={onRetry} />
    </Plate>
  );
}
