/**
 * One-screen setup for an invitee (jr_be spec 016, AC2.4 and AC2.5).
 *
 * Attribution is written first, at the first authenticated moment, so it
 * survives stalling here. Then one screen: waiver, first and last name
 * (prefilled from the account), gender, date of birth (18+), weight. City
 * is deferred. Saving activates the profile and returns to `app/index.tsx`,
 * which runs the claim.
 *
 * Home gym (spec gym-signup-private-gyms 5.2, jits-6mk1.4): once attribution
 * is recorded, `get_my_inviter_gym` reads the inviter's gym. With one, a
 * choice group above Save offers `Join {first name} at {gym}` (the default,
 * so the default path needs no extra tap) or `Free agent (no gym)`, saved by
 * the one `set_my_home_gym` call. With none, or on an error, the athlete is
 * a free agent as before (spec 016 plan 10.4, amended). Attribution and
 * the wrong-code redirect live in `useInviteAttribution`; Save (and its wait
 * for an in-flight gym lookup) in `useInviteSave`. The button reads
 * "Get Started".
 */
import * as React from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { Redirect } from "expo-router";
import { inviteSetupBanner, UNDERAGE_COPY } from "@jits/shared/utils";
import { AppHeader } from "@/components/layout/app-header";
import { Plate } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { SelectCheck, selectionSurface } from "@/components/ui/elo-system/selection";
import { IdentityStep } from "@/components/profile-setup/identity-step";
import { LegalLinks } from "@/components/legal/legal-links";
import { TermsKeyPoints } from "@/components/legal/terms-key-points";
import { LEGAL_AGREE_LABEL } from "@/lib/legal/legal-copy";
import type { WizardValues } from "@/components/profile-setup/types";
import { InviterGymChoice, type InviterGymChoiceValue } from "@/components/profile-setup/inviter-gym-choice";
import { useInviteHomeGym } from "@/lib/profile-setup/use-invite-home-gym";
import { useInviteSave } from "@/lib/profile-setup/use-invite-save";
import { inviteSetupInitialValues } from "@/lib/profile-setup/invite-setup-values";
import { useAuth } from "@/lib/auth/hooks";
import { useSetupData } from "@/lib/profile-setup/use-setup-data";
import { useSetupSubmit } from "@/lib/profile-setup/use-setup-submit";
import { isAtLeastMinAge, isValidDateOfBirth } from "@/lib/profile-setup/validation";
import { usePendingInvite } from "@/lib/invites/use-pending-invite";
import { useInviteAttribution } from "@/lib/invites/use-invite-attribution";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { cn } from "@/lib/cn";
import { registerHref } from "@/lib/onboarding/routes";
import { getLastSignupFlag } from "@/lib/onboarding/signup-flow-flag";

export default function InviteSetupScreen() {
  const { user, athlete, signOut } = useAuth();
  const tokens = useThemedTokens();
  const { pending, loaded } = usePendingInvite();
  const setup = useSetupData(user?.id ?? null);
  const [waiverAccepted, setWaiverAccepted] = React.useState(false);
  const [values, setValues] = React.useState<WizardValues | null>(null);
  const home = useInviteHomeGym();
  const [gymChoice, setGymChoice] = React.useState<InviterGymChoiceValue>("inviter");

  const userId = user?.id ?? null;
  useInviteAttribution({ userId, pending, loaded, onAttributed: home.lookup });

  React.useEffect(() => {
    if (values || !setup.data) return;
    setValues(inviteSetupInitialValues(setup.data.athlete, user?.user_metadata as Record<string, unknown> | undefined));
  }, [setup.data, user, values]);

  const { loading, error, submit, clearGymError } = useSetupSubmit({
    athleteId: setup.data?.athlete?.id ?? null,
    authUserId: user?.id ?? null,
    waiverId: setup.data?.waiverId ?? null,
    isEditing: false,
    onAfterTos: () => {},
    gymInstagramFor: () => ({ visible: false, readOnly: false, storedHandle: null, canManage: false }),
    // Neutral save errors only when no gym is on screen (J3 review minor 4).
    hasGymField: !!home.inviter,
    analyticsSource: "invite_setup",
  });

  const invite = useInviteSave({ home, gymChoice, submit });

  // Signed out: the register screen of this run's flow (Welcome while
  // `signup_gk` is on, its guard re-checks; "/signup" otherwise, as before).
  if (!user) return <Redirect href={registerHref(getLastSignupFlag()?.enabled ? "gk" : "legacy") as never} />;
  if (athlete?.status === "active") return <Redirect href="/" />;

  if (!values || !loaded) {
    return (
      <View className="flex-1 items-center justify-center bg-surface gap-4 px-6">
        {setup.error ? (
          <>
            <Text className="font-body text-callout text-ink-2 text-center">{setup.error}</Text>
            <Button label="Try Again" onPress={() => void setup.reload()} />
          </>
        ) : (
          <ActivityIndicator color={tokens.textSecondary} accessibilityLabel="Loading setup" />
        )}
      </View>
    );
  }

  const underage = isValidDateOfBirth(values.dateOfBirth) && !isAtLeastMinAge(values.dateOfBirth);

  const save = () => {
    if (!waiverAccepted || underage || loading) return;
    void invite.save(values);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }} className="bg-surface">
      <AppHeader title="Your Profile" />
      <ScrollView contentContainerStyle={{ padding: 24, gap: 20 }} keyboardShouldPersistTaps="handled">
        {pending ? (
          <View
            testID="invite-setup-banner"
            accessibilityRole="summary"
            className="rounded-sm border border-hairline-strong bg-surface-2 px-4 py-3"
          >
            <Text className="font-heading text-callout text-ink">
              {inviteSetupBanner(pending.code ? "challenge" : null)}
            </Text>
          </View>
        ) : null}

        <Plate className="gap-3">
          {/* The same waiver notice as profile setup (owner decision, jits-rog5.8). */}
          <TermsKeyPoints maxHeight={280} />
          <LegalLinks />
          <StatePressable
            dim
            testID="invite-setup-waiver"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: waiverAccepted }}
            accessibilityLabel={LEGAL_AGREE_LABEL}
            onPress={() => setWaiverAccepted((v) => !v)}
            className="flex-row items-start gap-3"
          >
            <View
              className={cn(
                "mt-0.5 h-5 w-5 items-center justify-center rounded-xs border",
                selectionSurface(waiverAccepted),
              )}
            >
              {waiverAccepted ? <SelectCheck size={13} /> : null}
            </View>
            <Text className="flex-1 font-body text-callout text-ink leading-5">{LEGAL_AGREE_LABEL}</Text>
          </StatePressable>
        </Plate>

        {underage ? (
          <Text testID="invite-setup-underage" accessibilityRole="alert" className="font-body text-callout text-negative">
            {UNDERAGE_COPY}
          </Text>
        ) : null}
        {!waiverAccepted ? (
          <Text className="font-body text-small text-ink-3">Accept the waiver to continue.</Text>
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" className="font-body text-callout text-negative">
            {error}
          </Text>
        ) : null}

        <IdentityStep
          values={values}
          onChange={(patch) => setValues((v) => (v ? { ...v, ...patch } : v))}
          onNext={save}
          continueLabel="Get Started"
          continueBusy={invite.waiting}
          beforeContinue={
            home.inviter ? (
              <InviterGymChoice
                inviter={home.inviter}
                value={gymChoice}
                disabled={loading}
                onChange={(next) => {
                  setGymChoice(next);
                  clearGymError();
                }}
              />
            ) : null
          }
        />
        {loading ? <ActivityIndicator color={tokens.textSecondary} accessibilityLabel="Saving profile" /> : null}

        <Button variant="ghost" height={44} label="Sign out" onPress={() => void signOut()} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
