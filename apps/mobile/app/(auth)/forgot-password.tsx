import * as React from "react";
import {
  KeyboardAvoidingView,
  Platform,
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
import { useAuth } from "@/lib/auth/hooks";
import { useSignedInRedirect } from "@/lib/auth/use-signed-in-redirect";
import { knownSignedOutHref, signedOutHref, type SignedOutHref } from "@/lib/onboarding/signup-flow-flag";

/**
 * Forgot-password screen. ELO design system: hero Wordmark + Plate form +
 * primary CTA. After submission, show a confirmation Plate explaining the
 * email handoff.
 */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { resetPassword } = useAuth();
  const [email, setEmail] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);
  const [touched, setTouched] = React.useState(false);

  // Signed in already: Home (focused screen only, never under a password reset).
  useSignedInRedirect();

  // Back with no history (a cold link, a reset stack, jits-643p.13): Login,
  // or the launch gate (Welcome) only when signup_gk is known on. Computed on
  // mount; "/login" until then, as before signup G·K.
  const [backFallback, setBackFallback] = React.useState<SignedOutHref>(() => knownSignedOutHref() ?? "/login");
  React.useEffect(() => {
    let cancelled = false;
    void signedOutHref().then((href) => {
      if (!cancelled) setBackFallback(href);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const emailError =
    !email.trim() || !email.includes("@") ? "Enter a valid email" : null;

  const onSubmit = async () => {
    setTouched(true);
    if (emailError || submitting) return;
    setSubmitting(true);
    const { error } = await resetPassword(email.trim());
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSubmitted(true);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1 }}
      className="bg-surface"
    >
      <View style={{ flex: 1 }} className="bg-surface">
        <AppHeader title="Reset Password" back backFallback={backFallback} />
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 24,
            paddingVertical: 24,
            gap: 24,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="items-center gap-2">
            <Wordmark size="lg" />
            <Text className="font-mono tabular-nums text-caption text-ink-3 uppercase tracking-caps-l">
              {submitted ? "Check Your Email" : "Send Reset Link"}
            </Text>
          </View>

          {submitted ? (
            <Plate className="gap-4">
              <Text className="font-body text-callout text-ink leading-6">
                If an account exists for {email}, we sent a password reset link.
                Follow the instructions to choose a new password.
              </Text>
              <Button
                label="Back to Sign In"
                onPress={() => router.replace("/login")}
              />
            </Plate>
          ) : (
            <>
              <Plate className="gap-5">
                <Text className="font-body text-callout text-ink-2 leading-6">
                  Enter the email address linked to your account. We&apos;ll send
                  you a link to reset your password.
                </Text>
                <AuthFormField
                  label="Email"
                  autoCapitalize="none"
                  autoComplete="email"
                  autoCorrect={false}
                  keyboardType="email-address"
                  placeholder="you@example.com"
                  value={email}
                  onChangeText={setEmail}
                  onBlur={() => setTouched(true)}
                  error={emailError}
                  showError={touched}
                />
                <Button
                  label={submitting ? "Sending..." : "Send Reset Email"}
                  onPress={onSubmit}
                  disabled={submitting || (touched && Boolean(emailError))}
                />
              </Plate>
              <Button
                variant="ghost"
                height={44}
                label="Back to Sign In"
                onPress={() => router.replace("/login")}
              />
            </>
          )}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
