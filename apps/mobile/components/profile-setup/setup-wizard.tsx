import * as React from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Button } from "@/components/ui/elo-system/button";
import { useAuth } from "@/lib/auth/hooks";
import { useSetupSubmit } from "@/lib/profile-setup/use-setup-submit";
import { gymInstagramField, type GymAccess } from "@/lib/profile-setup/gym-instagram";
import { formatInstagramHandle, normalizeInstagramHandle } from "@jits/shared/utils";
import { track } from "@/lib/analytics";
import type { SetupAthleteRow } from "@/lib/profile-setup/use-setup-data";
import { usePickedGymHandle, type HandleGym } from "@/lib/profile-setup/use-picked-gym-handle";
import { IdentityStep } from "./identity-step";
import { TosStep } from "./tos-step";
import { TrainingStep } from "./training-step";
import { SignupLocationCard } from "./signup-location-card";
import { useSignupLocation } from "@/lib/profile-setup/signup-location/use-signup-location";
import { FREE_AGENT_OPTION, NEW_GYM_OPTION, type SelectedGym, type WizardStep, type WizardValues } from "./types";
import { WizardProgress } from "./wizard-progress";

const STEP_LABELS: Record<WizardStep, string> = {
  tos: "Terms of Service",
  identity: "Who Are You",
  training: "Where You Train",
};

/**
 * Best-effort first/last name from the auth session's metadata, used to prefill
 * the identity step for SSO signups. Google ID-token sign-in populates
 * `given_name`/`family_name` (and `name`/`full_name`); email/password signups
 * have none, so this returns blanks. Birthdate is not provided by Google, so it
 * always stays a manual field.
 */
function deriveSsoName(meta: Record<string, unknown> | undefined): {
  first: string;
  last: string;
} {
  if (!meta) return { first: "", last: "" };
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const given = str(meta.given_name);
  const family = str(meta.family_name);
  if (given || family) return { first: given, last: family };
  const full = str(meta.full_name) || str(meta.name);
  if (!full) return { first: "", last: "" };
  const parts = full.split(/\s+/);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

interface SetupWizardProps {
  authUserId: string;
  athlete: SetupAthleteRow | null;
  /** The athlete's current gym (any status); see `useSetupData`. */
  currentGym?: SelectedGym | null;
  cities: string[];
  waiverId: string | null;
  hasAcceptedTos: boolean;
  isEditing: boolean;
  gymAccess: GymAccess;
}

/** ELO-styled multi-step setup wizard. */
export function SetupWizard({
  authUserId,
  athlete,
  currentGym = null,
  cities,
  waiverId,
  hasAcceptedTos,
  isEditing,
  gymAccess,
}: SetupWizardProps) {
  const router = useRouter();
  const { signOut, user } = useAuth();
  const ssoName = deriveSsoName(
    user?.user_metadata as Record<string, unknown> | undefined,
  );

  const steps = React.useMemo<WizardStep[]>(() => {
    const list: WizardStep[] = [];
    if (!hasAcceptedTos) list.push("tos");
    list.push("identity", "training");
    return list;
  }, [hasAcceptedTos]);

  const [currentStep, setCurrentStep] = React.useState<WizardStep>(steps[0]);
  const [values, setValues] = React.useState<WizardValues>({
    // New signups have no athlete row yet; fall back to the SSO-provided name so
    // Google users don't retype what we already know. Existing names win.
    firstName: athlete?.first_name || ssoName.first,
    lastName: athlete?.last_name || ssoName.last,
    weight: athlete?.current_weight?.toString() ?? "",
    // No pre-selection for new signups: gymId starts empty so the user must
    // actively pick a real gym or free agent. The edit flow seeds the existing
    // gym, or the free-agent sentinel when the athlete is already a free agent.
    // `currentGym.id` wins: a merged entry is read as its target (jits-6mk1.5).
    gymId: athlete?.free_agent
      ? FREE_AGENT_OPTION
      : (currentGym?.id ?? athlete?.primary_gym_id ?? ""),
    gender: athlete?.gender ?? "",
    dateOfBirth: athlete?.date_of_birth ?? "",
    city: athlete?.city ?? "",
    instagram: formatInstagramHandle(athlete?.instagram_handle),
    gymInstagram: formatInstagramHandle(currentGym?.instagramHandle),
    gym: athlete?.free_agent ? null : currentGym,
    newGym: null,
  });
  const currentIdx = steps.indexOf(currentStep);
  // Edit Profile only (an existing, non-pending athlete): the saved date of
  // birth, which passes the 18 gate while unchanged. Athletes who joined
  // under the old 16 minimum are grandfathered, not locked out of editing.
  const storedDob = isEditing ? (athlete?.date_of_birth ?? null) : null;

  // One view per step shown (a step revisited with Back counts again). Not
  // for Edit Profile, which is not part of the activation funnel. The city
  // and gym picks (location card, gym search, New gym sheet) live inside the
  // "training" step and send no step view of their own.
  const lastViewedStep = React.useRef<WizardStep | null>(null);
  React.useEffect(() => {
    if (isEditing || lastViewedStep.current === currentStep) return;
    lastViewedStep.current = currentStep;
    track("setup_step_viewed", {
      step: currentStep,
      step_index: currentIdx,
      step_count: steps.length,
      source: "profile_setup",
    });
  }, [isEditing, currentStep, currentIdx, steps.length]);

  const goNext = React.useCallback(() => {
    if (currentIdx < steps.length - 1) setCurrentStep(steps[currentIdx + 1]);
  }, [currentIdx, steps]);
  const goBack = React.useCallback(() => {
    if (currentIdx > 0) setCurrentStep(steps[currentIdx - 1]);
  }, [currentIdx, steps]);
  const onChange = React.useCallback(
    (patch: Partial<WizardValues>) => setValues((v) => ({ ...v, ...patch })),
    [],
  );

  // The picked gym's stored handle comes with it (search row, current gym);
  // the inviter's gym has none, so it is read by id (jits-jtqh). Edit Profile
  // whose current gym read failed keeps `primary_gym_id` with no gym data:
  // its handle is read by id too, so a member still sees it read-only.
  const [idHandle, setIdHandle] = React.useState<{ gymId: string; handle: string } | null>(null);
  const handleGym = React.useMemo<HandleGym | null>(() => {
    if (values.gym) return values.gym;
    const id = values.gymId;
    if (!id || id === FREE_AGENT_OPTION || id === NEW_GYM_OPTION) return null;
    const known = idHandle?.gymId === id ? idHandle.handle : null;
    return { id, instagramHandle: known, handleUnknown: known === null };
  }, [values.gym, values.gymId, idHandle]);
  const gymInstagramFor = React.useCallback(
    (gymId: string) => gymInstagramField(gymId, handleGym, gymAccess),
    [gymAccess, handleGym],
  );
  usePickedGymHandle(
    handleGym,
    React.useCallback(
      (gymId: string, handle: string) => {
        setIdHandle({ gymId, handle });
        setValues((v) => {
          const selectedId = v.gym ? v.gym.id : v.gymId;
          if (selectedId !== gymId || (v.gym && v.gym.instagramHandle !== null)) return v;
          // Show the stored handle, as a pick with its handle does; a manager
          // who already typed one keeps it (they may change it).
          const canManage = gymAccess.isAdmin || gymAccess.managedGymIds.includes(gymId);
          const keepTyped = canManage && normalizeInstagramHandle(v.gymInstagram) !== null;
          return {
            ...v,
            gym: v.gym ? { ...v.gym, instagramHandle: handle, handleUnknown: false } : v.gym,
            gymInstagram: keepTyped ? v.gymInstagram : formatInstagramHandle(handle),
          };
        });
      },
      [gymAccess],
    ),
  );

  const { loading, error, acceptTos, submit, clearGymError } = useSetupSubmit({
    athleteId: athlete?.id ?? null,
    authUserId,
    waiverId,
    isEditing,
    onAfterTos: goNext,
    gymInstagramFor,
  });
  // A gym refusal (GYM_EXISTS and friends) is about the choice it was made
  // for: drop it as soon as the athlete picks something else.
  React.useEffect(() => {
    clearGymError();
  }, [values.gymId, values.newGym, clearGymError]);

  // Signup location card (jits-6mk1.10): first-time setup only, from the
  // first time "Where you train" shows; held here so it never comes back
  // during this signup.
  const location = useSignupLocation({
    enabled: !isEditing && currentStep === "training",
    city: values.city,
    onCity: (city) => onChange({ city }),
  });

  const handleExit = React.useCallback(async () => {
    await signOut();
    router.replace("/login");
  }, [signOut, router]);

  return (
    <View className="gap-6">
      <WizardProgress
        currentIdx={currentIdx}
        total={steps.length}
        label={STEP_LABELS[currentStep]}
      />

      {currentStep === "tos" && (
        <TosStep onAccept={acceptTos} onExit={handleExit} />
      )}
      {currentStep === "identity" && (
        <IdentityStep
          values={values}
          onChange={onChange}
          onNext={goNext}
          storedDob={storedDob}
        />
      )}
      {currentStep === "training" && (
        <TrainingStep
          values={values}
          onChange={onChange}
          onSubmit={submit}
          loading={loading}
          isEditing={isEditing}
          cities={cities}
          gymInstagram={gymInstagramFor(values.gymId)}
          header={
            location.showCard ? (
              <SignupLocationCard
                busy={location.phase === "locating"}
                onUseLocation={location.requestLocation}
                onTypeCity={location.typeCity}
              />
            ) : null
          }
          cityAssist={
            isEditing
              ? undefined
              : {
                  open: location.cityOpen,
                  onOpenChange: location.setCityOpen,
                  hint: location.cityHint,
                  prefilledCity: location.prefilledCity,
                  quietSubmit: location.showCard,
                  gymOpenPending: location.gymOpenPending,
                  onGymOpenHandled: location.clearGymOpen,
                }
          }
        />
      )}

      {error ? (
        <Text className="font-body text-body text-negative text-center">
          {error}
        </Text>
      ) : null}

      {currentIdx > 0 && currentStep !== "tos" && (
        <Button variant="ghost" height={44} label="Back" onPress={goBack} disabled={loading} />
      )}

      {/* Sign-out escape hatch on the identity/training steps. The TOS step
          renders its own "Exit" affordance, so it is excluded here to avoid a
          duplicate. Without this, a pending athlete who accepted TOS in a prior
          session lands on the identity step (which has no Back) and is trapped
          with no way to switch accounts. */}
      {currentStep !== "tos" && (
        <Button variant="ghost" height={44} label="Sign Out" onPress={handleExit} disabled={loading} />
      )}
    </View>
  );
}
