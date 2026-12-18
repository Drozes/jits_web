import * as React from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { formatInstagramHandle, isValidInstagramInput, normalizeInstagramHandle } from "@jits/shared/utils";
import { OnboardingLoading } from "@/components/onboarding/onboarding-loading";
import { StepScreen } from "@/components/onboarding/step-screen";
import { WeightField } from "@/components/onboarding/weight-field";
import { InstagramField } from "@/components/profile-setup/instagram-field";
import { EloField } from "@/components/profile-setup/elo-form-field";
import { SegmentedControl } from "@/components/ui/elo-system/segmented-control";
import { useAuth } from "@/lib/auth/hooks";
import { initialWeightEntry, weightToSaveLbs, type WeightEntry } from "@/lib/onboarding/weight-units";
import { ONBOARDING_STEP_HREF } from "@/lib/onboarding/routes";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";
import { useStepSave } from "@/lib/onboarding/use-step-save";

type Gender = "M" | "F";

/** Stored values, as the old wizard writes them. */
const GENDER_OPTIONS = [
  { value: "M", label: "Male" },
  { value: "F", label: "Female" },
] as const;

const asGender = (v: string | null | undefined): Gender | null => (v === "M" || v === "F" ? v : null);

/**
 * `/onboarding/game` (specs/signup-gk section 5: Your game, 3 of 4; board
 * GK-06). Keep the guard call first: it redirects when this is not the
 * athlete's step. No field autofocuses. Continue stays tappable (dimmed)
 * while the weight is missing or out of range: a tap shows the range error and
 * focuses the field (owner decision 2026-12-18), even when the gender is
 * missing too. Only once the weight is valid does a missing gender or an
 * invalid Instagram handle disable it.
 */
export default function OnboardingGameScreen() {
  const guard = useOnboardingGuard("game");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <GameStep hasInvite={guard.hasInvite} />;
}

function GameStep({ hasInvite }: { hasInvite: boolean }) {
  const router = useRouter();
  const { athlete } = useAuth();
  const { saving, error, save } = useStepSave();
  const [gender, setGender] = React.useState<Gender | null>(() => asGender(athlete?.gender));
  const [weight, setWeight] = React.useState<WeightEntry>(() => initialWeightEntry(athlete?.current_weight));
  const [instagram, setInstagram] = React.useState(() => formatInstagramHandle(athlete?.instagram_handle));

  const [weightAttempt, setWeightAttempt] = React.useState(0);

  const lbs = weightToSaveLbs(weight);
  const rest = gender != null && isValidInstagramInput(instagram);
  const valid = lbs != null && rest;

  const onWeight = (next: WeightEntry) => {
    setWeight(next);
    if (weightToSaveLbs(next) != null) setWeightAttempt(0);
  };

  const onContinue = async () => {
    if (lbs == null) {
      setWeightAttempt((n) => n + 1);
      return;
    }
    if (!valid) return;
    const saved = await save({
      gender,
      current_weight: lbs,
      instagram_handle: normalizeInstagramHandle(instagram),
    });
    if (saved) router.push(ONBOARDING_STEP_HREF.train);
  };

  return (
    <StepScreen
      testID="onboarding-game"
      step={3}
      onBack={() => router.dismissTo(ONBOARDING_STEP_HREF.about)}
      title="Your game"
      invite={hasInvite}
      titleClassName="mt-3"
      cta={{ label: "Continue", onPress: () => void onContinue(), disabled: lbs != null && !rest, dimmed: !valid, busy: saving }}
      error={error}
    >
      <View className="mt-5 gap-5">
        <EloField label="Gender" helper="Used for competition brackets.">
          <SegmentedControl testID="game-gender" label="Gender" options={GENDER_OPTIONS} value={gender} onChange={setGender} />
        </EloField>
        <WeightField entry={weight} onChange={onWeight} errorAttempt={weightAttempt} />
        <InstagramField
          testID="game-instagram"
          label="Instagram (optional)"
          placeholder="@yourhandle"
          helper=""
          value={instagram}
          onChange={setInstagram}
        />
      </View>
    </StepScreen>
  );
}
