/**
 * Login's Register link (specs/signup-gk 6.2 row "Login Register"): `/signup`
 * while the flag reads off, the new Welcome while on, and the tap records an
 * unbound latch so the athlete stays on the flow it started.
 *
 * Source: apps/mobile/lib/onboarding/use-signup-flow.ts, app/(auth)/login.tsx
 */
import { act, renderHook, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn() }) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockGetPublicFlags = jest.fn();
jest.mock("@jits/shared/api/onboarding", () => ({
  getPublicFlags: (...a: unknown[]) => mockGetPublicFlags(...a),
}));

import { readSignupLatch } from "@/lib/onboarding/latch";
import { __resetSignupFlagForTests, refreshSignupFlag } from "@/lib/onboarding/signup-flow-flag";
import { useRegisterLink } from "@/lib/onboarding/use-signup-flow";

beforeEach(async () => {
  jest.clearAllMocks();
  __resetSignupFlagForTests();
  await AsyncStorage.clear();
});

it("flag off: Register opens /signup and latches the old flow", async () => {
  mockGetPublicFlags.mockResolvedValue({ ok: true, data: { signup_gk: false } });
  const { result } = renderHook(() => useRegisterLink());
  await waitFor(() => expect(mockGetPublicFlags).toHaveBeenCalled());
  await act(async () => result.current());
  expect(mockPush).toHaveBeenCalledWith("/signup");
  await waitFor(async () => expect((await readSignupLatch())?.flow).toBe("legacy"));
});

it("flag on (resolved at launch): Register opens the new Welcome", async () => {
  mockGetPublicFlags.mockResolvedValue({ ok: true, data: { signup_gk: true } });
  await refreshSignupFlag();
  const { result } = renderHook(() => useRegisterLink());
  await act(async () => result.current());
  expect(mockPush).toHaveBeenCalledWith("/onboarding/welcome");
  await waitFor(async () => expect(await readSignupLatch()).toMatchObject({ flow: "gk", authUserId: null }));
});
