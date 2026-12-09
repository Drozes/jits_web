import * as React from "react";
import { Text, View } from "react-native";
import type { TimekeeperCandidateCard } from "@jits/shared/api/timekeeper";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { Mono } from "../fight/fight-ui";
import { CandidateRow } from "./candidate-row";
import { relationLines, type RelationContext, type ViewerCtx } from "./crew-view";

/** What every row of the lists needs from the step. */
export interface CandidateRowsState {
  ctx: ViewerCtx;
  /** The picked ids in tick order. */
  picked: readonly string[];
  /** How many may be picked now (the viewer's room). */
  limit: number;
  /** A press is in flight: no tick changes. */
  locked: boolean;
  onToggle: (c: TimekeeperCandidateCard) => void;
}

export interface CandidateSectionProps extends CandidateRowsState {
  testID: string;
  title: string;
  /** "UPDATES LIVE" at the right of HERE NOW. */
  right?: string;
  rows: TimekeeperCandidateCard[];
  /** The line in place of the rows when the section is empty (frame 6); null hides an empty section. */
  empty: string | null;
  context: RelationContext;
}

/** One section of the finder (RECENT TIMEKEEPERS, HERE NOW, FRIENDS, SEARCH RESULTS): its caps header, its rows or its empty line. */
export function CandidateSection({ testID, title, right, rows, empty, context, ...state }: CandidateSectionProps) {
  const p = usePalette();
  if (rows.length === 0 && empty == null) return null;
  return (
    <View testID={testID} style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Mono testID={`${testID}-header`} size="micro" color={p.text3}>
          {title.toUpperCase()}
        </Mono>
        {right ? (
          <Mono testID={`${testID}-right`} size="micro" color={p.text3}>
            {right.toUpperCase()}
          </Mono>
        ) : null}
      </View>
      {rows.length === 0 ? (
        <Text testID={`${testID}-empty`} className="font-body" style={[typeStep("body"), { color: p.text2, paddingVertical: 6 }]}>
          {empty}
        </Text>
      ) : (
        rows.map((c) => {
          const at = state.picked.indexOf(c.athleteId);
          return (
            <CandidateRow
              key={c.athleteId}
              athleteId={c.athleteId}
              displayName={c.displayName}
              isLive={c.isLive}
              lines={relationLines(
                { ...c, pickedBy: c.pickedBy, distanceBand: c.distanceBand, isLive: c.isLive },
                state.ctx,
                context,
              )}
              order={at >= 0 ? at + 1 : null}
              disabled={state.locked || state.picked.length >= state.limit}
              busyAs={c.busyAs}
              onToggle={() => state.onToggle(c)}
            />
          );
        })
      )}
    </View>
  );
}
