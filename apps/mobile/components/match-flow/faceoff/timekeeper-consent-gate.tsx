import * as React from "react";
import { View } from "react-native";
import { AiConsentSheet } from "@/components/moderation/ai-consent-sheet";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { consentedIn, giveAiConsent, useAiConsent } from "@/lib/moderation/ai-consent";
import { AI_CONSENT_COPY } from "@/lib/moderation/moderation-copy";
import { AttentionLine } from "../crew/attention-line";
import { FightButton } from "../fight/fight-ui";

/**
 * The consent fallback (board P-TKS-05 frame 6): a seated timekeeper whose
 * consent to the timekeeper text is not current (accepted on another device
 * or an older build, or the text changed since; jits-o47s.46). Once this
 * timekeeper's consent is known to be missing, the face-off shows TK-T8 with
 * an "Allow and film" button (secondary: Start stays the one primary, and
 * reads ALLOW RECORDING TO START), and opens the same timekeeper "Before you
 * film" sheet the request sheet shows, once by itself. Allow records it and
 * the camera gate opens. Not now refuses: the seat is released at once with
 * `consent_refused` (B-43, P-TKS-02 frame 2d) through `onRefuse`, and the
 * next person is asked. Closing the sheet without a choice keeps frame 6.
 *
 * Once shown, its slot is kept for the rest of the face-off (VISUAL-CONFORMANCE
 * M-1): after consent the block stays in place, invisible and inert, so Start
 * below it never moves at the moment it turns red.
 */
export function TimekeeperConsentGate({ timekeeperId, onRefuse }: { timekeeperId: string | null; onRefuse: () => void }) {
  const consent = useAiConsent();
  const known = timekeeperId != null && consent.athleteId === timekeeperId && consent.known;
  const missing = known && !consentedIn(consent, timekeeperId, "timekeeper");
  const [visible, setVisible] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const askedRef = React.useRef(false);
  /** Shown once on this face-off: its slot stays (see above). */
  const [shown, setShown] = React.useState(false);
  React.useEffect(() => {
    if (missing) setShown(true);
  }, [missing]);
  const alive = React.useRef(true);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  // Asked once by itself, when the answer is first known to be missing.
  React.useEffect(() => {
    if (missing && !askedRef.current) {
      askedRef.current = true;
      setVisible(true);
    }
  }, [missing]);

  const open = () => {
    setError(null);
    setVisible(true);
  };
  const onAllow = async () => {
    setBusy(true);
    setError(null);
    const ok = await giveAiConsent("timekeeper").catch(() => false);
    if (!alive.current) return;
    setBusy(false);
    if (!ok) return setError(AI_CONSENT_COPY.failed);
    setVisible(false);
  };

  if (!missing && !shown) return null;
  return (
    <View
      testID="faceoff-consent-slot"
      style={{ gap: 12, opacity: missing ? 1 : 0 }}
      pointerEvents={missing ? "auto" : "none"}
      accessibilityElementsHidden={!missing}
      importantForAccessibility={missing ? "auto" : "no-hide-descendants"}
    >
      <AttentionLine testID="faceoff-consent-missing" text={TIMEKEEPER_COPY["TK-T8"]} />
      <FightButton testID="faceoff-consent-open" variant="secondary" height={44} label={AI_CONSENT_COPY.allow} onPress={open} disabled={!missing} />
      <AiConsentSheet
        visible={visible}
        busy={busy}
        error={error}
        body={AI_CONSENT_COPY.timekeeperBody}
        onAllow={() => void onAllow()}
        onNotNow={() => {
          setVisible(false);
          onRefuse();
        }}
        onDismiss={() => setVisible(false)}
      />
    </View>
  );
}
