import * as React from "react";
import { Text, View } from "react-native";
import { Video } from "lucide-react-native";
import { Button } from "@/components/ui/elo-system/button";
import { StatePressable } from "@/components/ui/state-pressable";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { AI_CONSENT_COPY } from "@/lib/moderation/moderation-copy";
import { useFilmingSetup, type FilmingSetup } from "@/lib/moderation/use-filming-setup";
import { AiConsentSheet } from "@/components/moderation/ai-consent-sheet";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { Mono } from "../fight/fight-ui";

/**
 * Matches whose setup card was put away ("Not now", or a setup that was
 * declined or denied): offered once per match (question 20); the face-off
 * card offers it again (P-TKS-03).
 */
const dismissed = new Set<string>();
const listeners = new Set<() => void>();

/** Test-only: forget the dismissed matches. */
export function __resetFilmingSetupCardForTests(): void {
  dismissed.clear();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/**
 * Whether the card shows: timekeeper mode only (the finder is), the setup is
 * still needed (camera or microphone or this account's recording consent
 * missing; slice B's `useFilmingSetup` decides), and not put away for this
 * match.
 */
export function showsFilmingSetup(needed: boolean, matchId: string): boolean {
  return needed && !dismissed.has(matchId);
}

export interface FilmingSetupOffer {
  show: boolean;
  running: boolean;
  run: () => void;
  dismiss: () => void;
  /**
   * The shipped "Before you film" sheet's props: the setup waits on its answer, so the card renders it (harness
   * TS-31 run 177: without it, Set up filming spun for good and consent was never asked).
   */
  sheet: FilmingSetup["sheet"];
}

/** The finder's offer of the one-time setup for this match (slice B's `useFilmingSetup` underneath). */
export function useFilmingSetupOffer(matchId: string, athleteId: string): FilmingSetupOffer {
  const setup = useFilmingSetup(athleteId);
  const isDismissed = React.useSyncExternalStore(
    subscribe,
    () => dismissed.has(matchId),
    () => dismissed.has(matchId),
  );
  const runningRef = React.useRef(false);
  const dismiss = React.useCallback(() => {
    dismissed.add(matchId);
    for (const l of [...listeners]) l();
  }, [matchId]);
  const run = React.useCallback(() => {
    if (runningRef.current) return;
    runningRef.current = true;
    void setup
      .run()
      .then((result) => {
        // Done: `needed` turns false. Declined or denied: not offered again on this finder.
        if (result !== "done") dismiss();
      })
      .catch(() => undefined)
      .finally(() => {
        runningRef.current = false;
      });
  }, [setup, dismiss]);
  return { show: setup.needed && !isDismissed, running: setup.running, run, dismiss, sheet: setup.sheet };
}

/**
 * "Film your matches too" (P-TKS-01 frame 3c, question 20): the athletes'
 * one-time filming setup offered while they wait on "Who's timing?", so the
 * face-off card arrives ON. "Set up filming" runs slice B's setup (the
 * shipped "Before you film" sheet, then the camera and microphone prompts);
 * "Not now" puts the card away for this match. A secondary action: the
 * finder's one Signal Red primary stays the Ask.
 */
export function FilmingSetupCard({ offer }: { offer: FilmingSetupOffer }) {
  if (!offer.show) return null;
  return (
    <>
      <OfferCard offer={offer} />
      <AiConsentSheet {...offer.sheet} />
    </>
  );
}

/** The offer card itself. */
function OfferCard({ offer }: { offer: FilmingSetupOffer }) {
  const p = usePalette();
  return (
    <View testID="crew-filming-setup" style={{ gap: 10, padding: 14, backgroundColor: p.plate, borderWidth: 1, borderColor: p.strong, borderRadius: FIGHT_RADIUS.plate }}>
      <View accessible accessibilityLabel={C["TKS-A016"]} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Video size={16} color={p.text} />
        <Text className="font-heading" style={[typeStep("callout"), { color: p.text }]}>
          {C["TKS-069"]}
        </Text>
      </View>
      <Text className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
        {C["TKS-070"]}
      </Text>
      <Button testID="crew-filming-setup-run" variant="secondary" height={44} label={C["TKS-071"]} busy={offer.running} onPress={offer.run} />
      <StatePressable
        testID="crew-filming-setup-later"
        accessibilityRole="button"
        accessibilityLabel={C["TKS-A017"]}
        hitSlop={10}
        disabled={offer.running}
        onPress={offer.dismiss}
        style={({ pressed }) => ({ alignSelf: "center", minHeight: 32, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
      >
        <Text className="font-body underline" style={[typeStep("body"), { color: p.text2 }]}>
          {AI_CONSENT_COPY.notNow}
        </Text>
      </StatePressable>
    </View>
  );
}

/** "WHILE YOU WAIT" and the warm-up line (P-TKS-01 frame 3), when the setup card does not show. */
export function WhileYouWait() {
  const p = usePalette();
  return (
    <View testID="crew-while-you-wait" style={{ gap: 4 }}>
      <Mono size="micro" color={p.text3}>
        {C["TKS-056"]}
      </Mono>
      <Text className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
        {C["TKS-057"]}
      </Text>
    </View>
  );
}
