import * as React from "react";
import { View } from "react-native";
import { usePalette } from "@/lib/theme/palette";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { OWN_WEIGHT_SHIPPED } from "@/lib/match-flow/own-weight-copy";
import { publishFilmCamera, setFilmCardOn, useFilmCard } from "@/lib/match-flow/own-weight-film-store";
import type { FilmCardState } from "@/lib/match-flow/own-weight-filming";
import type { OwnWeightMode } from "@/lib/match-flow/own-weight-rules";
import { useFilmingSetup } from "@/lib/moderation/use-filming-setup";
import { lowSpaceText } from "@/lib/video/recording-space";
import { AiConsentSheet } from "@/components/moderation/ai-consent-sheet";
import { Switch } from "@/components/ui/switch";
import { useMatchRecorder } from "../match-recorder-context";
import { Mono } from "../fight/fight-ui";
import { AmberRuleBox, AmberText, Card, CardHeading, Prose } from "./own-weight-parts";

/**
 * "Film from your phone too" (BRIEF Round 3b and Round 4; P-TKS-03 frames 1
 * to 2; plan 3.2 row P-TKS-03 and 5.3), in both modes, in place of the
 * shipped "Record from my phone" row. Its state comes from the match's film
 * store (`useOwnWeightFilming`, the wizard's hook): ON by default with
 * permission, current consent, room and under the cap; the first ON runs the
 * one-time setup (the shipped "Before you film" sheet, then the camera and
 * microphone prompts); at the cap there is no switch, only the state line
 * and the mode-true reason; at Ready the switch becomes "YOUR PHONE FILMS
 * THIS MATCH". The live preview is the wizard's camera slot right under this
 * card, mounted while ON (the camera warm-up, jits-2zpe). The opponent's
 * choice line stays in the card in both modes; a two-athlete match keeps the
 * "No one is recording this match" alert, drawn with a solid amber rule.
 *
 * The card publishes the camera permission the recorder reads (simulated on
 * the dev simulator), so the default rule sees what the camera will see.
 */
export function OwnWeightFilmCard({
  matchId,
  athleteId,
  mode,
  opponentName,
  opponentRecording,
}: {
  matchId: string;
  athleteId: string;
  mode: OwnWeightMode;
  opponentName: string;
  /** The opponent's choice from the face-off channel; null until heard. */
  opponentRecording: boolean | null;
}) {
  const p = usePalette();
  const recorder = useMatchRecorder();
  const card = useFilmCard(matchId);
  const setup = useFilmingSetup(athleteId);
  const permission = recorder.permission;
  React.useEffect(() => {
    publishFilmCamera(matchId, permission ? { granted: permission.granted, canAskAgain: permission.canAskAgain } : null);
  }, [matchId, permission]);

  const setOn = React.useCallback((on: boolean) => setFilmCardOn(matchId, on), [matchId]);
  const state = card.state;
  // Until every input is in, the card draws only what cannot change (no switch, no state line), so it never flashes "first time".
  const settling = !card.settled && card.locked == null;
  const on = state === "on" || state === "on_locked";
  const locked = card.locked != null;
  // The switch shows the athlete's choice in the same render it is made (INVESTIGATE-FILM-SWITCH section 5). The
  // derived `state` arrives one render later, from the wizard's effect, and a value that lags behind a change makes
  // React Native's Switch snap the native control back, so the next press is dropped. A choice is in the store at
  // once (`setFilmCardOn`), and with a choice `deriveFilmCard`'s rule is short: OFF, or ON with current consent and a
  // granted camera (`!setup.needed`; the ON press only sets the choice then, or once the setup is done). A frozen
  // card and a card with no choice yet keep the derived state.
  const switchOn = locked || card.choice == null ? on : card.choice && !setup.needed;
  const onChange = React.useCallback(
    (next: boolean) => {
      if (!next) {
        setOn(false);
        return;
      }
      if (!setup.needed) {
        setOn(true);
        return;
      }
      void setup.run().then((result) => {
        if (result === "done") setOn(true);
      });
    },
    [setOn, setup],
  );

  const oppLine = OWN_WEIGHT_SHIPPED.recordingChoice(opponentName.toUpperCase(), opponentRecording);
  const nobody = !settling && mode === "two_athlete" && !on && opponentRecording === false;
  return (
    <View style={{ gap: 10 }}>
      <Card testID="own-weight-film-card">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            {settling ? (
              <CardHeading testID="own-weight-film-settling">{TIMEKEEPER_COPY["TKS-138"]}</CardHeading>
            ) : (
              <CardLines state={state} mode={mode} />
            )}
            <Mono testID="own-weight-film-opponent" color={opponentRecording ? p.text : p.text3}>
              {oppLine}
            </Mono>
          </View>
          {settling || state === "on_locked" || state === "off_cap" ? null : (
            // The one app Switch (never red or green): its track and thumb come from the theme.
            <Switch
              testID="own-weight-film-switch"
              label={switchOn ? TIMEKEEPER_COPY["TKS-A041"] : TIMEKEEPER_COPY["TKS-A037"]}
              value={switchOn}
              disabled={locked || setup.running}
              onValueChange={onChange}
            />
          )}
        </View>
        {!settling && card.lowSpace && state !== "off_cap" && state !== "on_locked" ? (
          <AmberRuleBox testID="own-weight-low-space" alert>
            <AmberText>{lowSpaceText(card.lowSpace.gbToFree)}</AmberText>
          </AmberRuleBox>
        ) : null}
      </Card>
      {nobody ? (
        <AmberRuleBox testID="own-weight-nobody-recording" alert>
          <AmberText>{OWN_WEIGHT_SHIPPED.nobodyRecording}</AmberText>
        </AmberRuleBox>
      ) : null}
      <AiConsentSheet {...setup.sheet} />
    </View>
  );
}

/** The card's title and lines per state (frames 1, 1b, 1c, 1d, 2). */
function CardLines({ state, mode }: { state: FilmCardState; mode: OwnWeightMode }) {
  const p = usePalette();
  if (state === "on_locked") {
    return (
      <View testID="own-weight-film-locked" accessible accessibilityLabel={TIMEKEEPER_COPY["TKS-A041"]} style={{ gap: 4 }}>
        <Mono bold color={p.text}>{TIMEKEEPER_COPY["TKS-149"]}</Mono>
        <Prose>{TIMEKEEPER_COPY["TKS-150"]}</Prose>
      </View>
    );
  }
  if (state === "off_cap") {
    return (
      <View testID="own-weight-film-cap" accessible accessibilityLabel={TIMEKEEPER_COPY["TKS-A039"]} style={{ gap: 4 }}>
        <Mono bold color={p.text}>{TIMEKEEPER_COPY["TKS-146"]}</Mono>
        <Prose>{mode === "timekeeper" ? TIMEKEEPER_COPY["TKS-147"] : TIMEKEEPER_COPY["TKS-N01"]}</Prose>
      </View>
    );
  }
  const firstTime = state === "off_first_time" || state === "off_camera_denied";
  return (
    <View testID={`own-weight-film-${state}`} style={{ gap: 4 }}>
      <CardHeading testID="own-weight-film-title">{TIMEKEEPER_COPY["TKS-138"]}</CardHeading>
      <Prose>{state === "on" ? TIMEKEEPER_COPY["TKS-139"] : TIMEKEEPER_COPY["TKS-143"]}</Prose>
      {firstTime ? <Prose testID="own-weight-film-first-time">{TIMEKEEPER_COPY["TKS-144"]}</Prose> : null}
    </View>
  );
}
