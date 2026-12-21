import * as React from "react";
import { Keyboard, ScrollView, Text, View, type TextInput } from "react-native";
import type { GymPreview, GymPreviewListed } from "@jits/shared/api/gyms";
import { CityAutocomplete } from "@/components/profile-setup/city-autocomplete";
import { EloField, EloTextInput } from "@/components/profile-setup/elo-form-field";
import { InstagramField } from "@/components/profile-setup/instagram-field";
import { NewGymPreviewCards } from "@/components/profile-setup/new-gym-preview-cards";
import type { NewGymDraft, SelectedGym } from "@/components/profile-setup/types";
import { Button } from "@/components/ui/elo-system/button";
import { PinnedCtaBar } from "@/components/ui/elo-system/pinned-cta-bar";
import { SelectCheck, selectionSurface } from "@/components/ui/elo-system/selection";
import { StatePressable } from "@/components/ui/state-pressable";
import { cn } from "@/lib/cn";
import { useKeyboardHeight } from "@/lib/layout/use-keyboard-height";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { useNewGymKeyboardFlow } from "@/lib/onboarding/use-new-gym-keyboard-flow";
import { GYM_COPY, useGymName } from "@/lib/profile-setup/gym-copy";
import { useNewGymSheet } from "@/lib/profile-setup/use-new-gym-sheet";
import { STEP_CTA_BOTTOM } from "./step-screen";

/** "Did you mean?" rows shown under Gym name: few enough to sit above the keyboard. */
export const GK_DID_YOU_MEAN_MAX = 3;

interface NewGymSheetGkProps {
  typed: string;
  stepCity: string;
  draft?: NewGymDraft | null;
  onCancel: () => void;
  onUseDraft: (draft: NewGymDraft) => void;
  onUseExisting: (gym: SelectedGym) => void;
}

/** The preview with "Did you mean?" capped (server order kept, the exact match left out first). */
function capped(preview: GymPreview): GymPreview {
  const others = preview.did_you_mean.filter((g) => g.id !== preview.listed_exact?.id);
  return { ...preview, did_you_mean: others.slice(0, GK_DID_YOU_MEAN_MAX) };
}

/**
 * The signup G·K New gym sheet (Where you train, jits-643p.9 owner QA): the
 * old sheet's form, state and copy (`useNewGymSheet`), laid out for the
 * keyboard. The preview cards ("already listed", "Join them?" and up to 3
 * "Did you mean?" rows) sit right under Gym name, so matches show above the
 * keyboard while typing; then City, Gym Instagram, "I own or coach here" and
 * Cancel scroll; "Use {name}" is pinned in the step screens' bar, riding the
 * keyboard on both platforms (`PinnedCtaBar`). While "Join them?" shows, the
 * card holds the primary and the bar steps aside (as the old sheet hides
 * "Use {name}"); a keyboard-high spacer then keeps the scroll above the
 * keyboard. Return keys: `useNewGymKeyboardFlow`.
 */
export function NewGymSheetGk({ typed, stepCity, draft, onCancel, onUseDraft, onUseExisting }: NewGymSheetGkProps) {
  const insets = useWindowInsets();
  const keyboard = useKeyboardHeight();
  const nameRef = React.useRef<TextInput>(null);
  const form = useNewGymSheet({ typed, stepCity, draft });
  const flow = useNewGymKeyboardFlow(form.cityLabel);
  const pickListed = (g: GymPreviewListed) => {
    Keyboard.dismiss();
    onUseExisting(form.listedGym(g));
  };
  const pickDraft = (joinName: string | null = null) => {
    Keyboard.dismiss();
    onUseDraft(form.buildDraft(joinName));
  };

  return (
    <View testID="new-gym-sheet" className="flex-1">
      <ScrollView
        ref={flow.scrollRef}
        testID="new-gym-scroll"
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ padding: 16, paddingBottom: form.joining ? insets.bottom + 24 : 24, gap: 20 }}
        {...flow.scrollProps}
      >
        <View className="gap-1.5">
          <Text accessibilityRole="header" className="font-heading text-title text-ink">
            {GYM_COPY.sheetTitle}
          </Text>
          <Text className="font-body text-body text-ink-2">{GYM_COPY.sheetSub}</Text>
        </View>

        <EloField label={GYM_COPY.nameLabel} helper={form.tidiedHelper} error={form.nameError}>
          <EloTextInput
            ref={nameRef}
            testID="new-gym-name"
            value={form.name}
            onChangeText={form.setName}
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={80}
            hasError={!!form.nameError}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={flow.onNameSubmit}
          />
        </EloField>

        {form.preview ? (
          <NewGymPreviewCards
            preview={capped(form.preview)}
            onUseListed={pickListed}
            onJoin={() => pickDraft(form.preview?.join_match?.name ?? null)}
            onEditName={() => nameRef.current?.focus()}
            joinDisabled={form.loading}
          />
        ) : null}

        <EloField
          label={GYM_COPY.cityLabel}
          tag={GYM_COPY.requiredTag}
          helper={form.cityNoMatch && !form.cityLabel ? GYM_COPY.cityNoMatch : GYM_COPY.cityHelper}
        >
          <CityAutocomplete
            testID="new-gym-city"
            strict
            value={form.cityLabel}
            onChange={(v) => {
              flow.onCityPicked();
              form.changeCity(v);
            }}
            onNoMatch={form.cityUnmatched}
            noMatchesText={GYM_COPY.cityNoMatch}
            {...flow.city}
          />
        </EloField>

        <View {...flow.instagramSlot}>
          <InstagramField
            label={GYM_COPY.instagramLabel}
            tag={GYM_COPY.optionalTag}
            placeholder="@gymhandle"
            helper=""
            value={form.instagram}
            onChange={form.setInstagram}
            testID="new-gym-instagram"
            inputRef={flow.instagramRef}
            inputProps={flow.instagramInput}
          />
        </View>

        <StatePressable
          dim
          testID="new-gym-staff-claim"
          accessibilityRole="checkbox"
          accessibilityState={{ checked: form.staffClaim }}
          accessibilityLabel={GYM_COPY.staffClaim}
          onPress={form.toggleStaffClaim}
          className="flex-row items-center gap-3 min-h-[44px]"
        >
          <View className={cn("h-5 w-5 items-center justify-center rounded-xs border", selectionSurface(form.staffClaim))}>
            {form.staffClaim ? <SelectCheck size={13} /> : null}
          </View>
          <Text className="font-body text-callout text-ink flex-1">{GYM_COPY.staffClaim}</Text>
        </StatePressable>

        <Button variant="ghost" height={44} label={GYM_COPY.cancel} onPress={onCancel} testID="new-gym-cancel" />
      </ScrollView>
      {form.joining ? (
        <View testID="new-gym-keyboard-spacer" style={{ height: keyboard }} />
      ) : (
        <PinnedCtaBar bottomPadding={STEP_CTA_BOTTOM} testID="new-gym-cta-bar">
          <Button
            testID="new-gym-use"
            label={useGymName(form.name.trim() || typed)}
            onPress={() => pickDraft()}
            disabled={!form.canUse}
          />
        </PinnedCtaBar>
      )}
    </View>
  );
}
