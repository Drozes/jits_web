/**
 * The staff-only background upload lab's hook (bead jits-oibe.4): deleting
 * bucket objects never races an in-flight PUT and marks only what the server
 * removed, progress is thinned in the disk log, the shared log keeps the
 * whole run, local test files are not deleted under an upload, a disk
 * failure on the attempts file is logged, and Start runs once per tap.
 */
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { Share } from "react-native";

jest.mock("expo-file-system", () => require("../../support/memory-file-system").memoryFileSystem());
jest.mock("@/modules/backup-exclusion", () => ({ excludeFromBackup: jest.fn() }));
jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Current: "current" },
  VideoExportPreset: { Passthrough: 0 },
}));
jest.mock("@jits/shared/api/queries", () => ({ getMatchHistory: jest.fn() }));

const mockBucket = {
  remove: jest.fn(),
  createSignedUploadUrl: jest.fn(),
};
jest.mock("@/lib/supabase/client", () => ({ supabase: { storage: { from: () => mockBucket } } }));

let mockProgress: ((p: { id: string; bytesSent: number; bytesTotal: number }) => void) | null = null;
jest.mock("@/lib/video/native-background-upload", () => ({
  isNativeBackgroundUploadAvailable: () => true,
  getNativeBackgroundUploadSessionIdentifier: () => "session-1",
  getNativeBackgroundUploads: jest.fn(),
  peekFinishedNativeBackgroundUploads: jest.fn(),
  cancelNativeBackgroundUpload: jest.fn(),
  acknowledgeFinishedNativeBackgroundUploads: jest.fn(),
  startNativeBackgroundUpload: jest.fn(),
  addNativeBackgroundUploadProgressListener: (fn: typeof mockProgress) => {
    mockProgress = fn;
    return { remove: jest.fn() };
  },
  addNativeBackgroundUploadCompletionListener: () => ({ remove: jest.fn() }),
}));

import * as ImagePicker from "expo-image-picker";
import { getMatchHistory } from "@jits/shared/api/queries";
import * as native from "@/lib/video/native-background-upload";
import { memoryDisk, resetMemoryDisk } from "../../support/memory-file-system";
import { useBgUploadLab } from "@/lib/video/bg-upload-lab/use-bg-upload-lab";
import { parseLabLog } from "@/lib/video/bg-upload-lab/lab-log";
import { loadLabAttempts, saveLabAttempts, type LabAttempt } from "@/lib/video/bg-upload-lab/lab-storage";

const DIR = "file:///docs/bg-upload-lab";
const LOG_URI = `${DIR}/lab-log.jsonl`;
const MB = 1024 * 1024;

const mocked = native as unknown as Record<string, jest.Mock>;

function attempt(id: string, n: number): LabAttempt {
  return { id, path: `m-1/a-1/lab-bgupload-${n}.mp4`, fileName: `test-${n}mb.bin`, bytes: MB, startedAt: n, deleted: false };
}

function diskLog() {
  const bytes = memoryDisk().files.get(LOG_URI);
  return bytes ? parseLabLog(new TextDecoder().decode(bytes)) : [];
}

function session(uploads: string[], finished: string[] = []) {
  mocked.getNativeBackgroundUploads.mockResolvedValue(
    uploads.map((id) => ({ id, bytesSent: 0, bytesTotal: MB, state: "running" })),
  );
  mocked.peekFinishedNativeBackgroundUploads.mockResolvedValue(
    finished.map((id) => ({
      id,
      httpStatus: 200,
      error: null,
      errorCode: null,
      errorDomain: null,
      cancelled: false,
      cancelReason: null,
      responseBody: null,
      finishedAt: 1,
    })),
  );
}

async function mountLab() {
  const hook = renderHook(() => useBgUploadLab("a-1"));
  await waitFor(() => expect(mocked.getNativeBackgroundUploads).toHaveBeenCalled());
  await act(async () => {});
  return hook;
}

beforeEach(() => {
  resetMemoryDisk();
  jest.clearAllMocks();
  mockProgress = null;
  session([]);
  mocked.cancelNativeBackgroundUpload.mockResolvedValue(true);
  mocked.startNativeBackgroundUpload.mockResolvedValue(undefined);
  mockBucket.createSignedUploadUrl.mockResolvedValue({ data: { signedUrl: "https://x/sign?token=t" }, error: null });
  (getMatchHistory as jest.Mock).mockResolvedValue([{ match_id: "m-1", completed_at: "2026-12-20T10:00:00Z" }]);
});

describe("delete test objects", () => {
  it("cancels and skips in-flight tasks, and marks deleted only what the server removed", async () => {
    // a: finished; b: still uploading; c: never landed (the server removes nothing).
    saveLabAttempts([attempt("lab-a", 1), attempt("lab-b", 2), attempt("lab-c", 3)]);
    session(["lab-a", "lab-b"], ["lab-a"]);
    mockBucket.remove.mockResolvedValue({ data: [{ name: "m-1/a-1/lab-bgupload-1.mp4" }], error: null });
    const { result } = await mountLab();

    await act(() => result.current.deleteTestObjects());

    expect(mocked.cancelNativeBackgroundUpload).toHaveBeenCalledWith("lab-b");
    expect(mocked.cancelNativeBackgroundUpload).toHaveBeenCalledTimes(1);
    expect(mockBucket.remove).toHaveBeenCalledWith(["m-1/a-1/lab-bgupload-1.mp4", "m-1/a-1/lab-bgupload-3.mp4"]);
    const saved = loadLabAttempts();
    expect(saved.map((a) => [a.id, a.deleted])).toEqual([
      ["lab-a", true],
      ["lab-b", false],
      ["lab-c", false],
    ]);
    expect(result.current.attempts.map((a) => a.deleted)).toEqual([true, false, false]);
    expect(result.current.notice).toContain("Removed 1.");
    expect(result.current.notice).toContain("1 not found on the server");
    expect(result.current.notice).toContain("1 still uploading: cancelled");
  });

  it("never sends a key outside the athlete's own lab objects", async () => {
    saveLabAttempts([{ ...attempt("lab-x", 1), path: "m-1/a-1/1766000000.mp4" }]);
    const { result } = await mountLab();
    await act(() => result.current.deleteTestObjects());
    expect(mockBucket.remove).not.toHaveBeenCalled();
    expect(loadLabAttempts()[0].deleted).toBe(false);
    expect(result.current.notice).toContain("1 refused");
  });
});

describe("progress logging", () => {
  it("writes the first, one per 5% and the last event, not every event", async () => {
    let now = 1_000;
    const clock = jest.spyOn(Date, "now").mockImplementation(() => now);
    await mountLab();
    act(() => {
      for (let mb = 1; mb <= 100; mb++) {
        now += 20;
        mockProgress?.({ id: "lab-p", bytesSent: mb * MB, bytesTotal: 100 * MB });
      }
      // Not the lab's: ignored.
      mockProgress?.({ id: "real-upload", bytesSent: 1, bytesTotal: 2 });
    });
    clock.mockRestore();
    const progress = diskLog().filter((e) => e.kind === "progress");
    expect(progress.length).toBeGreaterThanOrEqual(20);
    expect(progress.length).toBeLessThanOrEqual(22);
    expect(progress[0].bytesSent).toBe(MB);
    expect(progress[progress.length - 1].bytesSent).toBe(100 * MB);
    expect(progress.every((e) => e.id === "lab-p")).toBe(true);
  });
});

describe("share log", () => {
  it("shares the start of the run from the rotated file too", async () => {
    memoryDisk().dirs.add(DIR);
    memoryDisk().files.set(
      `${DIR}/lab-log.prev.jsonl`,
      new TextEncoder().encode(`${JSON.stringify({ t: 1, kind: "start", pid: "old1", id: "lab-s" })}\n`),
    );
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
    const { result } = await mountLab();
    await act(() => result.current.shareLogText());
    const text = (share.mock.calls[0][0] as { message: string }).message;
    const rows = text.split("\n");
    expect(rows[0]).toContain("[old1] start");
    expect(rows.some((r) => r.includes(" open "))).toBe(true);
    share.mockRestore();
  });
});

describe("delete local test files", () => {
  function seedFiles() {
    memoryDisk().dirs.add(DIR);
    memoryDisk().files.set(`${DIR}/test-75mb.bin`, new Uint8Array(4));
    memoryDisk().files.set(`${DIR}/picked-1.mov`, new Uint8Array(4));
  }

  it("refuses while a lab upload is in flight", async () => {
    seedFiles();
    saveLabAttempts([attempt("lab-b", 75)]);
    session(["lab-b"]);
    const { result } = await mountLab();
    await act(() => result.current.deleteLocalFiles());
    expect(result.current.error).toContain("Upload in flight (test-75mb.bin)");
    expect(memoryDisk().files.has(`${DIR}/test-75mb.bin`)).toBe(true);
    expect(memoryDisk().files.has(`${DIR}/picked-1.mov`)).toBe(true);
  });

  it("deletes picked copies and test files once nothing is uploading, keeping the log", async () => {
    seedFiles();
    session(["lab-done"], ["lab-done"]);
    const { result } = await mountLab();
    await act(() => result.current.deleteLocalFiles());
    expect(result.current.error).toBeNull();
    expect(memoryDisk().files.has(`${DIR}/test-75mb.bin`)).toBe(false);
    expect(memoryDisk().files.has(`${DIR}/picked-1.mov`)).toBe(false);
    expect(memoryDisk().files.has(LOG_URI)).toBe(true);
    expect(result.current.file).toBeNull();
    expect(result.current.notice).toBe("Deleted 2 local test files.");
  });
});

describe("start", () => {
  async function pickMov(result: { current: ReturnType<typeof useBgUploadLab> }) {
    memoryDisk().dirs.add("file:///tmp");
    memoryDisk().files.set("file:///tmp/IMG_0001.MOV", new Uint8Array(8));
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///tmp/IMG_0001.MOV" }],
    });
    await act(() => result.current.pickVideo());
    expect(result.current.file?.name).toMatch(/\.mov$/);
  }

  it("runs once on a double tap and sends a .mov as video/quicktime", async () => {
    const { result } = await mountLab();
    await pickMov(result);
    await act(async () => {
      const first = result.current.startTransport();
      const second = result.current.startTransport();
      await Promise.all([first, second]);
    });
    expect(mockBucket.createSignedUploadUrl).toHaveBeenCalledTimes(1);
    expect(mocked.startNativeBackgroundUpload).toHaveBeenCalledTimes(1);
    const options = mocked.startNativeBackgroundUpload.mock.calls[0][3];
    expect(options.headers).toEqual({ "content-type": "video/quicktime", "x-upsert": "true" });
    expect(result.current.attempts).toHaveLength(1);
  });

  it("logs a failed attempts write instead of throwing out of a state update", async () => {
    const { result } = await mountLab();
    await pickMov(result);
    const files = memoryDisk().files;
    const realSet = files.set.bind(files);
    const spy = jest.spyOn(files, "set").mockImplementation((uri: string, value: Uint8Array) => {
      if (uri.endsWith("lab-attempts.json")) throw new Error("disk full");
      return realSet(uri, value);
    });
    await act(() => result.current.startTransport());
    spy.mockRestore();
    expect(result.current.error).toBe("Saving attempts failed: disk full");
    expect(result.current.attempts).toHaveLength(1);
    expect(mocked.startNativeBackgroundUpload).toHaveBeenCalledTimes(1);
    expect(diskLog().some((e) => e.kind === "error" && e.op === "save-attempts")).toBe(true);
  });
});
