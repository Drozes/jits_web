import * as React from "react";
import { toast } from "@/components/ui/toast";
import { useMatchRecorder } from "@/components/match-flow/match-recorder-context";
import { withinCeiling } from "@/lib/match-flow/send-timing";
import { consentedIn, giveAiConsent, useAiConsent } from "./ai-consent";
import { AI_CONSENT_COPY } from "./moderation-copy";

/**
 * The one-time filming setup (CONTRACT.md part 2 section 6.5; P-TKS-03
 * frame 1b; P-TKS-01 frame 3c, slice A): the shipped "Before you film" sheet
 * (`AiConsentSheet`, "Allow and film") when this athlete has no current
 * recording consent, then the camera and microphone prompts at once
 * (`requestPermission` of the match recorder, which asks camera then
 * microphone). Owned by slice B; the own-weight film card's first ON runs it,
 * and slice A's "Who's timing?" step offers it in timekeeper mode.
 *
 * Inside a `MatchRecorderProvider` only (the recorder reads the permission,
 * simulated on the dev simulator). The host renders `<AiConsentSheet
 * {...setup.sheet} />`; `sheet` is the one field added to the frozen type.
 * A denied camera returns "camera_denied"; a denied microphone films without
 * sound and asks nothing more (it counts as done).
 */
export interface FilmingSetup {
  needed: boolean;
  running: boolean;
  /** The shipped "Before you film" sheet, then the camera and microphone prompts. */
  run: () => Promise<"done" | "declined" | "camera_denied">;
  /** The consent sheet's props, for the host to render (`AiConsentSheet`). */
  sheet: {
    visible: boolean;
    busy: boolean;
    error: string | null;
    onAllow: () => void;
    onNotNow: () => void;
    onDismiss: () => void;
  };
}

/**
 * How long the setup waits on the OS camera and microphone prompts, one after the other (REVIEW-FIX-SETUP-r1 n-2):
 * a person reading two system prompts needs longer than a network reply's `SEND_CEILING_MS`, but a request that
 * never settles still ends the run.
 */
export const PERMISSION_PROMPTS_BOUND_MS = 60_000;

/** How long the setup waits for the recorder to show the OS answer after the prompts closed. */
export const PERMISSION_SETTLE_MS = 1_500;
const PERMISSION_POLL_MS = 50;

export function useFilmingSetup(athleteId: string): FilmingSetup {
  const recorder = useMatchRecorder();
  const consentState = useAiConsent();
  const consent = consentedIn(consentState, athleteId, "athlete");
  const granted = recorder.permission?.granted === true;
  const permRef = React.useRef(recorder.permission);
  permRef.current = recorder.permission;
  const consentRef = React.useRef(consent);
  consentRef.current = consent;
  const requestRef = React.useRef(recorder.requestPermission);
  requestRef.current = recorder.requestPermission;

  const [running, setRunning] = React.useState(false);
  const [visible, setVisible] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const answerRef = React.useRef<((allowed: boolean) => void) | null>(null);
  const runningRef = React.useRef(false);
  const aliveRef = React.useRef(true);
  React.useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      answerRef.current?.(false);
    };
  }, []);

  const answer = React.useCallback((allowed: boolean) => {
    const resolve = answerRef.current;
    answerRef.current = null;
    setVisible(false);
    resolve?.(allowed);
  }, []);

  const onAllow = React.useCallback(() => {
    setBusy(true);
    setError(null);
    // Bounded (harness TS-31): a write with no reply by SEND_CEILING_MS is a failure, so the sheet's Allow never
    // spins for good and its Not now comes back; a late landing is the same consent (idempotent).
    void withinCeiling(() => giveAiConsent()).then((ok) => {
      if (!aliveRef.current) return;
      setBusy(false);
      if (!ok) {
        setError(AI_CONSENT_COPY.failed);
        return;
      }
      answer(true);
    });
  }, [answer]);

  const onNotNow = React.useCallback(() => {
    answer(false);
    toast.info(AI_CONSENT_COPY.declinedNote);
  }, [answer]);

  /** The privacy link closes the prompt unanswered: no consent, nothing filmed. */
  const onDismiss = React.useCallback(() => answer(false), [answer]);

  const run = React.useCallback(async (): Promise<"done" | "declined" | "camera_denied"> => {
    if (runningRef.current) return "declined";
    runningRef.current = true;
    setRunning(true);
    try {
      if (!consentRef.current) {
        setError(null);
        const allowed = await new Promise<boolean>((resolve) => {
          answerRef.current = resolve;
          setVisible(true);
        });
        if (!allowed) return "declined";
      }
      const grantedNow = () => permRef.current?.granted === true;
      if (!grantedNow()) {
        // Bounded too, longer (the person is reading the prompts): a request that never settles ends the run
        // (camera denied, if nothing was granted by then).
        await withinCeiling(() => requestRef.current(), PERMISSION_PROMPTS_BOUND_MS);
        // The recorder's permission state lands on a later render; wait for it, bounded.
        const deadline = Date.now() + PERMISSION_SETTLE_MS;
        while (!grantedNow() && Date.now() < deadline && aliveRef.current) {
          await new Promise((r) => setTimeout(r, PERMISSION_POLL_MS));
        }
        if (!grantedNow()) return "camera_denied";
      }
      return "done";
    } finally {
      runningRef.current = false;
      if (aliveRef.current) setRunning(false);
    }
  }, []);

  return {
    needed: !consent || !granted,
    running,
    run,
    sheet: { visible, busy, error, onAllow, onNotNow, onDismiss },
  };
}
