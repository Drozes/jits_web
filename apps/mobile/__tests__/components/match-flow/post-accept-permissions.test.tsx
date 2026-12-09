/**
 * Right after Accept: the timekeeper's camera and microphone (P-TKS-02
 * frames 3 and 3b; plan 5.4 "Settings trap"; B-43, X-11, X-12). Camera
 * first, then microphone, asked on mount with no in-app button. A refused
 * camera releases the seat at once (`camera_denied`) and hands over to the
 * caller's exit; a refused microphone films without sound with no Settings
 * link; both granted (or already granted) opens the face-off. Every OS
 * answer is logged once with surface `post_accept`.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});
jest.mock("@/lib/theme/use-theme", () => ({
  useResolvedColorScheme: () => "dark",
  useThemedTokens: () => jest.requireActual("@/lib/tokens").darkTokens,
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockCapture = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({ captureMessage: (...a: unknown[]) => mockCapture(...a) }));
const mockRelease = jest.fn();
jest.mock("@/lib/match-flow/timekeeper-actions", () => ({ releaseSeatForReason: (...a: unknown[]) => mockRelease(...a) }));
jest.mock("expo-camera", () => ({
  Camera: {
    getCameraPermissionsAsync: jest.fn(),
    requestCameraPermissionsAsync: jest.fn(),
    getMicrophonePermissionsAsync: jest.fn(),
    requestMicrophonePermissionsAsync: jest.fn(),
  },
}));

import { PostAcceptPermissions } from "@/components/match-flow/crew/post-accept-permissions";
import {
  MIC_DENIED_HOLD_MS,
  isPostAcceptNeeded,
  permissionResult,
  postAcceptNeeded,
  type PermissionAnswer,
  type PermissionSource,
} from "@/components/match-flow/crew/use-post-accept-permissions";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { TIMEKEEPER_PERMISSION_EVENT } from "@/lib/match-flow/timekeeper-telemetry";

const mockCamera = jest.requireMock("expo-camera").Camera as Record<string, jest.Mock>;
/** The icon tiles are decorative (hidden from screen readers), so they are found with hidden elements included. */
const HIDDEN = { includeHiddenElements: true } as const;

const M1 = "0c1d2e3f-4a5b-4c6d-8e7f-0000000000a1";
const GRANTED: PermissionAnswer = { granted: true, canAskAgain: true };
const ASKABLE: PermissionAnswer = { granted: false, canAskAgain: true };
const REFUSED: PermissionAnswer = { granted: false, canAskAgain: false };

function source(opts: {
  camera?: PermissionAnswer;
  mic?: PermissionAnswer;
  cameraAnswer?: PermissionAnswer;
  micAnswer?: PermissionAnswer | Promise<PermissionAnswer>;
}): Record<keyof PermissionSource, jest.Mock<Promise<PermissionAnswer>, []>> {
  return {
    getCamera: jest.fn(async () => opts.camera ?? ASKABLE),
    requestCamera: jest.fn(async () => opts.cameraAnswer ?? GRANTED),
    getMicrophone: jest.fn(async () => opts.mic ?? ASKABLE),
    requestMicrophone: jest.fn(async () => (opts.micAnswer ? await opts.micAnswer : GRANTED)),
  };
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setImmediate(r));
  });
}

const onDone = jest.fn();
const onSeatReleased = jest.fn();
const onLeave = jest.fn();

async function mount(src: PermissionSource | undefined) {
  const s = render(
    <PostAcceptPermissions
      matchId={M1}
      athletes={{ a: "M. Reyes", b: "D. Okafor" }}
      onDone={onDone}
      onSeatReleased={onSeatReleased}
      onLeave={onLeave}
      permissions={src}
    />,
  );
  await flush();
  return s;
}

function permissionEvents(): { permission: string; result: string; surface: string }[] {
  return mockCapture.mock.calls
    .filter((c) => c[0] === TIMEKEEPER_PERMISSION_EVENT)
    .map((c) => ({ permission: c[1].tags["tk.permission"], result: c[1].tags["tk.result"], surface: c[1].tags["tk.surface"] }));
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate"] });
  mockRelease.mockResolvedValue("released");
});
afterEach(() => jest.useRealTimers());

describe("pure rules", () => {
  it.each([
    [ASKABLE, GRANTED, "granted"],
    [REFUSED, GRANTED, "granted"],
    [ASKABLE, REFUSED, "denied"],
    [ASKABLE, ASKABLE, "denied"],
    [REFUSED, REFUSED, "blocked"],
  ])("permissionResult(%p, %p) -> %s", (before, after, expected) => {
    expect(permissionResult(before, after)).toBe(expected);
  });

  it.each([
    [GRANTED, GRANTED, false],
    [GRANTED, ASKABLE, true],
    [ASKABLE, GRANTED, true],
    [REFUSED, REFUSED, true],
  ])("postAcceptNeeded(camera %p, mic %p) -> %s", (camera, mic, expected) => {
    expect(postAcceptNeeded(camera, mic)).toBe(expected);
  });

  it("isPostAcceptNeeded reads both grants", async () => {
    await expect(isPostAcceptNeeded(source({ camera: GRANTED, mic: GRANTED }))).resolves.toBe(false);
    await expect(isPostAcceptNeeded(source({ camera: GRANTED, mic: ASKABLE }))).resolves.toBe(true);
  });
});

describe("frame 3: asking (camera, then microphone)", () => {
  it("draws the board's words while the OS asks, with no in-app button", async () => {
    let answer: (a: PermissionAnswer) => void = () => undefined;
    const src = source({});
    src.requestCamera.mockReturnValue(new Promise((r) => (answer = r)));
    const s = await mount(src);
    expect(s.getByTestId("post-accept-top-label")).toHaveTextContent(C["TK-F1"]);
    s.getByLabelText(C["TKS-A031"]);
    expect(s.getByTestId("post-accept-timing")).toHaveTextContent(C["TKS-115"]({ athleteA: "M. Reyes", athleteB: "D. Okafor" }));
    expect(s.getByTestId("post-accept-timing")).toHaveTextContent("YOU'RE TIMING M. REYES VS D. OKAFOR");
    expect(s.getByTestId("post-accept-title")).toHaveTextContent(C["TKS-116"]);
    s.getByText(C["TKS-117"]);
    expect(s.getByTestId("post-accept-footer")).toHaveTextContent(C["TKS-118"]);
    s.getByTestId("post-accept-camera", HIDDEN);
    s.getByTestId("post-accept-mic", HIDDEN);
    // The prompts open by themselves: the only button is the top bar's Leave.
    expect(s.getAllByRole("button").map((b) => b.props.testID)).toEqual(["post-accept-leave"]);
    // Not frame 3b.
    expect(s.queryByText(C["TKS-119"])).toBeNull();
    expect(s.queryByText(C["TKS-121"])).toBeNull();
    answer(GRANTED);
    await flush();
  });

  it("asks the camera first, then the microphone, then opens the face-off with sound", async () => {
    const src = source({});
    const s = await mount(src);
    expect(src.requestCamera).toHaveBeenCalledTimes(1);
    expect(src.requestMicrophone).toHaveBeenCalledTimes(1);
    expect(src.requestCamera.mock.invocationCallOrder[0]).toBeLessThan(src.requestMicrophone.mock.invocationCallOrder[0]);
    expect(onDone).toHaveBeenCalledWith({ microphone: true });
    expect(onSeatReleased).not.toHaveBeenCalled();
    expect(mockRelease).not.toHaveBeenCalled();
    expect(s.queryByTestId("post-accept-permissions")).toBeNull();
    expect(permissionEvents()).toEqual([
      { permission: "camera", result: "granted", surface: "post_accept" },
      { permission: "microphone", result: "granted", surface: "post_accept" },
    ]);
  });

  it("both already granted: draws nothing, asks nothing, logs nothing, opens the face-off", async () => {
    const src = source({ camera: GRANTED, mic: GRANTED });
    const s = await mount(src);
    expect(s.queryByTestId("post-accept-permissions")).toBeNull();
    expect(src.requestCamera).not.toHaveBeenCalled();
    expect(src.requestMicrophone).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledWith({ microphone: true });
    expect(permissionEvents()).toEqual([]);
  });

  it("camera already granted: asks the microphone only, and logs only that answer", async () => {
    const src = source({ camera: GRANTED });
    await mount(src);
    expect(src.requestCamera).not.toHaveBeenCalled();
    expect(src.requestMicrophone).toHaveBeenCalledTimes(1);
    expect(permissionEvents()).toEqual([{ permission: "microphone", result: "granted", surface: "post_accept" }]);
  });

  it("the Leave in the top bar is the caller's", async () => {
    const src = source({});
    src.requestCamera.mockReturnValue(new Promise(() => undefined));
    const s = await mount(src);
    fireEvent.press(s.getByTestId("post-accept-leave"));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it("defaults to expo-camera's permissions", async () => {
    mockCamera.getCameraPermissionsAsync.mockResolvedValue(ASKABLE);
    mockCamera.getMicrophonePermissionsAsync.mockResolvedValue(ASKABLE);
    mockCamera.requestCameraPermissionsAsync.mockResolvedValue(GRANTED);
    mockCamera.requestMicrophonePermissionsAsync.mockResolvedValue(GRANTED);
    await mount(undefined);
    expect(mockCamera.requestCameraPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockCamera.requestMicrophonePermissionsAsync).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ microphone: true });
  });
});

describe("camera refused: the seat ends at once (B-43), never a trip to Settings (X-11)", () => {
  it("a refused prompt releases the seat for camera_denied, hands the outcome over, never asks the microphone", async () => {
    const src = source({ cameraAnswer: REFUSED });
    await mount(src);
    expect(mockRelease).toHaveBeenCalledWith(M1, "camera_denied");
    expect(onSeatReleased).toHaveBeenCalledWith("released");
    expect(src.requestMicrophone).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(permissionEvents()).toEqual([{ permission: "camera", result: "denied", surface: "post_accept" }]);
  });

  it("refused before (no prompt can show): blocked, and the seat is released the same way", async () => {
    const src = source({ camera: REFUSED, cameraAnswer: REFUSED });
    await mount(src);
    expect(mockRelease).toHaveBeenCalledWith(M1, "camera_denied");
    expect(permissionEvents()).toEqual([{ permission: "camera", result: "blocked", surface: "post_accept" }]);
  });

  it.each(["moved_on", "use_leave", "failed"])("hands over the release outcome %s unchanged", async (outcome) => {
    mockRelease.mockResolvedValue(outcome);
    await mount(source({ cameraAnswer: REFUSED }));
    expect(onSeatReleased).toHaveBeenCalledWith(outcome);
  });

  it("a permission module that throws reads as refused and releases the seat", async () => {
    const src = source({});
    src.requestCamera.mockRejectedValue(new Error("no module"));
    await mount(src);
    expect(mockRelease).toHaveBeenCalledWith(M1, "camera_denied");
  });

  it("the step's sources hold no Settings link or Linking call", () => {
    const fs = jest.requireActual<typeof import("node:fs")>("node:fs");
    const path = jest.requireActual<typeof import("node:path")>("node:path");
    const dir = path.resolve(__dirname, "../../../components/match-flow/crew");
    for (const f of ["post-accept-permissions.tsx", "use-post-accept-permissions.ts", "timekeep-sheet.tsx", "use-timekeep-sheet.ts"]) {
      const text = fs.readFileSync(path.join(dir, f), "utf8");
      expect(text).not.toMatch(/openSettings|Linking/);
    }
  });
});

describe("frame 3b: microphone refused, films without sound", () => {
  it("draws 3b with no Settings link, then opens the face-off without sound after the hold", async () => {
    const s = await mount(source({ micAnswer: REFUSED }));
    expect(s.getByTestId("post-accept-title")).toHaveTextContent(C["TKS-119"]);
    s.getByText(C["TKS-120"]);
    expect(s.getByTestId("post-accept-sound-later")).toHaveTextContent(C["TKS-121"]);
    expect(s.getByTestId("post-accept-footer")).toHaveTextContent(C["TKS-080"]);
    s.getByTestId("post-accept-mic-off", HIDDEN);
    expect(s.queryByTestId("post-accept-mic", HIDDEN)).toBeNull();
    // No link and no button but Leave: nothing sends the seated timekeeper out of the app.
    expect(s.queryAllByRole("link")).toEqual([]);
    expect(s.getAllByRole("button").map((b) => b.props.testID)).toEqual(["post-accept-leave"]);
    expect(s.queryByText(C["TKS-116"])).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    expect(mockRelease).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(MIC_DENIED_HOLD_MS - 1));
    expect(onDone).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(1));
    expect(onDone).toHaveBeenCalledWith({ microphone: false });
    expect(permissionEvents()).toEqual([
      { permission: "camera", result: "granted", surface: "post_accept" },
      { permission: "microphone", result: "denied", surface: "post_accept" },
    ]);
  });

  it("the denied microphone is amber as icon and rule only, never a fill", async () => {
    const s = await mount(source({ micAnswer: REFUSED }));
    const flat = (testID: string) => Object.assign({}, ...[s.getByTestId(testID, HIDDEN).props.style].flat());
    const micOff = flat("post-accept-mic-off");
    const camera = flat("post-accept-camera");
    expect(micOff.backgroundColor).toBeUndefined();
    expect(camera.backgroundColor).toBeUndefined();
    // Its rule is the attention colour, not the neutral rule the camera tile keeps.
    expect(micOff.borderColor).toEqual(expect.any(String));
    expect(micOff.borderColor).not.toBe(camera.borderColor);
  });

  it("an unmount during the hold opens nothing", async () => {
    const s = await mount(source({ micAnswer: REFUSED }));
    s.unmount();
    act(() => jest.advanceTimersByTime(MIC_DENIED_HOLD_MS));
    expect(onDone).not.toHaveBeenCalled();
  });
});
