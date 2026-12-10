/**
 * One-screen setup for an invitee (jr_be spec 016, AC2.4 and AC2.5).
 *
 * Attribution is written first, at the first authenticated moment, so it
 * survives stalling here. Then one screen: waiver, first and last name
 * (prefilled from the account), gender, date of birth (16+), weight. City
 * is deferred. Saving activates the profile and returns to `app/index.tsx`,
 * which runs the claim.
 *
 * Home gym (spec gym-signup-private-gyms 5.2, jits-6mk1.4): once attribution
 * is recorded, `get_my_inviter_gym` reads the inviter's gym. With one, a
 * choice group above Save offers `Join {first name} at {gym}` (the default,
 * so the default path needs no extra tap) or `Free agent (no gym)`, saved by
 * the one `set_my_home_gym` call. With none, or on an error, the athlete is
 * a free agent as before (spec 016 plan 10.4, amended).
 */
import * as React from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { Redirect, useRouter, type Href } from "expo-router";
import { recordInviteAttribution } from "@jits/shared/api/invites";
import { claimFailureView, inviteSetupBanner } from "@jits/shared/utils";
import { AppHeader } from "@/components/layout/app-header";
import { Plate } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { SelectCheck, selectionSurface } from "@/components/ui/elo-system/selection";
import { IdentityStep } from "@/components/profile-setup/identity-step";
import { LegalLinks } from "@/components/legal/legal-links";
import { TermsKeyPoints } from "@/components/legal/terms-key-points";
import { LEGAL_AGREE_LABEL } from "@/lib/legal/legal-copy";
import { FREE_AGENT_OPTION, type WizardValues } from "@/components/profile-setup/types";
import { InviterGymChoice, type InviterGymChoiceValue } from "@/components/profile-setup/inviter-gym-choice";
import { selectedFromInviter } from "@/components/profile-setup/gym-picker";
import { INVITER_GYM_WAIT_MS, useInviteHomeGym } from "@/lib/profile-setup/use-invite-home-gym";
import { useAuth } from "@/lib/auth/hooks";
import { supabase } from "@/lib/supabase/client";
import { useSetupData } from "@/lib/profile-setup/use-setup-data";
import { useSetupSubmit } from "@/lib/profile-setup/use-setup-submit";
import { isAtLeast16, isValidDateOfBirth } from "@/lib/profile-setup/validation";
import { usePendingInvite } from "@/lib/invites/use-pending-invite";
import { clearPendingInvite, deferPushUntilFirstMatch, type PendingInvite } from "@/lib/invites/pending-invite";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { cn } from "@/lib/cn";

const UNDERAGE_COPY = "You must be 16 or older to compete on ELO RATED.";
const WRONG_CODE_COPY = "That code didn't match. Check it and try again.";

const inviteKey = (p: PendingInvite) => p.token ?? `code:${p.code}`;

function metaName(meta: Record<string, unknown> | undefined): { first: string; last: string } {
  const given = typeof meta?.given_name === "string" ? meta.given_name : "";
  const family = typeof meta?.family_name === "string" ? meta.family_name : "";
  if (given || family) return { first: given, last: family };
  const full = typeof meta?.full_name === "string" ? meta.full_name : typeof meta?.name === "string" ? meta.name : "";
  const [first = "", ...rest] = full.trim().split(/\s+/);
  return { first, last: rest.join(" ") };
}

export default function InviteSetupScreen() {
  const { user, athlete, signOut } = useAuth();
  const router = useRouter();
  const tokens = useThemedTokens();
  const { pending, loaded } = usePendingInvite();
  const setup = useSetupData(user?.id ?? null);
  const [waiverAccepted, setWaiverAccepted] = React.useState(false);
  const [values, setValues] = React.useState<WizardValues | null>(null);
  const home = useInviteHomeGym();
  const [gymChoice, setGymChoice] = React.useState<InviterGymChoiceValue>("inviter");

  // Attribute before anything else (idempotent server side, first write
  // wins), once per pending invite: a code attribution counts against the
  // code throttle, so it must not re-run on a token refresh or a remount. A
  // wrong or throttled code goes back to code entry before setup, so the
  // claim never counts the same wrong code a second time.
  const userId = user?.id ?? null;
  const attributedRef = React.useRef<string | null>(null);
  const { lookup: lookupInviterGym } = home;
  // No pending invite on this device: any attribution is already on the
  // server, so the inviter's gym can be read straight away.
  React.useEffect(() => {
    if (userId && loaded && !pending) lookupInviterGym();
  }, [userId, loaded, pending, lookupInviterGym]);
  React.useEffect(() => {
    if (!userId || !pending) return;
    const key = `${userId}:${inviteKey(pending)}`;
    if (attributedRef.current === key) return;
    attributedRef.current = key;
    void deferPushUntilFirstMatch();
    void (async () => {
      const res = await recordInviteAttribution(supabase, {
        token: pending.token,
        code: pending.code,
        gateway: pending.gateway,
        firstTouchAt: pending.first_touch_at,
      });
      // The inviter's gym is read only after attribution, so the server can
      // see who invited this athlete (it also runs when attribution failed:
      // an earlier attribution may exist; any error is just free agent).
      const r = pending.code && res.ok ? res.data : null;
      const throttled = !!r && !r.ok && r.code === "throttled";
      if (!r || (!throttled && !(r.ok && r.result === "invalid"))) {
        lookupInviterGym();
        return;
      }
      const retryAfterS = !r.ok ? r.retry_after_s : null;
      const msg = throttled ? claimFailureView("throttled", { retryAfterS }).message : WRONG_CODE_COPY;
      await clearPendingInvite();
      router.replace({
        pathname: "/invite-code",
        params: { msg, ...(retryAfterS ? { until: String(Date.now() + retryAfterS * 1000) } : {}) },
      } as Href);
    })();
  }, [userId, pending, router, lookupInviterGym]);

  React.useEffect(() => {
    if (values || !setup.data) return;
    const row = setup.data.athlete;
    const meta = metaName(user?.user_metadata as Record<string, unknown> | undefined);
    setValues({
      firstName: row?.first_name ?? meta.first,
      lastName: row?.last_name ?? meta.last,
      weight: row?.current_weight ? String(row.current_weight) : "",
      gymId: FREE_AGENT_OPTION,
      gender: row?.gender ?? "",
      dateOfBirth: row?.date_of_birth ?? "",
      city: row?.city ?? "",
      instagram: "",
      gymInstagram: "",
    });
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
  });

  // A double tap while Save waits for the gym lookup counts once.
  const saving = React.useRef(false);

  if (!user) return <Redirect href="/signup" />;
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

  const underage = isValidDateOfBirth(values.dateOfBirth) && !isAtLeast16(values.dateOfBirth);

  const save = async () => {
    if (!waiverAccepted || underage || loading || saving.current) return;
    saving.current = true;
    try {
      let inviter = home.inviter;
      if (home.status !== "done") {
        const settled = await home.settle(INVITER_GYM_WAIT_MS);
        // A gym that turned up during the wait is now on screen: let the
        // athlete see the choice before anything is saved.
        if (settled.inviter) return;
        inviter = null;
      }
      const join = !!inviter && gymChoice === "inviter";
      await submit({
        ...values,
        gymId: join ? inviter!.gym.id : FREE_AGENT_OPTION,
        gym: join ? selectedFromInviter(inviter!) : null,
      });
    } finally {
      saving.current = false;
    }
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
          onNext={() => void save()}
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
