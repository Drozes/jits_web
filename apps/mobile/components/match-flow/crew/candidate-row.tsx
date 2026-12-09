import * as React from "react";
import { Text, View } from "react-native";
import { LivePill } from "@/components/ui/elo-system";
import { StatePressable } from "@/components/ui/state-pressable";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { shortName } from "@/lib/match-flow/short-name";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { InitialsBlock, Mono } from "../fight/fight-ui";
import type { RelationLines } from "./crew-view";

export interface PersonLinesProps {
  name: string;
  lines: RelationLines;
  testID: string;
}

/**
 * A person's name and the lines under it (P-TKS-01 rows): the full name,
 * then ON THE MAT or OFFLINE, then one relation tag, all mono caps in
 * `ink-3`; NOT NEARBY is a boxed neutral tag (Round 4 D: never amber). No
 * rating anywhere (X-02).
 */
export function PersonLines({ name, lines, testID }: PersonLinesProps) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Text testID={`${testID}-name`} numberOfLines={1} className="font-heading" style={[typeStep("callout"), { color: p.text }]}>
        {shortName(name)}
      </Text>
      {lines.location ? (
        <Mono testID={`${testID}-location`} size="micro" color={p.text3} numberOfLines={1}>
          {lines.location.toUpperCase()}
        </Mono>
      ) : null}
      {lines.relation ? (
        <Mono testID={`${testID}-relation`} size="micro" color={p.text3} numberOfLines={2}>
          {lines.relation.toUpperCase()}
        </Mono>
      ) : null}
      {lines.notNearby ? (
        <View
          testID={`${testID}-not-nearby`}
          style={{ alignSelf: "flex-start", marginTop: 2, paddingHorizontal: 5, paddingVertical: 1, borderWidth: 1, borderColor: p.strong, borderRadius: FIGHT_RADIUS.tag }}
        >
          <Mono size="micro" color={p.text2}>
            {C["TKS-038"]}
          </Mono>
        </View>
      ) : null}
    </View>
  );
}

export interface CandidateRowProps {
  athleteId: string;
  displayName: string;
  lines: RelationLines;
  isLive: boolean;
  /** The tick's order among the picks (1, 2, 3), or null when not picked. */
  order: number | null;
  /** No tick now (no room left, or a press in flight). */
  disabled: boolean;
  /** Search only: they are timekeeping or running another match (shipped TK-P8, TK-P9). */
  busyAs?: "timekeeper" | "competitor" | null;
  onToggle: () => void;
}

/**
 * One person the athletes may pick (P-TKS-01 frame 2): initials, name and
 * lines, the LIVE pill while they are on the mat, and the tick box with the
 * pick's order. The tick is the selection style (`surface-4`, strong
 * hairline, ink number), never Signal Red. Its accessibility label is
 * "Queue {name}" (deck TKS-A004) with the checked state.
 */
export function CandidateRow({ athleteId, displayName, lines, isLive, order, disabled, busyAs = null, onToggle }: CandidateRowProps) {
  const p = usePalette();
  const id = `crew-candidate-${athleteId}`;
  const picked = order != null;
  return (
    <View testID={id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, backgroundColor: p.plate, borderRadius: FIGHT_RADIUS.plate }}>
      <InitialsBlock name={displayName} size={32} fontSize="caption" maxFontSizeMultiplier={1} />
      <PersonLines name={displayName} lines={lines} testID={id} />
      {isLive ? <LivePill /> : null}
      {busyAs ? (
        <View style={{ maxWidth: 120 }} testID={`${id}-busy`}>
          <Mono bold spacing="caps" color={p.amber}>
            {busyAs === "competitor" ? C["TK-P9"] : C["TK-P8"]}
          </Mono>
        </View>
      ) : (
        <StatePressable
          testID={`crew-pick-${athleteId}`}
          accessibilityRole="checkbox"
          accessibilityLabel={C["TKS-A004"]({ timekeeper: shortName(displayName) })}
          accessibilityState={{ checked: picked, disabled: disabled && !picked }}
          disabled={disabled && !picked}
          hitSlop={10}
          onPress={onToggle}
          className={picked ? "bg-surface-4 border-hairline-strong" : "bg-surface-3 border-hairline-strong"}
          style={({ pressed }) => ({
            width: 24,
            height: 24,
            borderWidth: 1,
            borderRadius: FIGHT_RADIUS.tag,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed || (disabled && !picked) ? 0.5 : 1,
          })}
        >
          {picked ? (
            <Mono bold size="small" spacing="normal" color={p.text}>
              {String(order)}
            </Mono>
          ) : null}
        </StatePressable>
      )}
    </View>
  );
}
