import * as React from "react";
import { Linking, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Video } from "lucide-react-native";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { FightButton, Mono } from "../fight/fight-ui";

/**
 * The timekeeper's reasoned exit after the seat was released for a refused
 * camera or refused recording consent (P-TKS-05 frame 5; REVIEW-C-r1 M-2).
 * The wizard renders it in place of the match when the state read refuses a
 * timekeeper whose seat ended for one of those two reasons, so the screen
 * stays until Back to Home (a toast exit would close it within one read).
 *
 * Seam by Foundation (merge window), owned by slice C from the commit that
 * added it: the props are frozen, the body is C's to keep or replace with
 * its own frame 5 (`CameraDeniedExit` in `faceoff-timekeeper.tsx`). Settings
 * is offered only for the camera (X-11: never to send a seated timekeeper
 * there; the seat is gone here).
 */
export interface SeatEndedExitProps {
  reason: "camera_denied" | "consent_refused";
  /** The athletes' short names, challenger first. */
  athleteA: string;
  athleteB: string;
  /** Leaves the match for Home (the wizard's exit past the screen's guard). */
  onBackHome: () => void;
}

export function SeatEndedExit({ reason, athleteA, athleteB, onBackHome }: SeatEndedExitProps): React.ReactElement {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const camera = reason === "camera_denied";
  return (
    <View
      testID="faceoff-camera-denied-exit"
      style={{ flex: 1, backgroundColor: p.bg, paddingTop: insets.top + 16, paddingBottom: Math.max(insets.bottom, 16) + 8, paddingHorizontal: 16 }}
    >
      <View style={{ alignItems: "center" }}>
        <Mono spacing="caps-xl" color={p.text3}>
          {TIMEKEEPER_COPY["TK-F1"]}
        </Mono>
      </View>
      <View style={{ marginTop: 40, gap: 12 }}>
        <View style={{ width: 52, height: 52, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: p.amber, borderRadius: 4 }}>
          <Video size={22} color={p.amber} />
        </View>
        <Mono bold color={p.text2}>
          {TIMEKEEPER_COPY["TKS-231"]}
        </Mono>
        <Text testID="seat-ended-reason" accessibilityRole="header" className="font-heading" style={[typeStep("headline"), { color: p.text }]}>
          {camera ? TIMEKEEPER_COPY["TKS-232"] : TIMEKEEPER_COPY["TKS-V07"]}
        </Text>
        <Text className="font-body" style={[typeStep("callout"), { color: p.text2 }]}>
          {TIMEKEEPER_COPY["TKS-233"]({ athleteA, athleteB })}
        </Text>
      </View>
      <View style={{ flex: 1 }} />
      <View style={{ gap: 12 }}>
        {camera ? (
          <>
            <Text className="font-body" style={[typeStep("small"), { color: p.text2 }]}>
              {TIMEKEEPER_COPY["TKS-234"]}
            </Text>
            <FightButton
              testID="faceoff-open-settings"
              label={TIMEKEEPER_COPY["TK-K12"]}
              variant="secondary"
              height={44}
              onPress={() => void Linking.openSettings()}
            />
          </>
        ) : null}
        <FightButton testID="faceoff-back-home" label={TIMEKEEPER_COPY["TKS-236"]} height={56} onPress={onBackHome} />
      </View>
    </View>
  );
}
