import * as React from "react";
import { Modal, ScrollView, Text, View, type TextInput } from "react-native";
import { isValidInstagramInput } from "@jits/shared/utils";
import { newGymEntryProblem, titleCaseGymName } from "@jits/shared/gyms";
import { GYM_HINTS, logGymCityUnsupported, type GymPreviewListed } from "@jits/shared/api/gyms";
import { Button } from "@/components/ui/elo-system/button";
import { StatePressable } from "@/components/ui/state-pressable";
import { selectionSurface, SelectCheck } from "@/components/ui/elo-system/selection";
import { cn } from "@/lib/cn";
import { supabase } from "@/lib/supabase/client";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { useModalAnimation } from "@/lib/motion";
import { useModalPresentWatchdog } from "@/lib/updates/use-modal-present-watchdog";
import { loadCityDataset } from "@/lib/profile-setup/load-city-dataset";
import { useNewGymPreview } from "@/lib/profile-setup/use-new-gym-preview";
import { GYM_COPY, tidyCapitals, useGymName } from "@/lib/profile-setup/gym-copy";
import { CityAutocomplete } from "./city-autocomplete";
import { EloField, EloTextInput } from "./elo-form-field";
import { InstagramField } from "./instagram-field";
import { NewGymPreviewCards } from "./new-gym-preview-cards";
import type { NewGymDraft, SelectedGym } from "./types";

interface NewGymSheetProps {
  open: boolean;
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

/** Retry a present iOS refused (the picker is still dismissing) quickly. */
const PRESENT_RETRY_MS = 450;

/**
 * The New gym sheet (spec 5.1 step 4, board P-GS-E1 frame 2): name
 * (title-cased suggestion), strict list city (Required), optional gym
 * Instagram, "I own or coach here", and the `preview_new_gym` cards. Nothing
 * is written here: the parent stores the draft and the step's submit sends
 * it. Mount with a fresh `key` per opening so every session starts clean.
 */
export function NewGymSheet({ open, typed, stepCity, draft, onCancel, onUseDraft, onUseExisting }: NewGymSheetProps) {
  const tokens = useThemedTokens();
  const insets = useWindowInsets();
  const animationType = useModalAnimation("slide");
  const { modalKey, onShow } = useModalPresentWatchdog(open, PRESENT_RETRY_MS, PRESENT_RETRY_MS);
  const nameRef = React.useRef<TextInput>(null);

  const [name, setName] = React.useState(() => draft?.name ?? titleCaseGymName(typed));
  const [cityLabel, setCityLabel] = React.useState(draft?.cityLabel ?? "");
  const [instagram, setInstagram] = React.useState(draft?.instagram ?? "");
  const [staffClaim, setStaffClaim] = React.useState(draft?.staffClaim ?? false);
  const [cityNoMatch, setCityNoMatch] = React.useState(false);

  // Prefill the strict city with the step's city only when it is a list label.
  React.useEffect(() => {
    if (draft?.cityLabel || !stepCity.trim()) return;
    let cancelled = false;
    void loadCityDataset().then((m) => {
      if (!cancelled && m.NA_CITIES.includes(stepCity.trim())) setCityLabel((c) => c || stepCity.trim());
    });
    return () => {
      cancelled = true;
    };
  }, [draft?.cityLabel, stepCity]);

  // PM9: log an unsupported city once per sheet session, with the last
  // unmatched text typed, when the session ends without a list city.
  const unmatched = React.useRef<string | null>(null);
  const latest = React.useRef({ name, cityLabel });
  latest.current = { name, cityLabel };
  React.useEffect(
    () => () => {
      const city = unmatched.current;
      if (city && !latest.current.cityLabel) {
        void logGymCityUnsupported(supabase, { cityText: city, gymName: latest.current.name.trim() || null });
      }
    },
    [],
  );

  const { preview } = useNewGymPreview(name, cityLabel || null);
  const localProblem = newGymEntryProblem(name, cityLabel || null);
  const nameProblem = localProblem === "gym_name_invalid" ? localProblem : preview?.blocked;
  const nameError =
    nameProblem && nameProblem !== "city_required" && name.trim() ? GYM_HINTS[nameProblem].message : null;
  const instagramOk = isValidInstagramInput(instagram);
  const joining = !!preview?.join_match && !preview.listed_exact;
  const canUse = !localProblem && !preview?.blocked && !preview?.listed_exact && instagramOk;

  const buildDraft = (joinName: string | null = null): NewGymDraft => ({
    name: name.trim(),
    cityLabel,
    instagram,
    staffClaim,
    joinName,
    typed,
  });
  const useListed = (g: GymPreviewListed) =>
    onUseExisting({ id: g.id, name: g.name, cityLabel: g.city_label, listed: true, instagramHandle: g.instagram_handle });

  return (
    <Modal
      key={modalKey}
      visible={open}
      transparent
      animationType={animationType}
      onRequestClose={onCancel}
      onShow={onShow}
      statusBarTranslucent
    >
      <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: tokens.bgPrimary }}>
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

          <EloField label={GYM_COPY.nameLabel} helper={tidyCapitals(typed)} error={nameError}>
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
              onChange={(v) => {
                setCityLabel(v);
                setCityNoMatch(false);
              }}
              onNoMatch={(q) => {
                unmatched.current = q;
                setCityNoMatch(true);
              }}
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
            onPress={() => setStaffClaim((v) => !v)}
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
      </View>
    </Modal>
  );
}
