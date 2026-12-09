import * as React from "react";
import { Modal, Text, TextInput, View } from "react-native";
import { useModalAnimation } from "@/lib/motion";
import { usePalette, TABULAR } from "@/lib/theme/palette";
import { typeSize } from "@/lib/typography";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { reweighOwnWeight, type TimekeeperMatchState } from "@jits/shared/api/timekeeper";
import { TIMEKEEPER_COPY, SHIPPED_COPY } from "@/lib/match-flow/timekeeper-copy";
import { OWN_WEIGHT_SHIPPED } from "@/lib/match-flow/own-weight-copy";
import { bigChange } from "@/lib/match-flow/own-weight-rules";
import { isValidReweigh } from "@/lib/match-flow/use-weight-check-actions";
import { useSendCeiling } from "@/lib/match-flow/send-timing";
import { useMatchSyncContext } from "@/lib/match-flow/match-sync-context";
import { Button } from "@/components/ui/elo-system/button";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { Mono } from "../fight/fight-ui";
import { useOptionalFaceoffContext } from "./faceoff-context";
import { formatLbs } from "./vs-plate";
import { AmberRuleBox, AmberText, Prose, AmberKicker } from "./own-weight-parts";
import { BIG_CHANGE_LBS, type OwnWeightEditSheetProps } from "./own-weight-edit-sheet.props";

/**
 * The own-weight edit sheet (CONTRACT.md part 2 section 6.3; P-TKS-01 frame
 * 2b; P-TKS-03 frames 1 and 2c). "Your weight for this match": it changes
 * this match's rated weight through `reweigh_for_match`, never the profile.
 * From the face-off the button is "Save and ready" (it also marks me ready at
 * the new weight, through the face-off's own-weight presses, so the D-12,
 * hint and race rules apply); from the finder it is "Save". A change of more
 * than 5.0 lbs either way asks once more ("BIG CHANGE", "Save {w} lbs" or
 * "Fix it"; PM-TKS-10 item 1 for the upward wording). With no edits left
 * after Ready (B-40), or on a `weight_edit_limit` refusal, the sheet shows
 * WEIGHT LOCKED instead of the field: "Back to the face-off" keeps everything
 * as it is, "Leave match" is the shipped Leave.
 */
export function OwnWeightEditSheet(props: OwnWeightEditSheetProps): React.ReactElement | null {
  const { visible, onClose } = props;
  const animationType = useModalAnimation("fade");
  if (!visible) return null;
  return (
    <Modal visible transparent animationType={animationType} onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-on-media-scrim px-6">
        <View testID="own-weight-edit-sheet" accessibilityViewIsModal className="w-full max-w-md gap-4 rounded-lg border border-hairline bg-surface-2 p-5">
          <Text accessibilityRole="header" accessibilityLabel={TIMEKEEPER_COPY["TKS-A011"]} className="font-heading text-title text-ink">
            {TIMEKEEPER_COPY["TKS-041"]}
          </Text>
          <SheetBody {...props} />
        </View>
      </View>
    </Modal>
  );
}

type Step = { kind: "field" } | { kind: "big"; lbs: number; direction: "less" | "more" } | { kind: "locked" };

/**
 * The finder's refusals that mean the match moved on (REVIEW-HOLISTIC-MOBILE MINOR-4): the face-off's own-weight
 * presses read them the same way (`use-own-weight-faceoff.ts`). The sheet closes and the wizard re-reads; the DB
 * moves the screen.
 */
const FINDER_MOVED_ON: ReadonlySet<string> = new Set(["MATCH_STARTED", "MATCH_NOT_PENDING", "NOT_PARTICIPANT", "TIMEKEEPER_REQUIRED"]);

function SheetBody(props: OwnWeightEditSheetProps) {
  const { matchId, origin, currentLbs, opponentName, editsLeft, onSaved, onClose } = props;
  const p = usePalette();
  const faceoff = useOptionalFaceoffContext();
  const ow = origin === "faceoff" ? (faceoff?.ownWeight ?? null) : null;
  const { within } = useSendCeiling();
  const { reconcileNow } = useMatchSyncContext();
  const [text, setText] = React.useState(currentLbs != null ? formatLbs(currentLbs) : "");
  const [step, setStep] = React.useState<Step>(editsLeft === 0 ? { kind: "locked" } : { kind: "field" });
  const [saving, setSaving] = React.useState(false);
  const lbs = Number(text);
  const valid = text.trim() !== "" && isValidReweigh(lbs);

  const save = async (value: number) => {
    if (saving) return;
    setSaving(true);
    try {
      if (ow) {
        const res = await ow.saveWeight(value, true);
        if (res.outcome === "locked") return setStep({ kind: "locked" });
        if (res.outcome === "saved" && res.state) onSaved(res.state);
        onClose();
        return;
      }
      // The finder (slice A): Save only.
      const res = await within(reweighOwnWeight(supabase, matchId, Math.round(value * 100) / 100));
      if (res.ok) {
        onSaved(res.data as TimekeeperMatchState);
        onClose();
        return;
      }
      if (res.error.code === "WEIGHT_EDIT_LIMIT") return setStep({ kind: "locked" });
      // The opponent's flag holds the match: the face-off's hold toast, and the sheet closes on the re-read (MINOR-4).
      if (res.error.code === "WEIGHT_FLAGGED") {
        toast.info({ text1: SHIPPED_COPY.matchOnHold });
        onClose();
        reconcileNow();
        return;
      }
      if (FINDER_MOVED_ON.has(res.error.code)) {
        onClose();
        reconcileNow();
        return;
      }
      // Only no reply or an unknown refusal is a connection problem.
      toast.error({ text1: TIMEKEEPER_COPY["TKS-N43"], description: SHIPPED_COPY.checkConnection });
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    if (!valid) return;
    const direction = bigChange(currentLbs, lbs, BIG_CHANGE_LBS);
    if (direction) setStep({ kind: "big", lbs, direction });
    else void save(lbs);
  };

  if (step.kind === "locked") {
    const w = currentLbs != null ? formatLbs(currentLbs) : "--";
    return (
      <View testID="own-weight-edit-locked" style={{ gap: 12 }}>
        <AmberRuleBox>
          <AmberKicker testID="own-weight-edit-locked-kicker" text={TIMEKEEPER_COPY["TKS-153"]} />
          <Prose tone="text">{TIMEKEEPER_COPY["TKS-154"]}</Prose>
          <Prose>{TIMEKEEPER_COPY["TKS-155"]({ weightA: w })}</Prose>
        </AmberRuleBox>
        <Button testID="own-weight-edit-back" variant="secondary" label={TIMEKEEPER_COPY["TKS-156"]} onPress={onClose} />
        {faceoff ? (
          <Button
            testID="own-weight-edit-leave"
            variant="ghost"
            height={44}
            label={TIMEKEEPER_COPY["TKS-091"]}
            onPress={() => {
              onClose();
              faceoff.leave();
            }}
          />
        ) : null}
      </View>
    );
  }

  if (step.kind === "big") {
    const from = currentLbs != null ? formatLbs(currentLbs) : "--";
    const to = formatLbs(step.lbs);
    const d = formatLbs(Math.abs(step.lbs - (currentLbs ?? step.lbs)));
    const line = step.direction === "less" ? TIMEKEEPER_COPY["TKS-046"]({ from, to, d }) : TIMEKEEPER_COPY["TKS-N05"]({ from, to, d });
    return (
      <View testID="own-weight-edit-big" style={{ gap: 12 }}>
        <AmberRuleBox>
          <AmberKicker testID="own-weight-edit-big-kicker" text={TIMEKEEPER_COPY["TKS-045"]} />
          <Prose tone="text">{line}</Prose>
        </AmberRuleBox>
        <Button testID="own-weight-edit-confirm-big" label={TIMEKEEPER_COPY["TKS-047"]({ w: to })} busy={saving} onPress={() => void save(step.lbs)} />
        <Button testID="own-weight-edit-fix" variant="secondary" label={TIMEKEEPER_COPY["TKS-048"]} disabled={saving} onPress={() => setStep({ kind: "field" })} />
      </View>
    );
  }

  return (
    <View testID="own-weight-edit-field" style={{ gap: 12 }}>
      <Prose>{TIMEKEEPER_COPY["TKS-042"]({ athleteB: opponentName })}</Prose>
      <Mono>{TIMEKEEPER_COPY["TKS-043"]}</Mono>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <TextInput
          testID="own-weight-edit-input"
          accessibilityLabel={TIMEKEEPER_COPY["TKS-A012"]}
          value={text}
          onChangeText={setText}
          keyboardType="decimal-pad"
          maxLength={6}
          className="font-mono-bold"
          style={{
            width: 120,
            height: 52,
            paddingHorizontal: 10,
            ...typeSize("title"),
            ...TABULAR,
            color: p.text,
            backgroundColor: p.plate,
            borderWidth: 1,
            borderColor: p.strong,
            borderRadius: FIGHT_RADIUS.button,
          }}
        />
        <Mono>{OWN_WEIGHT_SHIPPED.lbs}</Mono>
      </View>
      <Button
        testID="own-weight-edit-save"
        label={origin === "faceoff" ? TIMEKEEPER_COPY["TKS-N44"] : TIMEKEEPER_COPY["TKS-A077"]}
        busy={saving}
        disabled={!valid}
        onPress={submit}
      />
      <Button testID="own-weight-edit-cancel" variant="ghost" height={44} label={TIMEKEEPER_COPY["TKS-156"]} disabled={saving} onPress={onClose} />
    </View>
  );
}
