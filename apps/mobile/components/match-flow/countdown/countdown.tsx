import * as React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { duration, easing, moment, useReduceMotion } from "@/lib/motion";
// The match-flow name for the one haptics vocabulary (same object as
// `haptics` in @/lib/motion), so the match-flow suites' mocks intercept it.
import { matchHaptics } from "@/lib/match-flow/use-haptics";
import { ON_MEDIA } from "@/lib/theme/palette";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { TYPE_SCALE, typeSize } from "@/lib/typography";
import { Mono } from "../fight/fight-ui";
import { FaceoffChip, type FaceoffAthlete } from "../faceoff/faceoff-top";

/** 3, 2, 1: the countdown runs this long from the server's `started_at`. */
export const COUNTDOWN_MS = 3_000;
/** The caption under the bar: both phones count down together. */
export const COUNTDOWN_CAPTION = "SYNCED TO SERVER CLOCK · BOTH PHONES";
const EASE = easing.brandOut;
/** Countdown slam: each numeral (and GO) drops in from this scale... */
export const SLAM_FROM_SCALE = 1.6;
/** ...and lands in about this long, with a small ease-out back overshoot. */
export const SLAM_MS = 140;
const SLAM_EASE = Easing.out(Easing.back(1.7));

/**
 * Now on the countdown's clock: `now()` when the stage gives one (timekeeper
 * mode's server estimate, `serverNow`, the live clock's own after GO;
 * holistic review NOTE-1), else the device clock, the shipped countdown.
 */
export function countdownNow(now?: () => number): number {
  return now ? now() : Date.now();
}

/** The fraction of the countdown (`totalMs` long) still to run at `goAt`, seen at `nowMs`, 0 to 1. */
function fractionLeft(goAt: number, totalMs: number, nowMs: number): number {
  return Math.max(0, Math.min(1, (goAt - nowMs) / totalMs));
}

/**
 * The numeral showing `msLeft` before GO: 3, 2 or 1 for the shipped 3 s
 * countdown (0 once it is GO). `capSeconds` is the countdown's length, so a
 * 10 s countdown (an own-weight two-athlete match in which a phone films,
 * CONTRACT.md part 2 section 7) slams 10 down to 1.
 */
export function countdownNumeral(msLeft: number, capSeconds: number = COUNTDOWN_MS / 1000): number {
  if (msLeft <= 0) return 0;
  return Math.min(capSeconds, Math.ceil(msLeft / 1000));
}

interface CountdownProps {
  /**
   * Epoch ms of GO on the countdown's clock (`now`); null while the countdown's length is not
   * known yet (an own-weight two-athlete match whose state read has not
   * landed): the hold frame, with the header and the caption but no numeral,
   * no bar and no haptic (CONTRACT.md part 2 section 7.4, never a guess).
   */
  goAt: number | null;
  /** The whole countdown, ms: the bar's length and the numeral's cap. Default the shipped `COUNTDOWN_MS`. */
  totalMs?: number;
  /** A line above the caption (TKS-176 `SET YOUR PHONE DOWN FACING THE MAT`, the long countdown only); absent, none. */
  line?: string;
  /** The matchup over the numeral (TKS-174 `{A} VS {B}`, P-TKS-03 frame 7, the long countdown only); absent, none. */
  header?: string;
  /**
   * Drawn in the athlete chip's place: the timekeeper-mode plate with names
   * only (no rating, no weight, X-02, B-19). Absent: the shipped chip.
   */
  chip?: React.ReactNode;
  recording: boolean;
  me: FaceoffAthlete;
  opponent: FaceoffAthlete;
  /** The match's rated weights (from the challenge), lbs. */
  myWeight: number | null;
  opponentWeight: number | null;
  /**
   * The caption under the bar (timekeeper mode ARCHITECTURE 2.3). Default
   * `COUNTDOWN_CAPTION`, the two-athlete one.
   */
  caption?: string;
  /**
   * The clock `goAt` is on (`countdownNow`): the server estimate in timekeeper
   * mode. Absent, the device clock, as shipped.
   */
  now?: () => number;
}

/**
 * Numeral size: `display-240` in portrait, scaled to the window height when
 * short, never below `display-96` (the scale's countdown minimum).
 */
export function numeralSize(windowHeight: number): number {
  const max = TYPE_SCALE["display-240"].fontSize;
  const min = TYPE_SCALE["display-96"].fontSize;
  return Math.max(min, Math.min(max, Math.round(windowHeight * 0.55)));
}

/**
 * The 3-2-1 before the clock, full screen over the camera preview (the
 * wizard's camera is already full screen underneath on the live step). Both
 * phones time it from the server's `started_at`, so they reach GO together;
 * the recorder (when opted in) arms at GO, when the live step mounts.
 * Countdown slam (Motion Rule registry): each numeral drops in from 1.6x
 * and lands, a Signal Red bar drains across the bottom to GO, and each
 * numeral fires one `countdownTick` (GO's `countdownGo` is fired by
 * `LiveStage`). Reduce Motion crossfades the numerals (no slam); the bar
 * still drains and the haptics are kept. Over the camera it is dark in both app themes (ON_MEDIA).
 */
export function Countdown({
  goAt,
  totalMs = COUNTDOWN_MS,
  line,
  header,
  chip,
  recording,
  me,
  opponent,
  myWeight,
  opponentWeight,
  caption = COUNTDOWN_CAPTION,
  now,
}: CountdownProps) {
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const landscape = window.width > window.height;
  const reduceMotion = useReduceMotion();
  // Re-render only when the numeral changes (a timer to the next second
  // boundary), not on a fast interval; the bar animates on the UI thread.
  const cap = Math.max(1, Math.round(totalMs / 1000));
  const [numeral, setNumeral] = React.useState(() => (goAt == null ? 0 : countdownNumeral(goAt - countdownNow(now), cap)));
  React.useEffect(() => {
    if (goAt == null) return;
    const left = goAt - countdownNow(now);
    const next = countdownNumeral(left, cap);
    if (next !== numeral) {
      setNumeral(next);
      return;
    }
    if (next === 0) return;
    const t = setTimeout(() => setNumeral(countdownNumeral(goAt - countdownNow(now), cap)), Math.max(1, left - (next - 1) * 1000));
    return () => clearTimeout(t);
  }, [goAt, numeral, cap, now]);

  // The Signal Red bar drains from full to empty over the whole countdown,
  // on the UI thread (scaleX from the left edge). It runs to GO exactly, so
  // it never changes when the match starts. It drains linearly under Reduce
  // Motion too: a progress fill tells the athlete the time left and is not
  // vestibular motion. The first frame is the true fraction left, so a
  // re-entry mid-countdown never paints a full bar first.
  const remaining = useSharedValue(goAt == null ? 1 : fractionLeft(goAt, totalMs, countdownNow(now)));
  React.useEffect(() => {
    if (goAt == null) return;
    const at = countdownNow(now);
    const left = Math.max(0, goAt - at);
    remaining.value = fractionLeft(goAt, totalMs, at);
    remaining.value = withTiming(0, { duration: left, easing: easing.linear });
  }, [goAt, totalMs, remaining, now]);
  const barStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: remaining.value }] }));

  // Countdown slam: each NEW numeral drops in from 1.6x and lands, with one
  // `countdownTick`. Keyed on the numeral, so a re-render with the same
  // numeral neither replays the slam nor buzzes again. Reduce Motion: the
  // numerals crossfade (the outgoing one fades out over the incoming one),
  // haptics kept.
  // The first numeral's first frame is already the start of its slam, so it
  // never paints once at rest before jumping to 1.6x.
  const slamFirst = !reduceMotion && numeral > 0;
  const scale = useSharedValue(slamFirst ? SLAM_FROM_SCALE : 1);
  const opacity = useSharedValue(slamFirst ? 0 : 1);
  const outOpacity = useSharedValue(0);
  const lastRef = React.useRef<number | null>(null);
  // Reduce Motion only: the numeral being replaced, held in state for the
  // whole crossfade (cleared after `duration.fast`), so a parent re-render
  // mid-fade cannot cut it short.
  const [outgoing, setOutgoing] = React.useState<number | null>(null);
  const outgoingTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (outgoingTimer.current) clearTimeout(outgoingTimer.current);
    },
    [],
  );
  React.useEffect(() => {
    if (numeral === 0 || lastRef.current === numeral) return;
    const previous = lastRef.current;
    lastRef.current = numeral;
    void matchHaptics.countdownTick();
    if (reduceMotion) {
      scale.value = 1;
      if (previous !== null) {
        opacity.value = 0;
        outOpacity.value = 1;
        opacity.value = withTiming(1, { duration: duration.fast, easing: EASE });
        outOpacity.value = withTiming(0, { duration: duration.fast, easing: EASE });
        setOutgoing(previous);
        if (outgoingTimer.current) clearTimeout(outgoingTimer.current);
        outgoingTimer.current = setTimeout(() => {
          outgoingTimer.current = null;
          setOutgoing(null);
        }, duration.fast);
      } else {
        opacity.value = 1;
        outOpacity.value = 0;
      }
      return;
    }
    outOpacity.value = 0;
    scale.value = SLAM_FROM_SCALE;
    opacity.value = 0;
    scale.value = withTiming(1, { duration: SLAM_MS, easing: SLAM_EASE });
    opacity.value = withTiming(1, { duration: duration.instant, easing: EASE });
  }, [numeral, reduceMotion, scale, opacity, outOpacity]);

  const numeralStyle = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  const outgoingStyle = useAnimatedStyle(() => ({ opacity: outOpacity.value }));
  const size = numeralSize(window.height);

  return (
    <View testID="match-countdown" style={StyleSheet.absoluteFill}>
      <StatusBar style="light" />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: ON_MEDIA.scrim }]} />
      <View style={{ position: "absolute", left: Math.max(16, insets.left), right: Math.max(16, insets.right), top: insets.top + 12, height: 28, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <View
          style={{ height: 28, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: recording ? ON_MEDIA.cta : ON_MEDIA.strong, borderRadius: FIGHT_RADIUS.tag, backgroundColor: ON_MEDIA.tag }}
        >
          <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: recording ? ON_MEDIA.red : ON_MEDIA.text3 }} />
          <Mono bold spacing="caps-l" color={recording ? ON_MEDIA.red : ON_MEDIA.text2}>
            {recording ? "REC ARMS AT GO" : "NOT RECORDING"}
          </Mono>
        </View>
      </View>
      {header && !landscape ? (
        <View pointerEvents="none" style={{ position: "absolute", left: 16, right: 16, top: insets.top + 56, alignItems: "center" }}>
          <Mono testID="countdown-header" bold spacing="caps-xl" color={ON_MEDIA.text}>
            {header}
          </Mono>
        </View>
      ) : null}
      <View
        accessible
        accessibilityRole="timer"
        accessibilityLabel={goAt == null ? undefined : numeral > 0 ? `Match starts in ${numeral}` : "Go"}
        style={{ flex: 1, alignItems: "center", justifyContent: "center" }}
      >
        {reduceMotion && outgoing !== null ? (
          <Animated.View testID="countdown-numeral-out" pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }, outgoingStyle]}>
            <Text testID="countdown-numeral-outgoing" className="font-display" style={{ fontSize: size, lineHeight: size, color: ON_MEDIA.white }}>
              {outgoing > 0 ? String(outgoing) : ""}
            </Text>
          </Animated.View>
        ) : null}
        <Animated.View testID="countdown-numeral-slam" style={numeralStyle}>
          <Text testID="countdown-numeral" className="font-display" style={{ fontSize: size, lineHeight: size, color: ON_MEDIA.white }}>
            {numeral > 0 ? String(numeral) : ""}
          </Text>
        </Animated.View>
      </View>
      <View
        style={{
          position: "absolute",
          left: Math.max(48, insets.left + 16),
          right: Math.max(48, insets.right + 16),
          bottom: landscape ? Math.max(insets.bottom, 16) + 12 : insets.bottom + 132,
          alignItems: "center",
          gap: 12,
        }}
      >
        {goAt == null ? null : (
          <View style={{ width: "100%", height: 3, backgroundColor: ON_MEDIA.track }}>
            <Animated.View testID="countdown-progress" style={[{ width: "100%", height: 3, backgroundColor: ON_MEDIA.cta, transformOrigin: "left" }, barStyle]} />
          </View>
        )}
        {line && !landscape ? (
          <Mono testID="countdown-line" bold color={ON_MEDIA.text}>
            {line}
          </Mono>
        ) : null}
        {/* Landscape has no room under the numeral for the caption or the
            athlete chip; the numeral and the bar carry it there. */}
        {landscape ? null : <Mono color={ON_MEDIA.text2}>{caption}</Mono>}
      </View>
      {landscape ? null : (
        <View testID="countdown-chip" style={{ position: "absolute", left: 16, right: 16, bottom: Math.max(insets.bottom, 16) + 26 }}>
          {chip ?? <FaceoffChip me={me} opponent={opponent} myWeight={myWeight} opponentWeight={opponentWeight} height={56} onMedia />}
        </View>
      )}
    </View>
  );
}

/**
 * "GRAPPLE", the red GO, held briefly over the live screen at GO. It slams
 * in like the numerals (from 1.6x, landing in about 140 ms), then fades. The
 * `countdownGo` haptic is fired by `LiveStage` at GO, not here, so a remount
 * of this flash never buzzes. Reduce Motion: shown still, then removed.
 */
export function GoFlash() {
  const reduceMotion = useReduceMotion();
  const opacity = useSharedValue(1);
  const scale = useSharedValue(reduceMotion ? 1 : SLAM_FROM_SCALE);
  React.useEffect(() => {
    if (reduceMotion) return;
    scale.value = withTiming(1, { duration: SLAM_MS, easing: SLAM_EASE });
    opacity.value = withTiming(0, { duration: moment.goFade, easing: easing.inQuad });
  }, [reduceMotion, opacity, scale]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
      <Animated.View testID="countdown-go-slam" style={style}>
        <Text
          testID="countdown-go"
          accessibilityLiveRegion="assertive"
          className="font-display"
          style={[typeSize("display-116"), { letterSpacing: 2, color: ON_MEDIA.red }]}
        >
          GRAPPLE
        </Text>
      </Animated.View>
    </View>
  );
}
