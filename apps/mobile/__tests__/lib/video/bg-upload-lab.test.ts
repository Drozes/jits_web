/**
 * The staff-only background upload lab's pure and storage helpers
 * (bead jits-oibe.4): id freshness, the on-disk log, the deterministic test
 * file, the signed upload call shape and the progress rate.
 */

jest.mock("expo-file-system", () => require("../../support/memory-file-system").memoryFileSystem());
jest.mock("@/modules/backup-exclusion", () => ({ excludeFromBackup: jest.fn() }));
jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Current: "current" },
  VideoExportPreset: { Passthrough: 0 },
}));
jest.mock("@jits/shared/api/queries", () => ({ getMatchHistory: jest.fn() }));

import { memoryDisk, resetMemoryDisk } from "../../support/memory-file-system";
import { getMatchHistory } from "@jits/shared/api/queries";
import { excludeFromBackup } from "@/modules/backup-exclusion";
import { isLabUploadId, labObjectPath, newLabUploadId, LAB_UPLOAD_ID_PREFIX } from "@/lib/video/bg-upload-lab/lab-ids";
import {
  LAB_LOG_MAX_BYTES,
  appendLabLog,
  clearLabLog,
  formatLabLogLine,
  parseLabLog,
  readLabLog,
} from "@/lib/video/bg-upload-lab/lab-log";
import { generateTestFile, testFileChunk } from "@/lib/video/bg-upload-lab/lab-files";
import {
  LAB_UPLOAD_HEADERS,
  createLabSignedUpload,
  findLabHostMatchId,
  loadLabAttempts,
  removeLabObjects,
  saveLabAttempts,
} from "@/lib/video/bg-upload-lab/lab-storage";
import { formatRate, nextProgressSample } from "@/lib/video/bg-upload-lab/lab-format";

const LOG_URI = "file:///docs/bg-upload-lab/lab-log.jsonl";

beforeEach(() => {
  resetMemoryDisk();
  jest.clearAllMocks();
});

describe("lab ids", () => {
  it("every attempt gets a fresh lab- id, even within the same millisecond", () => {
    const ids = new Set(Array.from({ length: 500 }, () => newLabUploadId(1_766_000_000_000)));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id.startsWith(LAB_UPLOAD_ID_PREFIX)).toBe(true);
  });

  it("is deterministic for a given clock and random source", () => {
    expect(newLabUploadId(36 ** 3, () => 0)).toBe("lab-1000-000000");
  });

  it("tells lab ids from the upload manager's", () => {
    expect(isLabUploadId(newLabUploadId())).toBe(true);
    expect(isLabUploadId("3f1c2b8a-0d7e-4c55-9f51-2a4e1c9d0b11")).toBe(false);
    expect(isLabUploadId("match-lab-1")).toBe(false);
  });

  it("keys lab objects at the uploader level of a match folder", () => {
    expect(labObjectPath("m-1", "a-1", 42)).toBe("m-1/a-1/lab-bgupload-42.mp4");
  });
});

describe("lab log", () => {
  it("appends one JSON line per entry, synchronously, keeping earlier lines", () => {
    appendLabLog({ kind: "open", appState: "active" });
    appendLabLog({ kind: "appstate", state: "background" });
    const text = new TextDecoder().decode(memoryDisk().files.get(LOG_URI));
    expect(text.trim().split("\n")).toHaveLength(2);
    expect(readLabLog().map((e) => e.kind)).toEqual(["open", "appstate"]);
    expect(excludeFromBackup).toHaveBeenCalledWith("file:///docs/bg-upload-lab");
  });

  it("survives a relaunch: a new process reads what the old one wrote", () => {
    let firstPid = "";
    jest.isolateModules(() => {
      const log = require("@/lib/video/bg-upload-lab/lab-log");
      firstPid = log.appendLabLog({ kind: "start", id: "lab-x" }).entry.pid;
    });
    jest.isolateModules(() => {
      const log = require("@/lib/video/bg-upload-lab/lab-log");
      log.appendLabLog({ kind: "open" });
      const entries = log.readLabLog();
      expect(entries.map((e: { kind: string }) => e.kind)).toEqual(["start", "open"]);
      expect(entries[0].pid).toBe(firstPid);
    });
  });

  it("skips a partial line left by a killed process", () => {
    const entries = parseLabLog('{"t":1,"kind":"a","pid":"p"}\n{"t":2,"ki\n{"t":3,"kind":"c","pid":"p"}\n');
    expect(entries.map((e) => e.kind)).toEqual(["a", "c"]);
  });

  it("returns the newest entries, oldest first, up to the limit", () => {
    for (let i = 0; i < 10; i++) appendLabLog({ kind: `k${i}` });
    expect(readLabLog(3).map((e) => e.kind)).toEqual(["k7", "k8", "k9"]);
  });

  it("rotates past the size cap and clears both files", () => {
    memoryDisk().dirs.add("file:///docs/bg-upload-lab");
    memoryDisk().files.set(LOG_URI, new Uint8Array(LAB_LOG_MAX_BYTES + 1));
    appendLabLog({ kind: "after-rotate" });
    expect(memoryDisk().files.has("file:///docs/bg-upload-lab/lab-log.prev.jsonl")).toBe(true);
    expect(readLabLog().map((e) => e.kind)).toEqual(["after-rotate"]);
    clearLabLog();
    expect(readLabLog()).toEqual([]);
    expect(memoryDisk().files.size).toBe(0);
  });

  it("never throws when the disk fails", () => {
    const disk = memoryDisk();
    const spy = jest.spyOn(disk.files, "set").mockImplementation(() => {
      throw new Error("disk full");
    });
    expect(appendLabLog({ kind: "x" }).error).toBe("disk full");
    spy.mockRestore();
  });

  it("formats a line with time, process and fields", () => {
    const line = formatLabLogLine({ t: new Date(2026, 11, 21, 9, 5, 7, 42).getTime(), kind: "progress", pid: "ab12", id: "lab-1" });
    expect(line).toBe('09:05:07.042 [ab12] progress {"id":"lab-1"}');
  });
});

describe("test file", () => {
  it("chunks are deterministic and distinct", () => {
    expect(testFileChunk(3, 64)).toEqual(testFileChunk(3, 64));
    expect(testFileChunk(3, 64)).not.toEqual(testFileChunk(4, 64));
    expect(testFileChunk(0).length).toBe(1024 * 1024);
  });

  it("writes size MB in 1 MiB chunks, reporting progress, then reuses it", async () => {
    const progress: number[] = [];
    const made = await generateTestFile(3, (mb) => progress.push(mb), async () => {});
    expect(made).toMatchObject({ name: "test-3mb.bin", bytes: 3 * 1024 * 1024, source: "generated" });
    expect(progress).toEqual([1, 2, 3]);
    const bytes = memoryDisk().files.get(made.uri)!;
    expect(bytes.length).toBe(3 * 1024 * 1024);
    expect(bytes.subarray(1024 * 1024, 1024 * 1024 + 16)).toEqual(testFileChunk(1).subarray(0, 16));
    const again: number[] = [];
    await generateTestFile(3, (mb) => again.push(mb), async () => {});
    expect(again).toEqual([]);
  });
});

describe("lab storage", () => {
  function fakeClient(result: { data: unknown; error: unknown }) {
    const bucket = {
      createSignedUploadUrl: jest.fn().mockResolvedValue(result),
      remove: jest.fn().mockResolvedValue({ data: [{ name: "m-1/a-1/lab-bgupload-7.mp4" }], error: null }),
    };
    const from = jest.fn().mockReturnValue(bucket);
    return { client: { storage: { from } } as never, from, bucket };
  }

  it("signs an upsert upload for a lab key in match-videos", async () => {
    const { client, from, bucket } = fakeClient({
      data: { signedUrl: "https://x/upload/sign/k?token=t", path: "k", token: "t" },
      error: null,
    });
    const signed = await createLabSignedUpload(client, "m-1", "a-1", 7);
    expect(from).toHaveBeenCalledWith("match-videos");
    expect(bucket.createSignedUploadUrl).toHaveBeenCalledWith("m-1/a-1/lab-bgupload-7.mp4", { upsert: true });
    expect(signed).toEqual({ path: "m-1/a-1/lab-bgupload-7.mp4", signedUrl: "https://x/upload/sign/k?token=t" });
    expect(LAB_UPLOAD_HEADERS).toEqual({ "content-type": "video/mp4", "x-upsert": "true" });
  });

  it("throws the storage error text", async () => {
    const { client } = fakeClient({ data: null, error: { message: "new row violates row-level security policy" } });
    await expect(createLabSignedUpload(client, "m-1", "a-1")).rejects.toThrow("row-level security");
  });

  it("deletes lab objects and skips an empty request", async () => {
    const { client, bucket } = fakeClient({ data: null, error: null });
    expect(await removeLabObjects(client, [])).toEqual([]);
    expect(bucket.remove).not.toHaveBeenCalled();
    expect(await removeLabObjects(client, ["m-1/a-1/lab-bgupload-7.mp4"])).toEqual(["m-1/a-1/lab-bgupload-7.mp4"]);
  });

  it("borrows the athlete's most recent match folder, or none", async () => {
    (getMatchHistory as jest.Mock).mockResolvedValueOnce([{ match_id: "m-9" }, { match_id: "m-8" }]);
    expect(await findLabHostMatchId({} as never, "a-1")).toBe("m-9");
    (getMatchHistory as jest.Mock).mockResolvedValueOnce([]);
    expect(await findLabHostMatchId({} as never, "a-1")).toBeNull();
  });

  it("keeps attempts on disk for a later cleanup", () => {
    expect(loadLabAttempts()).toEqual([]);
    const attempt = { id: "lab-1", path: "p", fileName: "f", bytes: 1, startedAt: 1, deleted: false };
    saveLabAttempts([attempt]);
    expect(loadLabAttempts()).toEqual([attempt]);
  });
});

describe("progress rate", () => {
  it("has no rate on the first sample and bytes per second after", () => {
    const first = nextProgressSample(undefined, 0, 100, 1_000);
    expect(first.rateBps).toBeNull();
    const second = nextProgressSample(first, 2 * 1024 * 1024, 100, 3_000);
    expect(second.rateBps).toBe(1024 * 1024);
    expect(formatRate(second.rateBps)).toBe("1.00 MB/s");
  });
});
