import * as React from "react";
import { matchHaptics } from "@/lib/match-flow/use-haptics";
import type { UseVideoRecorderReturn } from "@/lib/video/use-video-recorder";
import type { LiveParticipant } from "@/lib/match-flow/live-view-state";
import { LEGACY_COUNTDOWN_SECONDS } from "@/lib/match-flow/step-seams";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { shortName } from "@/lib/match-flow/short-name";
import { LiveStep, type LiveStepProps } from "../steps/live-step";
import { serverNow } from "../crew/use-seconds-left";
import { VsPlate } from "../faceoff/vs-plate";
import { COUNTDOWN_MS, Countdown, GoFlash, countdownNow } from "./countdown";

/** How long "GRAPPLE" stays over the live screen after GO. */
export const GO_FLASH_MS = 700;

/**
 * The server `started_at` shifted to GO. The match clock runs from GO, so
 * the countdown never eats the first seconds of the round, and both phones
 * shift by the same amount from the same server timestamp. Unparseable
 * input is returned unchanged (no countdown). `countdownMs` is the
 * countdown's length (CONTRACT.md part 2 section 7.3): the shipped
 * `COUNTDOWN_MS` for a legacy and a timekeeper-mode match, 3 or 10 s for an
 * own-weight two-athlete match, so the clock reads 0:00 at GO either way.
 */
export function clockStartFor(startedAt: string, countdownMs: number = COUNTDOWN_MS): string {
  const t = Date.parse(startedAt);
  return Number.isFinite(t) ? new Date(t + countdownMs).toISOString() : startedAt;
}

/**
 * GO on the stage's clock: the server's GO (`started_at` plus the countdown), but
 * never more than one countdown after `knownAt`, when this stage first had
 * the countdown's length (its mount, when known at mount): a phone whose
 * clock runs behind the server's must not sit on the first numeral for
 * longer than the countdown lasts. Unparseable input is GO at `knownAt`.
 */
export function goInstant(startedAt: string, countdownMs: number, knownAt: number): number {
  const serverGo = Date.parse(startedAt) + countdownMs;
  return Number.isFinite(serverGo) ? Math.min(serverGo, knownAt + countdownMs) : knownAt;
}

/**
 * The live step's seams pass straight through (timekeeper mode ARCHITECTURE
 * 2.3); each one's default is today's two-athlete screen. `renderTimeoutChip`
 * (TK-D9, M3's chip) is the one seam that is not data: the renderer passes it
 * beside `stepSeams(...).live`.
 */
type LiveStageProps = Pick<
  LiveStepProps,
  "endedByName" | "controls" | "controlsStrip" | "endVia" | "timekeeper" | "renderTimeoutChip"
> & {
  matchId: string;
  me: LiveParticipant;
  opponent: LiveParticipant;
  durationSeconds: number;
  /** The server's `matches.started_at` (NOT shifted). */
  startedAt: string;
  pausedAt: string | null;
  totalPausedDuration: number;
  recorder: UseVideoRecorderReturn;
  /** Record from this phone (decision 5). */
  recording: boolean;
  /** The match's rated weights (challenge), for the countdown's chip. */
  myWeight: number | null;
  opponentWeight: number | null;
  onEnded: (finishSeconds: number) => void;
  /** The countdown's caption (`Countdown`); default the two-phone one. */
  countdownCaption?: string;
  /**
   * The countdown's length in seconds (CONTRACT.md part 2 section 7,
   * `stepSeams(...).live`): 3 for a legacy and a timekeeper-mode match; the
   * state's or the starter's value for an own-weight two-athlete match, or
   * null until one is known, when the stage holds the countdown's frame and
   * never guesses. Default 3 (the shipped `COUNTDOWN_MS`).
   */
  countdownSeconds?: number | null;
};

/**
 * The live step with its 3-2-1 in front. Until GO the countdown is up and the
 * live step is not mounted (so nothing can be paused or ended and the
 * recorder is not armed); at GO the frozen live screen mounts with its clock
 * started at GO. Re-entering a match past GO skips straight to live.
 *
 * GO on this device is the server's GO, but never more than one countdown
 * after this step mounted: a phone whose clock runs behind the server's must
 * not sit on "3" for longer than the countdown lasts.
 *
 * The clock (holistic review NOTE-1): in timekeeper mode GO and the numerals
 * run on the server estimate (`serverNow`), the clock the live step runs on
 * after GO, so a phone whose clock is off still reaches GO as the match clock
 * reads 0:00. A two-athlete match keeps the device clock, as shipped.
 */
export function LiveStage(props: LiveStageProps) {
  const {
    startedAt,
    recording,
    me,
    opponent,
    myWeight,
    opponentWeight,
    countdownCaption,
    countdownSeconds = LEGACY_COUNTDOWN_SECONDS,
    ...liveProps
  } = props;
  const countdownMs = countdownSeconds == null ? null : countdownSeconds * 1000;
  // The live step's clock: `clockNow` in `steps/live-step.tsx` (undefined: the device clock).
  const clockNow = liveProps.timekeeper ? serverNow : undefined;
  // When this stage first had the countdown's length: its mount when known at
  // mount, else the value's arrival (section 7.3). Set once, in render, so
  // the first frame with a value already has its GO.
  const knownAtRef = React.useRef<number | null>(null);
  if (countdownMs != null && knownAtRef.current == null) knownAtRef.current = countdownNow(clockNow);
  const goAt = countdownMs == null || knownAtRef.current == null ? null : goInstant(startedAt, countdownMs, knownAtRef.current);
  const [phase, setPhase] = React.useState<"countdown" | "live">(() => (goAt != null && countdownNow(clockNow) >= goAt ? "live" : "countdown"));
  // True once this stage is counting numerals toward a known GO; a length
  // that arrives after GO already passed skips straight to live, as a mount
  // past GO does.
  const countingRef = React.useRef(phase === "countdown" && goAt != null);
  const [flash, setFlash] = React.useState(false);
  // True once THIS stage counted down to GO. GO then gets `countdownGo`, which
  // replaces the live step's own `matchStart` buzz (one haptic per event).
  // Re-entering past GO never counted down, so the live step keeps its
  // `matchStart` there.
  const [countedDown, setCountedDown] = React.useState(false);

  React.useEffect(() => {
    if (phase !== "countdown" || goAt == null) return;
    if (!countingRef.current) {
      if (goAt - countdownNow(clockNow) <= 0) {
        setPhase("live");
        return;
      }
      countingRef.current = true;
    }
    const t = setTimeout(() => {
      void matchHaptics.countdownGo();
      setCountedDown(true);
      setPhase("live");
      setFlash(true);
    }, Math.max(0, goAt - countdownNow(clockNow)));
    return () => clearTimeout(t);
  }, [phase, goAt, clockNow]);

  React.useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(false), GO_FLASH_MS);
    return () => clearTimeout(t);
  }, [flash]);

  // Timekeeper mode (a seated timekeeper): no rating and no weight anywhere
  // before or during the match (X-02, B-19), so the countdown names the two
  // athletes on the plate, and the live screen gets the names alone.
  const timekeeperMode = liveProps.timekeeper != null;
  const shownMe = timekeeperMode ? namesOnly(me) : me;
  const shownOpponent = timekeeperMode ? namesOnly(opponent) : opponent;
  if (phase === "countdown") {
    // The long countdown (an own-weight two-athlete match in which a phone films, P-TKS-03 frame 7) names the matchup and asks to set the phone down.
    const long = countdownSeconds != null && countdownSeconds > LEGACY_COUNTDOWN_SECONDS;
    return (
      <Countdown
        goAt={goAt}
        totalMs={countdownMs ?? COUNTDOWN_MS}
        line={long ? TIMEKEEPER_COPY["TKS-176"] : undefined}
        header={long ? TIMEKEEPER_COPY["TKS-174"]({ athleteA: shortName(me.displayName), athleteB: shortName(opponent.displayName) }) : undefined}
        chip={
          timekeeperMode ? (
            <VsPlate
              size="compact"
              tone="on-media"
              testID="countdown-plate"
              left={{ athleteId: "left", displayName: me.displayName }}
              right={{ athleteId: "right", displayName: opponent.displayName }}
            />
          ) : undefined
        }
        recording={recording}
        me={me}
        opponent={opponent}
        myWeight={myWeight}
        opponentWeight={opponentWeight}
        caption={countdownCaption}
        now={clockNow}
      />
    );
  }
  return (
    <>
      <LiveStep
        {...liveProps}
        me={shownMe}
        opponent={shownOpponent}
        startedAt={clockStartFor(startedAt, countdownMs ?? COUNTDOWN_MS)}
        recordingEnabled={recording}
        startHaptic={!countedDown}
      />
      {flash ? <GoFlash /> : null}
    </>
  );
}

/** A live-screen athlete with the name alone: no rating, no weight (timekeeper mode, X-02, B-19). */
function namesOnly(p: LiveParticipant): LiveParticipant {
  return { displayName: p.displayName, currentElo: null, weightLbs: null };
}
