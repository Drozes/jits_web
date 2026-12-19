import * as React from "react";
import { Text, View, type TextInput } from "react-native";
import { EloField, EloTextInput } from "@/components/profile-setup/elo-form-field";
import { SegmentedControl } from "@/components/ui/elo-system/segmented-control";
import { typeSize } from "@/lib/typography";
import {
  WEIGHT_RANGE_ERROR,
  editWeight,
  switchWeightUnit,
  weightToSaveLbs,
  type WeightEntry,
  type WeightUnit,
} from "@/lib/onboarding/weight-units";

const UNIT_OPTIONS = [
  { value: "lbs", label: "lbs" },
  { value: "kg", label: "kg" },
] as const;

const UNIT_NAME: Record<WeightUnit, string> = { lbs: "pounds", kg: "kilograms" };

export const WEIGHT_HELPER = "Used for weight class matching.";

export interface WeightFieldProps {
  entry: WeightEntry;
  onChange: (entry: WeightEntry) => void;
  /**
   * Bumped by a Continue tap while the weight is missing or out of range:
   * from the first one the range error shows (empty field included; owner
   * decision 2026-12-18, the Agreement pattern). The screen moves focus
   * itself (through `inputRef`), to the first invalid field on Your game.
   */
  errorAttempt?: number;
  /** The weight input, for the screen that focuses it after a Continue tap. */
  inputRef?: React.Ref<TextInput>;
}

/**
 * Your game's weight (GK-06 plus owner decision 2026-12-18): a 52pt plate
 * with the number in mono 28 and the unit as a suffix, and a lbs / kg
 * segmented toggle beside it. Switching shows the same weight converted
 * (`lib/onboarding/weight-units.ts`); the screen saves pounds. Decimal pad,
 * no autofocus. The range error shows once the field has been left (or on a
 * unit switch), never while the athlete is still typing, or after a Continue
 * tap with the weight missing or out of range (`errorAttempt`).
 */
export function WeightField({ entry, onChange, errorAttempt = 0, inputRef }: WeightFieldProps) {
  const [touched, setTouched] = React.useState(false);
  const outOfRange = weightToSaveLbs(entry) == null;
  const invalid = outOfRange && (errorAttempt > 0 || (touched && entry.text.trim() !== ""));
  return (
    <EloField label="Weight" helper={WEIGHT_HELPER} error={invalid ? WEIGHT_RANGE_ERROR[entry.unit] : null}>
      <View className="flex-row items-center gap-2">
        <View className="flex-1 justify-center">
          <EloTextInput
            ref={inputRef}
            testID="game-weight"
            accessibilityLabel={`Weight in ${UNIT_NAME[entry.unit]}`}
            value={entry.text}
            onChangeText={(text) => onChange(editWeight(entry, text))}
            onBlur={() => setTouched(true)}
            keyboardType="decimal-pad"
            maxLength={5}
            hasError={invalid}
            className="h-[52px] py-0 pr-14 font-mono-bold tabular-nums"
            style={typeSize("headline-xl")}
          />
          <Text pointerEvents="none" importantForAccessibility="no" accessibilityElementsHidden className="absolute right-4 font-body text-subhead text-ink-3">
            {entry.unit}
          </Text>
        </View>
        <View className="w-[112px]">
          <SegmentedControl
            testID="game-weight-unit"
            label="Weight unit"
            options={UNIT_OPTIONS}
            value={entry.unit}
            onChange={(unit) => {
              if (entry.text.trim() !== "") setTouched(true);
              onChange(switchWeightUnit(entry, unit));
            }}
          />
        </View>
      </View>
    </EloField>
  );
}
