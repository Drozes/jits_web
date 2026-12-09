import * as React from "react";
import { Text, View } from "react-native";
import { ON_MEDIA, usePalette } from "@/lib/theme/palette";
import { TRACKING, TABULAR, typeStep } from "@/lib/typography";
import { shortName } from "@/lib/match-flow/short-name";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { InitialsBlock, Mono } from "../fight/fight-ui";

/**
 * The VS plate (CONTRACT.md part 2 section 6.1; boards P-TKS-01 to P-TKS-05):
 * the two athletes side by side, the red VS between them (and the viewer's
 * red side rule, on an athlete's own phone only), and, in timekeeper
 * mode, the seat footer inside the plate. One component for the own-weight
 * face-off (slice B, "big"), the asked person's sheet and the finder (slice
 * A, "compact") and the countdown (slice C, `tone="on-media"`). It draws only
 * what it is given: a weight line when `weightLbs` is set, a tag, a
 * readiness line, and the rating slot (PM-TKS-24) that timekeeper mode never
 * fills (X-02). Brand rules: no shadow, sharp corners, numbers in mono with
 * tabular figures, amber as text, mark and rule only.
 */

export type VsPlateSize = "big" | "compact";
export type PlateReadiness = "ready" | "not_ready";

export interface VsPlateAthlete {
  athleteId: string;
  /** The full display name; the plate draws the short name and truncates it first when space runs out. */
  displayName: string;
  /** Rated weight, lbs, drawn "{w} LBS" with formatLbs (one decimal, PM-TKS-38); null draws "-- LBS"; undefined draws no weight line. */
  weightLbs?: number | null;
  /** The small caps line under the name ("OPPONENT"); undefined draws none. */
  tag?: string;
  /** Readiness inside the plate; undefined draws no readiness line. */
  readiness?: PlateReadiness;
  /** PM-TKS-24 rating slot ("ELO {n}" or "UNRATED"). Only the own-weight two-athlete face-off and its countdown fill it; timekeeper mode never does (X-02). */
  rating?: { elo: number | null };
}

export interface VsPlateProps {
  size: VsPlateSize;
  /** The viewer on an athlete's phone; the challenger on every other phone. */
  left: VsPlateAthlete;
  right: VsPlateAthlete;
  /** Inside the plate, under both athletes (a slot, never a negative margin): the seat footer, or nothing. */
  footer?: React.ReactNode;
  /** "on-media" over the camera (the countdown), with the ON_MEDIA chip tokens. */
  tone?: "themed" | "on-media";
  /**
   * The viewer is one of the two athletes, so `left` is them: the plate marks
   * their side with the red rule. Default false: on the asked person's and
   * the timekeeper's phones no side is marked (orchestrator ruling after
   * REVIEW-FOUNDATION-r1 N8).
   */
  viewerIsAthlete?: boolean;
  testID?: string;
}

export type SeatMark = "ready" | "not_ready" | "away";

export interface VsPlateSeatFooterProps {
  /** "TIMED BY" plus the timekeeper's short name, which truncates first. */
  timekeeperName: string;
  /** AWAY and NOT READY carry distinct marks (X-03): amber is text, icon and rule only, never a fill. */
  state: SeatMark;
  testID?: string;
}

/** One decimal always ("173.0"), for every new surface (PM-TKS-38). The shipped weightText (`faceoff-top.tsx`) stays for the legacy face-off. */
export function formatLbs(lbs: number): string {
  return (Math.round(lbs * 10) / 10).toFixed(1);
}

/** The words of a readiness or seat mark, from the deck (TK-K4 READY, TK-K3 NOT READY, TKS-163 AWAY; PM-TKS-88 m-1). */
const MARK_WORDS: Record<SeatMark, string> = {
  ready: TIMEKEEPER_COPY["TK-K4"],
  not_ready: TIMEKEEPER_COPY["TK-K3"],
  away: TIMEKEEPER_COPY["TKS-163"],
};

/** The seat footer's group label per mark (TKS-A040, TKS-A034, TKS-A042). */
const SEAT_LABEL: Record<SeatMark, (p: { timekeeper: string }) => string> = {
  ready: TIMEKEEPER_COPY["TKS-A040"],
  not_ready: TIMEKEEPER_COPY["TKS-A034"],
  away: TIMEKEEPER_COPY["TKS-A042"],
};

interface Inks {
  text: string;
  text2: string;
  text3: string;
  amber: string;
  ground: string;
  rule: string;
  red: string;
}

function useInks(tone: "themed" | "on-media"): Inks {
  const p = usePalette();
  return tone === "on-media"
    ? { text: ON_MEDIA.text, text2: ON_MEDIA.text2, text3: ON_MEDIA.text3, amber: ON_MEDIA.amber, ground: ON_MEDIA.badge, rule: ON_MEDIA.strong, red: ON_MEDIA.red }
    : { text: p.text, text2: p.text2, text3: p.text3, amber: p.amber, ground: p.plate, rule: p.hairline, red: p.red };
}

/**
 * A readiness or seat mark: READY an ink dot, NOT READY an amber dot, AWAY an
 * amber ring (a different shape, so the two amber states never read alike
 * without colour, X-03). The words are the accessible text.
 */
function Mark({ mark, inks, testID }: { mark: SeatMark; inks: Inks; testID?: string }) {
  const amber = mark !== "ready";
  const color = amber ? inks.amber : inks.text;
  return (
    <View testID={testID} accessible accessibilityRole="text" accessibilityLabel={MARK_WORDS[mark]} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View
        style={{
          width: 6,
          height: 6,
          borderRadius: 3,
          ...(mark === "away" ? { borderWidth: 1, borderColor: color } : { backgroundColor: color }),
        }}
      />
      <Mono bold size="micro" spacing="caps" color={color} maxFontSizeMultiplier={1.3}>
        {MARK_WORDS[mark]}
      </Mono>
    </View>
  );
}

function Side({ a, align, size, inks, testID }: { a: VsPlateAthlete; align: "left" | "right"; size: VsPlateSize; inks: Inks; testID: string }) {
  const big = size === "big";
  const end = align === "right";
  const block = big ? 36 : 28;
  return (
    <View testID={testID} style={{ flex: 1, minWidth: 0, flexDirection: end ? "row-reverse" : "row", alignItems: "center", gap: 10 }}>
      <InitialsBlock name={a.displayName} size={block} fontSize="caption" maxFontSizeMultiplier={1} />
      <View style={{ flex: 1, minWidth: 0, gap: 4, alignItems: end ? "flex-end" : "flex-start" }}>
        <Text
          testID={`${testID}-name`}
          numberOfLines={1}
          className="font-heading uppercase"
          maxFontSizeMultiplier={1.3}
          style={[typeStep(big ? "subhead" : "body"), { letterSpacing: TRACKING.loose, color: inks.text, maxWidth: "100%" }]}
        >
          {shortName(a.displayName)}
        </Text>
        {a.weightLbs !== undefined ? (
          <Text testID={`${testID}-weight`} numberOfLines={1} className="font-mono-medium" style={[typeStep("caption"), { color: inks.text2 }, TABULAR]}>
            {a.weightLbs != null ? `${formatLbs(a.weightLbs)} LBS` : "-- LBS"}
          </Text>
        ) : null}
        {a.tag ? (
          <Mono testID={`${testID}-tag`} size="micro" color={inks.text3}>
            {a.tag}
          </Mono>
        ) : null}
        {a.rating ? (
          <Mono testID={`${testID}-rating`} size="micro" color={inks.text2}>
            {a.rating.elo != null ? `ELO ${a.rating.elo}` : "UNRATED"}
          </Mono>
        ) : null}
        {a.readiness ? <Mark mark={a.readiness} inks={inks} testID={`${testID}-readiness`} /> : null}
      </View>
    </View>
  );
}

export function VsPlate({
  size,
  left,
  right,
  footer,
  tone = "themed",
  viewerIsAthlete = false,
  testID = "vs-plate",
}: VsPlateProps): React.ReactElement {
  const inks = useInks(tone);
  const big = size === "big";
  return (
    <View testID={testID} style={{ backgroundColor: inks.ground, borderRadius: FIGHT_RADIUS.plate, overflow: "hidden" }}>
      <View style={{ minHeight: big ? 96 : 64, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: big ? 14 : 10, gap: 8 }}>
        {/* Your side's red rule (brand chrome next to the VS, as the shipped fight card), only on an athlete's own phone. */}
        {viewerIsAthlete ? (
          <View testID={`${testID}-your-side`} style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: 3, backgroundColor: inks.red }} />
        ) : null}
        <Side a={left} align="left" size={size} inks={inks} testID={`${testID}-left`} />
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: big ? 48 : 32, alignItems: "center" }}>
          <Text className="font-display" style={[typeStep(big ? "headline-2xl" : "headline"), { color: inks.red }]}>
            VS
          </Text>
        </View>
        <Side a={right} align="right" size={size} inks={inks} testID={`${testID}-right`} />
      </View>
      {footer ? <View style={{ borderTopWidth: 1, borderTopColor: inks.rule }}>{footer}</View> : null}
    </View>
  );
}

/** The seat footer inside the plate: "TIMED BY" and the timekeeper's short name, then their mark (P-TKS-03 frame 1). */
export function VsPlateSeatFooter({ timekeeperName, state, testID = "vs-plate-seat" }: VsPlateSeatFooterProps): React.ReactElement {
  const inks = useInks("themed");
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={SEAT_LABEL[state]({ timekeeper: timekeeperName })}
      style={{ height: 40, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12 }}
    >
      <InitialsBlock name={timekeeperName} size={24} fontSize="micro" maxFontSizeMultiplier={1} />
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 6, overflow: "hidden" }}>
        <Mono size="micro" color={inks.text3}>
          {TIMEKEEPER_COPY["TKS-133"]}
        </Mono>
        <Mono testID={`${testID}-name`} bold size="caption" spacing="caps" color={inks.text} numberOfLines={1}>
          {shortName(timekeeperName).toUpperCase()}
        </Mono>
      </View>
      <Mark mark={state} inks={inks} testID={`${testID}-mark`} />
    </View>
  );
}
