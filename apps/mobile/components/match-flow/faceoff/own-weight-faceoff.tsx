import * as React from "react";
import type { MatchAthleteView } from "@/lib/match-flow/match-roles";
import { FaceoffTop } from "./faceoff-top";
import { FaceoffBody } from "./faceoff-body";

/**
 * STUB by Foundation (CONTRACT.md part 2 section 6.4), owned by slice B from
 * the commit that added it. The own-weight face-off (P-TKS-03): one screen
 * for the weigh-in and the ready check, in timekeeper mode and in a
 * two-athlete own-weight match. Three pieces, because the CameraView keeps
 * its tree slot from the face-off to live (`match-recorder-surface.tsx`):
 * the wizard renders the top and the above-camera piece, then its camera
 * slot, and the step renderer renders the body below it. The props are
 * frozen; the bodies are slice B's. Until B lands, the shipped face-off at
 * phase "ready" stands in.
 */
export interface OwnWeightFaceoffProps {
  matchId: string;
  mode: "timekeeper" | "two_athlete";
  me: MatchAthleteView;
  opponent: MatchAthleteView;
  durationSeconds: number;
}

/** Above the camera: the top bar ("FACE-OFF", Leave) and the big VsPlate with readiness and, in timekeeper mode, the seat footer. Stub: the shipped FaceoffTop at phase "ready". */
export function OwnWeightFaceoffTop({ me, opponent }: OwnWeightFaceoffProps): React.ReactElement {
  return <FaceoffTop phase="ready" me={me} opponent={opponent} />;
}

/** Between the header and the camera slot: their stated weight, the flag link, the gap strip, the film card's head and switch. Stub: null. */
export function OwnWeightFaceoffAboveCamera(_props: OwnWeightFaceoffProps): React.ReactElement | null {
  return null;
}

/** Below the camera, from the step renderer: the card's foot, the status line, "Ready at {w} lbs", "Not my weight? Edit", the flag sheets. Stub: the shipped FaceoffBody at phase "ready". */
export function OwnWeightFaceoffBody({ matchId, me, opponent, durationSeconds }: OwnWeightFaceoffProps): React.ReactElement {
  return <FaceoffBody phase="ready" me={me} opponent={opponent} matchId={matchId} durationSeconds={durationSeconds} />;
}
