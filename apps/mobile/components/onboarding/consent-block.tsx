import * as React from "react";
import { AccessibilityInfo, Text, View, type View as RNView } from "react-native";
import { useRouter } from "expo-router";
import type { LegalDocId, LegalLang } from "@jits/shared/legal/paths";
import { GroupErrorLine } from "@/components/ui/elo-system/group-error-line";
import { ConsentRow } from "@/components/onboarding/consent-row";
import { CONSENT_COPY } from "@/components/onboarding/consent-copy";
import { InlineLink as Link, WaiverPlate } from "@/components/onboarding/consent-waiver";
import { legalHref } from "@/lib/legal/legal-copy";

export interface ConsentBlockProps {
  termsChecked: boolean;
  waiverChecked: boolean;
  onToggleTerms: () => void;
  onToggleWaiver: () => void;
  /** True after a tap on the CTA with a box unticked; the parent clears it. */
  showError: boolean;
  lang?: LegalLang;
}


/**
 * Signup agreement (G·K kit, mobile only): the waiver plate ending in a
 * "Section 5" link, then the two required boxes. With `showError`, each
 * unticked box and its row edge go `negative`, "Tick both boxes to continue"
 * shows as an alert, and accessibility focus moves to the first unticked box.
 */
export function ConsentBlock({ termsChecked, waiverChecked, onToggleTerms, onToggleWaiver, showError, lang }: ConsentBlockProps) {
  const router = useRouter();
  const open = (doc: LegalDocId, section?: string) => router.push(legalHref(doc, lang, section));
  const termsRef = React.useRef<RNView>(null);
  const waiverRef = React.useRef<RNView>(null);
  const termsMissed = showError && !termsChecked;
  const waiverMissed = showError && !waiverChecked;

  React.useEffect(() => {
    if (!showError) return;
    const target = !termsChecked ? termsRef : !waiverChecked ? waiverRef : null;
    // After the frame that draws the error, so the box is laid out when focus lands.
    const frame = requestAnimationFrame(() => {
      if (target?.current) AccessibilityInfo.sendAccessibilityEvent(target.current, "focus");
    });
    return () => cancelAnimationFrame(frame);
    // Only when the error is raised, not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showError]);

  return (
    <View>
      <WaiverPlate onOpenSection={() => open("terms", "5")} />
      <View className="mt-4 rounded-md border border-hairline">
        <ConsentRow
          ref={termsRef}
          testID="consent-terms"
          position="top"
          checked={termsChecked}
          missed={termsMissed}
          onToggle={onToggleTerms}
          accessibilityLabel={CONSENT_COPY.terms}
          actions={[
            { name: "terms", label: "Open the Terms of Service", run: () => open("terms") },
            { name: "privacy", label: "Open the Privacy Policy", run: () => open("privacy") },
          ]}
        >
          <Text className="font-body text-callout text-ink">
            I agree to the <Link label="Terms of Service" onPress={() => open("terms")} /> and{" "}
            <Link label="Privacy Policy" onPress={() => open("privacy")} />
          </Text>
        </ConsentRow>
        <View className="ml-12 h-px bg-hairline-faint" />
        <ConsentRow
          ref={waiverRef}
          testID="consent-waiver"
          position="bottom"
          checked={waiverChecked}
          missed={waiverMissed}
          onToggle={onToggleWaiver}
          accessibilityLabel={CONSENT_COPY.release}
        >
          <Text className="font-body text-callout text-ink">{CONSENT_COPY.release}</Text>
        </ConsentRow>
      </View>
      <GroupErrorLine testID="consent-error" message={termsMissed || waiverMissed ? CONSENT_COPY.error : null} />
    </View>
  );
}
