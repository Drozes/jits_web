import * as React from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Search } from "lucide-react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { StatePressable } from "@/components/ui/state-pressable";
import { SelectCheck } from "@/components/ui/elo-system";
import { SHEET_RADIUS, sheetHandleIndicatorStyle } from "@/components/ui/sheet";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { useModalAnimation } from "@/lib/motion";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { ON_MEDIA, usePalette } from "@/lib/theme/palette";
import { TRACKING, typeStep } from "@/lib/typography";
import { OTHER_SUBMISSION_CODE, filterSubmissionTypes } from "@/lib/match-flow/filter-submissions";
import { groupFinishes } from "@/lib/match-flow/result-tk-rules";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { MODERATION_COPY } from "@/lib/moderation/moderation-copy";
import type { SubmissionType } from "@jits/shared/types/submission-type";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { Mono } from "../fight/fight-ui";
import { RESULT_FORM_WORDS } from "./result-form";

/**
 * The shipped generic "Cancel" (deck S279, UNCHANGED_SHIPPED, source
 * `components/arena/arena-plates.tsx:88`): no copy id exists for it yet, so it
 * is read from the one shipped copy module that exports the same word. A
 * request asks Foundation for `SHIPPED_COPY.cancel`.
 */
const CANCEL = MODERATION_COPY.cancel;

export interface ResultFinishSheetProps {
  visible: boolean;
  submissionTypes: SubmissionType[];
  /** The chosen finish's code, or "". */
  value: string;
  onSelect: (code: string) => void;
  onClose: () => void;
}

/**
 * Other finish (board P-TKS-07 frame 3): one sheet, one scroll. The title
 * and Cancel, the search on top, then the whole catalogue grouped CHOKES,
 * JOINT LOCKS, LEG LOCKS, OTHER by its category. A tap picks the finish and
 * closes the sheet; Cancel, the scrim and the system back close it with
 * nothing changed. A plain RN Modal (no new native module), sliding up, or in
 * place under Reduce Motion (`useModalAnimation`).
 */
export function ResultFinishSheet({ visible, submissionTypes, value, onSelect, onClose }: ResultFinishSheetProps) {
  const p = usePalette();
  const tokens = useThemedTokens();
  const insets = useWindowInsets();
  const animationType = useModalAnimation("slide");
  const [query, setQuery] = React.useState("");
  // Every opening starts from the full list.
  React.useEffect(() => {
    if (visible) setQuery("");
  }, [visible]);
  const groups = React.useMemo(() => groupFinishes(filterSubmissionTypes(submissionTypes, query)), [submissionTypes, query]);
  const other = submissionTypes.find((t) => t.code === OTHER_SUBMISSION_CODE);
  const pick = (code: string) => {
    onSelect(code);
    onClose();
  };
  return (
    <Modal visible={visible} transparent animationType={animationType} onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: ON_MEDIA.scrim }}>
        <Pressable accessible={false} onPress={onClose} style={{ height: insets.top + 8 }} />
        <View
          testID="result-finish-sheet"
          accessibilityViewIsModal
          accessibilityLabel={C["TKS-A063"]}
          onAccessibilityEscape={onClose}
          style={{
            flex: 1,
            backgroundColor: tokens.bgSecondary,
            borderTopLeftRadius: SHEET_RADIUS,
            borderTopRightRadius: SHEET_RADIUS,
            borderTopWidth: 1,
            borderTopColor: p.hairline,
            paddingBottom: insets.bottom,
          }}
        >
          <View style={{ alignItems: "center", paddingTop: 8, paddingBottom: 4 }}>
            <View style={sheetHandleIndicatorStyle(tokens)} />
          </View>
          <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text accessibilityRole="header" className="font-heading" style={[typeStep("title"), { color: p.text }]}>
                {C["TKS-269"]}
              </Text>
              <PressableScale
                testID="result-finish-sheet-cancel"
                accessibilityRole="button"
                accessibilityLabel={CANCEL}
                onPress={onClose}
                style={{ height: 44, paddingHorizontal: 4, justifyContent: "center" }}
              >
                <Text className="font-heading uppercase" style={[typeStep("body"), { letterSpacing: TRACKING.caps, color: p.text2 }]}>
                  {CANCEL}
                </Text>
              </PressableScale>
            </View>
            <View
              style={{ height: 44, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: p.plate, borderWidth: 1, borderColor: p.strong, borderRadius: FIGHT_RADIUS.button }}
            >
              <Search size={16} color={p.text3} />
              <TextInput
                testID="result-finish-sheet-search"
                accessibilityLabel={C["TKS-280"]}
                placeholder={C["TKS-280"]}
                placeholderTextColor={p.text3}
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                className="font-body"
                style={[typeStep("callout"), { flex: 1, color: p.text, padding: 0 }]}
              />
            </View>
          </View>
          <ScrollView testID="result-finish-sheet-list" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
            {groups.map((g) => (
              <View key={g.category} testID={`result-finish-group-${g.category}`} style={{ paddingTop: 12 }}>
                <View accessibilityRole="header" style={{ paddingVertical: 6 }}>
                  <Mono bold size="caption" color={p.text3}>
                    {g.title}
                  </Mono>
                </View>
                {g.types.map((t) => (
                  <FinishOption key={t.code} type={t} selected={t.code === value} onPress={() => pick(t.code)} />
                ))}
              </View>
            ))}
            {groups.length === 0 ? (
              <View style={{ paddingTop: 16, gap: 8 }}>
                <Text testID="result-finish-sheet-empty" className="font-body" style={[typeStep("body"), { color: p.text3 }]}>
                  {RESULT_FORM_WORDS.noMatches}
                </Text>
                {other ? <FinishOption type={other} selected={other.code === value} onPress={() => pick(other.code)} /> : null}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** One finish in the sheet: the catalogue name; chosen, the one selected treatment (never red). */
function FinishOption({ type, selected, onPress }: { type: SubmissionType; selected: boolean; onPress: () => void }) {
  const p = usePalette();
  return (
    <StatePressable
      dim
      testID={`result-finish-option-${type.code}`}
      accessibilityRole="button"
      accessibilityLabel={type.display_name}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        minHeight: 44,
        paddingHorizontal: 4,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: selected ? p.panel : "transparent",
        borderBottomWidth: 1,
        borderColor: selected ? p.strong : p.hairline,
      }}
    >
      <Text className="font-body" style={[typeStep("callout"), { flex: 1, color: p.text, paddingVertical: 10 }]}>
        {type.display_name}
      </Text>
      {selected ? <SelectCheck size={16} color={p.text} /> : null}
    </StatePressable>
  );
}
