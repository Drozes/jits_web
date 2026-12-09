/**
 * registerForPushNotifications reports `prompted`: true only when this call
 * showed the OS permission prompt (PostHog push_permission_result, spec
 * posthog-analytics row 6).
 */
let mockExisting: { status: string; canAskAgain?: boolean } = { status: "undetermined", canAskAgain: true };
let mockRequested = { status: "granted" };
const mockRequest = jest.fn(() => Promise.resolve(mockRequested));
let mockIsDevice = true;
jest.mock("expo-notifications", () => ({
  getPermissionsAsync: () => Promise.resolve(mockExisting),
  requestPermissionsAsync: () => mockRequest(),
  getExpoPushTokenAsync: () => Promise.resolve({ data: "ExponentPushToken[x]" }),
  setNotificationChannelAsync: jest.fn(),
  AndroidImportance: { HIGH: 4 },
}));
jest.mock("expo-device", () => ({
  get isDevice() {
    return mockIsDevice;
  },
  osName: "iOS",
  modelName: "iPhone",
}));
jest.mock("@jits/shared/api/mutations", () => ({
  registerPushDevice: () => Promise.resolve({ ok: true, data: undefined }),
  removePushDeviceByToken: jest.fn(),
}));

import { registerForPushNotifications } from "@/lib/notifications/register-push";

const SB = {} as never;

beforeEach(() => {
  jest.clearAllMocks();
  mockIsDevice = true;
  mockExisting = { status: "undetermined", canAskAgain: true };
  mockRequested = { status: "granted" };
});

describe("registerForPushNotifications prompted", () => {
  it("first ask, granted: prompted and ok", async () => {
    await expect(registerForPushNotifications(SB, "a1")).resolves.toEqual({
      ok: true,
      token: "ExponentPushToken[x]",
      prompted: true,
    });
  });

  it("first ask, denied: prompted and permission_denied", async () => {
    mockRequested = { status: "denied" };
    await expect(registerForPushNotifications(SB, "a1")).resolves.toEqual({
      ok: false,
      reason: "permission_denied",
      prompted: true,
    });
  });

  it("already granted: not prompted, no request", async () => {
    mockExisting = { status: "granted" };
    const res = await registerForPushNotifications(SB, "a1");
    expect(res).toMatchObject({ ok: true, prompted: false });
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it("already denied and not askable (iOS after a no): not prompted", async () => {
    mockExisting = { status: "denied", canAskAgain: false };
    mockRequested = { status: "denied" };
    await expect(registerForPushNotifications(SB, "a1")).resolves.toEqual({
      ok: false,
      reason: "permission_denied",
      prompted: false,
    });
  });

  it("denied but still askable (Android 13+): prompted", async () => {
    mockExisting = { status: "denied", canAskAgain: true };
    const res = await registerForPushNotifications(SB, "a1");
    expect(res).toMatchObject({ ok: true, prompted: true });
  });

  it("simulator: not prompted", async () => {
    mockIsDevice = false;
    await expect(registerForPushNotifications(SB, "a1")).resolves.toEqual({
      ok: false,
      reason: "not_a_device",
      prompted: false,
    });
  });
});
