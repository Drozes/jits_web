import * as React from "react";
import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft } from "lucide-react-native";
import { Button } from "@/components/ui/elo-system/button";
import { StatePressable } from "@/components/ui/state-pressable";
import { FaceoffTopBar, TOP_BAR_FONT_CAP } from "@/components/match-flow/faceoff/faceoff-top-bar";
import { VsPlate } from "@/components/match-flow/faceoff/vs-plate";
import { Mono } from "@/components/match-flow/fight/fight-ui";
import { arenaActions, isInArenaMatch, useArenaState } from "@/lib/arena/arena-store";
import { ARENA_HREF } from "@/lib/arena/constants";
import { useScreenFocused } from "@/lib/navigation/use-screen-focused";
import { shortName } from "@/lib/match-flow/short-name";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { CANCEL_CHALLENGE, waitingForText } from "./arena-plates";
import { formatLeft } from "./challenge-prompt-sheet";
import { CountdownText } from "./mat-board";
import { PrePickList } from "./pre-pick-list";

/** How long the screen waits after its challenge ended before it leaves (a match entry pushes over it first). */
export const SENT_SCREEN_CLOSE_MS = 400;

export interface ChallengeSentScreenProps {
  challengeId: string;
  /** The challenger, me: the plate's left side. */
  me: { id: string; displayName: string };
}

/**
 * The timekeeper-mode sent challenge (P-TKS-01 frame 1, PM-TKS-64): a pushed
 * screen with the top bar ("< Arena", "CHALLENGE"), the "CHALLENGE SENT"
 * kicker with "{m:ss} LEFT", "Waiting for {Opp}", the compact VS plate, the
 * pre-pick list, and the full-width "Cancel challenge". The Arena pushes it
 * only for a sent challenge while the timekeeper flag is known ON; the
 * legacy sent state is the Arena's shipped strip. When the challenge ends
 * (accepted, declined, cancelled, lapsed), it leaves on its own, unless a
 * match screen was pushed over it (the match's exit dismisses to the tabs).
 *
 * Always a way back (holistic review NOTE-2): the top bar is drawn even with
 * no challenge of this id to show (it ended, or a cold or stale
 * `/challenge/<id>` link), and leaving pops the screen, or, with nothing
 * under it, replaces it with the Arena tab (`ARENA_HREF`; not a match
 * screen, so the `exitMatchTo` rule does not apply).
 */
export function ChallengeSentScreen({ challengeId, me }: ChallengeSentScreenProps) {
  const p = usePalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const focused = useScreenFocused();
  const { outgoing, isBusy } = useArenaState();
  const mine = outgoing?.challengeId === challengeId ? outgoing : null;
  const [cancelling, setCancelling] = React.useState(false);

  // Back to the Arena: pop this screen, or replace it when nothing is under it.
  const leave = React.useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace(ARENA_HREF);
  }, [router]);

  // The challenge ended: back to the Arena, only while this screen is on top and no match was entered.
  const ended = !mine;
  React.useEffect(() => {
    if (!ended || !focused) return;
    const t = setTimeout(() => {
      if (!isInArenaMatch()) leave();
    }, SENT_SCREEN_CLOSE_MS);
    return () => clearTimeout(t);
  }, [ended, focused, leave]);

  const topBar = (
    <FaceoffTopBar
      label={C["TKS-002"]}
      labelTestID="challenge-sent-top-label"
      leave={
        <StatePressable
          testID="challenge-sent-back"
          accessibilityRole="button"
          accessibilityLabel={C["TKS-A001"]}
          hitSlop={8}
          onPress={leave}
          style={({ pressed }) => ({ height: 44, flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.6 : 1 })}
        >
          <ChevronLeft size={18} color={p.text} />
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={TOP_BAR_FONT_CAP}
            className="font-heading uppercase tracking-caps"
            style={[typeStep("body"), { color: p.text }]}
          >
            {C["TKS-001"]}
          </Text>
        </StatePressable>
      }
    />
  );

  if (!mine) {
    // Nothing of this challenge to draw: the top bar alone, at the scroll's own insets.
    return (
      <View testID="challenge-sent-screen" className="flex-1 bg-surface" style={{ padding: 16, paddingTop: insets.top + 8 }}>
        {topBar}
      </View>
    );
  }
  const opp = mine.opponentName;
  const cancel = () => {
    if (cancelling) return;
    setCancelling(true);
    void arenaActions.cancelOutgoing().finally(() => setCancelling(false));
  };
  return (
    <View testID="challenge-sent-screen" className="flex-1 bg-surface">
      {/* A headerless pushed screen: clear the status bar as the face-off it leads to does (`paddingTop: insets.top + 8`). */}
      <ScrollView testID="challenge-sent-scroll" contentContainerStyle={{ padding: 16, paddingTop: insets.top + 8, paddingBottom: 16 + insets.bottom, gap: 16 }}>
        {topBar}
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <Mono testID="challenge-sent-kicker" size="micro" color={p.text3}>
              {C["TKS-003"]}
            </Mono>
            <CountdownText
              testID="challenge-sent-left"
              source={mine}
              active={focused}
              format={(c) => (c ? formatLeft(c) : null)}
              className="font-mono-bold text-small text-ink tabular-nums"
            />
          </View>
          {/* An accessible View carries the testID and the header role: idb lists no Text's testID, and the harness reads the title. */}
          <View testID="challenge-sent-title" accessible accessibilityRole="header" accessibilityLabel={waitingForText(shortName(opp))}>
            <Text testID="challenge-sent-title-text" className="font-heading" style={[typeStep("title-l"), { color: p.text }]}>
              {waitingForText(shortName(opp))}
            </Text>
          </View>
        </View>
        <View accessible accessibilityLabel={C["TKS-A002"]({ athleteA: shortName(me.displayName), athleteB: shortName(opp) })}>
          <VsPlate
            size="compact"
            testID="challenge-sent-plate"
            viewerIsAthlete
            left={{ athleteId: me.id, displayName: me.displayName }}
            right={{ athleteId: mine.opponentId, displayName: opp }}
          />
        </View>
        <PrePickList key={challengeId} challengeId={challengeId} opponentName={opp} />
        <Button
          testID="challenge-sent-cancel"
          variant="secondary"
          label={CANCEL_CHALLENGE}
          busy={cancelling}
          disabled={isBusy && !cancelling}
          onPress={cancel}
        />
      </ScrollView>
    </View>
  );
}
