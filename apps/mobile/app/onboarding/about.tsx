import * as React from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { OnboardingLoading } from "@/components/onboarding/onboarding-loading";
import { AboutFields } from "@/components/onboarding/about-fields";
import { PhotoAvatar } from "@/components/onboarding/photo-avatar";
import { StepScreen } from "@/components/onboarding/step-screen";
import { athletePhotoSource } from "@/lib/athlete-photo";
import { useAuth } from "@/lib/auth/hooks";
import {
  deriveDisplayName,
  deriveSsoName,
  isAboutValid,
  profilePhotoSource,
  type AboutValues,
} from "@/lib/onboarding/about-profile";
import { ONBOARDING_STEP_HREF } from "@/lib/onboarding/routes";
import { useOnboardingGuard } from "@/lib/onboarding/use-onboarding-guard";
import { useStepSave } from "@/lib/onboarding/use-step-save";
import { useProfilePhotoUpload } from "@/lib/profile/use-profile-photo-upload";

const ABOUT_COPY = {
  title: "About you",
  photoOptional: "Optional. Athletes see it in the Arena and on rankings.",
  cta: "Continue",
} as const;

/**
 * `/onboarding/about` (specs/signup-gk section 5: About you, 2 of 4; boards
 * GK-04 Google, GK-05 Apple or email). Keep the guard call first: it
 * redirects when this is not the athlete's step.
 */
export default function OnboardingAboutScreen() {
  const guard = useOnboardingGuard("about");
  if (guard.status !== "ready") return <OnboardingLoading />;
  return <AboutStep hasInvite={guard.hasInvite} />;
}

function AboutStep({ hasInvite }: { hasInvite: boolean }) {
  const router = useRouter();
  const { user, athlete } = useAuth();
  const photo = useProfilePhotoUpload();
  const { saving, error, save } = useStepSave("about");
  const [values, setValues] = React.useState<AboutValues>(() => {
    const sso = deriveSsoName(user?.user_metadata as Record<string, unknown> | undefined);
    return {
      firstName: athlete?.first_name || sso.first,
      lastName: athlete?.last_name || sso.last,
      dateOfBirth: athlete?.date_of_birth ?? "",
    };
  });
  const onChange = React.useCallback((patch: Partial<AboutValues>) => setValues((v) => ({ ...v, ...patch })), []);

  const valid = isAboutValid(values);
  const displayName = deriveDisplayName(values.firstName, values.lastName);
  const photoUrl = athlete?.profile_photo_url ?? null;
  const hasPhoto = athletePhotoSource(photoUrl) != null;

  const onContinue = async () => {
    if (!valid) return;
    const saved = await save({
      first_name: values.firstName.trim(),
      last_name: values.lastName.trim(),
      display_name: displayName,
      date_of_birth: values.dateOfBirth,
    });
    if (saved) router.push(ONBOARDING_STEP_HREF.game);
  };

  return (
    <StepScreen
      testID="onboarding-about"
      step={2}
      onBack={() => router.dismissTo(ONBOARDING_STEP_HREF.agreement)}
      title={ABOUT_COPY.title}
      invite={hasInvite}
      cta={{ label: ABOUT_COPY.cta, onPress: () => void onContinue(), disabled: !valid, busy: saving }}
      error={error}
    >
      <View className="mt-6 items-center">
        <PhotoAvatar
          testID="about-photo"
          displayName={displayName}
          photoUrl={photoUrl}
          source={profilePhotoSource(photoUrl)}
          onPick={() => void photo.pickAndUpload()}
          onRemove={() => void photo.remove()}
          busy={photo.busy}
        />
        {hasPhoto ? null : (
          <Text testID="about-photo-optional" className="max-w-[300px] text-center font-body text-small text-ink-3">
            {ABOUT_COPY.photoOptional}
          </Text>
        )}
      </View>
      <AboutFields values={values} onChange={onChange} />
    </StepScreen>
  );
}
