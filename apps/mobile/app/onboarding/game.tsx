import * as React from "react";
import { Keyboard, View, type TextInput } from "react-native";
import { useRouter } from "expo-router";
import { formatInstagramHandle, isValidInstagramInput, normalizeInstagramHandle } from "@jits/shared/utils";
import { OnboardingLoading } from "@/components/onboarding/onboarding-loading";
import { StepScreen } from "@/components/onboarding/step-screen";
import { WeightField } from "@/components/onboarding/weight-field";
import { InstagramField } from "@/components/profile-setup/instagram-field";
import { EloField } from "@/components/profile-setup/elo-form-field";
import { GroupErrorLine } from "@/components/ui/elo-system/group-error-line";
import { SegmentedControl } from "@/components/ui/elo-system/segmented-control";
import { focusForAccessibility } from "@/lib/a11y/focus";
import { useAuth } from "@/lib/auth/hooks";
import { initialWeightEntry, weightToSaveLbs, type WeightEntry } from "@/lib/onboarding/weight-units";
import { ONBOARDING_STEP_HREF } from "@/lib/onboarding/routes";
import { trackStepError } from "@/lib/onboarding/step-analytics";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";
import { useStepSave } from "@/lib/onboarding/use-step-save";

type Gender = "M" | "F";

/** Stored values, as the old wizard writes them. */
const GENDER_OPTIONS = [
  { value: "M", label: "Male" },
  { value: "F", label: "Female" },
] as const;

const asGender = (v: string | null | undefined): Gender | null => (v === "M" || v === "F" ? v : null);

/** Your game's gender error (owner decision 2026-12-18). */
export const GAME_COPY = {
  /** Shown under Gender, and read in every segment's label after a failed tap ("Male, Pick one to continue"). */
  genderError: "Pick one to continue",
} as const;

type FocusTarget = "gender" | "weight" | "instagram";

/**
 * `/onboarding/game` (specs/signup-gk section 5: Your game, 3 of 4; board
 * GK-06). Keep the guard call first: it redirects when this is not the
 * athlete's step. No field autofocuses. Continue is never disabled (except
 * while saving): it looks dimmed while the gender is missing, the weight is
 * missing or out of range, or the Instagram handle is invalid, and a tap
 * then saves nothing, shows every applicable error at once ("Pick one to
 * continue" under Gender, the range error under Weight; the Instagram error
 * already shows while typing) and moves focus to the first invalid control
 * in screen order (owner decisions 2026-12-18, the Agreement pattern). The
 * gender error is folded into every segment's label ("Male, Pick one to
 * continue", hint "Required"), so the focus move reads it even with hints
 * off; its line is neither announced on iOS nor a live region on Android
 * (either would read it a second time).
 */
export default function OnboardingGameScreen() {
  const guard = useOnboardingGuard("game");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <GameStep hasInvite={guard.hasInvite} />;
}

function GameStep({ hasInvite }: { hasInvite: boolean }) {
  const router = useRouter();
  const { athlete } = useAuth();
  const { saving, error, save } = useStepSave("game");
  const [gender, setGender] = React.useState<Gender | null>(() => asGender(athlete?.gender));
  const [weight, setWeight] = React.useState<WeightEntry>(() => initialWeightEntry(athlete?.current_weight));
  const [instagram, setInstagram] = React.useState(() => formatInstagramHandle(athlete?.instagram_handle));

  const [weightAttempt, setWeightAttempt] = React.useState(0);
  const [genderMissed, setGenderMissed] = React.useState(false);
  // One per failed tap (a new object each time, so every tap moves focus again).
  const [focusRequest, setFocusRequest] = React.useState<{ target: FocusTarget } | null>(null);
  const genderRef = React.useRef<View>(null);
  const weightRef = React.useRef<TextInput>(null);
  const instagramRef = React.useRef<TextInput>(null);

  const lbs = weightToSaveLbs(weight);
  const instagramValid = isValidInstagramInput(instagram);
  const valid = gender != null && lbs != null && instagramValid;
  // A segment cannot be unpicked, so a picked gender clears the error for good.
  const genderError = genderMissed && gender == null;

  React.useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.target !== "gender") {
      (focusRequest.target === "weight" ? weightRef : instagramRef).current?.focus();
      return;
    }
    // Gender: release the keyboard so the error shows, then move screen reader
    // focus to the first segment after the frame that draws the error and hint.
    Keyboard.dismiss();
    const frame = requestAnimationFrame(() => focusForAccessibility(genderRef.current));
    return () => cancelAnimationFrame(frame);
  }, [focusRequest]);

  const onWeight = (next: WeightEntry) => {
    setWeight(next);
    if (weightToSaveLbs(next) != null) setWeightAttempt(0);
  };

  const onContinue = async () => {
    if (gender == null || lbs == null || !instagramValid) {
      if (gender == null) setGenderMissed(true);
      if (lbs == null) setWeightAttempt((n) => n + 1);
      setFocusRequest({ target: gender == null ? "gender" : lbs == null ? "weight" : "instagram" });
      trackStepError("game", "validation");
      return;
    }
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
      cta={{ label: "Continue", onPress: () => void onContinue(), dimmed: !valid, busy: saving }}
      error={error}
    >
      <View className="mt-5 gap-5">
        <View>
          <EloField label="Gender" helper="Used for competition brackets.">
            <SegmentedControl
              testID="game-gender"
              label="Gender"
              options={GENDER_OPTIONS}
              value={gender}
              onChange={setGender}
              invalid={genderError}
              accessibilityError={genderError ? GAME_COPY.genderError : null}
              firstOptionRef={genderRef}
            />
          </EloField>
          <GroupErrorLine
            testID="game-gender-error"
            announce={false}
            liveRegion={false}
            message={genderError ? GAME_COPY.genderError : null}
          />
        </View>
        <WeightField entry={weight} onChange={onWeight} errorAttempt={weightAttempt} inputRef={weightRef} />
        <InstagramField
          inputRef={instagramRef}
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
