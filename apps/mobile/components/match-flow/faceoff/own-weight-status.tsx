import * as React from "react";
import { ActivityIndicator, View } from "react-native";
import { usePalette } from "@/lib/theme/palette";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { typeStep } from "@/lib/typography";
import type { StatusLine } from "@/lib/match-flow/own-weight-rules";
import { Mono } from "../fight/fight-ui";
import { Prose, TextLink } from "./own-weight-parts";

/**
 * The own-weight face-off's one status line (F03.1-m, TA-08), from
 * `statusLine`: mono caps (prose for the two shipped sentences), amber for a
 * blocker, the prose line under it, and in timekeeper mode the one swap,
 * "Ask someone else instead" (D-13). Always on screen, so the primary under
 * it never moves when the line appears.
 */
/** Two lines of the status line's tallest face (prose, 17 pt) plus its padding: a one- or two-line status keeps one height (VISUAL-CONFORMANCE m-10). */
export const OWN_WEIGHT_STATUS_MIN_HEIGHT = typeStep("body").lineHeight * 2 + 16;

export function OwnWeightStatus({ line, onSwap, swapBusy }: { line: StatusLine; onSwap: () => void; swapBusy: boolean }) {
  const p = usePalette();
  const color = line.amber ? p.amber : p.text2;
  return (
    <View testID="own-weight-status" style={{ minHeight: OWN_WEIGHT_STATUS_MIN_HEIGHT, alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 8 }}>
      {line.spinner ? <ActivityIndicator color={p.text2} /> : null}
      {line.prose ? (
        <Prose testID={`own-weight-status-${line.kind}`}>{line.text}</Prose>
      ) : (
        <Mono testID={`own-weight-status-${line.kind}`} bold={line.amber} color={color}>
          {line.text}
        </Mono>
      )}
      {line.sub ? <Prose testID="own-weight-status-sub">{line.sub}</Prose> : null}
      {line.swap ? (
        <TextLink
          testID="own-weight-swap"
          label={TIMEKEEPER_COPY["TKS-076"]}
          disabled={swapBusy}
          onPress={onSwap}
        />
      ) : null}
    </View>
  );
}
