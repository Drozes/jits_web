import * as React from "react";
import { Text, View } from "react-native";
import type { MatchAthleteView } from "@/lib/match-flow/match-roles";
import { StatePressable } from "@/components/ui/state-pressable";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { shortName } from "@/lib/match-flow/short-name";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { InitialsBlock, Mono } from "../fight/fight-ui";
import { VsPlate } from "../faceoff/vs-plate";

export interface SeatedCardProps {
  timekeeperName: string;
  /** The relation tag from this side, or null. */
  relation: string | null;
  /** "Ask someone else instead" is still available (once per match, before Start). */
  swapAvailable: boolean;
  swapping: boolean;
  locked: boolean;
  onSwap: () => void;
}

/**
 * The seated card (P-TKS-01 frame 4): TIMEKEEPER, "{TK} is timing" with the
 * relation tag, "Every match is filmed, so either of you can dispute the
 * result." and the quiet "Ask someone else instead" link (B-11, D-13). The
 * wizard moves on to the face-off with the seat; this card is what shows
 * while it does.
 */
export function SeatedCard({ timekeeperName, relation, swapAvailable, swapping, locked, onSwap }: SeatedCardProps) {
  const p = usePalette();
  const name = shortName(timekeeperName);
  return (
    <View testID="crew-seated" style={{ gap: 10, padding: 14, backgroundColor: p.plate, borderTopWidth: 2, borderTopColor: p.text3, borderRadius: FIGHT_RADIUS.plate }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <InitialsBlock name={timekeeperName} size={40} fontSize="small" maxFontSizeMultiplier={1} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Mono size="micro" color={p.text3}>
            {C["TK-F1"]}
          </Mono>
          <Text testID="crew-seated-title" className="font-heading" style={[typeStep("title"), { color: p.text }]}>
            {C["TKS-074"]({ timekeeper: name })}
          </Text>
          {relation ? (
            <Mono testID="crew-seated-relation" size="micro" color={p.text3}>
              {relation.toUpperCase()}
            </Mono>
          ) : null}
        </View>
      </View>
      <Text className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
        {C["TKS-075"]}
      </Text>
      {swapAvailable ? (
        <StatePressable
          testID="crew-swap"
          accessibilityRole="button"
          accessibilityLabel={C["TKS-A018"]({ timekeeper: name })}
          accessibilityState={{ disabled: locked, busy: swapping }}
          disabled={locked}
          hitSlop={10}
          onPress={onSwap}
          style={({ pressed }) => ({ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", opacity: pressed || locked ? 0.6 : 1 })}
        >
          <Text className="font-body-medium underline" style={[typeStep("body"), { color: p.text }]}>
            {C["TKS-076"]}
          </Text>
        </StatePressable>
      ) : null}
    </View>
  );
}

export interface SeatFailBannerProps {
  text: string;
  /** Both athletes are still ready (B-10): the plate shows both READY and "You both stay ready. Nothing to tap.". */
  me: MatchAthleteView;
  opponent: MatchAthleteView;
  myReady: boolean;
  opponentReady: boolean;
}

/**
 * The seat failed before the start (P-TKS-01 frame 5, B-10): "{TK} can't
 * film. We asked {Next}." (or the shipped TK-D1 with an empty queue), then
 * the compact plate with each athlete's mark; when both are still ready,
 * "You both stay ready. Nothing to tap.". The attention (amber) rule, no
 * fill.
 */
export function SeatFailBanner({ text, me, opponent, myReady, opponentReady }: SeatFailBannerProps) {
  const p = usePalette();
  return (
    <View testID="crew-seat-failed" style={{ gap: 10 }}>
      <View accessibilityRole="alert" style={{ gap: 4, padding: 12, backgroundColor: p.plate, borderLeftWidth: 3, borderLeftColor: p.amber, borderRadius: FIGHT_RADIUS.plate }}>
        <Text testID="crew-seat-failed-text" className="font-heading" style={[typeStep("callout"), { color: p.text }]}>
          {text}
        </Text>
        {myReady && opponentReady ? (
          <Text testID="crew-seat-failed-ready" className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
            {C["TKS-082"]}
          </Text>
        ) : null}
      </View>
      <VsPlate
        size="compact"
        testID="crew-plate"
        viewerIsAthlete
        left={{ athleteId: me.athleteId, displayName: me.displayName, readiness: myReady ? "ready" : "not_ready" }}
        right={{ athleteId: opponent.athleteId, displayName: opponent.displayName, readiness: opponentReady ? "ready" : "not_ready" }}
      />
    </View>
  );
}

/** "OPENING THE FACE-OFF" (P-TKS-01 frame 4, P-TKS-02 frame 3b): the line while the wizard moves on. */
export function OpeningLine() {
  const p = usePalette();
  return (
    <View style={{ alignItems: "center", paddingVertical: 8 }}>
      <Mono testID="crew-opening" size="micro" color={p.text3}>
        {C["TKS-080"]}
      </Mono>
    </View>
  );
}
