import * as React from "react";
import { ScrollView, Text, View, type TextInput } from "react-native";
import type { GymPreviewListed } from "@jits/shared/api/gyms";
import { Button } from "@/components/ui/elo-system/button";
import { StatePressable } from "@/components/ui/state-pressable";
import { selectionSurface, SelectCheck } from "@/components/ui/elo-system/selection";
import { cn } from "@/lib/cn";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { GYM_COPY, useGymName } from "@/lib/profile-setup/gym-copy";
import { useNewGymSheet } from "@/lib/profile-setup/use-new-gym-sheet";
import { CityAutocomplete } from "./city-autocomplete";
import { EloField, EloTextInput } from "./elo-form-field";
import { InstagramField } from "./instagram-field";
import { NewGymPreviewCards } from "./new-gym-preview-cards";
import type { NewGymDraft, SelectedGym } from "./types";

interface NewGymSheetProps {
  /** What the athlete typed in the picker. */
  typed: string;
  /** The step's City: prefills the sheet's city when it is a list label. */
  stepCity: string;
  /** Reopening a stored draft (the field, or a `gym_exists` refusal at submit). */
  draft?: NewGymDraft | null;
  onCancel: () => void;
  /** "Use {name}" or "Join them": store the draft (nothing is written yet). */
  onUseDraft: (draft: NewGymDraft) => void;
  /** "Use this" on a listed gym. */
  onUseExisting: (gym: SelectedGym) => void;
}

/**
 * The New gym sheet (spec 5.1 step 4, board P-GS-E1 frame 2): name
 * (title-cased suggestion), strict list city (Required), optional gym
 * Instagram, "I own or coach here", and the `preview_new_gym` cards. Nothing
 * is written here: the parent stores the draft and the step's submit sends
 * it. Mount with a fresh `key` per opening so every session starts clean.
 * State and rules live in `useNewGymSheet`, shared with the signup G·K
 * sheet (`components/onboarding/new-gym-sheet-gk.tsx`), which lays the same
 * form out for the keyboard; this layout is the old setup step's, unchanged.
 *
 * It is drawn as a second pane INSIDE the gym picker's overlay (SearchSelect
 * `pane`), not as its own Modal: opening it and Cancel back to the search
 * never dismiss or present a Modal, so iOS can never refuse the handoff
 * (review B1). Keyboard: iOS insets the scroll view
 * (`automaticallyAdjustKeyboardInsets`); the Android Modal window resizes
 * for the keyboard (`SOFT_INPUT_ADJUST_RESIZE`), so the scroll view shrinks
 * and every field and button can be scrolled into view.
 */
export function NewGymSheet({ typed, stepCity, draft, onCancel, onUseDraft, onUseExisting }: NewGymSheetProps) {
  const insets = useWindowInsets();
  const nameRef = React.useRef<TextInput>(null);
  const {
    name,
    setName,
    tidiedHelper,
    cityLabel,
    changeCity,
    cityUnmatched,
    cityNoMatch,
    instagram,
    setInstagram,
    staffClaim,
    toggleStaffClaim,
    preview,
    loading,
    nameError,
    joining,
    canUse,
    buildDraft,
    listedGym,
  } = useNewGymSheet({ typed, stepCity, draft });
  const useListed = (g: GymPreviewListed) => onUseExisting(listedGym(g));

  return (
    <ScrollView
      testID="new-gym-sheet"
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 20 }}
    >
      <View className="gap-1.5">
        <Text accessibilityRole="header" className="font-heading text-title text-ink">
          {GYM_COPY.sheetTitle}
        </Text>
        <Text className="font-body text-body text-ink-2">{GYM_COPY.sheetSub}</Text>
      </View>

      <EloField label={GYM_COPY.nameLabel} helper={tidiedHelper} error={nameError}>
        <EloTextInput
          ref={nameRef}
          testID="new-gym-name"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={80}
          hasError={!!nameError}
        />
      </EloField>

      <EloField
        label={GYM_COPY.cityLabel}
        tag={GYM_COPY.requiredTag}
        helper={cityNoMatch && !cityLabel ? GYM_COPY.cityNoMatch : GYM_COPY.cityHelper}
      >
        <CityAutocomplete
          testID="new-gym-city"
          strict
          value={cityLabel}
          onChange={changeCity}
          onNoMatch={cityUnmatched}
          noMatchesText={GYM_COPY.cityNoMatch}
        />
      </EloField>

      <InstagramField
        label={GYM_COPY.instagramLabel}
        tag={GYM_COPY.optionalTag}
        placeholder="@gymhandle"
        helper=""
        value={instagram}
        onChange={setInstagram}
        testID="new-gym-instagram"
      />

      <StatePressable
        dim
        testID="new-gym-staff-claim"
        accessibilityRole="checkbox"
        accessibilityState={{ checked: staffClaim }}
        accessibilityLabel={GYM_COPY.staffClaim}
        onPress={toggleStaffClaim}
        className="flex-row items-center gap-3 min-h-[44px]"
      >
        <View className={cn("h-5 w-5 items-center justify-center rounded-xs border", selectionSurface(staffClaim))}>
          {staffClaim ? <SelectCheck size={13} /> : null}
        </View>
        <Text className="font-body text-callout text-ink flex-1">{GYM_COPY.staffClaim}</Text>
      </StatePressable>

      {preview ? (
        <NewGymPreviewCards
          preview={preview}
          onUseListed={useListed}
          onJoin={() => onUseDraft(buildDraft(preview.join_match?.name ?? null))}
          onEditName={() => nameRef.current?.focus()}
          joinDisabled={loading}
        />
      ) : null}

      <View className="gap-2">
        {joining ? null : (
          <Button
            testID="new-gym-use"
            label={useGymName(name.trim() || typed)}
            onPress={() => onUseDraft(buildDraft())}
            disabled={!canUse}
          />
        )}
        <Button variant="ghost" height={44} label={GYM_COPY.cancel} onPress={onCancel} testID="new-gym-cancel" />
      </View>
    </ScrollView>
  );
}
