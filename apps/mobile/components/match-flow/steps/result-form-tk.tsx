import * as React from "react";
import { Text, View } from "react-native";
import { ChevronRight, Handshake, Search } from "lucide-react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { SelectCheck } from "@/components/ui/elo-system";
import { usePalette } from "@/lib/theme/palette";
import { TRACKING, typeSize, typeStep } from "@/lib/typography";
import { formatElapsed } from "@/lib/match-flow/format-elapsed";
import { SHIPPED_COPY, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { isTimeUp, outcomeTileTag, recordButtonLabel, tkCommonFinishes } from "@/lib/match-flow/result-tk-rules";
import type { ResultOutcome, ResultFormState, ResultSubmission } from "@/lib/match-flow/use-result-form";
import type { SubmissionType } from "@jits/shared/types/submission-type";
import { FIGHT_RADIUS, TABULAR } from "../fight/fight-tokens";
import { FightButton, Mono, shortName } from "../fight/fight-ui";
import { FinishTimeField, RESULT_FORM_WORDS, ResultFormHeader, type ResultAthlete } from "./result-form";
import { ResultFinishSheet } from "./result-finish-sheet";

export interface OutcomeTilesProps {
  /** The two athletes, challenger first: left tile and right tile, Draw between them. */
  athletes: readonly [ResultAthlete, ResultAthlete];
  outcome: ResultOutcome | null;
  /** The chosen winner's athlete id ("" when none). */
  winnerId: string;
  onPickWinner: (athleteId: string) => void;
  onPickDraw: () => void;
}

/**
 * WHO WON? (board P-TKS-07 frames 1, 2 and 10): three tiles, the challenger,
 * Draw and the opponent, each naming itself with the tag under it (WINNER on
 * the chosen tile, SELECT IF WON, NO WINNER; C7). Names only: no rating and no
 * weight on a timekeeper surface (B-19, X-02). A tap chooses; a tap on the
 * chosen tile keeps it. The tiles keep the shipped testIDs the harness taps
 * (`result-winner-<id>`, `result-outcome-draw`) and the shipped spoken names
 * ("{name} won", "Draw"). Exported for the timekeeper's edit form.
 */
export function OutcomeTiles({ athletes, outcome, winnerId, onPickWinner, onPickDraw }: OutcomeTilesProps) {
  const [left, right] = athletes;
  const pickedAthlete = (a: ResultAthlete) => outcome === "submission" && winnerId === a.athleteId;
  return (
    <View style={{ gap: 8 }}>
      <Mono bold size="caption">
        {C["TKS-255"]}
      </Mono>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <OutcomeTile
          testID={`result-winner-${left.athleteId}`}
          name={shortName(left.displayName)}
          a11y={SHIPPED_COPY.won(left.displayName)}
          kind="athlete"
          selected={pickedAthlete(left)}
          onPress={() => onPickWinner(left.athleteId)}
        />
        <OutcomeTile testID="result-outcome-draw" name={SHIPPED_COPY.draw} a11y={SHIPPED_COPY.draw} kind="draw" selected={outcome === "draw"} onPress={onPickDraw} />
        <OutcomeTile
          testID={`result-winner-${right.athleteId}`}
          name={shortName(right.displayName)}
          a11y={SHIPPED_COPY.won(right.displayName)}
          kind="athlete"
          selected={pickedAthlete(right)}
          onPress={() => onPickWinner(right.athleteId)}
        />
      </View>
    </View>
  );
}

function OutcomeTile(props: { testID: string; name: string; a11y: string; kind: "athlete" | "draw"; selected: boolean; onPress: () => void }) {
  const { testID, name, a11y, kind, selected, onPress } = props;
  const p = usePalette();
  return (
    <StatePressable
      dim
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 64,
        paddingVertical: 10,
        paddingHorizontal: 6,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        // The one selected treatment: plate-bright and the strong edge, never red.
        backgroundColor: selected ? p.panel : p.plate,
        borderWidth: 1,
        borderColor: selected ? p.strong : p.hairline,
        borderRadius: FIGHT_RADIUS.button,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {selected ? <SelectCheck size={14} color={p.text} /> : kind === "draw" ? <Handshake size={14} color={p.text2} /> : null}
        <Text numberOfLines={2} className="font-heading uppercase" style={[typeStep("callout"), { flexShrink: 1, textAlign: "center", letterSpacing: TRACKING.loose, color: p.text }]}>
          {name}
        </Text>
      </View>
      <Mono size="micro" color={selected ? p.text : p.text3}>
        {outcomeTileTag(kind, selected)}
      </Mono>
    </StatePressable>
  );
}

/** HOW DID IT END?: the eight chips, then Other finish, which opens the full list. */
/** The 8 common finish chips plus "Other finish" and its sheet (frames 1 and 3); the timekeeper's edit form reuses it. */
export function TkFinishPicker({ submissionTypes, value, onChange }: { submissionTypes: SubmissionType[]; value: string; onChange: (code: string) => void }) {
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const common = React.useMemo(() => tkCommonFinishes(submissionTypes), [submissionTypes]);
  const inGrid = common.some((t) => t.code === value);
  const elsewhere = inGrid ? undefined : submissionTypes.find((t) => t.code === value);
  return (
    <View style={{ gap: 8 }}>
      <Mono bold size="caption">
        {RESULT_FORM_WORDS.howDidItEnd}
      </Mono>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {common.map((t) => (
          <FinishChip key={t.code} type={t} selected={t.code === value} onPress={() => onChange(t.code)} />
        ))}
      </View>
      <OtherFinishRow chosen={elsewhere ?? null} onPress={() => setSheetOpen(true)} />
      <ResultFinishSheet visible={sheetOpen} submissionTypes={submissionTypes} value={value} onSelect={onChange} onClose={() => setSheetOpen(false)} />
    </View>
  );
}

function FinishChip({ type, selected, onPress }: { type: SubmissionType; selected: boolean; onPress: () => void }) {
  const p = usePalette();
  return (
    <StatePressable
      dim
      testID={`result-submission-${type.code}`}
      accessibilityRole="button"
      accessibilityLabel={type.display_name}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        width: "48.5%",
        minHeight: 44,
        paddingHorizontal: 10,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: selected ? p.panel : p.plate,
        borderWidth: 1,
        borderColor: selected ? p.strong : p.hairline,
        borderRadius: FIGHT_RADIUS.button,
      }}
    >
      <Text numberOfLines={2} className="font-heading" style={[typeStep("body"), { flex: 1, color: p.text }]}>
        {type.display_name}
      </Text>
      {selected ? <SelectCheck size={14} color={p.text} /> : null}
    </StatePressable>
  );
}

/** The Other finish row; a finish chosen from the full list shows here by its catalogue name. */
function OtherFinishRow({ chosen, onPress }: { chosen: SubmissionType | null; onPress: () => void }) {
  const p = usePalette();
  const selected = chosen != null;
  return (
    <StatePressable
      dim
      testID="result-other-finish"
      accessibilityRole="button"
      accessibilityLabel={C["TKS-A061"]}
      accessibilityValue={chosen ? { text: chosen.display_name } : undefined}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: selected ? p.panel : p.plate,
        borderWidth: 1,
        borderColor: p.strong,
        borderRadius: FIGHT_RADIUS.button,
      }}
    >
      <Search size={16} color={p.text2} />
      {chosen ? (
        <Text testID="result-other-finish-chosen" numberOfLines={1} className="font-heading" style={[typeStep("body"), { flex: 1, color: p.text }]}>
          {chosen.display_name}
        </Text>
      ) : (
        <Text numberOfLines={1} className="font-heading uppercase" style={[typeStep("body"), { flex: 1, letterSpacing: TRACKING.caps, color: p.text }]}>
          {C["TKS-269"]}
        </Text>
      )}
      {selected ? <SelectCheck size={14} color={p.text} /> : <ChevronRight size={16} color={p.text2} />}
    </StatePressable>
  );
}

/**
 * A draw: MATCH LENGTH and the clock. At time up (frame 2) the clock reads
 * FULL TIME and the line under it says why it is a draw; a draw recorded
 * before time up shows the clock it ended on and no line (not drawn on the
 * board; nothing in it is new copy).
 */
function DrawLength({ seconds, timeUp }: { seconds: number | null; timeUp: boolean }) {
  const p = usePalette();
  return (
    <View style={{ gap: 8 }}>
      <Mono bold size="caption">
        {C["TK-R7"]}
      </Mono>
      <View
        testID="result-match-length"
        style={{ minHeight: 56, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: p.plate, borderWidth: 1, borderColor: p.hairline, borderRadius: FIGHT_RADIUS.button }}
      >
        <Text testID="result-match-length-value" className="font-mono-bold" style={[typeSize("headline-2xl"), { letterSpacing: TRACKING.tight, color: p.text }, TABULAR]}>
          {seconds != null ? formatElapsed(seconds) : SHIPPED_COPY.noClock}
        </Text>
        {timeUp ? <Mono color={p.text3}>{C["TKS-276"]}</Mono> : null}
      </View>
      {timeUp ? (
        <Text testID="result-time-up-line" className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
          {C["TKS-277"]}
        </Text>
      ) : null}
    </View>
  );
}

export interface ResultFormTkProps {
  /** The form's state (`useResultForm`), held by the result step. */
  form: ResultFormState;
  /** The two athletes, challenger first. */
  athletes: readonly [ResultAthlete, ResultAthlete];
  /** The latest finish time accepted (the WITHIN line). */
  boundSeconds: number;
  /** The clock the match ended on: the server's, else this phone's reading. */
  endedAtSeconds?: number | null;
  /** The match length: time up is the ended clock reaching it. */
  durationSeconds: number;
  submissionTypes: SubmissionType[];
  busy: boolean;
  onSubmit: (value: ResultSubmission) => void;
  /** Under the heading: the stalled-result notice (TK-D10). */
  notice?: string | null;
}

/**
 * The timekeeper's result form (board P-TKS-07 frames 1 to 3; entry policy
 * "sole"). ENDED AT, or TIME UP · NO SUBMISSION when the clock ran out; WHO
 * WON? with three tiles; then the finishes and the finish time for a win, or
 * the match length for a draw; the one Signal Red primary naming the outcome
 * (M-9), which wraps rather than truncate (C6); and who this records for. At
 * time up the form opens on Draw (REVIEW-3 #13; `startOutcome` in the step),
 * also when the final clock arrives after the form opened, unless something
 * was already chosen. The two-athlete form (`ResultFormView`) is unchanged.
 */
export function ResultFormTk(props: ResultFormTkProps) {
  const { form, athletes, boundSeconds, endedAtSeconds = null, durationSeconds, submissionTypes, busy, onSubmit, notice = null } = props;
  const p = usePalette();
  const [a, b] = athletes;
  const timeUp = isTimeUp(endedAtSeconds, durationSeconds);
  const preselected = React.useRef(false);
  React.useEffect(() => {
    if (!timeUp || preselected.current) return;
    preselected.current = true;
    if (form.outcome === null) form.pickDraw();
  }, [timeUp, form]);
  const winner = form.outcome === "submission" ? athletes.find((x) => x.athleteId === form.winnerId) ?? null : null;
  const finish = submissionTypes.find((t) => t.code === form.submissionCode) ?? null;
  const label = recordButtonLabel(
    { outcome: form.outcome, winnerName: winner ? shortName(winner.displayName) : null, finishName: finish?.display_name ?? null },
    RESULT_FORM_WORDS.title,
  );
  function handleSubmit() {
    const value = form.value();
    if (value) onSubmit(value);
  }
  return (
    <View testID="result-form-tk" style={{ gap: 20, flexGrow: 1 }}>
      <ResultFormHeader endedAtSeconds={endedAtSeconds} title={RESULT_FORM_WORDS.title} notice={notice} kicker={timeUp ? C["TKS-274"] : null} />
      <OutcomeTiles athletes={athletes} outcome={form.outcome} winnerId={form.winnerId} onPickWinner={form.pickWinner} onPickDraw={form.pickDraw} />
      {form.outcome === "draw" ? (
        <DrawLength seconds={endedAtSeconds} timeUp={timeUp} />
      ) : (
        <>
          <TkFinishPicker submissionTypes={submissionTypes} value={form.submissionCode} onChange={form.setSubmissionCode} />
          <FinishTimeField
            value={form.finishTimeStr}
            onChange={form.onFinishChange}
            fromClock={form.finishFromClock}
            invalid={form.finishInvalid}
            durationSeconds={boundSeconds}
          />
        </>
      )}
      {/* Bottom-anchored (P-TKS-07 frames 1 and 2 draw Record low with a spacer): the late Draw preselect swapping the
          finish picker for the match length above it never moves Record (VISUAL-CONFORMANCE m-9). */}
      <View testID="result-record-block" style={{ gap: 12, marginTop: "auto" }}>
        <FightButton testID="result-record" label={busy ? RESULT_FORM_WORDS.busy : label} onPress={handleSubmit} disabled={!form.canSubmit} busy={busy} />
        <Text testID="result-recording-for" className="font-body" style={[typeStep("body"), { textAlign: "center", color: p.text2 }]}>
          {C["TKS-273"]({ athleteA: shortName(a.displayName), athleteB: shortName(b.displayName) })}
        </Text>
      </View>
    </View>
  );
}
