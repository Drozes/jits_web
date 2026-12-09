/**
 * Save to Photos for match film (owner request 2026-12-09; `lib/highlight-share/film-save.ts`): permission first,
 * then sign the full-quality file, download it (cancellable) and save it; the cached file is always deleted. Every
 * outcome, the progress label, and the hook's cancel on leave. `expo-file-system/legacy`, the media library and the
 * signer are fakes.
 */
import { act, renderHook } from "@testing-library/react-native";

// eslint-disable-next-line no-var
var mockFiles: Map<string, number>;
const mockDownload: { current: (progress: (p: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => void) => Promise<{ status: number } | undefined> } = {
  current: async () => ({ status: 200 }),
};
const mockCancel = jest.fn(async () => undefined);
const mockDeleted: string[] = [];
jest.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "file:///cache/",
  getInfoAsync: async (uri: string) => (mockFiles.has(uri) ? { exists: true, isDirectory: false, size: mockFiles.get(uri), modificationTime: Date.now() / 1000, uri } : { exists: false, uri }),
  makeDirectoryAsync: async () => undefined,
  deleteAsync: async (uri: string) => {
    mockDeleted.push(uri);
    mockFiles.delete(uri);
  },
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    mockFiles.set(to, mockFiles.get(from) ?? 0);
    mockFiles.delete(from);
  },
  readDirectoryAsync: async () => [],
  createDownloadResumable: (_url: string, uri: string, _o: unknown, progress: (p: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => void) => ({
    downloadAsync: async () => {
      const res = await mockDownload.current(progress);
      if (res && res.status === 200) mockFiles.set(uri, 1_000);
      return res ? { ...res, uri } : undefined;
    },
    cancelAsync: mockCancel,
  }),
}));
const mockMedia = { requestPermissionsAsync: jest.fn(), saveToLibraryAsync: jest.fn() };
const mockSharing: { current: { shareAsync: jest.Mock } | null } = { current: { shareAsync: jest.fn() } };
jest.mock("@/lib/highlight-share/native-modules", () => ({
  ...jest.requireActual("@/lib/highlight-share/native-modules"),
  loadMediaLibrary: () => mockMedia,
  loadSharing: () => mockSharing.current,
}));
const mockSign = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({
  ...jest.requireActual("@jits/shared/api/queries"),
  getMatchVideoSignedUrlResult: (...a: unknown[]) => mockSign(...a),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));

import { FILM_SAVE_COPY, filmSaveProgressLabel, saveMatchFilm, useFilmSave } from "@/lib/highlight-share/film-save";

const NEVER = new Promise<"cancelled">(() => undefined);
const TARGET = "file:///cache/highlight-share/elorated-match-V1.mp4";

beforeEach(() => {
  jest.clearAllMocks();
  mockFiles = new Map();
  mockDeleted.length = 0;
  mockDownload.current = async (progress) => {
    progress({ totalBytesWritten: 500, totalBytesExpectedToWrite: 1_000 });
    progress({ totalBytesWritten: 1_000, totalBytesExpectedToWrite: 1_000 });
    return { status: 200 };
  };
  mockMedia.requestPermissionsAsync.mockResolvedValue({ granted: true });
  mockMedia.saveToLibraryAsync.mockResolvedValue(undefined);
  mockSign.mockResolvedValue({ ok: true, data: "https://signed.example/v1.mp4" });
  mockSharing.current = { shareAsync: jest.fn().mockResolvedValue(undefined) };
});

describe("saveMatchFilm: every outcome", () => {
  it("saved: write-only permission, the full-quality file signed for this video, progress reported, saved, the cache file deleted", async () => {
    const progress: (number | null)[] = [];
    expect(await saveMatchFilm("V1", (f) => progress.push(f), NEVER)).toBe("saved");
    expect(mockMedia.requestPermissionsAsync).toHaveBeenCalledWith(true);
    expect(mockSign).toHaveBeenCalledWith({ tag: "client" }, "V1", 3600);
    expect(progress).toEqual([0.5, 1]);
    expect(mockMedia.saveToLibraryAsync).toHaveBeenCalledWith(TARGET);
    expect(mockDeleted).toContain(TARGET);
    // Negative: granted access never opens the share sheet (the granted path is unchanged).
    expect(mockSharing.current!.shareAsync).not.toHaveBeenCalled();
  });

  it("Photos access denied (iOS asks no more): the film still downloads, then goes to the share sheet, and the file goes when it closes", async () => {
    mockMedia.requestPermissionsAsync.mockResolvedValue({ granted: false });
    const progress: (number | null)[] = [];
    expect(await saveMatchFilm("V1", (f) => progress.push(f), NEVER)).toBe("shared");
    expect(mockSign).toHaveBeenCalledWith({ tag: "client" }, "V1", 3600);
    expect(progress).toEqual([0.5, 1]);
    expect(mockSharing.current!.shareAsync).toHaveBeenCalledWith(TARGET, expect.objectContaining({ mimeType: "video/mp4", UTI: "public.mpeg-4", dialogTitle: FILM_SAVE_COPY.shareTitle }));
    expect(mockMedia.saveToLibraryAsync).not.toHaveBeenCalled();
    expect(mockDeleted).toContain(TARGET);
  });

  it("denied, and the share sheet fails or is dismissed with an error: the Settings line, and the file still goes", async () => {
    mockMedia.requestPermissionsAsync.mockResolvedValue({ granted: false });
    mockSharing.current!.shareAsync.mockRejectedValue(new Error("dismissed"));
    expect(await saveMatchFilm("V1", () => undefined, NEVER)).toBe("permission");
    expect(mockDeleted).toContain(TARGET);
  });

  it("denied, with no share module: the Settings line (nothing else to offer)", async () => {
    mockMedia.requestPermissionsAsync.mockResolvedValue({ granted: false });
    mockSharing.current = null;
    expect(await saveMatchFilm("V1", () => undefined, NEVER)).toBe("permission");
    expect(mockMedia.saveToLibraryAsync).not.toHaveBeenCalled();
  });

  it.each([
    ["the sign is refused (not a participant, or a failure)", () => mockSign.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } })],
    ["there is no file to sign", () => mockSign.mockResolvedValue({ ok: true, data: null })],
    ["the download answers non-2xx", () => (mockDownload.current = async () => ({ status: 403 }))],
    ["the save throws", () => mockMedia.saveToLibraryAsync.mockRejectedValue(new Error("disk full"))],
  ])("failed when %s", async (_n, arrange) => {
    arrange();
    expect(await saveMatchFilm("V1", () => undefined, NEVER)).toBe("failed");
  });

  it("cancelled: the download stops, the partial file goes, nothing is saved", async () => {
    mockDownload.current = () => new Promise(() => undefined);
    let cancel: (v: "cancelled") => void = () => undefined;
    const cancelled = new Promise<"cancelled">((r) => (cancel = r));
    const run = saveMatchFilm("V1", () => undefined, cancelled);
    await act(async () => {
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    cancel("cancelled");
    expect(await run).toBe("cancelled");
    expect(mockCancel).toHaveBeenCalled();
    expect(mockDeleted).toContain(`${TARGET}.part`);
    expect(mockMedia.saveToLibraryAsync).not.toHaveBeenCalled();
  });
});

describe("the copy", () => {
  it("the progress label: the percentage, or the plain line before the size is known", () => {
    expect(filmSaveProgressLabel(0.416)).toBe("Saving video 42%");
    expect(filmSaveProgressLabel(null)).toBe("Saving video");
    expect(filmSaveProgressLabel(1.2)).toBe("Saving video 100%");
  });

  it("no em dash and no exclamation mark anywhere", () => {
    for (const line of Object.values(FILM_SAVE_COPY)) expect([line, /—|!/.test(line)]).toEqual([line, false]);
  });
});

describe("useFilmSave", () => {
  it("leaving the player cancels a save in flight, and no outcome is reported", async () => {
    mockDownload.current = () => new Promise(() => undefined);
    const onDone = jest.fn();
    const h = renderHook(() => useFilmSave("V1", onDone));
    act(() => h.result.current.save());
    expect(h.result.current.saving).toBe(true);
    await act(async () => {
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    h.unmount();
    await act(async () => {
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    expect(mockCancel).toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(mockMedia.saveToLibraryAsync).not.toHaveBeenCalled();
  });

  it("one save at a time; the outcome reaches onDone and the button frees", async () => {
    const onDone = jest.fn();
    const h = renderHook(() => useFilmSave("V1", onDone));
    act(() => {
      h.result.current.save();
      h.result.current.save();
    });
    await act(async () => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(mockMedia.saveToLibraryAsync).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith("saved");
    expect(h.result.current.saving).toBe(false);
  });
});
