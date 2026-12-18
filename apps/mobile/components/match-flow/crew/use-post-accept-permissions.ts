import * as React from "react";
import { Camera } from "expo-camera";
import { releaseSeatForReason, type ReleaseSeatOutcome } from "@/lib/match-flow/timekeeper-actions";
import { logTimekeeperPermission } from "@/lib/match-flow/timekeeper-telemetry";
import { trackPermissionRequest } from "@/lib/permissions/permission-request";

/**
 * The timekeeper's camera and microphone, right after Accept (P-TKS-02
 * frames 3 and 3b; plan 5.4 "Settings trap"; B-43). Asked before the
 * face-off, inside the match screen (CONTRACT.md part 2 section 5.4: the
 * seat's heartbeat keeps flowing through the OS prompts), camera first, then
 * microphone, with no in-app button.
 *
 *  - Camera denied (or blocked from an earlier answer): the seat is released
 *    at once for `camera_denied` and the caller's exit takes over. Nothing
 *    here ever sends the seated timekeeper to Settings (X-11).
 *  - Microphone denied: the match is filmed without sound (frame 3b), a
 *    short hold, then on to the face-off.
 *  - Both granted, or already granted: on to the face-off.
 *
 * Every OS answer is logged once (`tk.timekeeper_permission`, surface
 * `post_accept`). A permission that was already granted before this step is
 * not an answer and is not logged.
 */

/** What one permission read or request returns (expo's `PermissionResponse`, narrowed). */
export interface PermissionAnswer {
  granted: boolean;
  canAskAgain: boolean;
}

/** Where the step reads and asks: expo-camera by default; a test or the caller can pass its own. */
export interface PermissionSource {
  getCamera: () => Promise<PermissionAnswer>;
  requestCamera: () => Promise<PermissionAnswer>;
  getMicrophone: () => Promise<PermissionAnswer>;
  requestMicrophone: () => Promise<PermissionAnswer>;
}

/**
 * Each request is held as a system permission prompt, so on Android the
 * dialog's "background" does not stop the seat's beat (5.4 above) or take the
 * athlete offline (jits-3dc2).
 */
export const EXPO_PERMISSION_SOURCE: PermissionSource = {
  getCamera: () => Camera.getCameraPermissionsAsync(),
  requestCamera: () => trackPermissionRequest(() => Camera.requestCameraPermissionsAsync()),
  getMicrophone: () => Camera.getMicrophonePermissionsAsync(),
  requestMicrophone: () => trackPermissionRequest(() => Camera.requestMicrophonePermissionsAsync()),
};

/** How long frame 3b ("Camera on. Microphone off.") stays before the face-off opens. */
export const MIC_DENIED_HOLD_MS = 2_500;

export type PostAcceptPhase =
  /** Reading the current grants; nothing is drawn yet. */
  | "checking"
  /** Frame 3: the OS prompts are up (or about to be). */
  | "asking"
  /** Frame 3b: camera on, microphone off; the face-off opens after the hold. */
  | "mic_denied"
  /** The camera was refused: the seat is being released (the caller's exit follows). */
  | "releasing"
  /** Finished: the caller moves on. */
  | "done";

export type PermissionResult = "granted" | "denied" | "blocked";

/**
 * The telemetry result of one OS answer: granted; denied when the person
 * could still have been asked (a real prompt was refused); blocked when the
 * OS could not ask any more before this request (an earlier refusal), so no
 * prompt showed.
 */
export function permissionResult(before: PermissionAnswer, after: PermissionAnswer): PermissionResult {
  if (after.granted) return "granted";
  return before.canAskAgain ? "denied" : "blocked";
}

/** Whether the step has anything to ask: false when both are already granted (the caller can skip it). */
export function postAcceptNeeded(camera: PermissionAnswer, microphone: PermissionAnswer): boolean {
  return !(camera.granted && microphone.granted);
}

/** One read for a caller that wants to skip the step entirely when nothing is to be asked. */
export async function isPostAcceptNeeded(source: PermissionSource = EXPO_PERMISSION_SOURCE): Promise<boolean> {
  const [camera, microphone] = await Promise.all([source.getCamera(), source.getMicrophone()]);
  return postAcceptNeeded(camera, microphone);
}

const DENIED: PermissionAnswer = { granted: false, canAskAgain: false };

async function safe(call: () => Promise<PermissionAnswer>): Promise<PermissionAnswer> {
  try {
    const r = await call();
    return { granted: r?.granted === true, canAskAgain: r?.canAskAgain !== false };
  } catch {
    // A permission module that cannot answer reads as refused; the camera
    // path then releases the seat rather than hold the athletes on a
    // timekeeper who can never film.
    return DENIED;
  }
}

export interface PostAcceptParams {
  matchId: string;
  source?: PermissionSource;
  onDone: (result: { microphone: boolean }) => void;
  onSeatReleased: (outcome: ReleaseSeatOutcome) => void;
}

/** Runs the step once per mount. Returns the phase the component draws. */
export function usePostAcceptPermissions({ matchId, source = EXPO_PERMISSION_SOURCE, onDone, onSeatReleased }: PostAcceptParams): PostAcceptPhase {
  const [phase, setPhase] = React.useState<PostAcceptPhase>("checking");
  const done = React.useRef(onDone);
  done.current = onDone;
  const released = React.useRef(onSeatReleased);
  released.current = onSeatReleased;
  const sourceRef = React.useRef(source);
  sourceRef.current = source;

  React.useEffect(() => {
    let alive = true;
    let hold: ReturnType<typeof setTimeout> | null = null;
    const src = sourceRef.current;
    const log = (permission: "camera" | "microphone", result: PermissionResult) =>
      logTimekeeperPermission({ matchId, permission, result, surface: "post_accept" });
    void (async () => {
      const [camBefore, micBefore] = await Promise.all([safe(src.getCamera), safe(src.getMicrophone)]);
      if (!alive) return;
      if (!postAcceptNeeded(camBefore, micBefore)) {
        setPhase("done");
        done.current({ microphone: true });
        return;
      }
      setPhase("asking");
      let camera = camBefore;
      if (!camera.granted) {
        camera = await safe(src.requestCamera);
        if (!alive) return;
        log("camera", permissionResult(camBefore, camera));
      }
      if (!camera.granted) {
        setPhase("releasing");
        const outcome = await releaseSeatForReason(matchId, "camera_denied");
        if (alive) released.current(outcome);
        return;
      }
      let mic = micBefore;
      if (!mic.granted) {
        mic = await safe(src.requestMicrophone);
        if (!alive) return;
        log("microphone", permissionResult(micBefore, mic));
      }
      if (mic.granted) {
        setPhase("done");
        done.current({ microphone: true });
        return;
      }
      setPhase("mic_denied");
      hold = setTimeout(() => {
        if (!alive) return;
        setPhase("done");
        done.current({ microphone: false });
      }, MIC_DENIED_HOLD_MS);
    })();
    return () => {
      alive = false;
      if (hold) clearTimeout(hold);
    };
  }, [matchId]);

  return phase;
}
