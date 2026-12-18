import { Camera } from "expo-camera";
import { devSimCamera } from "@/lib/dev/dev-sim-hooks";
import { trackPermissionRequest } from "@/lib/permissions/permission-request";

/**
 * Camera and microphone permission reads and requests for the timekeeper's
 * post-accept step (slice A, P-TKS-02 frames 3 and 3b) and the face-off
 * camera card (slice C), aware of the dev-only simulated camera (X-08,
 * `lib/dev/dev-sim-hooks.ts`), so TS-27 and TS-T1 can drive a refused camera
 * or microphone on a simulator (slice A request 5, Foundation merge window).
 *
 * The shape is the one slice A's step takes as its `PermissionSource`
 * (`crew/use-post-accept-permissions.ts`), so either can be passed. In a
 * release bundle `capturePermissionSource()` is the plain expo-camera source
 * (`__DEV__` is false, the dev branch is dropped); in a dev build it answers
 * from the simulated camera while one is armed (`camera=denied` is
 * `{ granted: false, canAskAgain: false }` and a request never re-asks;
 * `mic=denied` likewise), and from expo-camera otherwise. Arming is read at
 * each call, so a live control message takes effect on the next read.
 */
export interface CapturePermission {
  granted: boolean;
  canAskAgain: boolean;
}

export interface CapturePermissionSource {
  getCamera: () => Promise<CapturePermission>;
  requestCamera: () => Promise<CapturePermission>;
  getMicrophone: () => Promise<CapturePermission>;
  requestMicrophone: () => Promise<CapturePermission>;
}

/**
 * expo-camera, as shipped. Each request is held as a system permission
 * prompt, so the Android dialog's "background" is not read as leaving the app
 * (the seated timekeeper's beat, live status and presence; jits-3dc2).
 */
export const EXPO_CAPTURE_PERMISSIONS: CapturePermissionSource = {
  getCamera: () => Camera.getCameraPermissionsAsync(),
  requestCamera: () => trackPermissionRequest(() => Camera.requestCameraPermissionsAsync()),
  getMicrophone: () => Camera.getMicrophonePermissionsAsync(),
  requestMicrophone: () => trackPermissionRequest(() => Camera.requestMicrophonePermissionsAsync()),
};

/** The simulated microphone: granted, or refused with no re-ask. */
const micOf = (granted: boolean): CapturePermission => ({ granted, canAskAgain: granted });

/** Dev only: the simulated camera's answers while one is armed, else expo-camera's. */
const DEV_AWARE_CAPTURE_PERMISSIONS: CapturePermissionSource = {
  getCamera: () => {
    const sim = devSimCamera();
    return sim ? Promise.resolve({ ...sim.permission }) : EXPO_CAPTURE_PERMISSIONS.getCamera();
  },
  // A simulated permission is never asked again: the request answers the current state.
  requestCamera: () => {
    const sim = devSimCamera();
    return sim ? Promise.resolve({ ...sim.permission }) : EXPO_CAPTURE_PERMISSIONS.requestCamera();
  },
  getMicrophone: () => {
    const sim = devSimCamera();
    return sim ? Promise.resolve(micOf(sim.micGranted)) : EXPO_CAPTURE_PERMISSIONS.getMicrophone();
  },
  requestMicrophone: () => {
    const sim = devSimCamera();
    return sim ? Promise.resolve(micOf(sim.micGranted)) : EXPO_CAPTURE_PERMISSIONS.requestMicrophone();
  },
};

/** The permission source to use: expo-camera in a release bundle; simulated-camera aware in a dev build. */
export function capturePermissionSource(): CapturePermissionSource {
  if (!__DEV__) return EXPO_CAPTURE_PERMISSIONS;
  return DEV_AWARE_CAPTURE_PERMISSIONS;
}
