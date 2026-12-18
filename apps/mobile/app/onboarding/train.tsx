import * as React from "react";
import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { OnboardingLoading } from "@/components/onboarding/onboarding-placeholder";
import { TrainCityGroup } from "@/components/onboarding/train-city-group";
import { TrainGymGroup } from "@/components/onboarding/train-gym-group";
import { InstagramField } from "@/components/profile-setup/instagram-field";
import { Button } from "@/components/ui/elo-system/button";
import { GroupErrorLine } from "@/components/ui/elo-system/group-error-line";
import { Label } from "@/components/ui/elo-system/label";
import { PinnedCtaBar } from "@/components/ui/elo-system/pinned-cta-bar";
import { StepBar } from "@/components/ui/elo-system/step-bar";
import { useAuth } from "@/lib/auth/hooks";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { ONBOARDING_STEP_HREF } from "@/lib/onboarding/routes";
import { useFinishSignup, type TrainValues } from "@/lib/onboarding/use-finish-signup";
import { useGymOverlay } from "@/lib/onboarding/use-gym-overlay";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";
import { useTrainData } from "@/lib/onboarding/use-train-data";
import { gymInstagramField } from "@/lib/profile-setup/gym-instagram";
import { useSignupLocation } from "@/lib/profile-setup/signup-location/use-signup-location";
import { isTrainingComplete } from "@/lib/profile-setup/validation";

export const TRAIN_COPY = {
  title: "Where do you train?",
  city: "City",
  homeGym: "Home gym",
  finish: "Finish",
  gymInstagram: "Gym Instagram",
  gymInstagramReadOnly: "Already set for your gym. Only a gym manager can change it.",
  gymInstagramOptional: "Optional.",
} as const;

/**
 * `/onboarding/train` (specs/signup-gk section 5 row 4, boards G-07 / GK-07):
 * Where you train, 4 of 4. City first (Use my location, then the City
 * search), then Home gym (Search gyms, the pick, Free agent, Add a gym that
 * isn't listed; Option E). Finish writes the gym or free agent, checks
 * activation and goes to You're in. Keep the guard call first.
 */
export default function OnboardingTrainScreen() {
  const guard = useOnboardingGuard("train");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <TrainForm />;
}

function TrainForm() {
  const router = useRouter();
  const insets = useWindowInsets();
  const { athlete } = useAuth();
  const data = useTrainData(athlete?.id ?? null, athlete?.platform_role);
  const [values, setValues] = React.useState<TrainValues>(() => ({
    city: athlete?.city ?? "",
    gymId: "",
    gymInstagram: "",
    gym: null,
    newGym: null,
  }));
  const onChange = React.useCallback((patch: Partial<TrainValues>) => setValues((v) => ({ ...v, ...patch })), []);
  const location = useSignupLocation({ enabled: true, city: values.city, onCity: (city) => onChange({ city }) });
  const overlay = useGymOverlay({
    pending: location.gymOpenPending,
    handled: location.clearGymOpen,
    cityOpen: location.cityOpen,
    stillWanted: !!values.city.trim() && values.city === location.prefilledCity && !values.gymId,
  });
  const gymInstagram = gymInstagramField(values.gymId, values.gym ?? null, data.access);
  const { finish, finishing, error, clearGymError } = useFinishSignup(gymInstagram);
  // A gym refusal is about the choice it was made for: drop it on a new pick.
  // Save and activation errors stay; on mount there is no gym error to clear.
  React.useEffect(clearGymError, [values.gymId, values.newGym, clearGymError]);

  const onFinish = async () => {
    const res = await finish(values);
    if (!res.ok && res.code === "GYM_EXISTS" && values.newGym) {
      overlay.openSheet(values.newGym.typed, values.newGym, "draft");
    }
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace(ONBOARDING_STEP_HREF.game as never));

  return (
    <View testID="onboarding-train" className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <StepBar step={4} onBack={back} testID="train-step-bar" />
      <ScrollView className="flex-1" contentContainerClassName="px-4 pb-6" keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" className="mt-4 font-heading text-headline-2xl text-ink">
          {TRAIN_COPY.title}
        </Text>
        <Label weight="bold" accessibilityRole="header" className="mb-2 mt-6">
          {TRAIN_COPY.city}
        </Label>
        <TrainCityGroup
          city={values.city}
          onCity={(city) => onChange({ city })}
          cities={data.cities}
          location={location}
          onCityDismiss={overlay.onCityDismiss}
        />
        <Label weight="bold" accessibilityRole="header" className="mb-2 mt-6">
          {TRAIN_COPY.homeGym}
        </Label>
        <TrainGymGroup values={values} onChange={onChange} overlay={overlay} />
        {gymInstagram.visible ? (
          <View className="mt-6">
            <InstagramField
              label={TRAIN_COPY.gymInstagram}
              placeholder="@gymhandle"
              helper={gymInstagram.readOnly ? TRAIN_COPY.gymInstagramReadOnly : TRAIN_COPY.gymInstagramOptional}
              value={values.gymInstagram}
              onChange={(text) => onChange({ gymInstagram: text })}
              readOnly={gymInstagram.readOnly}
              testID="train-gym-instagram"
            />
          </View>
        ) : null}
        <GroupErrorLine message={error} testID="train-error" />
      </ScrollView>
      <PinnedCtaBar bottomPadding={34} testID="train-cta-bar">
        <Button
          testID="train-finish"
          label={TRAIN_COPY.finish}
          onPress={() => void onFinish()}
          disabled={!isTrainingComplete(values) || finishing}
          busy={finishing}
        />
      </PinnedCtaBar>
    </View>
  );
}
