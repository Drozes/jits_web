import * as React from "react";
import { Text } from "react-native";
import { GroupErrorLine } from "@/components/ui/elo-system/group-error-line";
import { StatePressable } from "@/components/ui/state-pressable";
import { EMAIL_SIGNUP_COPY, type EmailSignupError as SignupError } from "@/lib/onboarding/use-email-signup";

/**
 * The Email screen's submit error, under the fields: the group error line
 * (`negative`, alert role, announced) and, for an email that already has an
 * account, a 44pt "Sign in instead" link to Login with the email prefilled.
 * The line stays mounted so Android's live region reads each new message.
 */
export function EmailSignupError({ error, onSignIn }: { error: SignupError; onSignIn: () => void }) {
  const message =
    error?.kind === "registered" ? EMAIL_SIGNUP_COPY.alreadyRegistered : error?.kind === "other" ? error.message : null;
  return (
    <>
      <GroupErrorLine message={message} testID="email-error" />
      {error?.kind === "registered" ? (
        <StatePressable
          dim
          testID="email-sign-in-instead"
          accessibilityRole="link"
          accessibilityLabel={EMAIL_SIGNUP_COPY.signInInstead}
          onPress={onSignIn}
          className="h-[44px] self-start justify-center"
        >
          <Text className="font-body-medium text-callout text-ink underline">{EMAIL_SIGNUP_COPY.signInInstead}</Text>
        </StatePressable>
      ) : null}
    </>
  );
}
