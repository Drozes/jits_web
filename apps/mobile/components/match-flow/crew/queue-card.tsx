import * as React from "react";
import { Text, View } from "react-native";
import type { QueueRow } from "@jits/shared/api/timekeeper";
import { Button } from "@/components/ui/elo-system/button";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { formatCountdown, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { shortName } from "@/lib/match-flow/short-name";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { InitialsBlock, Mono } from "../fight/fight-ui";
import { PersonLines } from "./candidate-row";
import { markWords, queueMark, relationLines, rowSide, type QueueMark, type QueueRoom, type ViewerCtx } from "./crew-view";
import { useSecondsLeft } from "./use-seconds-left";

/** A pending mark (SENT, SEEN, STANDBY) is amber: a dot and the word, never a fill behind text. */
const PENDING: ReadonlySet<QueueMark["kind"]> = new Set(["sent", "seen", "standby"]);

function MarkClock({ at, testID }: { at: string | null; testID: string }) {
  const p = usePalette();
  const s = useSecondsLeft(at);
  if (s == null) return null;
  return (
    <Mono testID={testID} bold size="micro" spacing="normal" color={p.amber}>
      {formatCountdown(s)}
    </Mono>
  );
}

export interface QueueRowViewProps {
  row: QueueRow;
  mark: QueueMark;
  ctx: ViewerCtx;
  askingAgain: boolean;
  locked: boolean;
  onAskAgain: (athleteId: string) => void;
}

/**
 * One row of the queue (P-TKS-01 frames 3, 3b, 4, 5): its position, the
 * person and their tags from this side, and the mark: QUEUED, SENT or SEEN
 * with the 1:00 counting down (amber), SAID NO, NO ANSWER with its one "Ask
 * again" (B-49), STANDBY.
 */
export function QueueRowView({ row, mark, ctx, askingAgain, locked, onAskAgain }: QueueRowViewProps) {
  const p = usePalette();
  const id = `crew-queue-${row.athleteId}`;
  const pending = PENDING.has(mark.kind);
  const color = pending ? p.amber : p.text3;
  const lines = relationLines({ ...row, pickedBy: rowSide(row, ctx) }, ctx, "queue");
  return (
    <View testID={id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 }}>
      <Mono size="small" spacing="normal" color={p.text3}>
        {String(row.position)}
      </Mono>
      <InitialsBlock name={row.displayName} size={28} fontSize="micro" maxFontSizeMultiplier={1} />
      <PersonLines name={row.displayName} lines={lines} testID={id} />
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          {pending ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: p.amber }} /> : null}
          <Mono testID={`${id}-mark`} bold size="micro" color={color}>
            {markWords(mark).toUpperCase()}
          </Mono>
        </View>
        {mark.kind === "sent" || mark.kind === "seen" ? <MarkClock at={mark.at} testID={`${id}-clock`} /> : null}
        {mark.kind === "no_answer" && mark.askAgain ? (
          <Button
            testID={`${id}-ask-again`}
            variant="secondary"
            height={32}
            label={C["TKS-064"]}
            accessibilityLabel={C["TKS-A015"]({ bench: shortName(row.displayName) })}
            busy={askingAgain}
            disabled={locked && !askingAgain}
            onPress={() => onAskAgain(row.athleteId)}
          />
        ) : null}
      </View>
    </View>
  );
}

export interface QueueCardProps {
  rows: QueueRow[];
  all: QueueRow[];
  room: QueueRoom;
  summary: string | null;
  ctx: ViewerCtx;
  askingAgain: string | null;
  locked: boolean;
  onAskAgain: (athleteId: string) => void;
  /** "Next up" (frame 4) instead of "Asking one at a time". */
  title?: string;
}

/**
 * The queue card (P-TKS-01 frame 3): "Asking one at a time", its line, and
 * the rows in order. Pending, so the attention (amber) rule on its edge,
 * never a fill.
 */
export function QueueCard({ rows, all, room, summary, ctx, askingAgain, locked, onAskAgain, title = C["TKS-049"] }: QueueCardProps) {
  const p = usePalette();
  return (
    <View
      testID="crew-queue"
      accessibilityLabel={C["TKS-A014"]}
      style={{ gap: 6, padding: 14, backgroundColor: p.plate, borderTopWidth: 2, borderTopColor: p.amber, borderRadius: FIGHT_RADIUS.plate }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: p.amber }} />
        <Text testID="crew-queue-title" className="font-heading" style={[typeStep("callout"), { color: p.text }]}>
          {title}
        </Text>
      </View>
      {summary ? (
        <Text testID="crew-queue-summary" className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
          {summary}
        </Text>
      ) : null}
      {rows.map((r) => {
        const mark = queueMark(r, all, room);
        return mark ? (
          <QueueRowView
            key={r.entryId}
            row={r}
            mark={mark}
            ctx={ctx}
            askingAgain={askingAgain === r.athleteId}
            locked={locked}
            onAskAgain={onAskAgain}
          />
        ) : null;
      })}
    </View>
  );
}
