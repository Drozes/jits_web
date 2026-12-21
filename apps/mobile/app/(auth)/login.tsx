import * as React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Wordmark, Plate } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { toast } from "@/components/ui";
import { AuthFormField } from "@/components/auth/auth-form-field";
import { AppVersionLabel } from "@/components/layout/app-version-label";
import { useAuth } from "@/lib/auth/hooks";
import { useSignedInRedirect } from "@/lib/auth/use-signed-in-redirect";
import { AppleSignInButton } from "@/components/auth/AppleSignInButton";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { APPLE_SIGN_IN_ENABLED } from "@/lib/env";
import { getSignupFlowProperty, track } from "@/lib/analytics";
import { useRegisterLink } from "@/lib/onboarding/use-signup-flow";

/** The longest email address (RFC 5321); a longer param is cut, not trusted. */
const MAX_EMAIL_LENGTH = 254;

/** Login's `email` search param as the field's start value: trimmed and capped; "" when absent or repeated. */
export function loginEmailPrefill(param: unknown): string {
  return typeof param === "string" ? param.trim().slice(0, MAX_EMAIL_LENGTH) : "";
}

/**
 * Mobile login screen. Mirrors the wireframe A1 visual pattern:
 *   - Hero Wordmark + "What's your number?" caption
 *   - Plate-wrapped email + password form
 *   - Primary CTA (Sign In), secondary register link, tertiary forgot link
 */
export default function LoginScreen() {
  const router = useRouter();
  // Register: /signup (flag off) or the new Welcome (flag on), specs/signup-gk 6.2.
  const openRegister = useRegisterLink();
  const { signIn } = useAuth();
  // The new Email screen's "Sign in instead" passes the address it tried.
  const { email: prefillEmail } = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = React.useState(() => loginEmailPrefill(prefillEmail));
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [googleSubmitting, setGoogleSubmitting] = React.useState(false);
  const [touched, setTouched] = React.useState({ email: false, password: false });

  // Signed in already: Home (focused screen only, never under a password reset).
  useSignedInRedirect();

  const emailError =
    !email.trim() || !email.includes("@") ? "Enter a valid email" : null;
  const passwordError = password.length < 8 ? "At least 8 characters" : null;
  const formInvalid = Boolean(emailError || passwordError);
  const allTouched = touched.email && touched.password;

  const onSubmit = async () => {
    setTouched({ email: true, password: true });
    if (formInvalid || submitting || googleSubmitting) return;
    setSubmitting(true);
    const { error } = await signIn(email.trim(), password);
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    track("signed_in", { method: "email", surface: "login", flow: getSignupFlowProperty() });
    router.replace("/");
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1 }}
    >
      <SafeAreaView style={{ flex: 1 }} className="bg-surface">
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: 24,
            paddingVertical: 32,
            justifyContent: "center",
            gap: 24,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="items-center gap-3">
            <Wordmark size="hero" />
            <Text className="font-mono tabular-nums text-caption text-ink-3 uppercase tracking-caps-xl">
              What&apos;s your number?
            </Text>
          </View>

          <Plate className="gap-5">
            <AuthFormField
              testID="login-email"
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
              testID="login-password"
              label="Password"
              autoCapitalize="none"
              autoComplete="current-password"
              autoCorrect={false}
              secureTextEntry
              placeholder="Your password"
              value={password}
              onChangeText={setPassword}
              onBlur={() => setTouched((t) => ({ ...t, password: true }))}
              error={passwordError}
              showError={touched.password}
            />
            <Button
              testID="login-submit"
              label={submitting ? "Signing in..." : "Sign In"}
              onPress={onSubmit}
              disabled={submitting || googleSubmitting || (allTouched && formInvalid)}
            />
            {/* Apple sits above Google at the same height (guideline 4.8). */}
            {APPLE_SIGN_IN_ENABLED ? <AppleSignInButton /> : null}
            <GoogleSignInButton
              testID="login-google"
              surface="login"
              disabled={submitting}
              onBusyChange={setGoogleSubmitting}
            />
          </Plate>

          <View className="gap-3">
            <Pressable
              onPress={openRegister}
              hitSlop={8}
              accessibilityRole="button"
              className="active:opacity-70"
            >
              <Text className="text-center font-mono tabular-nums text-caption text-ink-2 uppercase tracking-caps-l">
                Don&apos;t have an account?{" "}
                <Text className="text-cta">Register</Text>
              </Text>
            </Pressable>
            <Button
              variant="ghost"
              height={44}
              label="Forgot password?"
              onPress={() => router.push("/forgot-password")}
            />
            <Button
              variant="ghost"
              height={44}
              label="Got a challenge code?"
              onPress={() => router.push("/invite-code")}
            />
          </View>

          <AppVersionLabel />
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}
