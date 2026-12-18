import * as React from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { Button } from "@/components/ui/elo-system/button";
import { GroupErrorLine } from "@/components/ui/elo-system/group-error-line";
import { PinnedCtaBar } from "@/components/ui/elo-system/pinned-cta-bar";
import { StatePressable } from "@/components/ui/state-pressable";
import { PasswordField } from "@/components/auth/password-field";
import { toast } from "@/components/ui";
import { parseRecoveryLink } from "@/lib/auth/recovery-link";
import { PASSWORD_MIN_LENGTH, usePasswordReset } from "@/lib/auth/use-password-reset";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useWindowInsets } from "@/lib/layout/window-insets";

export const RESET_COPY = {
  title: "Choose a new password",
  label: "New password",
  hint: "At least 8 characters",
  save: "Save password",
  saved: "Password updated",
  checking: "Checking your link",
  expired: "This link has expired or was already used.",
  sendNew: "Send a new link",
  back: "Back to sign in",
} as const;

/**
 * Reset password (board G-10 / GK-10, specs/signup-gk 5.3; not behind the
 * signup flag). The recovery email's `elorated://reset-password` link lands
 * here (lib/deep-links/system-path.ts) with its tokens; the screen turns
 * them into a session, then saves the new password. On success the athlete
 * stays signed in and goes through the launch router (Home, or the signup
 * steps while still pending). An expired or used link offers a new one.
 */
export default function ResetPasswordScreen() {
  const router = useRouter();
  const insets = useWindowInsets();
  const tokens = useThemedTokens();
  const params = useLocalSearchParams();
  const linkSource = JSON.stringify(params);
  const link = React.useMemo(() => parseRecoveryLink(JSON.parse(linkSource)), [linkSource]);
  const { phase, email, save } = usePasswordReset(link);
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const onChange = (next: string) => {
    setPassword(next);
    if (error) setError(null);
  };

  const onSave = async () => {
    if (saving) return;
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(RESET_COPY.hint);
      return;
    }
    setSaving(true);
    const result = await save(password);
    setSaving(false);
    if (!result.ok) {
      if (!result.expired) setError(result.message);
      return;
    }
    toast.success(RESET_COPY.saved);
    router.replace("/");
  };

  const onBack = () => (router.canGoBack() ? router.back() : router.replace("/login"));

  return (
    <View testID="reset-password" className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <View className="h-[48px] flex-row items-center pl-1.5 pr-[16px]">
        <StatePressable
          dim
          testID="reset-password-back"
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={RESET_COPY.back}
          className="h-[44px] w-[44px] items-center justify-center"
        >
          <ChevronLeft size={20} color={tokens.textSecondary} strokeWidth={2} />
        </StatePressable>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text accessibilityRole="header" className="mt-4 font-heading text-headline-2xl text-ink">
          {RESET_COPY.title}
        </Text>
        {email ? (
          <Text testID="reset-password-email" className="mt-2 font-body text-subhead text-ink-2">
            For {email}
          </Text>
        ) : null}
        {phase === "verifying" ? (
          <View className="mt-[24px] items-start">
            <ActivityIndicator testID="reset-password-checking" accessibilityLabel={RESET_COPY.checking} color={tokens.textTertiary} />
          </View>
        ) : null}
        <GroupErrorLine testID="reset-password-expired" message={phase === "invalid" ? RESET_COPY.expired : null} />
        {phase === "ready" ? (
          <View className="mt-[24px]">
            <PasswordField
              label={RESET_COPY.label}
              hint={RESET_COPY.hint}
              error={error}
              value={password}
              onChangeText={onChange}
              onSubmitEditing={() => void onSave()}
              autoComplete="new-password"
              textContentType="newPassword"
            />
          </View>
        ) : null}
      </ScrollView>
      <PinnedCtaBar bottomPadding={34} testID="reset-password-cta-bar">
        {phase === "invalid" ? (
          <Button testID="reset-password-send-new" label={RESET_COPY.sendNew} onPress={() => router.replace("/forgot-password")} />
        ) : (
          <Button
            testID="reset-password-save"
            label={RESET_COPY.save}
            onPress={() => void onSave()}
            disabled={phase !== "ready"}
            busy={saving}
          />
        )}
      </PinnedCtaBar>
    </View>
  );
}
