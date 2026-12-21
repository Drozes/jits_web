import * as React from "react";
import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { InviterGym } from "@jits/shared/api/gyms";
import { InviteBannerPlate } from "@/components/onboarding/invite-banner-plate";
import { InviteGymGroup } from "@/components/onboarding/invite-gym-group";
import { OnboardingLoading } from "@/components/onboarding/onboarding-loading";
import { OnboardingTitle } from "@/components/onboarding/onboarding-title";
import { TrainCityGroup } from "@/components/onboarding/train-city-group";
import { TrainGymGroup } from "@/components/onboarding/train-gym-group";
import { selectedFromInviter } from "@/components/profile-setup/gym-picker";
import { InstagramField } from "@/components/profile-setup/instagram-field";
import { FREE_AGENT_OPTION } from "@/components/profile-setup/types";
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
import { useTrainInviterGym } from "@/lib/onboarding/use-invite-onboarding";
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
  inviteLead: "If you pick a gym, your city comes from it.",
  cityNeeded: "Add your city to finish.",
} as const;

/**
 * `/onboarding/train` (specs/signup-gk section 5 row 4, boards G-07 / GK-07):
 * Where you train, 4 of 4. City first (Use my location, then the City
 * search), then Home gym (Search gyms, the pick, Free agent, Add a gym that
 * isn't listed; Option E). Finish writes the gym or free agent, checks
 * activation and goes to You're in. Keep the guard call first. With a gym
 * or Free agent chosen and City still empty, "Add your city to finish."
 * shows under City, so Finish is never off without a reason.
 *
 * Invite path (GK-L-09 state 2, S9): with a pending invite and an inviter
 * gym, the step opens on "Join {inviter} at {gym}" (preselected), Free agent
 * and "Pick a different gym" under the subtitle, with no City row: the city
 * comes from the gym, and a free agent's stays unset. No Gym Instagram field
 * either (the old invite setup hides it too). "Pick a different gym" turns
 * the step into the standard one with the gym's city filled and the search
 * open. Nothing is written before Finish, so Your game cannot activate.
 */
export default function OnboardingTrainScreen() {
  const guard = useOnboardingGuard("train");
  const invite = useTrainInviterGym();
  if (guard.status !== "ready" || !invite.ready) return <OnboardingLoading />;
  return <TrainForm hasInvite={guard.hasInvite} inviter={invite.inviter} />;
}

const NO_GYM_INSTAGRAM = gymInstagramField("", null, { isAdmin: false, managedGymIds: [] });

function TrainForm({ hasInvite, inviter }: { hasInvite: boolean; inviter: InviterGym | null }) {
  const router = useRouter();
  const insets = useWindowInsets();
  const { athlete } = useAuth();
  const data = useTrainData(athlete?.id ?? null, athlete?.platform_role);
  const [inviteRows, setInviteRows] = React.useState(inviter !== null);
  const [values, setValues] = React.useState<TrainValues>(() => ({
    city: inviter ? (inviter.gym.city_label ?? "") : (athlete?.city ?? ""),
    gymId: inviter ? inviter.gym.id : "",
    gymInstagram: "",
    gym: inviter ? selectedFromInviter(inviter) : null,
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
  const gymInstagram = inviteRows ? NO_GYM_INSTAGRAM : gymInstagramField(values.gymId, values.gym ?? null, data.access);
  const { finish, finishing, error, clearGymError } = useFinishSignup(gymInstagram, { cityOptional: inviteRows });
  // A gym refusal is about the choice it was made for: drop it on a new pick.
  // Save and activation errors stay; on mount there is no gym error to clear.
  React.useEffect(clearGymError, [values.gymId, values.newGym, clearGymError]);

  const onFinish = async () => {
    const res = await finish(values);
    if (!res.ok && res.code === "GYM_EXISTS" && values.newGym) {
      overlay.openSheet(values.newGym.typed, values.newGym, "draft");
    }
  };
  const back = () => router.dismissTo(ONBOARDING_STEP_HREF.game as never);
  const pickDifferent = () => {
    setInviteRows(false);
    onChange({ city: athlete?.city || inviter?.gym.city_label || "", gymId: "", gym: null });
    overlay.onOpenChange(true);
  };
  const complete = inviteRows ? values.gymId !== "" : isTrainingComplete(values);

  return (
    <View testID="onboarding-train" className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <StepBar step={4} onBack={back} testID="train-step-bar" />
      <ScrollView className="flex-1" contentContainerClassName="px-4 pb-6" keyboardShouldPersistTaps="handled">
        {hasInvite ? <InviteBannerPlate className="mt-[14px]" /> : null}
        <OnboardingTitle className="mt-4">{TRAIN_COPY.title}</OnboardingTitle>
        {inviteRows && inviter ? (
          <>
            <Text className="mt-[7px] font-body text-subhead text-ink-2">{TRAIN_COPY.inviteLead}</Text>
            <Label weight="bold" accessibilityRole="header" className="mb-2 mt-6">
              {TRAIN_COPY.homeGym}
            </Label>
            <InviteGymGroup
              inviter={inviter}
              gymId={values.gymId}
              onJoin={() =>
                onChange({
                  gymId: inviter.gym.id,
                  gym: selectedFromInviter(inviter),
                  city: inviter.gym.city_label ?? "",
                })
              }
              onFreeAgent={() => onChange({ gymId: FREE_AGENT_OPTION, city: athlete?.city ?? "" })}
              onPickDifferent={pickDifferent}
            />
          </>
        ) : (
          <>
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
            {values.gymId !== "" && !values.city.trim() ? (
              <Text testID="train-city-needed" accessibilityLiveRegion="polite" className="mt-2 font-body text-small text-ink-2">
                {TRAIN_COPY.cityNeeded}
              </Text>
            ) : null}
            <Label weight="bold" accessibilityRole="header" className="mb-2 mt-6">
              {TRAIN_COPY.homeGym}
            </Label>
            <TrainGymGroup values={values} onChange={onChange} overlay={overlay} />
          </>
        )}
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
          disabled={!complete || finishing}
          busy={finishing}
        />
      </PinnedCtaBar>
    </View>
  );
}
