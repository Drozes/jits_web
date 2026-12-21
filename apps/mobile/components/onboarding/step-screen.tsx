import * as React from "react";
import { ScrollView, View } from "react-native";
import { Button, DISABLED_OPACITY } from "@/components/ui/elo-system/button";
import { GroupErrorLine } from "@/components/ui/elo-system/group-error-line";
import { PinnedCtaBar } from "@/components/ui/elo-system/pinned-cta-bar";
import { StepBar } from "@/components/ui/elo-system/step-bar";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { InviteBannerPlate } from "./invite-banner-plate";
import { OnboardingTitle } from "./onboarding-title";

/** Space under the CTA while the keyboard is down on a form step (board: 34pt). */
export const STEP_CTA_BOTTOM = 34;

/** The step body's side padding (board: 16pt). */
export const STEP_SIDE_PADDING = 16;

export interface StepScreenProps {
  /** Root testID; the bar, title, CTA and save error hang off it. */
  testID: string;
  /** 1-based counted step. */
  step: number;
  onBack?: () => void;
  title: string;
  /** Title top margin (board: 14pt on About you, 10.5pt on Your game). */
  titleClassName?: string;
  /**
   * `dimmed`: drawn at the disabled opacity but still tappable, for a tap that
   * explains what is missing (the Agreement pattern).
   */
  cta: { label: string; onPress: () => void; disabled?: boolean; dimmed?: boolean; busy?: boolean };
  /** A pending invite: the challenge banner above the title (spec 5.2). */
  invite?: boolean;
  /** A failed save, shown above the CTA and announced. */
  error?: string | null;
  children: React.ReactNode;
}

/**
 * Frame of a counted signup step (specs/signup-gk 5.1): the step bar, a
 * scrolling form with the DM Sans 30/36 title, and the pinned CTA bar as the
 * last child of the column, so it rides above the keyboard (no
 * KeyboardAvoidingView, see PinnedCtaBar). Used by About you and Your game.
 */
export function StepScreen(props: StepScreenProps) {
  const { testID, step, onBack, title, titleClassName = "mt-4", invite, cta, error, children } = props;
  const insets = useWindowInsets();
  return (
    <View testID={testID} className="flex-1 bg-surface" style={{ paddingTop: insets.top }}>
      <StepBar step={step} onBack={onBack} testID={`${testID}-step-bar`} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: STEP_SIDE_PADDING, paddingBottom: 21 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {invite ? <InviteBannerPlate className="mt-[14px]" /> : null}
        <OnboardingTitle className={titleClassName}>{title}</OnboardingTitle>
        {children}
      </ScrollView>
      <PinnedCtaBar bottomPadding={STEP_CTA_BOTTOM} testID={`${testID}-cta-bar`}>
        {/* One child of the bar's gap: the error line stays mounted (live region) without adding a gap. */}
        <View>
          <GroupErrorLine message={error ?? null} className="mb-3 mt-0" testID={`${testID}-error`} />
          <Button
            label={cta.label}
            onPress={cta.onPress}
            disabled={cta.disabled}
            busy={cta.busy}
            style={cta.dimmed && !cta.disabled ? { opacity: DISABLED_OPACITY } : undefined}
            testID={`${testID}-continue`}
          />
        </View>
      </PinnedCtaBar>
    </View>
  );
}
