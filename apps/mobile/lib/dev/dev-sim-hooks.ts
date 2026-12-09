/**
 * DEV-ONLY simulated camera and request interceptor (timekeeper mode,
 * simplified; lifted from the spike tks/spike-sim-camera 37cefb66; plan 7.5,
 * X-08, TS-11, TS-20, TS-27; CONTRACT.md part 2 section 10). The pattern is
 * `lib/arena/dev-go-live-hooks.ts`: every entry point checks `__DEV__` first,
 * which Metro replaces with `false` in a release bundle, so the bodies are
 * dropped and a release build always takes the real path (guard test
 * `__tests__/lib/dev/dev-sim-hooks-inert.test.ts`).
 *
 * What it fakes when armed (a simulator has no camera device):
 *  - the camera permission the recorder reports (granted, or denied with no
 *    re-ask) and the microphone permission;
 *  - the preview's readiness (`cameraReady`): ready at once, after a delay
 *    ("slow"), or never ("not_ready"); it can be flipped live, which is what
 *    a heartbeat carrying `camera_ready` needs to report READY and NOT READY;
 *  - `recordAsync`: never called. A stand-in handle resolves as a recording
 *    that produced no file when stopped (`{ uri: undefined }`), or rejects
 *    "Camera is not ready yet" while not ready;
 *  - one named RPC dropped (network error) or delayed, for this client only.
 *
 * How it is armed: at launch from the iOS user default `devSim` (read once
 * through React Native's `Settings`), and live from the realtime control
 * topic (`dev-control-channel.ts`). No deep link, so no SpringBoard alert.
 */
import { Platform, Settings } from "react-native";
import * as React from "react";
import {
  applyDevSimConfig,
  DEV_SIM_DEFAULTS_KEY,
  DEV_SIM_OFF,
  type DevSimConfig,
} from "./dev-control-protocol";

let config: DevSimConfig = DEV_SIM_OFF;
let cameraReady = false;
let slowTimer: ReturnType<typeof setTimeout> | null = null;
let launchRead = false;
const listeners = new Set<() => void>();
let snapshot: DevSimCameraView | null = null;

/** What the recorder and the camera gate see while the camera is simulated. */
export interface DevSimCameraView {
  permission: { granted: boolean; canAskAgain: boolean };
  micGranted: boolean;
  /** The preview is mounted and can record (the heartbeat's `camera_ready`). */
  cameraReady: boolean;
}

function rebuildSnapshot(): void {
  if (config.camera === "off") {
    snapshot = null;
    return;
  }
  const denied = config.camera === "denied";
  snapshot = {
    permission: { granted: !denied, canAskAgain: !denied },
    micGranted: config.mic === "granted",
    cameraReady: !denied && cameraReady,
  };
}

function emit(): void {
  rebuildSnapshot();
  for (const l of listeners) l();
}

/** Apply a control string (launch default or a live broadcast). Dev only. */
export function devSimApply(text: string): void {
  if (!__DEV__) return;
  const { config: next, ignored } = applyDevSimConfig(config, text);
  if (ignored.length) console.warn(`[dev-sim] ignored: ${ignored.join(", ")}`);
  const cameraChanged = next.camera !== config.camera || next.slowMs !== config.slowMs;
  config = next;
  if (cameraChanged) {
    if (slowTimer) clearTimeout(slowTimer);
    slowTimer = null;
    cameraReady = config.camera === "ready";
    if (config.camera === "slow") {
      slowTimer = setTimeout(() => {
        slowTimer = null;
        cameraReady = true;
        emit();
      }, config.slowMs);
    }
  }
  console.log(`[dev-sim] config ${JSON.stringify(config)} cameraReady=${cameraReady}`);
  emit();
}

/** Read the launch default once (iOS `NSUserDefaults`, key `devSim`). Dev only. */
export function devSimReadLaunchDefault(): void {
  if (!__DEV__ || launchRead) return;
  launchRead = true;
  if (Platform.OS !== "ios") return;
  try {
    const v = Settings.get(DEV_SIM_DEFAULTS_KEY) as unknown;
    if (typeof v === "string" && v.trim()) devSimApply(v);
  } catch {
    // No Settings module (tests): nothing armed.
  }
}

/** The simulated camera, or null (not armed, or a release build). */
export function devSimCamera(): DevSimCameraView | null {
  if (!__DEV__) return null;
  devSimReadLaunchDefault();
  return snapshot;
}

/** `devSimCamera` as React state, re-rendering on live changes. Release: always null. */
export function useDevSimCamera(): DevSimCameraView | null {
  const subscribe = React.useCallback((l: () => void) => {
    if (!__DEV__) return () => undefined;
    listeners.add(l);
    return () => listeners.delete(l);
  }, []);
  return React.useSyncExternalStore(subscribe, devSimCamera, devSimCamera);
}

/** The stand-in for expo-camera's `recordAsync` / `stopRecording` handle. */
export interface DevSimCameraHandle {
  recordAsync(options?: unknown): Promise<{ uri: string } | undefined>;
  stopRecording(): void;
}

let pendingStop: (() => void) | null = null;
let handle: DevSimCameraHandle | null = null;

function makeHandle(): DevSimCameraHandle {
  return {
    recordAsync() {
      if (!cameraReady) return Promise.reject(new Error("Camera is not ready yet (dev-sim)"));
      console.log("[dev-sim] recordAsync skipped: simulated camera, no file will be produced");
      return new Promise((resolve) => {
        pendingStop = () => {
          pendingStop = null;
          resolve(undefined);
        };
      });
    },
    stopRecording() {
      console.log("[dev-sim] stopRecording: the simulated recording ends with no file");
      pendingStop?.();
    },
  };
}

/** The stand-in camera handle while the camera is simulated, else null. Release: always null. */
export function devSimCameraHandle(): DevSimCameraHandle | null {
  if (!__DEV__) return null;
  if (!devSimCamera()) return null;
  handle ??= makeHandle();
  return handle;
}

/**
 * The request is the RPC `name` exactly: `/rest/v1/rpc/<name>` followed by
 * the query or the end of the path, so arming `pause_match` never catches
 * `pause_match_at` (SLICE-H R4).
 */
function isRpc(url: string, name: string): boolean {
  const path = url.split(/[?#]/, 1)[0];
  return path.endsWith(`/rest/v1/rpc/${name}`);
}

/**
 * `fetch` for the Supabase client: drops or delays the named RPC when armed,
 * passes everything else through. Release: plain `fetch` (the client module
 * does not even install it outside `__DEV__`).
 */
export function devRpcFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!__DEV__) return fetch(input, init);
  devSimReadLaunchDefault();
  const fault = config.rpc;
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!fault || !isRpc(url, fault.name)) return fetch(input, init);
  if (!fault.sticky) config = { ...config, rpc: null };
  if (fault.kind === "drop") {
    console.warn(`[dev-sim] dropped rpc ${fault.name}`);
    return Promise.reject(new TypeError(`Network request failed (dev-sim dropped ${fault.name})`));
  }
  console.warn(`[dev-sim] delaying rpc ${fault.name} by ${fault.delayMs} ms`);
  return new Promise((r) => setTimeout(r, fault.delayMs)).then(() => fetch(input, init));
}

/** Tests only: back to nothing armed. */
export function __resetDevSimForTests(): void {
  config = DEV_SIM_OFF;
  cameraReady = false;
  if (slowTimer) clearTimeout(slowTimer);
  slowTimer = null;
  launchRead = false;
  pendingStop = null;
  snapshot = null;
}
