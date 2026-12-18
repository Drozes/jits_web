/**
 * Opening a match from an upload reminder (jits-8pyo, PLAN 2.4): match
 * detail restarts this phone's parked upload once, only for a class a retry
 * can fix, never for a terminal one or a clip waiting on consent.
 */
const mockRetry = jest.fn(async (_m: string) => "started");
jest.mock("@/lib/video/upload-control", () => ({
  retryMatchUpload: (m: string) => mockRetry(m),
}));

import { act, renderHook } from "@testing-library/react-native";
import { resetMatchUploadStore, setMatchUpload } from "@/lib/video/match-upload-store";
import { shouldRetryFromReminder, useUploadReminderRetry } from "@/lib/video/use-upload-reminder-retry";
import type { UploadErrorClass } from "@/lib/video/upload-errors";

const M = "aaaaaaaa-1111-4111-8111-111111111111";

beforeEach(() => {
  mockRetry.mockClear();
  resetMatchUploadStore();
});

describe("shouldRetryFromReminder", () => {
  const entry = (status: "pending" | "uploading" | "uploaded" | "paused" | "error", errorClass: UploadErrorClass | null) =>
    ({ matchId: M, status, videoId: null, error: null, errorClass, bytesTotal: null, truncation: null, storagePath: null, progress: null, updatedAt: 0 }) as never;

  it.each([
    ["paused", "offline"],
    ["paused", "server"],
    ["paused", "limit"],
    ["error", "unknown"],
    ["error", "auth"],
    ["paused", null],
    ["error", "not_allowed"],
    ["error", "disabled"],
  ] as const)("retries a %s job with class %s", (status, klass) => {
    expect(shouldRetryFromReminder(entry(status, klass))).toBe(true);
  });

  // The terminal set is `isTerminalUploadClass` (upload-errors.ts), pinned here.
  it.each(["file_missing", "too_large", "reslice_limit"] as const)(
    "never retries the terminal class %s",
    (klass) => {
      expect(shouldRetryFromReminder(entry("error", klass))).toBe(false);
    },
  );

  it("never retries a clip waiting on AI consent", () => {
    expect(shouldRetryFromReminder(entry("paused", "needs_consent"))).toBe(false);
  });

  it.each(["pending", "uploading", "uploaded"] as const)("leaves a %s job alone", (status) => {
    expect(shouldRetryFromReminder(entry(status, null))).toBe(false);
  });

  it("does nothing without a job", () => {
    expect(shouldRetryFromReminder(null)).toBe(false);
  });
});

describe("useUploadReminderRetry", () => {
  it("retries a parked job once when opened from the reminder", () => {
    setMatchUpload(M, { status: "paused", errorClass: "offline" });
    const { rerender } = renderHook(() => useUploadReminderRetry(M, "upload_reminder"));
    expect(mockRetry).toHaveBeenCalledTimes(1);
    expect(mockRetry).toHaveBeenCalledWith(M);
    // Parked again later in the same visit: still only once.
    act(() => {
      setMatchUpload(M, { status: "uploading", errorClass: null });
    });
    act(() => {
      setMatchUpload(M, { status: "paused", errorClass: "server" });
    });
    rerender({});
    expect(mockRetry).toHaveBeenCalledTimes(1);
  });

  it("retries when the parked job only reaches the store after the screen mounted", () => {
    renderHook(() => useUploadReminderRetry(M, "upload_reminder"));
    expect(mockRetry).not.toHaveBeenCalled();
    act(() => {
      setMatchUpload(M, { status: "error", errorClass: "unknown" });
    });
    expect(mockRetry).toHaveBeenCalledTimes(1);
  });

  it("does nothing when not opened from the reminder", () => {
    setMatchUpload(M, { status: "paused", errorClass: "offline" });
    renderHook(() => useUploadReminderRetry(M, undefined));
    renderHook(() => useUploadReminderRetry(M, "push"));
    expect(mockRetry).not.toHaveBeenCalled();
  });

  it("accepts the param as an array (expo-router repeats)", () => {
    setMatchUpload(M, { status: "paused", errorClass: "offline" });
    renderHook(() => useUploadReminderRetry(M, ["upload_reminder"]));
    expect(mockRetry).toHaveBeenCalledTimes(1);
  });

  it("never retries a terminal failure from the reminder", () => {
    setMatchUpload(M, { status: "error", errorClass: "file_missing" });
    renderHook(() => useUploadReminderRetry(M, "upload_reminder"));
    expect(mockRetry).not.toHaveBeenCalled();
  });
});
