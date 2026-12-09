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
 *  3. the server switch, the `feature_flags` row `match_background_upload`,
 *     read through the existing `getFeatureFlag`. It FAILS CLOSED (review
 *     ruling F6, REVIEW-NATIVE-r1): background upload is on only when a read
 *     succeeded and the row says on. A missing row is off. A read error or a
 *     timeout keeps the last successful answer, which is persisted, so a cold
 *     start offline stays off unless the last read said on; with nothing
 *     persisted (or storage failing) it is off. Turning it off for every
 *     phone is `admin_set_feature_flag('match_background_upload', false)`, no
 *     OTA; no migration is needed (the setter upserts the row, and a missing
 *     row already means off).
 */
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { requireOptionalNativeModule } from "expo-modules-core";
import { getFeatureFlag } from "@jits/shared/api/location";

type Client = Parameters<typeof getFeatureFlag>[0];

/** The spike's verdict (plan section 6). Flip only with the manager port; see the header. */
export const BACKGROUND_UPLOAD_SPIKE_PASSED: boolean = false;

/** The server switch: on only when the row exists and says on (fail closed). */
export const BACKGROUND_UPLOAD_FLAG = "match_background_upload";

/** Where the last successful answer is kept across launches. */
export const BACKGROUND_UPLOAD_FLAG_KEY = "elo-background-upload-flag::v1";

/** The switch read; a slower answer counts as a failed read. */
export const BACKGROUND_UPLOAD_FLAG_TIMEOUT_MS = 1_500;

/** The switch as last known in this process. Default off. */
let lastKnownOn = false;
/** A successful read landed in this process; the disk value is older. */
let readThisProcess = false;

export interface BackgroundUploadInputs {
  spikePassed: boolean;
  os: string;
  nativeTask: boolean;
  serverOn: boolean;
}

/** Pure: all three parts of the header must allow. */
export function resolveBackgroundUploadSupport(p: BackgroundUploadInputs): boolean {
  return p.spikePassed && p.os === "ios" && p.nativeTask && p.serverOn;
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

/** The server switch as last known (no answer yet: off). */
export function backgroundUploadServerOn(): boolean {
  return lastKnownOn;
}

/** Load the persisted answer (no network). Call once at app start; never throws. Nothing stored: off. */
export async function primeBackgroundUploadFlag(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(BACKGROUND_UPLOAD_FLAG_KEY);
    const parsed = raw ? (JSON.parse(raw) as { on?: unknown } | null) : null;
    if (!readThisProcess) lastKnownOn = parsed?.on === true;
  } catch {
    /* default: off */
  }
}

/**
 * One read of `match_background_upload`, bounded by
 * `BACKGROUND_UPLOAD_FLAG_TIMEOUT_MS`. A successful read sets and persists the
 * answer (a missing row is off). A failed or slow read keeps the last known
 * answer (off unless the last successful read said on). Never throws. Who
 * calls it once the spike passes: the upload manager, before it picks the
 * transport for a new job.
 */
export async function readBackgroundUploadFlag(client: Client): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), BACKGROUND_UPLOAD_FLAG_TIMEOUT_MS);
    });
    const res = await Promise.race([getFeatureFlag(client, BACKGROUND_UPLOAD_FLAG), timeout]);
    if (res?.ok) {
      lastKnownOn = res.data === true;
      readThisProcess = true;
      AsyncStorage.setItem(BACKGROUND_UPLOAD_FLAG_KEY, JSON.stringify({ on: lastKnownOn })).catch(() => undefined);
    }
  } catch {
    /* keep the last known answer */
  } finally {
    if (timer) clearTimeout(timer);
  }
  return lastKnownOn;
}

/** Test seam: forget the switch (as a fresh install). */
export function __resetBackgroundUploadForTests(): void {
  lastKnownOn = false;
  readThisProcess = false;
}

/**
 * Whether a match upload may continue in the background. False in this build:
 * `BACKGROUND_UPLOAD_SPIKE_PASSED` is false, so neither the native check nor
 * the server switch is consulted and every caller keeps today's foreground
 * behaviour.
 */
export function isBackgroundUploadSupported(): boolean {
  if (!BACKGROUND_UPLOAD_SPIKE_PASSED) return false;
  return resolveBackgroundUploadSupport({
    spikePassed: BACKGROUND_UPLOAD_SPIKE_PASSED,
    os: Platform.OS,
    nativeTask: hasNativeBackgroundUploadTask(),
    serverOn: lastKnownOn,
  });
}
