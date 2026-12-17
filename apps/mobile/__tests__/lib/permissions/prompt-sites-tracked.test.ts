/**
 * jits-3dc2 coverage for the system prompts added since the guard shipped:
 * the timekeeper's post-accept camera and microphone, the face-off camera
 * card's capture permissions, and the write-only Photos ask behind Save. Each
 * request holds `permissionRequestInFlight()` while its dialog is up (so the
 * Android dialog's "background" does not stop the seat's beat, take the
 * athlete offline or untrack presence) and releases it when answered or
 * thrown. Reads (`get*PermissionsAsync`) show nothing and are not held.
 *
 * Source: lib/video/capture-permissions.ts,
 * components/match-flow/crew/use-post-accept-permissions.ts,
 * lib/highlight-share/save-photos.ts
 */
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/lib/match-flow/timekeeper-actions", () => ({ releaseSeatForReason: jest.fn() }));
jest.mock("@/lib/match-flow/timekeeper-telemetry", () => ({ logTimekeeperPermission: jest.fn() }));

const mockCamera = {
  getCameraPermissionsAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
  getMicrophonePermissionsAsync: jest.fn(),
  requestMicrophonePermissionsAsync: jest.fn(),
};
// A getter: the factory runs at the hoisted import, before `mockCamera` is set.
jest.mock("expo-camera", () => ({
  get Camera() {
    return mockCamera;
  },
}));

const mockMedia = { requestPermissionsAsync: jest.fn(), saveToLibraryAsync: jest.fn(async () => undefined) };
jest.mock("@/lib/highlight-share/native-modules", () => ({ loadMediaLibrary: () => mockMedia }));

import {
  __resetPermissionRequestsForTests,
  permissionRequestInFlight,
} from "@/lib/permissions/permission-request";
import { EXPO_CAPTURE_PERMISSIONS } from "@/lib/video/capture-permissions";
import { EXPO_PERMISSION_SOURCE } from "@/components/match-flow/crew/use-post-accept-permissions";
import { ensureSavePermission, saveReelToPhotos } from "@/lib/highlight-share/save-photos";

const GRANTED = { granted: true, canAskAgain: true };

/** A prompt that stays up until `answer` is called. */
function pendingPrompt(mock: jest.Mock) {
  let answer!: (v: unknown) => void;
  mock.mockImplementationOnce(() => new Promise((r) => (answer = r)));
  return (v: unknown = GRANTED) => answer(v);
}

afterEach(() => {
  __resetPermissionRequestsForTests();
  jest.clearAllMocks();
});

describe.each([
  ["capture permissions (face-off camera card)", EXPO_CAPTURE_PERMISSIONS],
  ["post-accept permissions (timekeeper)", EXPO_PERMISSION_SOURCE],
])("%s", (_name, source) => {
  it.each([
    ["requestCamera", "requestCameraPermissionsAsync"],
    ["requestMicrophone", "requestMicrophonePermissionsAsync"],
  ] as const)("%s holds the prompt in flight until it is answered", async (method, native) => {
    const answer = pendingPrompt(mockCamera[native]);
    const request = source[method]();
    expect(permissionRequestInFlight()).toBe(true);
    answer();
    await expect(request).resolves.toEqual(GRANTED);
    expect(permissionRequestInFlight()).toBe(false);
  });

  it("a prompt that throws still releases it", async () => {
    mockCamera.requestCameraPermissionsAsync.mockRejectedValueOnce(new Error("no activity"));
    await expect(source.requestCamera()).rejects.toThrow("no activity");
    expect(permissionRequestInFlight()).toBe(false);
  });

  it("negative: a read shows no prompt and holds nothing", async () => {
    mockCamera.getCameraPermissionsAsync.mockImplementationOnce(() => new Promise(() => undefined));
    void source.getCamera();
    expect(permissionRequestInFlight()).toBe(false);
  });
});

describe("Save to Photos", () => {
  it.each([
    ["ensureSavePermission", () => ensureSavePermission()],
    ["saveReelToPhotos", () => saveReelToPhotos("file://reel.mp4")],
  ])("%s holds the write-only prompt in flight until it is answered", async (_name, run) => {
    const answer = pendingPrompt(mockMedia.requestPermissionsAsync);
    const result = run();
    expect(permissionRequestInFlight()).toBe(true);
    expect(mockMedia.requestPermissionsAsync).toHaveBeenCalledWith(true);
    answer({ granted: true });
    await expect(result).resolves.toEqual({ ok: true });
    expect(permissionRequestInFlight()).toBe(false);
  });

  it("a refusal or a throw releases it", async () => {
    mockMedia.requestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    await expect(saveReelToPhotos("file://reel.mp4")).resolves.toEqual({ ok: false, reason: "permission" });
    mockMedia.requestPermissionsAsync.mockRejectedValueOnce(new Error("boom"));
    await expect(ensureSavePermission()).resolves.toEqual({ ok: false, reason: "failed", detail: "boom" });
    expect(permissionRequestInFlight()).toBe(false);
  });
});
