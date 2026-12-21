import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";

/**
 * JS face of the local `EloBackgroundUpload` native module
 * (`apps/mobile/modules/elo-background-upload`, iOS only).
 *
 * DORMANT for real uploads. The only app code that imports this file is the
 * staff-only background upload lab (`lib/video/bg-upload-lab/`, route
 * `app/(app)/settings/bg-upload-lab.tsx`, bead jits-oibe.4), which exists to
 * prove the native half on a physical device; `isBackgroundUploadSupported()`
 * in `upload-capabilities.ts` still returns false. Bead jits-n2im.9 wires it
 * into the upload manager after that proof. A test in
 * `__tests__/lib/video/native-background-upload.test.ts` fails if any other
 * file starts importing it without that guard being updated on purpose.
 *
 * ONE SESSION, TWO OWNERS. The lab starts its tasks in the same native
 * session the manager will use, always under ids starting with `lab-`
 * (`LAB_UPLOAD_ID_PREFIX`, `isLabUploadId` in
 * `lib/video/bg-upload-lab/lab-ids.ts`). Whoever adds a reconcile of
 * `getNativeBackgroundUploads()` / `peekFinishedNativeBackgroundUploads()` to
 * the manager MUST skip lab ids: never cancel, re-attach, acknowledge or
 * consume them (`consumeFinishedNativeBackgroundUploads()` clears EVERY
 * record, the lab's included, so the manager must use peek + acknowledge).
 *
 * WHAT THE NATIVE HALF DOES. One background `URLSession` with a FIXED
 * identifier. `expo-file-system` names its background session with a random
 * UUID per launch, so after a relaunch it cannot find its own in-flight
 * upload. With a fixed identifier `getNativeBackgroundUploads()` re-attaches
 * to the transfers a previous process started, and
 * `consumeFinishedNativeBackgroundUploads()` returns the outcomes of the
 * ones that ended while JS was not running.
 *
 * `requireOptionalNativeModule` rather than `requireNativeModule`: it
 * returns null instead of throwing when the native half is not in the
 * binary, which is the normal state on the shipped 1.0 build (an OTA can
 * land this JS there), on Android, in Expo Go and in Jest.
 *
 * DELIVERY IS AT LEAST ONCE. Every completion is stored natively AND sent as
 * an event when JS is listening, so the same id can arrive through both
 * `addNativeBackgroundUploadCompletionListener` and
 * `consumeFinishedNativeBackgroundUploads()`. Callers must treat a
 * completion as idempotent, keyed by `id`.
 */

export type NativeBackgroundUploadState = "running" | "suspended" | "canceling" | "completed" | "unknown";

export type NativeBackgroundUploadMethod = "PUT" | "POST" | "PATCH";

export interface NativeBackgroundUploadOptions {
  /** Defaults to PUT. */
  httpMethod?: NativeBackgroundUploadMethod;
  headers?: Record<string, string>;
  /** False keeps this upload off cellular. Defaults to true. */
  allowsCellularAccess?: boolean;
  /** False keeps this upload off networks iOS marks expensive (cellular, personal hotspot). Defaults to true. */
  allowsExpensiveNetworkAccess?: boolean;
  /** False pauses this upload in Low Data Mode. Defaults to true. */
  allowsConstrainedNetworkAccess?: boolean;
}

/**
 * Values of `cancelReason`: why iOS itself cancelled a background task
 * (`NSURLErrorBackgroundTaskCancelledReasonKey`). A task this app cancelled
 * has `cancelled: true` and `cancelReason: null`.
 */
export const NATIVE_BACKGROUND_UPLOAD_CANCEL_REASON = {
  /** The user swiped the app away. iOS cancels its background transfers. */
  USER_FORCE_QUIT: 0,
  /** Background App Refresh is off for the app. */
  BACKGROUND_UPDATES_DISABLED: 1,
  /** The system ran short of resources. */
  INSUFFICIENT_SYSTEM_RESOURCES: 2,
} as const;

/** One task the session still holds, possibly started by an earlier process. */
export interface NativeBackgroundUpload {
  id: string;
  bytesSent: number;
  bytesTotal: number;
  state: NativeBackgroundUploadState;
}

export interface NativeBackgroundUploadProgress {
  id: string;
  bytesSent: number;
  bytesTotal: number;
}

export interface NativeBackgroundUploadCompletion {
  id: string;
  /** The server's status, or null when no response arrived. */
  httpStatus: number | null;
  /** The transport error text, or null when the request completed. */
  error: string | null;
  /** The `NSURLError` code that goes with `error`, or null. */
  errorCode: number | null;
  /** The error's domain (`NSURLErrorDomain` for transport errors), or null. */
  errorDomain: string | null;
  /** True when the task ended because it was cancelled. */
  cancelled: boolean;
  /**
   * Why iOS cancelled the task (see `NATIVE_BACKGROUND_UPLOAD_CANCEL_REASON`),
   * or null when iOS gave no reason, which is the case for a cancel this app
   * asked for and for any task that was not cancelled.
   */
  cancelReason: number | null;
  /** The first 2 KB of the response body, or null when there was none. */
  responseBody: string | null;
  /** Unix time in milliseconds. */
  finishedAt: number;
}

export interface NativeBackgroundUploadSubscription {
  remove: () => void;
}

/** Error codes the native `startUpload` rejects with, plus the JS-only "unavailable". */
export const NATIVE_BACKGROUND_UPLOAD_ERROR = {
  UNAVAILABLE: "ERR_BG_UPLOAD_UNAVAILABLE",
  INVALID_ID: "ERR_BG_UPLOAD_INVALID_ID",
  INVALID_URL: "ERR_BG_UPLOAD_INVALID_URL",
  INVALID_METHOD: "ERR_BG_UPLOAD_INVALID_METHOD",
  INVALID_FILE_URI: "ERR_BG_UPLOAD_INVALID_FILE_URI",
  FILE_NOT_FOUND: "ERR_BG_UPLOAD_FILE_NOT_FOUND",
  FILE_NOT_READABLE: "ERR_BG_UPLOAD_FILE_NOT_READABLE",
  DUPLICATE: "ERR_BG_UPLOAD_DUPLICATE",
  START_FAILED: "ERR_BG_UPLOAD_START_FAILED",
} as const;

const PROGRESS_EVENT = "onUploadProgress";
const COMPLETE_EVENT = "onUploadComplete";

interface EloBackgroundUploadNativeModule {
  sessionIdentifier?: string;
  startUpload(id: string, fileUri: string, url: string, options: NativeBackgroundUploadOptions): Promise<void>;
  getUploads(): Promise<unknown>;
  cancelUpload(id: string): Promise<unknown>;
  consumeFinishedUploads(): Promise<unknown>;
  peekFinishedUploads(): Promise<unknown>;
  acknowledgeFinishedUploads(ids: string[]): Promise<unknown>;
  addListener(eventName: string, listener: (event: unknown) => void): NativeBackgroundUploadSubscription;
}

const native =
  Platform.OS === "ios" ? requireOptionalNativeModule<EloBackgroundUploadNativeModule>("EloBackgroundUpload") : null;

/** True only on an iOS binary that carries the native module. */
export function isNativeBackgroundUploadAvailable(): boolean {
  return native != null;
}

/** The fixed background session identifier, or null when the module is absent. */
export function getNativeBackgroundUploadSessionIdentifier(): string | null {
  return typeof native?.sessionIdentifier === "string" ? native.sessionIdentifier : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

const STATES: readonly NativeBackgroundUploadState[] = ["running", "suspended", "canceling", "completed"];

function toUpload(value: unknown): NativeBackgroundUpload | null {
  const record = asRecord(value);
  const id = asString(record?.id);
  if (!record || !id) return null;
  const state = STATES.find((s) => s === record.state) ?? "unknown";
  return { id, bytesSent: asNumber(record.bytesSent) ?? 0, bytesTotal: asNumber(record.bytesTotal) ?? 0, state };
}

function toProgress(value: unknown): NativeBackgroundUploadProgress | null {
  const record = asRecord(value);
  const id = asString(record?.id);
  if (!record || !id) return null;
  return { id, bytesSent: asNumber(record.bytesSent) ?? 0, bytesTotal: asNumber(record.bytesTotal) ?? 0 };
}

function toCompletion(value: unknown): NativeBackgroundUploadCompletion | null {
  const record = asRecord(value);
  const id = asString(record?.id);
  if (!record || !id) return null;
  return {
    id,
    httpStatus: asNumber(record.httpStatus),
    error: asString(record.error),
    errorCode: asNumber(record.errorCode),
    errorDomain: asString(record.errorDomain),
    cancelled: record.cancelled === true,
    cancelReason: asNumber(record.cancelReason),
    responseBody: asString(record.responseBody),
    finishedAt: asNumber(record.finishedAt) ?? 0,
  };
}

function toList<T>(value: unknown, map: (item: unknown) => T | null): T[] {
  if (!Array.isArray(value)) return [];
  return value.map(map).filter((item): item is T => item !== null);
}

/**
 * Start one background upload of `fileUri` to `url` (https only). Resolves
 * once iOS has the task; the outcome arrives as a completion. Rejects with a
 * `code` from `NATIVE_BACKGROUND_UPLOAD_ERROR`, including when the module is
 * absent, so a caller can never mistake "not started" for "started".
 */
export async function startNativeBackgroundUpload(
  id: string,
  fileUri: string,
  url: string,
  options: NativeBackgroundUploadOptions = {},
): Promise<void> {
  if (!native) {
    const error = new Error("Background upload is not available in this build.") as Error & { code: string };
    error.code = NATIVE_BACKGROUND_UPLOAD_ERROR.UNAVAILABLE;
    throw error;
  }
  await native.startUpload(id, fileUri, url, {
    httpMethod: options.httpMethod ?? "PUT",
    headers: options.headers ?? {},
    allowsCellularAccess: options.allowsCellularAccess ?? true,
    allowsExpensiveNetworkAccess: options.allowsExpensiveNetworkAccess ?? true,
    allowsConstrainedNetworkAccess: options.allowsConstrainedNetworkAccess ?? true,
  });
}

/** Every upload the session still holds. Empty when the module is absent. */
export async function getNativeBackgroundUploads(): Promise<NativeBackgroundUpload[]> {
  if (!native) return [];
  return toList(await native.getUploads(), toUpload);
}

/** Cancel an in-flight upload. False when none was found or the module is absent. */
export async function cancelNativeBackgroundUpload(id: string): Promise<boolean> {
  if (!native) return false;
  return (await native.cancelUpload(id)) === true;
}

/**
 * Return and clear the stored completions (at most the 50 most recent).
 * Empty when the module is absent.
 */
export async function consumeFinishedNativeBackgroundUploads(): Promise<NativeBackgroundUploadCompletion[]> {
  if (!native) return [];
  return toList(await native.consumeFinishedUploads(), toCompletion);
}

/**
 * Return the stored completions WITHOUT clearing them. Handle each one
 * durably, then pass its id to `acknowledgeFinishedNativeBackgroundUploads`.
 * Unlike `consumeFinishedNativeBackgroundUploads`, a crash between reading
 * and handling loses nothing. Empty when the module is absent.
 */
export async function peekFinishedNativeBackgroundUploads(): Promise<NativeBackgroundUploadCompletion[]> {
  if (!native) return [];
  return toList(await native.peekFinishedUploads(), toCompletion);
}

/**
 * Remove the stored completions with these ids. Resolves how many were
 * removed (0 when the module is absent or nothing matched).
 */
export async function acknowledgeFinishedNativeBackgroundUploads(ids: string[]): Promise<number> {
  if (!native || ids.length === 0) return 0;
  return asNumber(await native.acknowledgeFinishedUploads(ids)) ?? 0;
}

const NO_SUBSCRIPTION: NativeBackgroundUploadSubscription = { remove: () => undefined };

/** Progress while JS is running, at most about twice a second per upload. */
export function addNativeBackgroundUploadProgressListener(
  listener: (progress: NativeBackgroundUploadProgress) => void,
): NativeBackgroundUploadSubscription {
  if (!native) return NO_SUBSCRIPTION;
  return native.addListener(PROGRESS_EVENT, (event) => {
    const progress = toProgress(event);
    if (progress) listener(progress);
  });
}

/** Completions while JS is running. See the at-least-once note at the top. */
export function addNativeBackgroundUploadCompletionListener(
  listener: (completion: NativeBackgroundUploadCompletion) => void,
): NativeBackgroundUploadSubscription {
  if (!native) return NO_SUBSCRIPTION;
  return native.addListener(COMPLETE_EVENT, (event) => {
    const completion = toCompletion(event);
    if (completion) listener(completion);
  });
}
