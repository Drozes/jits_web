/**
 * X-08 (plan 7.5): the dev-only simulated camera and request interceptor
 * (`lib/dev/dev-sim-hooks.ts`) are inert outside `__DEV__`. The pattern is
 * `instant-go-live.test.tsx` "is inert outside __DEV__": arm the hooks, flip
 * `__DEV__` to false (what Metro inlines in a release bundle), and prove every
 * entry point takes the real path. Each case also runs once with `__DEV__`
 * true as a control, so the test fails if the hooks stop working at all.
 */
import { renderHook } from "@testing-library/react-native";
import {
  __resetDevSimForTests,
  devRpcFetch,
  devSimApply,
  devSimCamera,
  devSimCameraHandle,
  useDevSimCamera,
} from "@/lib/dev/dev-sim-hooks";
import { applyDevSimConfig, DEV_SIM_OFF } from "@/lib/dev/dev-control-protocol";

const g = globalThis as unknown as { __DEV__: boolean; fetch: typeof fetch };
const realDev = g.__DEV__;
const realFetch = g.fetch;
const RPC_URL = "http://127.0.0.1:54321/rest/v1/rpc/pause_match";

function withDev<T>(dev: boolean, fn: () => T): T {
  g.__DEV__ = dev;
  try {
    return fn();
  } finally {
    g.__DEV__ = realDev;
  }
}

beforeEach(() => {
  __resetDevSimForTests();
  g.fetch = jest.fn(async () => new Response("{}", { status: 200 })) as unknown as typeof fetch;
  jest.spyOn(console, "log").mockImplementation(() => undefined);
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  g.fetch = realFetch;
  g.__DEV__ = realDev;
  jest.restoreAllMocks();
});

describe("dev-sim hooks are inert outside __DEV__ (X-08)", () => {
  it("control: armed in a dev build, the camera is simulated", () => {
    devSimApply("camera=ready,mic=denied");
    expect(devSimCamera()).toEqual({ permission: { granted: true, canAskAgain: true }, micGranted: false, cameraReady: true });
    expect(devSimCameraHandle()).not.toBeNull();
  });

  it("armed in dev, then a release build: no simulated camera, no stand-in handle, the hook reads null", () => {
    devSimApply("camera=ready");
    withDev(false, () => {
      expect(devSimCamera()).toBeNull();
      expect(devSimCameraHandle()).toBeNull();
      const { result } = renderHook(() => useDevSimCamera());
      expect(result.current).toBeNull();
    });
  });

  it("arming itself does nothing in a release build", () => {
    withDev(false, () => devSimApply("camera=denied,rpc=pause_match:drop:all"));
    expect(devSimCamera()).toBeNull();
  });

  it("control: armed in a dev build, the named RPC is dropped once", async () => {
    devSimApply("rpc=pause_match:drop");
    await expect(devRpcFetch(RPC_URL, { method: "POST" })).rejects.toThrow(/Network request failed/);
    await expect(devRpcFetch(RPC_URL, { method: "POST" })).resolves.toBeInstanceOf(Response);
    expect(g.fetch).toHaveBeenCalledTimes(1);
  });

  it("matches the RPC name exactly: pause_match never catches pause_match_at, start_match never start_match_from_challenge (SLICE-H R4)", async () => {
    const rpc = (name: string, query = "") => `http://127.0.0.1:54321/rest/v1/rpc/${name}${query}`;
    devSimApply("rpc=pause_match:drop");
    await expect(devRpcFetch(rpc("pause_match_at"), { method: "POST" })).resolves.toBeInstanceOf(Response);
    await expect(devRpcFetch(rpc("pause_match", "?select=*"), { method: "POST" })).rejects.toThrow(/dropped pause_match/);
    devSimApply("rpc=start_match:drop");
    await expect(devRpcFetch(rpc("start_match_from_challenge"), { method: "POST" })).resolves.toBeInstanceOf(Response);
    await expect(devRpcFetch(rpc("start_match"), { method: "POST" })).rejects.toThrow(/dropped start_match\)/);
    expect(g.fetch).toHaveBeenCalledTimes(2);
  });

  it("armed in dev, then a release build: the interceptor passes every call straight to fetch", async () => {
    devSimApply("rpc=pause_match:drop:all");
    // Async body: flip __DEV__ for the whole awaited span (afterEach restores it).
    g.__DEV__ = false;
    await expect(devRpcFetch(RPC_URL, { method: "POST" })).resolves.toBeInstanceOf(Response);
    await expect(devRpcFetch(RPC_URL, { method: "POST" })).resolves.toBeInstanceOf(Response);
    g.__DEV__ = realDev;
    expect(g.fetch).toHaveBeenCalledTimes(2);
  });

  it("the stand-in handle resolves as a recording with no file when stopped (dev)", async () => {
    devSimApply("camera=ready");
    const h = devSimCameraHandle()!;
    const p = h.recordAsync();
    h.stopRecording();
    await expect(p).resolves.toBeUndefined();
  });

  it("not ready: the stand-in rejects the way expo-camera does before the session is up (dev)", async () => {
    devSimApply("camera=not_ready");
    await expect(devSimCameraHandle()!.recordAsync()).rejects.toThrow(/not ready/i);
  });

  it("slow: not ready, then ready after the delay (dev)", () => {
    jest.useFakeTimers();
    try {
      devSimApply("camera=slow:3000");
      expect(devSimCamera()?.cameraReady).toBe(false);
      jest.advanceTimersByTime(3000);
      expect(devSimCamera()?.cameraReady).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it("denied: permission not granted and no re-ask, never ready (dev)", () => {
    devSimApply("camera=denied");
    expect(devSimCamera()).toEqual({ permission: { granted: false, canAskAgain: false }, micGranted: true, cameraReady: false });
  });
});

describe("dev control grammar", () => {
  it.each([
    ["camera=ready", { ...DEV_SIM_OFF, camera: "ready" }],
    ["camera=slow:2500,mic=denied", { ...DEV_SIM_OFF, camera: "slow", slowMs: 2500, mic: "denied" }],
    ["rpc=pause_match:delay:8000", { ...DEV_SIM_OFF, rpc: { name: "pause_match", kind: "delay", delayMs: 8000, sticky: false } }],
    ["rpc=start_match:drop:all", { ...DEV_SIM_OFF, rpc: { name: "start_match", kind: "drop", delayMs: 0, sticky: true } }],
    ["camera=ready,reset", DEV_SIM_OFF],
  ])("%s", (text, want) => {
    expect(applyDevSimConfig(DEV_SIM_OFF, text).config).toEqual(want);
  });

  it("ignores unknown tokens instead of throwing", () => {
    expect(applyDevSimConfig(DEV_SIM_OFF, "camera=blue,nope").ignored).toEqual(["camera=blue", "nope"]);
  });
});

/**
 * The hook seams sit in files other slices own (the recorder is Foundation's,
 * the camera overlay slice C's, the Arena bootstrap slice A's). They are
 * Foundation-owned seams (CONTRACT.md part 2 section 8): a slice that rewrites
 * one of those files keeps its seam, and this test fails if it goes. It also
 * pins the module's own shape: every behaviour behind a `__DEV__` check, and
 * only the seams import it.
 */
describe("dev-sim hook seams and module shape (X-08)", () => {
  const { readFileSync, readdirSync, statSync } = jest.requireActual<typeof import("node:fs")>("node:fs");
  const { join } = jest.requireActual<typeof import("node:path")>("node:path");
  const APP = join(__dirname, "..", "..", "..");
  const read = (rel: string) => readFileSync(join(APP, rel), "utf8");

  it.each([
    ["lib/video/use-video-recorder.ts", /useDevSimCamera\(\)/, /devSimCameraHandle\(\)/],
    ["components/match-flow/camera-overlay.tsx", /useDevSimCamera\(\)/, /__DEV__ && sim/],
    ["lib/supabase/client.ts", /__DEV__ \? \{ fetch: devRpcFetch \} : \{\}/, /devRpcFetch/],
    ["lib/arena/arena-bootstrap.tsx", /useDevControlChannel\(athlete\.id\)/, /dev-control-channel/],
  ])("%s keeps its seam", (rel, a, b) => {
    const src = read(rel);
    expect(src).toMatch(a);
    expect(src).toMatch(b);
  });

  it("every exported function of the hook modules checks __DEV__ before doing anything (REVIEW-FOUNDATION-r1 m7)", () => {
    const src = read("lib/dev/dev-sim-hooks.ts");
    const bodies = [...src.matchAll(/export function (\w+)\([^)]*\)[^{]*\{\n([^\n]*)/g)];
    expect(bodies.length).toBeGreaterThanOrEqual(6);
    for (const [, name, first] of bodies) {
      if (name === "__resetDevSimForTests" || name === "useDevSimCamera") continue;
      expect([name, /if \(!__DEV__/.test(first)]).toEqual([name, true]);
    }
    // The hook reads null in release through its subscribe and snapshot (both __DEV__-checked).
    expect(src).toMatch(/if \(!__DEV__\) return \(\) => undefined;/);
    // The control channel: its one effect starts with the __DEV__ check, so a release build opens no channel.
    const channel = read("lib/dev/dev-control-channel.ts");
    expect(channel).toMatch(/React\.useEffect\(\(\) => \{\n\s*if \(!__DEV__/);
    // No exported arrow function escapes the scan in either module.
    for (const rel of ["lib/dev/dev-sim-hooks.ts", "lib/dev/dev-control-channel.ts"]) {
      expect([rel, /export const \w+\s*=\s*(?:async\s*)?\(/.test(read(rel))]).toEqual([rel, false]);
    }
  });

  it("only the seams and the control channel import the hook module", () => {
    const sources = (dir: string): string[] =>
      readdirSync(join(APP, dir)).flatMap((name) => {
        const rel = join(dir, name);
        if (statSync(join(APP, rel)).isDirectory()) return sources(rel);
        return /\.(ts|tsx)$/.test(name) ? [rel] : [];
      });
    const importers = ["app", "components", "lib"]
      .flatMap(sources)
      .filter((rel) => /from ["'][^"']*dev\/dev-sim-hooks["']|from ["']\.\/dev-sim-hooks["']/.test(read(rel)))
      .sort();
    expect(importers).toEqual(
      [
        "components/match-flow/camera-overlay.tsx",
        "lib/dev/dev-control-channel.ts",
        "lib/supabase/client.ts",
        "lib/video/capture-permissions.ts",
        "lib/video/use-video-recorder.ts",
      ].sort(),
    );
  });
});

/**
 * The dev-sim-aware permission source (slice A request 5): the post-accept
 * step and the camera card read and ask through it, so a simulator can refuse
 * the camera or the microphone (TS-27, TS-T1); a release bundle gets plain
 * expo-camera.
 */
describe("capturePermissionSource (X-08, inert in release)", () => {
  // jest-expo's expo-camera mock may not answer; the real source is checked by identity only.
  const { capturePermissionSource, EXPO_CAPTURE_PERMISSIONS } =
    jest.requireActual<typeof import("@/lib/video/capture-permissions")>("@/lib/video/capture-permissions");

  it("a release build gets the plain expo-camera source, armed or not", () => {
    devSimApply("camera=denied,mic=denied");
    withDev(false, () => expect(capturePermissionSource()).toBe(EXPO_CAPTURE_PERMISSIONS));
  });

  it("control: armed in a dev build, the camera is refused with no re-ask and the microphone too", async () => {
    devSimApply("camera=denied,mic=denied");
    const src = capturePermissionSource();
    expect(src).not.toBe(EXPO_CAPTURE_PERMISSIONS);
    await expect(src.getCamera()).resolves.toEqual({ granted: false, canAskAgain: false });
    await expect(src.requestCamera()).resolves.toEqual({ granted: false, canAskAgain: false });
    await expect(src.getMicrophone()).resolves.toEqual({ granted: false, canAskAgain: false });
    await expect(src.requestMicrophone()).resolves.toEqual({ granted: false, canAskAgain: false });
  });

  it("armed ready with the microphone denied: camera granted, microphone refused", async () => {
    devSimApply("camera=ready,mic=denied");
    const src = capturePermissionSource();
    await expect(src.requestCamera()).resolves.toEqual({ granted: true, canAskAgain: true });
    await expect(src.requestMicrophone()).resolves.toEqual({ granted: false, canAskAgain: false });
  });
});
