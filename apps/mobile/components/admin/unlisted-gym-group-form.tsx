import * as React from "react";
import { View } from "react-native";
import { GYM_HINTS } from "@jits/shared/api/gyms";
import { newGymEntryProblem } from "@jits/shared/gyms";
import { CityAutocomplete } from "@/components/profile-setup/city-autocomplete";
import { EloField, EloTextInput } from "@/components/profile-setup/elo-form-field";
import { InstagramField } from "@/components/profile-setup/instagram-field";
import type { GroupForm } from "@/lib/admin/use-unlisted-gym-group";
import { UNLISTED_GYMS_COPY as C } from "@/lib/admin/unlisted-gyms-copy";

/**
 * Group detail's AQ-7 fields: `Public name`, `City` (the strict US and
 * Canada list picker, no free text) and `Instagram` (`Optional`). A name
 * the server would refuse shows its 9.4 line once typed.
 */
export function UnlistedGymGroupForm({ form, onChange }: { form: GroupForm; onChange: (patch: Partial<GroupForm>) => void }) {
  const problem = newGymEntryProblem(form.name, form.cityLabel || null);
  const nameError = problem === "gym_name_invalid" && form.name.trim() ? GYM_HINTS.gym_name_invalid.message : null;
  return (
    <View className="gap-3">
      <EloField label={C.publicName} error={nameError}>
        <EloTextInput
          testID="unlisted-form-name"
          value={form.name}
          onChangeText={(name) => onChange({ name })}
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={80}
          hasError={!!nameError}
        />
      </EloField>
      <EloField label={C.city}>
        <CityAutocomplete testID="unlisted-form-city" strict value={form.cityLabel} onChange={(cityLabel) => onChange({ cityLabel })} />
      </EloField>
      <InstagramField
        label={C.instagram}
        tag={C.optional}
        placeholder="@gymhandle"
        helper=""
        value={form.instagram}
        onChange={(instagram) => onChange({ instagram })}
        testID="unlisted-form-instagram"
      />
    </View>
  );
}
