/**
 * The shared `browse` reading: its outcomes, the 30 s limit (spent only by a
 * request that reached the server), the no-fix back-off, one athlete's limit
 * and pending send never serving another's, and the caller's guard.
 */
import { jest } from "@jest/globals";

const mockPermission = jest.fn<() => Promise<{ granted: boolean }>>();
jest.mock("expo-location", () => ({ getForegroundPermissionsAsync: () => mockPermission() }));
const mockReading = jest.fn<(...a: unknown[]) => Promise<unknown>>();
jest.mock("@/lib/invites/location", () => ({ readLocationOnce: (...a: unknown[]) => mockReading(...a) }));
const mockBrowse = jest.fn<(...a: unknown[]) => Promise<unknown>>();
jest.mock("@jits/shared/api/location", () => ({ reportBrowsePresence: (...a: unknown[]) => mockBrowse(...a) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
let mockOwner = "me";
const mockRecord = jest.fn();
jest.mock("@/lib/location/device-location-store", () => ({
  getDeviceLocationOwner: () => mockOwner,
  recordAcceptedReading: (...a: unknown[]) => mockRecord(...a),
}));

import {
  BROWSE_MIN_INTERVAL_MS,
  BROWSE_NO_FIX_BACKOFF_MS,
  __resetBrowseReadingForTests,
  reportBrowseReading,
} from "@/lib/arena/browse-reading";

const OK_FIX = { status: "ok", reading: { lat: 1, lng: 2, accuracyM: 12 } };
const NO_FIX = { status: "unavailable", reason: "timeout" };
const ACCEPTED = { ok: true, data: { ok: true, verdict: "recorded" } };

function deferred() {
  let resolve: (v: unknown) => void = () => {};
  const promise = new Promise<unknown>((r) => (resolve = r));
  return { promise, resolve };
}
const tick = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  __resetBrowseReadingForTests();
  mockOwner = "me";
  jest.spyOn(console, "warn").mockImplementation(() => {});
  mockPermission.mockResolvedValue({ granted: true });
  mockReading.mockResolvedValue(OK_FIX);
  mockBrowse.mockResolvedValue(ACCEPTED);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("outcomes", () => {
  it("accepted", async () => {
    await expect(reportBrowseReading()).resolves.toBe("accepted");
    expect(mockRecord).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a refusal", { ok: true, data: { ok: false, code: "implausible_movement" } }],
    ["a failed request", { ok: false, error: { hint: "unknown", message: "offline" } }],
  ])("refused on %s, which spends the limit", async (_name, res) => {
    mockBrowse.mockResolvedValue(res);
    await expect(reportBrowseReading()).resolves.toBe("refused");
    await expect(reportBrowseReading()).resolves.toBe("skipped");
    expect(mockBrowse).toHaveBeenCalledTimes(1);
  });

  it("tells a caller that joined the pending send what happened", async () => {
    const fix = deferred();
    mockReading.mockReturnValue(fix.promise);
    const first = reportBrowseReading();
    const second = reportBrowseReading();
    await tick();
    fix.resolve(OK_FIX);
    await expect(Promise.all([first, second])).resolves.toEqual(["accepted", "accepted"]);
    expect(mockBrowse).toHaveBeenCalledTimes(1);
  });
});

describe("a request that never reached the server", () => {
  it("does not spend the limit without permission", async () => {
    mockPermission.mockResolvedValueOnce({ granted: false });
    await expect(reportBrowseReading()).resolves.toBe("skipped");
    await expect(reportBrowseReading()).resolves.toBe("accepted");
  });

  it("backs a failing GPS off for 10 seconds, not 30", async () => {
    mockReading.mockResolvedValueOnce(NO_FIX);
    await expect(reportBrowseReading()).resolves.toBe("no_fix");
    jest.advanceTimersByTime(BROWSE_NO_FIX_BACKOFF_MS - 1);
    await expect(reportBrowseReading()).resolves.toBe("no_fix");
    expect(mockReading).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    await expect(reportBrowseReading()).resolves.toBe("accepted");
    expect(BROWSE_NO_FIX_BACKOFF_MS).toBeLessThan(BROWSE_MIN_INTERVAL_MS);
  });
});

describe("per athlete", () => {
  it("does not limit one athlete by another's reading", async () => {
    await reportBrowseReading();
    mockOwner = "other";
    await expect(reportBrowseReading()).resolves.toBe("accepted");
    expect(mockBrowse).toHaveBeenCalledTimes(2);
  });

  it("does not hand one athlete another's pending send, and drops the old one after the fix", async () => {
    const fix = deferred();
    mockReading.mockReturnValueOnce(fix.promise);
    const old = reportBrowseReading();
    await tick();
    mockOwner = "other";
    await expect(reportBrowseReading()).resolves.toBe("accepted");
    fix.resolve(OK_FIX);
    await expect(old).resolves.toBe("skipped");
    expect(mockBrowse).toHaveBeenCalledTimes(1);
    expect(mockRecord.mock.calls[0][4]).toBe("other");
  });
});

describe("the caller's guard", () => {
  it("takes no fix when it says no before the fix", async () => {
    await expect(reportBrowseReading(() => false)).resolves.toBe("skipped");
    expect(mockReading).not.toHaveBeenCalled();
  });

  it("sends nothing when it says no after the fix", async () => {
    let wanted = true;
    mockReading.mockImplementation(async () => {
      wanted = false;
      return OK_FIX;
    });
    await expect(reportBrowseReading(() => wanted)).resolves.toBe("skipped");
    expect(mockBrowse).not.toHaveBeenCalled();
    // Nothing reached the server, so the next caller is not limited.
    await expect(reportBrowseReading()).resolves.toBe("accepted");
  });

  it("goes on while any joined caller still wants it", async () => {
    let wanted = true;
    const fix = deferred();
    mockReading.mockReturnValue(fix.promise);
    const strip = reportBrowseReading(() => wanted);
    const arena = reportBrowseReading();
    await tick();
    wanted = false;
    fix.resolve(OK_FIX);
    await expect(Promise.all([strip, arena])).resolves.toEqual(["accepted", "accepted"]);
  });
});
