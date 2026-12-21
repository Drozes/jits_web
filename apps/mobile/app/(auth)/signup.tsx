import * as React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Plate, Wordmark } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { toast } from "@/components/ui";
import { AppHeader } from "@/components/layout/app-header";
import { AuthFormField } from "@/components/auth/auth-form-field";
import { AppleSignInButton } from "@/components/auth/AppleSignInButton";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { APPLE_SIGN_IN_ENABLED } from "@/lib/env";
import { useAuth } from "@/lib/auth/hooks";
import { useSignedInRedirect } from "@/lib/auth/use-signed-in-redirect";
import { InviteBanner } from "@/components/invite/invite-banner";
import { usePendingInvite } from "@/lib/invites/use-pending-invite";
import { track } from "@/lib/analytics";

/**
 * Mobile signup screen. Mirrors wireframe A2 in spirit (account creation),
 * but defers profile details (name, DOB, gym, etc.) to the post-signup
 * setup wizard (`profile-setup.tsx`), matching the current data flow on
 * mobile. Visual pattern: AppHeader + Plate-wrapped credentials form.
 */
export default function SignupScreen() {
  const router = useRouter();
  const { user, isLoading: authLoading, signUp } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [googleSubmitting, setGoogleSubmitting] = React.useState(false);
  // Invite path (jr_be spec 016): banner, and confirm-password dropped.
  const { pending, loaded: inviteLoaded } = usePendingInvite();
  const invitePath = pending !== null;
  const [submitted, setSubmitted] = React.useState(false);
  const [needsConfirmation, setNeedsConfirmation] = React.useState(false);
  const [touched, setTouched] = React.useState({
    email: false,
    password: false,
    confirm: false,
  });

  // Signed in already: Home (focused screen only, never under a password reset).
  useSignedInRedirect();

  // Once per mount, only once auth has settled signed out (a signed-in render
  // redirects above and is not a view) and the pending invite has been read.
  const viewedRef = React.useRef(false);
  React.useEffect(() => {
    if (viewedRef.current || authLoading || user || !inviteLoaded) return;
    viewedRef.current = true;
    track("signup_viewed", { has_invite: invitePath });
  }, [authLoading, user, inviteLoaded, invitePath]);

  const emailError =
    !email.trim() || !email.includes("@") ? "Enter a valid email" : null;
  const passwordError = password.length < 8 ? "At least 8 characters" : null;
  const confirmError =
    !invitePath && confirmPassword !== password ? "Passwords do not match" : null;
  const formInvalid = Boolean(emailError || passwordError || confirmError);
  const allTouched = touched.email && touched.password && (invitePath || touched.confirm);

  const onSubmit = async () => {
    setTouched({ email: true, password: true, confirm: true });
    if (formInvalid || submitting || googleSubmitting) return;
    setSubmitting(true);
    const { error, needsEmailConfirmation } = await signUp(email.trim(), password);
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    track("signup_submitted", {
      method: "email",
      needs_email_confirmation: needsEmailConfirmation,
      has_invite: invitePath,
      flow: "legacy",
    });
    setNeedsConfirmation(needsEmailConfirmation);
    toast.success(
      needsEmailConfirmation ? "Check your email to confirm" : "Account created",
    );
    setSubmitted(true);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1 }}
      className="bg-surface"
    >
      <View style={{ flex: 1 }} className="bg-surface">
        <AppHeader title="Create Account" back />
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 24,
            paddingVertical: 24,
            gap: 24,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {submitted ? (
            <ConfirmEmailContent
              email={email}
              needsConfirmation={needsConfirmation}
              onBack={() => router.replace("/login")}
            />
          ) : (
            <>
              <View className="items-center gap-2">
                <Wordmark size="lg" />
                <Text className="font-mono tabular-nums text-caption text-ink-3 uppercase tracking-caps-l">
                  Step 1 of 2 / Account
                </Text>
              </View>

              {invitePath ? (
                <InviteBanner kind={pending?.code ? "challenge" : null} inviterName={null} />
              ) : null}

              {/*
                One tap first (jits-r75.5): Apple above Google at the same
                height (guideline 4.8), then email as the secondary path. A
                new SSO account lands in profile setup, like email.
              */}
              <Plate className="gap-5">
                {APPLE_SIGN_IN_ENABLED ? <AppleSignInButton variant="continue" /> : null}
                <GoogleSignInButton
                  testID="signup-google"
                  surface="signup"
                  disabled={submitting}
                  onBusyChange={setGoogleSubmitting}
                />
              </Plate>

              <Text className="text-center font-mono tabular-nums text-caption text-ink-3 uppercase tracking-caps-l">
                Or sign up with email
              </Text>

              <Plate className="gap-5">
                <AuthFormField
                  label="Email"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  keyboardType="email-address"
                  placeholder="you@example.com"
                  value={email}
                  onChangeText={setEmail}
                  onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                  error={emailError}
                  showError={touched.email}
                />
                <AuthFormField
                  label="Password"
                  autoCapitalize="none"
                  autoComplete="off"
                  autoCorrect={false}
                  textContentType="none"
                  secureTextEntry
                  placeholder="At least 8 characters"
                  value={password}
                  onChangeText={setPassword}
                  onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                  error={passwordError}
                  showError={touched.password}
                />
                {invitePath ? null : (
                <AuthFormField
                  label="Confirm Password"
                  autoCapitalize="none"
                  autoComplete="off"
                  autoCorrect={false}
                  textContentType="none"
                  secureTextEntry
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
                  error={confirmError}
                  showError={touched.confirm}
                />
                )}
                <Button
                  testID="signup-submit"
                  label={submitting ? "Creating account..." : "Continue"}
                  onPress={onSubmit}
                  disabled={submitting || googleSubmitting || (allTouched && formInvalid)}
                />
              </Plate>

              <Pressable
                onPress={() => router.push("/login")}
                hitSlop={8}
                accessibilityRole="button"
                className="active:opacity-70"
              >
                <Text className="text-center font-mono tabular-nums text-caption text-ink-2 uppercase tracking-caps-l">
                  Already have an account?{" "}
                  <Text className="text-cta">Sign in</Text>
                </Text>
              </Pressable>

              <Pressable
                testID="got-a-code"
                onPress={() => router.push("/invite-code")}
                hitSlop={8}
                accessibilityRole="button"
                className="active:opacity-70"
              >
                <Text className="text-center font-mono tabular-nums text-caption text-ink-2 uppercase tracking-caps-l">
                  Got a challenge code?
                </Text>
              </Pressable>
            </>
          )}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

function ConfirmEmailContent({
  email,
  needsConfirmation,
  onBack,
}: {
  email: string;
  needsConfirmation: boolean;
  onBack: () => void;
}) {
  return (
    <>
      <View className="items-center gap-2">
        <Wordmark size="lg" />
        <Text className="font-mono tabular-nums text-caption text-ink-3 uppercase tracking-caps-l">
          {needsConfirmation ? "Check Your Email" : "Account Created"}
        </Text>
      </View>

      <Plate className="gap-4">
        <Text className="font-body text-callout text-ink leading-6">
          {needsConfirmation
            ? `We sent a confirmation link to ${email}. Tap it to activate your account, then sign in.`
            : `Your account for ${email} is ready. Sign in to set up your profile.`}
        </Text>
        <Button
          label={needsConfirmation ? "Back to Sign In" : "Sign In"}
          onPress={onBack}
        />
      </Plate>
    </>
  );
}
