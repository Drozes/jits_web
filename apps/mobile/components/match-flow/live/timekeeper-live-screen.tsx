import * as React from "react";
import { StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { LivePill } from "@/components/ui/elo-system";
import { useReduceMotion } from "@/lib/motion";
import { formatElapsed } from "@/lib/match-flow/format-elapsed";
import { deriveLiveView, spokenDuration } from "@/lib/match-flow/live-view-state";
import type { PauseView } from "@/lib/match-flow/timekeeper-pause";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import type { UseVideoRecorderReturn } from "@/lib/video/use-video-recorder";
import { TRACKING, numeralTracking, typeStep } from "@/lib/typography";
import { BROADCAST, BROADCAST_SIZE, TABULAR } from "./broadcast-tokens";
import { HoldToEndButton } from "./hold-to-end-button";
import { NoVideoPlate } from "./no-video-plate";
import { OpponentEndedPlate } from "./opponent-ended-plate";
import { PauseButton } from "./pause-button";
import { RecTally } from "./rec-tally";
import { STRIP_COPY } from "./state-strip";

/** The TIME moment (P-TKS-06 frame 5, Motion Rule "Moment"): TIME slams into the clock's place once. */
export const TIME_SLAM_FROM_SCALE = 1.2;
export const TIME_SLAM_MS = 180;

/** The clock at the shipped 88 px (`clock-slab.tsx`, DESIGN.md display-88), never resized (C3). */
const CLOCK = { ...typeStep("display-88"), lineHeight: 92, letterSpacing: numeralTracking(88) };
const LABEL = { ...typeStep("micro"), lineHeight: 12 };

export interface TimekeeperLiveScreenProps {
  /** The two athletes, challenger first on the timekeeper's phone, me first on an athlete's: names only (X-02, B-19). */
  leftName: string;
  rightName: string;
  durationSeconds: number;
  /** The match clock: seconds elapsed (pause-aware), counting up to `durationSeconds`. */
  elapsed: number;
  remaining: number;
  /**
   * Seconds since GO on the server clock, pauses included: what the REC
   * tally reads while the camera records (REC equals the clock while live,
   * N-1, and runs on through a pause, P-TKS-06 frame 3).
   */
  sinceGo: number;
  recorder: Pick<UseVideoRecorderReturn, "state" | "error" | "permission" | "requestPermission">;
  /** This phone runs the clock (the seated timekeeper). An athlete's phone watches it, read-only (frames 7, 7b). */
  runsClock: boolean;
  pauseView: PauseView;
  /** A live control is in flight or the match ended: Pause is off. */
  controlsDisabled: boolean;
  endPending: boolean;
  onPauseResume: () => void;
  onEnd: () => void;
  holdKey?: number;
  /** In the controls' place on an athlete's phone (TK-L2, `{NAME} RUNS THE CLOCK`). */
  controlsStrip?: React.ReactNode;
  /** Under the band: TK-D7, TK-D9, TK-L3 (`timekeeperLiveSlots`). */
  banner?: React.ReactNode;
  /** Top right of the band: the timekeeper's Leave (TK-K16) or nothing. */
  hudExtra?: React.ReactNode;
  hideNoVideoPlate?: boolean;
  /** This phone does not film (the athlete turned filming off): no REC tally (frame 7b). */
  recordingOff?: boolean;
  /** The timekeeper ended the clock (an athlete's phone): the frozen final clock. */
  opponentEnded?: { name: string; finalFormatted: string; finalRemaining: number } | null;
  /** The left-hand mirror: PAUSE under the left thumb, HOLD TO END on the right. Default false (PAUSE right). */
  mirrored?: boolean;
  /**
   * The bounded auto-ends at 00:00 all failed (PM-TKS-67): HOLD TO END comes
   * back at time up so the match is never stuck. Default false.
   */
  holdAtTimeUp?: boolean;
}

/** The thumb bar's split (P-TKS-06 frame 1): PAUSE is the big target, HOLD TO END the smaller one. */
export const THUMB_BAR_FLEX = { hold: 1, pause: 1.6 } as const;

/**
 * The timekeeper-mode live screen (board P-TKS-06): a slim top band with the
 * REC tally, the state (LIVE, PAUSED · SYNCING, PAUSED, TIME UP) and the
 * clock at the shipped 88 px with the two names and "OF {mm:ss}" under it; a
 * clean middle over the camera that ignores touches; and the thumb bar:
 * PAUSE under the right thumb (the left-hand mirror swaps it), HOLD TO END
 * opposite. No weight and no rating anywhere (X-02, B-19). Amber is text and
 * rules only, never a solid fill (C10). On an athlete's phone the bar is the
 * clock-runner line, and the REC tally shows only while their phone films.
 * The two-athlete live screen (`LiveBroadcast`) is unchanged.
 */
export function TimekeeperLiveScreen(props: TimekeeperLiveScreenProps) {
  const {
    leftName,
    rightName,
    durationSeconds,
    elapsed,
    remaining,
    sinceGo,
    recorder,
    runsClock,
    pauseView,
    controlsDisabled,
    endPending,
    onPauseResume,
    onEnd,
    holdKey,
    controlsStrip,
    banner,
    hudExtra,
    hideNoVideoPlate = false,
    recordingOff = false,
    opponentEnded,
    mirrored = false,
    holdAtTimeUp = false,
  } = props;
  const insets = useSafeAreaInsets();
  // Set on render, as the shipped screen does: after a recording stops the tally reads NO VIDEO, never CAMERA STARTING.
  const hasRecordedRef = React.useRef(false);
  if (recorder.state === "recording") hasRecordedRef.current = true;
  const paused = pauseView === "syncing" || pauseView === "paused";
  const timeUp = remaining === 0 || pauseView === "refused_time_up";
  const view = deriveLiveView({
    remaining,
    paused,
    holding: false,
    recorderState: recorder.state,
    permission: recorder.permission,
    opponentEnded: !!opponentEnded,
    hasRecorded: hasRecordedRef.current,
    recordingOff,
  });
  const durationFormatted = formatElapsed(durationSeconds);
  const ruled = paused || timeUp;

  const tally = recordingOff ? null : <RecTally variant={view.tally} recordingSeconds={sinceGo} />;
  const strip = stripFor(pauseView, timeUp);
  const ended = opponentEnded ? (
    <OpponentEndedPlate name={opponentEnded.name} finalFormatted={opponentEnded.finalFormatted} durationFormatted={durationFormatted} />
  ) : null;
  // PM-TKS-67: after the bounded auto-ends failed, the hold is back at time up (not while an end is in flight).
  const timeUpHold = timeUp && runsClock && holdAtTimeUp && !endPending;
  // Each shipped button in a row wrapper with the board's split, so the shared buttons are not touched (review C-r1 m-6).
  const pause = (
    <View testID="live-thumb-pause" style={{ flex: THUMB_BAR_FLEX.pause, flexDirection: "row" }}>
      <PauseButton paused={paused} disabled={controlsDisabled || endPending || pauseView === "syncing" || timeUp} onPress={onPauseResume} />
    </View>
  );
  const hold = (
    <View testID="live-thumb-hold" style={{ flex: THUMB_BAR_FLEX.hold, flexDirection: "row" }}>
      <HoldToEndButton
        key={holdKey}
        disabled={endPending || (timeUp && !timeUpHold) || (controlsDisabled && pauseView !== "syncing")}
        ending={endPending || (view.autoEndPending && !timeUpHold)}
        onEnd={onEnd}
      />
    </View>
  );
  let bar: React.ReactNode;
  if (timeUp && runsClock && !timeUpHold) bar = <BarLine testID="live-opening-result" text={TIMEKEEPER_COPY["TKS-250"]} />;
  else if (!runsClock) bar = opponentEnded ? null : (controlsStrip ?? null);
  else
    bar = (
      <View testID={mirrored ? "live-thumb-bar-left" : "live-thumb-bar"} style={{ height: BROADCAST_SIZE.controls, flexDirection: "row", gap: 12 }}>
        {mirrored ? pause : hold}
        {mirrored ? hold : pause}
      </View>
    );

  return (
    <View testID="live-timekeeper-screen" pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <StatusBar style="light" />
      <View
        testID="live-band"
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 16,
          paddingBottom: 10,
          backgroundColor: BROADCAST.slab,
          borderBottomWidth: 1,
          borderBottomColor: ruled ? BROADCAST.amber : BROADCAST.glassBorder,
        }}
      >
        <View style={{ height: BROADCAST_SIZE.tally, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flex: 1, alignItems: "flex-start" }}>{tally}</View>
          <BandState pauseView={pauseView} timeUp={timeUp} ended={!!opponentEnded} />
          <View style={{ flex: 1, flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>{hudExtra}</View>
        </View>
        <BandClock
          timeUp={timeUp && !opponentEnded}
          formatted={opponentEnded ? opponentEnded.finalFormatted : formatElapsed(Math.min(elapsed, durationSeconds))}
          seconds={opponentEnded ? durationSeconds - opponentEnded.finalRemaining : elapsed}
          durationFormatted={durationFormatted}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <BandName testID="live-name-left" text={leftName} align="left" />
          <Text className="font-mono-medium" style={[LABEL, { letterSpacing: TRACKING["caps-l"], color: BROADCAST.dim62 }, TABULAR]}>
            {TIMEKEEPER_COPY["TKS-169"]({ mm: durationFormatted })}
          </Text>
          <BandName testID="live-name-right" text={rightName} align="right" />
        </View>
      </View>
      {strip}
      <View pointerEvents="box-none" style={{ paddingHorizontal: 16, paddingTop: 12, gap: 12 }}>
        {opponentEnded ? null : banner}
        {ended}
      </View>
      {/* The clean middle: nothing over the athletes, and it takes no touch (REVIEW-3 #7). */}
      <View testID="live-clean-middle" pointerEvents={view.unavailable && !hideNoVideoPlate ? "box-none" : "none"} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        {view.unavailable && !hideNoVideoPlate ? (
          <NoVideoPlate variant={view.unavailable} practice={false} onAllowCamera={() => void recorder.requestPermission()} />
        ) : null}
      </View>
      <View pointerEvents="box-none" style={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
        {bar}
      </View>
    </View>
  );
}

/** The amber strip under the band (P-TKS-06 frames 3, 4 and 6): amber text and an amber rule, never a solid fill (C10). */
function stripFor(pauseView: PauseView, timeUp: boolean): React.ReactNode {
  if (pauseView === "paused") return <AmberStrip testID="live-strip-paused" title={STRIP_COPY.paused.right ?? ""} />;
  if (pauseView === "not_synced")
    return <AmberStrip testID="live-strip-not-synced" title={TIMEKEEPER_COPY["TKS-246"]} body={TIMEKEEPER_COPY["TKS-247"]} />;
  if (pauseView === "refused_time_up" && timeUp)
    return <AmberStrip testID="live-strip-pause-refused" title={TIMEKEEPER_COPY["TKS-251"]} body={TIMEKEEPER_COPY["TKS-252"]} />;
  return null;
}

function AmberStrip({ testID, title, body }: { testID: string; title: string; body?: string }) {
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={{ paddingVertical: 8, paddingHorizontal: 12, gap: 4, backgroundColor: BROADCAST.slab, borderLeftWidth: 2, borderLeftColor: BROADCAST.amber }}
    >
      <Text className="font-mono-bold" style={[LABEL, { letterSpacing: TRACKING["caps-l"], color: BROADCAST.amber }, TABULAR]}>
        {title}
      </Text>
      {body ? (
        <Text className="font-body" style={[typeStep("small"), { color: BROADCAST.body72 }]}>
          {body}
        </Text>
      ) : null}
    </View>
  );
}

/** The band's state word: LIVE (the shipped pill), PAUSED · SYNCING, PAUSED, TIME UP; amber text only. */
function BandState({ pauseView, timeUp, ended }: { pauseView: PauseView; timeUp: boolean; ended: boolean }) {
  let word: string | null = null;
  if (ended) word = null;
  else if (timeUp) word = TIMEKEEPER_COPY["TKS-248"];
  else if (pauseView === "syncing") word = TIMEKEEPER_COPY["TKS-242"];
  else if (pauseView === "paused") word = STRIP_COPY.paused.left;
  return (
    <View testID={`live-band-state-${ended ? "ended" : timeUp ? "time-up" : pauseView}`} style={{ alignItems: "center" }}>
      {word == null ? (
        ended ? null : <LivePill label="LIVE" onDark pace="fixed" />
      ) : (
        <Text className="font-mono-bold" style={[LABEL, { letterSpacing: TRACKING["caps-xl"], color: BROADCAST.amber }, TABULAR]}>
          {word}
        </Text>
      )}
    </View>
  );
}

function BandName({ testID, text, align }: { testID: string; text: string; align: "left" | "right" }) {
  return (
    <Text
      testID={testID}
      numberOfLines={1}
      className="font-mono-bold uppercase"
      style={[LABEL, { flex: 1, textAlign: align, letterSpacing: TRACKING["caps-l"], color: BROADCAST.inkDark }, TABULAR]}
    >
      {text}
    </Text>
  );
}

/**
 * The clock, 88 px mono digits that never change color; at time up the TIME
 * moment takes its place: TIME in amber (Bebas, 88 px) slams from 1.2x and
 * lands in 180 ms, once (Reduce Motion: shown still). No haptic here: the end
 * that follows buzzes once (`LiveStep`).
 */
function BandClock({ timeUp, formatted, seconds, durationFormatted }: { timeUp: boolean; formatted: string; seconds: number; durationFormatted: string }) {
  const reduceMotion = useReduceMotion();
  const scale = useSharedValue(1);
  const slammedRef = React.useRef(false);
  React.useEffect(() => {
    if (!timeUp || slammedRef.current) return;
    slammedRef.current = true;
    if (reduceMotion) return;
    scale.value = TIME_SLAM_FROM_SCALE;
    scale.value = withTiming(1, { duration: TIME_SLAM_MS, easing: Easing.out(Easing.quad) });
  }, [timeUp, reduceMotion, scale]);
  const slam = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  if (timeUp) {
    return (
      <Animated.View testID="live-time-moment" style={[{ alignItems: "center" }, slam]}>
        <Text
          testID="live-timer"
          accessibilityRole="timer"
          accessibilityLabel={TIMEKEEPER_COPY["TKS-A060"]}
          className="font-display"
          style={{ ...CLOCK, color: BROADCAST.amber }}
        >
          {STRIP_COPY.timeup.left}
        </Text>
      </Animated.View>
    );
  }
  return (
    <View style={{ alignItems: "center" }}>
      <Text
        testID="live-timer"
        accessibilityRole="timer"
        accessibilityLabel={`${spokenDuration(seconds)}, ${TIMEKEEPER_COPY["TKS-169"]({ mm: durationFormatted })}`}
        className="font-mono-bold"
        style={[{ ...CLOCK, color: BROADCAST.inkDark }, TABULAR]}
      >
        {formatted}
      </Text>
    </View>
  );
}

function BarLine({ testID, text }: { testID: string; text: string }) {
  return (
    <View testID={testID} style={{ height: BROADCAST_SIZE.controls, alignItems: "center", justifyContent: "center" }}>
      <Text className="font-mono-bold" style={[typeStep("caption"), { letterSpacing: TRACKING["caps-xl"], color: BROADCAST.body72 }, TABULAR]}>
        {text}
      </Text>
    </View>
  );
}
