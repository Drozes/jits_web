import * as React from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { MatchStep } from "@/lib/match-flow/step-router";
import { readyPreviewShapeFor, type CapturePolicy } from "@/lib/match-flow/capture-policy";
import { CAPTURE_COPY, readyHintFor, type ReadyHintId } from "@/lib/video/capture-copy";
import { readyPreviewBox } from "@/lib/video/recorded-frame";
import { useCaptureLens } from "@/lib/video/select-capture-lens";
import { useCaptureQuality } from "@/lib/video/use-capture-quality";
import { useCaptureBitrate } from "@/lib/video/use-capture-bitrate";
import { CameraOverlay, type Viewfinder } from "./camera-overlay";
import { useMatchRecorder, useMatchRecordingCapture } from "./match-recorder-context";
import { useFilmCard } from "@/lib/match-flow/own-weight-film-store";
import { LockedRecordLine } from "./faceoff/timekeeper-record-lock";
import { TallestLineSlot } from "./faceoff/tallest-line-slot";

/** The framing hint under the ready preview (the match-loop label contract reads it by this id). */
export const READY_HINT_TEST_ID = "ready-capture-hint";

/**
 * The camera viewfinder, hoisted out of the live step so one native
 * capture session spans the steps that need it.
 *
 * Mounted from the READY step rather than at match start (jits-2zpe).
 * `recordAsync` issued before the native session can actually record
 * throws "Camera is not ready yet", so the recorder carries a 3s
 * deferred-start backstop plus an 8s not-ready retry budget, and all of
 * that used to be spent AFTER the match clock had already started. With
 * the session warm through the ready check, `onCameraReady` has long since
 * fired by the time the match starts and the common path records on the
 * first attempt.
 *
 * Bounded on both ends on purpose. It does not mount on weight or before any
 * match step (practice's lobby and wait): those can sit open indefinitely
 * and a live capture session costs real battery. And it unmounts once the
 * recorder is past `stopping`, so nothing holds the camera open through
 * result entry.
 *
 * Note it does NOT provoke an earlier permission prompt: `CameraOverlay`
 * renders `CameraView` only once permission is already granted, and
 * otherwise renders the grant CTA. What moves earlier is the request, from
 * mid-match to the ready check, which is where a denial is still
 * recoverable.
 *
 * What it records with comes from the capture policy (timekeeper mode spec
 * 13, A21 to A23): the preview frame and the hint follow the orientation, the
 * lens follows the role's preference, and the quality is the admin flag. All
 * of it settles on the ready step and is frozen once the match is live. The
 * 9:16 card keeps its two lines beside it, so the block is never taller than
 * the shipped 16:9 card and its lines were (`recordedReadyCardWidth`).
 */
export function MatchRecorderCamera({
  step,
  optedIn = true,
  capture,
  matchId = null,
  recordLock = false,
}: {
  /** The wizard's step; null before any match step (practice's lobby and wait). */
  step: MatchStep | null;
  /**
   * This phone films the match: the legacy face-off's row or the own-weight
   * face-off's film card (the match face-off, decision 5). Default true
   * (practice). Off: no capture session at all on ready or live; the live
   * screen shows its no-video plate instead.
   */
  optedIn?: boolean;
  /** This viewer's capture policy (`capturePolicyFor`, or `PRACTICE_CAPTURE`). */
  capture: CapturePolicy;
  /** The match (the capture prep's key, dynamic capture bitrate 16.7); null for practice, which never probes. */
  matchId?: string | null;
  /**
   * The timekeeper's face-off: the notes beside the preview carry the locked record line ("YOU ALWAYS RECORD",
   * "Recording starts with the match.") in place of the preview line (P-TKS-05 frames 1 to 3 and 6; VISUAL-CONFORMANCE
   * m-2). Default false: every other viewer's notes as shipped.
   */
  recordLock?: boolean;
}) {
  const recorder = useMatchRecorder();
  // The own-weight film card already says "Recording starts with the match." (TKS-150): no second line under its preview (REVIEW-B-r1 m-11).
  const ownWeightCard = useFilmCard(matchId ?? "").hydrated;
  const warming = step === "ready";
  // Live is full screen: the camera fills the screen at the recorded aspect
  // and the live step draws its chrome over it. Same element either way, so
  // the ready -> live handoff never remounts the capture session.
  const fullscreen = step === "live";
  const granted = recorder.permission?.granted ?? false;
  // Held past the live step while an explicit stop is still in flight:
  // tearing the capture session down mid-stop is how a clip ends up
  // finalized with no file. `stopping` is bounded by the recorder's stop
  // watchdog, so a stop the hardware drops cannot pin the viewfinder (and
  // the mic indicator) open over the result and summary steps.
  const mounted = (optedIn && (warming || step === "live")) || recorder.state === "stopping";
  const { viewfinder, lens, onCameraReady } = useViewfinderCapture(recorder, capture, step, {
    optedIn,
    cameraUp: mounted && granted,
    matchId,
  });

  // The recorder outlives this view now, so readiness and the pending
  // deferred-start backstop have to be torn down when the camera goes
  // away. Otherwise the backstop fires against a null cameraRef, the
  // recorder transitions to "Camera not ready", and the persistent chip
  // accuses the user of a camera failure for the rest of the wizard over
  // a match that merely ended inside the 3s timeout.
  const { releaseCamera } = recorder;
  React.useEffect(() => {
    if (!mounted) return;
    return () => releaseCamera();
  }, [mounted, releaseCamera]);

  if (!mounted) return null;
  // Only alongside an actual preview. Under the "camera access denied" card
  // they would promise a recording that cannot happen.
  const notes = warming && granted;
  const beside = notes && viewfinder.card.notes === "beside";
  // The timekeeper's hint waits for the lens lookup, so an iPhone with an
  // ultrawide never shows the step-back hint first.
  const hint = lens.settled ? readyHintFor(capture, lens.lens) : null;
  // Every hint this lens lookup can give: the timekeeper's hint slot holds the tallest from the first frame (r2-4).
  const hintOptions = recordLock ? READY_LENSES.map((l) => readyHintFor(capture, l)).filter((h): h is ReadyHintId => h != null) : [];

  return (
    <View
      className={fullscreen ? undefined : beside ? "w-full flex-row gap-3" : "w-full gap-2"}
      style={fullscreen ? StyleSheet.absoluteFill : undefined}
    >
      <CameraOverlay
        cameraRef={recorder.cameraRef}
        permissionGranted={granted}
        permissionCanAskAgain={recorder.permission?.canAskAgain ?? true}
        onRequestPermission={() => void recorder.requestPermission()}
        onCameraReady={onCameraReady}
        recording={recorder.state === "recording"}
        layout={fullscreen ? "fullscreen" : "card"}
        viewfinder={viewfinder}
      />
      {notes ? <ReadyNotes hint={hint} hintOptions={hintOptions} beside={beside} previewLine={!ownWeightCard && !recordLock} lock={recordLock} /> : null}
    </View>
  );
}

/**
 * The ready preview's lines: the preview notice and the framing hint
 * (TK-REC1, TK-REC1b or TK-REC2; portrait guidance, the interface itself
 * stays upright, `MatchOrientationController`). Beside the narrow 9:16 card,
 * else under the card.
 */
function ReadyNotes({
  hint,
  hintOptions,
  beside,
  previewLine,
  lock = false,
}: {
  hint: ReadyHintId | null;
  hintOptions: readonly ReadyHintId[];
  beside: boolean;
  previewLine: boolean;
  lock?: boolean;
}) {
  const lines = lock ? (
    // The timekeeper (P-TKS-05 frames 1 to 3): the framing hint, then YOU ALWAYS RECORD (VISUAL-CONFORMANCE Round 2
    // r2-4). The hint waits for the lens lookup, so its slot holds the tallest hint that lookup can give from the
    // first frame: the hint arriving moves nothing under it (the lock line, Start).
    <>
      <TallestLineSlot testID="ready-hint-slot" floor={0} candidates={hintOptions.map((id) => CAPTURE_COPY[id])} renderLine={(text) => <HintText text={text} />}>
        {hint ? <HintText testID={READY_HINT_TEST_ID} text={CAPTURE_COPY[hint]} /> : null}
      </TallestLineSlot>
      <LockedRecordLine />
    </>
  ) : (
    <>
      {previewLine ? <HintText text="Preview only. Recording starts with the match." /> : null}
      {hint ? <HintText testID={READY_HINT_TEST_ID} text={CAPTURE_COPY[hint]} /> : null}
    </>
  );
  return beside ? (
    <View testID="ready-notes-beside" className="flex-1 gap-2">
      {lines}
    </View>
  ) : (
    lines
  );
}

/** The lenses the lens lookup can settle on. */
const READY_LENSES = ["ultrawide", "default"] as const;

/** One of the ready notes' mono lines (the preview line, the framing hint). */
function HintText({ text, testID }: { text: string; testID?: string }) {
  return (
    <Text testID={testID} className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l">
      {text}
    </Text>
  );
}

/**
 * The quality, lens and bitrate this viewfinder records with, reported to
 * the recorder for the video row, and the ready card it draws. All three
 * settle during the face-off and freeze from the live step (or a clip in
 * progress) on: any change reconfigures the capture session (a new bitrate
 * recreates the Android camera), which must never happen under a recording.
 * The flags are read only for a viewer who records.
 */
function useViewfinderCapture(
  recorder: ReturnType<typeof useMatchRecorder>,
  capture: CapturePolicy,
  step: MatchStep | null,
  { optedIn, cameraUp, matchId }: { optedIn: boolean; cameraUp: boolean; matchId: string | null },
) {
  const window = useWindowDimensions();
  const locked = step === "live" || recorder.state === "recording" || recorder.state === "stopping";
  const faceoff = step === "weight" || step === "ready" || step === "live";
  const videoQuality = useCaptureQuality(faceoff && optedIn, locked);
  // Frozen at the same lock as the quality (dynamic capture bitrate, spec
  // 7.5), and on Android already from the camera's mount: a new bitrate
  // recreates the Android camera.
  const bitrate = useCaptureBitrate({
    active: faceoff && optedIn,
    locked,
    quality: videoQuality,
    cameraUp,
    prepKey: matchId ?? null,
  });
  const lens = useCaptureLens(capture.captureLens, recorder.cameraRef, cameraUp, locked);

  const captureRef = useMatchRecordingCapture();
  React.useEffect(() => {
    captureRef.current = { quality: videoQuality, lens: lens.lens, bitrate };
  }, [captureRef, videoQuality, lens.lens, bitrate]);

  // The recorder's readiness first (a deferred start resumes there), then
  // the lens lookup, which needs the native view registered.
  const { markCameraReady } = recorder;
  const lensCameraReady = lens.onCameraReady;
  const onCameraReady = React.useCallback(() => {
    markCameraReady();
    lensCameraReady();
  }, [markCameraReady, lensCameraReady]);

  const viewfinder: Viewfinder = {
    card: readyPreviewBox(window.width, window.height, readyPreviewShapeFor(capture.recordingOrientation)),
    videoQuality,
    videoBitrate: bitrate.bitrateBps ?? undefined,
    selectedLens: lens.selectedLens,
    wideLens: lens.lens === "ultrawide",
  };
  return { viewfinder, lens, onCameraReady };
}
