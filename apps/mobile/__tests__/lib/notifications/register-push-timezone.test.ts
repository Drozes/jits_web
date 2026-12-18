/**
 * The device time zone on the push row (jits-8pyo, jr_be-1m4s): the upload
 * reminder sweep sends at a sane local hour. It is written after the upsert
 * on its own, so an older server without `push_subscriptions.timezone`
 * (the OTA can land before the migration) never fails registration, and it
 * is left out entirely when the device reports no zone.
 */
const mockGetToken = jest.fn();
jest.mock("expo-notifications", () => ({
  getPermissionsAsync: () => Promise.resolve({ status: "granted" }),
  requestPermissionsAsync: () => Promise.resolve({ status: "granted" }),
  getExpoPushTokenAsync: (...a: unknown[]) => mockGetToken(...a),
  setNotificationChannelAsync: jest.fn(),
  AndroidImportance: { HIGH: 4 },
}));
jest.mock("expo-device", () => ({ isDevice: true, osName: "iOS", modelName: "iPhone" }));
const mockRegister = jest.fn();
const mockSetTz = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({
  registerPushDevice: (...a: unknown[]) => mockRegister(...a),
  removePushDeviceByToken: jest.fn(),
  setPushDeviceTimezone: (...a: unknown[]) => mockSetTz(...a),
}));

import {
  __setRegisteredPushTokenForTests,
  deviceTimeZone,
  registerForPushNotifications,
} from "@/lib/notifications/register-push";

const SB = { tag: "sb" } as never;
const realDTF = Intl.DateTimeFormat;

function fakeZone(timeZone: unknown): void {
  (Intl as { DateTimeFormat: unknown }).DateTimeFormat = jest.fn(() => ({
    resolvedOptions: () => ({ timeZone }),
  }));
}

let warn: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  __setRegisteredPushTokenForTests(null);
  mockGetToken.mockResolvedValue({ data: "tok-1" });
  mockRegister.mockResolvedValue({ ok: true, data: undefined });
  mockSetTz.mockResolvedValue({ ok: true, data: undefined });
  warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  (Intl as { DateTimeFormat: unknown }).DateTimeFormat = realDTF;
  warn.mockRestore();
});

describe("push registration records the device time zone", () => {
  it("writes the IANA zone for this athlete's token after the upsert", async () => {
    fakeZone("America/Toronto");
    const res = await registerForPushNotifications(SB, "a1");
    expect(res).toEqual({ ok: true, token: "tok-1", prompted: false });
    expect(mockSetTz).toHaveBeenCalledWith(SB, { athleteId: "a1", token: "tok-1", timezone: "America/Toronto" });
    expect(mockRegister.mock.invocationCallOrder[0]).toBeLessThan(mockSetTz.mock.invocationCallOrder[0]);
    // The upsert itself never names the column.
    expect(JSON.stringify(mockRegister.mock.calls[0])).not.toContain("timezone");
  });

  it.each([undefined, "", "   ", 42])("omits the write when the zone is %p", async (zone) => {
    fakeZone(zone);
    expect(deviceTimeZone()).toBeUndefined();
    const res = await registerForPushNotifications(SB, "a1");
    expect(res.ok).toBe(true);
    expect(mockSetTz).not.toHaveBeenCalled();
  });

  it("omits the write when Intl throws", async () => {
    (Intl as { DateTimeFormat: unknown }).DateTimeFormat = jest.fn(() => {
      throw new Error("no Intl");
    });
    expect(deviceTimeZone()).toBeUndefined();
    expect((await registerForPushNotifications(SB, "a1")).ok).toBe(true);
    expect(mockSetTz).not.toHaveBeenCalled();
  });

  it("an older server without the column (PGRST204) does not fail registration", async () => {
    fakeZone("Europe/Paris");
    mockSetTz.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "Could not find the 'timezone' column (PGRST204)" } });
    expect(await registerForPushNotifications(SB, "a1")).toEqual({ ok: true, token: "tok-1", prompted: false });
  });

  it("a throwing time zone write does not fail registration", async () => {
    fakeZone("Europe/Paris");
    mockSetTz.mockRejectedValue(new Error("offline"));
    expect(await registerForPushNotifications(SB, "a1")).toEqual({ ok: true, token: "tok-1", prompted: false });
  });

  it("registration never waits on the time zone write (fire and forget)", async () => {
    fakeZone("America/Toronto");
    mockSetTz.mockReturnValue(new Promise(() => undefined));
    await expect(registerForPushNotifications(SB, "a1")).resolves.toEqual({ ok: true, token: "tok-1", prompted: false });
    expect(mockSetTz).toHaveBeenCalledTimes(1);
  });

  it("a failed upsert writes no time zone", async () => {
    fakeZone("America/Toronto");
    mockRegister.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    expect((await registerForPushNotifications(SB, "a1")).ok).toBe(false);
    expect(mockSetTz).not.toHaveBeenCalled();
  });
});
