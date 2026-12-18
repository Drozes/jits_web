import * as React from "react";
import { Text, type TextInput, View } from "react-native";
import { InsetFormGroup, InsetFormRow } from "@/components/ui/elo-system/inset-form-group";
import { GroupErrorLine } from "@/components/ui/elo-system/group-error-line";
import { MIN_AGE_PICKER_COPY } from "@/components/profile-setup/date-of-birth-picker";
import { DobChip } from "@/components/onboarding/dob-chip";
import { InsetTextInput } from "@/components/onboarding/inset-text-input";
import { NAME_MAX_LENGTH, type AboutValues } from "@/lib/onboarding/about-profile";
import { isAtLeastMinAge } from "@/lib/profile-setup/validation";

export interface AboutFieldsProps {
  values: AboutValues;
  onChange: (patch: Partial<AboutValues>) => void;
}

/**
 * About you's form (GK-04/05): First name, Last name and the date-of-birth
 * chip in one inset group, then the 18+ line. Every row passes `a11y`
 * explicitly (the kit's automatic mode can misread NativeWind-wrapped Text).
 * The line is `ink-3` help until a date under 18 is set (only a stored date
 * can be: the picker stops at the cutoff), then the `negative` error line.
 */
export function AboutFields({ values, onChange }: AboutFieldsProps) {
  const lastRef = React.useRef<TextInput>(null);
  const underage = values.dateOfBirth !== "" && !isAtLeastMinAge(values.dateOfBirth);
  return (
    <View className="mt-5">
      <InsetFormGroup invalid={underage} testID="about-fields">
        <InsetFormRow label="First name" a11y="control">
          <InsetTextInput
            testID="about-first-name"
            accessibilityLabel="First name"
            value={values.firstName}
            onChangeText={(firstName) => onChange({ firstName })}
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            maxLength={NAME_MAX_LENGTH}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => lastRef.current?.focus()}
          />
        </InsetFormRow>
        <InsetFormRow label="Last name" a11y="control">
          <InsetTextInput
            ref={lastRef}
            testID="about-last-name"
            accessibilityLabel="Last name"
            value={values.lastName}
            onChangeText={(lastName) => onChange({ lastName })}
            autoCapitalize="words"
            autoComplete="family-name"
            textContentType="familyName"
            maxLength={NAME_MAX_LENGTH}
            returnKeyType="done"
          />
        </InsetFormRow>
        <InsetFormRow label="Date of birth" a11y="control">
          <DobChip testID="about-dob" value={values.dateOfBirth} onChange={(dateOfBirth) => onChange({ dateOfBirth })} />
        </InsetFormRow>
      </InsetFormGroup>
      {underage ? (
        <GroupErrorLine message={MIN_AGE_PICKER_COPY} className="mt-2" testID="about-age-error" />
      ) : (
        <Text testID="about-age-help" className="mt-2 font-body text-small text-ink-3">
          {MIN_AGE_PICKER_COPY}
        </Text>
      )}
    </View>
  );
}
