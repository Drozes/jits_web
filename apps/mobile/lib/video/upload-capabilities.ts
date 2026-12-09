/**
 * What the installed native binary can do for match-video uploads.
 *
 * Background upload (jits-n2im.8 spike, jits-n2im.9 build). Until it is
 * turned on, an upload runs only while ELO RATED is in the foreground, so the
 * copy tells the athlete to keep the app open (jits-n2im.1) and a
 * backgrounding mid-upload raises a local notice; both follow
 * `isBackgroundUploadSupported()`.
 *
 * Plan section 6 ("Background upload"): the 1.0 binary's `expo-file-system`
 * 19.0.22 already carries the legacy iOS background `URLSession` upload
 * (`createUploadTask`, `uploadTaskStartAsync` on the `ExponentFileSystem`
 * native module), so on iOS this may ship as an OTA once the physical-device
 * spike passes (`tks-handoff/NATIVE-SPIKES.md`). The answer is three parts,
 * all required:
 *  1. `BACKGROUND_UPLOAD_SPIKE_PASSED`: the spike's verdict, a code constant
 *     (false until the owner's device run passes; flipping it is an OTA that
 *     also ports the transport into `video-upload-manager.ts`);
 *  2. the native capability, detected at run time (iOS, and the legacy native
 *     method present), so a bundle on a binary without it reads false;
 *  3. the server kill switch, the inverted `feature_flags` row
 *     `match_background_upload_off` read through the existing
 *     `getFeatureFlag` (the pattern of `match_capture_bitrate_off`): a missing
 *     row or `false` allows, `true` turns background upload off for every
 *     phone at its next read, with no OTA. No migration is needed: the
 *     operator path `admin_set_feature_flag` upserts the row.
 */
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import { getFeatureFlag } from "@jits/shared/api/location";

type Client = Parameters<typeof getFeatureFlag>[0];

/** The spike's verdict (plan section 6). Flip only with the manager port; see the header. */
export const BACKGROUND_UPLOAD_SPIKE_PASSED: boolean = false;

/** Inverted kill switch: a missing row or `false` allows background upload; `true` turns it off. */
export const BACKGROUND_UPLOAD_OFF_FLAG = "match_background_upload_off";

/** The kill-switch read; a slower answer keeps the last value read (as `CAPTURE_FLAG_TIMEOUT_MS`). */
export const BACKGROUND_UPLOAD_FLAG_TIMEOUT_MS = 1_500;

/** The kill switch as last read in this process. Default: not killed (a missing row allows). */
let lastKnownOff = false;

export interface BackgroundUploadInputs {
  spikePassed: boolean;
  os: string;
  nativeTask: boolean;
  killSwitchOff: boolean;
}

/** Pure: all three parts of the header must allow. */
export function resolveBackgroundUploadSupport(p: BackgroundUploadInputs): boolean {
  return p.spikePassed && p.os === "ios" && p.nativeTask && !p.killSwitchOff;
}

/**
 * True when the installed binary has the legacy background upload task
 * (`ExponentFileSystem.uploadTaskStartAsync`). Checked on the native module,
 * not the JS wrapper: the wrapper is in every bundle, the method only in a
 * binary that links it. Never throws.
 */
export function hasNativeBackgroundUploadTask(): boolean {
  try {
    const mod = requireOptionalNativeModule<{ uploadTaskStartAsync?: unknown }>("ExponentFileSystem");
    return typeof mod?.uploadTaskStartAsync === "function";
  } catch {
    return false;
  }
}

/** The kill switch as last read in this process (no read yet: false, allowed). */
export function backgroundUploadKilled(): boolean {
  return lastKnownOff;
}

/**
 * One read of `match_background_upload_off`, bounded by
 * `BACKGROUND_UPLOAD_FLAG_TIMEOUT_MS`; a failed or slow read keeps the last
 * value read. Never throws. Who calls it once the spike passes: the upload
 * manager, before it picks the transport for a new job.
 */
export async function readBackgroundUploadOff(client: Client): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), BACKGROUND_UPLOAD_FLAG_TIMEOUT_MS);
    });
    const res = await Promise.race([getFeatureFlag(client, BACKGROUND_UPLOAD_OFF_FLAG), timeout]);
    if (res?.ok) lastKnownOff = res.data;
  } catch {
    /* keep the last value read */
  } finally {
    if (timer) clearTimeout(timer);
  }
  return lastKnownOff;
}

/** Test seam: forget the last kill-switch read. */
export function __resetBackgroundUploadForTests(): void {
  lastKnownOff = false;
}

/**
 * Whether a match upload may continue in the background. False in this build:
 * `BACKGROUND_UPLOAD_SPIKE_PASSED` is false, so neither the native check nor
 * the kill switch is consulted and every caller keeps today's foreground
 * behaviour.
 */
export function isBackgroundUploadSupported(): boolean {
  if (!BACKGROUND_UPLOAD_SPIKE_PASSED) return false;
  return resolveBackgroundUploadSupport({
    spikePassed: BACKGROUND_UPLOAD_SPIKE_PASSED,
    os: Platform.OS,
    nativeTask: hasNativeBackgroundUploadTask(),
    killSwitchOff: lastKnownOff,
  });
}
