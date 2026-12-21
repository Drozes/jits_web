/**
 * The flow decision (flag + latch) shared by the launch gate, the resolver and
 * the step guards (specs/signup-gk 6.1, 6.4), `signup_flow_resolved` and the
 * `signup_flow` super-property (jits-643p.24).
 *
 * Source: apps/mobile/lib/onboarding/signup-flow.ts
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

const mockTrackOnce = jest.fn();
const mockSetFlow = jest.fn();
jest.mock("@/lib/analytics", () => ({
  track: jest.fn(),
  trackOnce: (...a: unknown[]) => mockTrackOnce(...a),
  setSignupFlowProperty: (...a: unknown[]) => mockSetFlow(...a),
}));

import { SIGNUP_LATCH_KEY, readSignupLatch, writeSignupLatch } from "@/lib/onboarding/latch";
import { decideSignupFlow, signupAudience } from "@/lib/onboarding/signup-flow";

const NOW = new Date("2026-12-18T12:00:00Z");
const ON = { enabled: true, source: "remote" as const };
const OFF = { enabled: false, source: "cache" as const };

beforeEach(async () => {
  mockTrackOnce.mockReset();
  mockSetFlow.mockReset();
  await AsyncStorage.clear();
});

it("signupAudience", () => {
  expect(signupAudience({ signedIn: false, athleteStatus: null })).toBe("signed-out");
  expect(signupAudience({ signedIn: true, athleteStatus: null })).toBe("pending");
  expect(signupAudience({ signedIn: true, athleteStatus: "pending" })).toBe("pending");
  expect(signupAudience({ signedIn: true, athleteStatus: "active" })).toBe("active");
});

it("signed out: the flag alone, a legacy latch does not apply", async () => {
  await writeSignupLatch({ flow: "legacy", authUserId: null, at: NOW.toISOString() });
  await expect(decideSignupFlow({ flag: ON, audience: "signed-out", authUserId: null, now: NOW })).resolves.toEqual({
    flow: "gk",
    source: "remote",
  });
  expect(await readSignupLatch()).not.toBeNull();
});

it("a signed-out launch clears the latch (the sign-out stand-in)", async () => {
  await writeSignupLatch({ flow: "legacy", authUserId: "u1", at: NOW.toISOString() });
  await decideSignupFlow({ flag: OFF, audience: "signed-out", authUserId: null, clearLatchWhenSignedOut: true });
  expect(await AsyncStorage.getItem(SIGNUP_LATCH_KEY)).toBeNull();
});

it("pending, flag on, legacy latch: stays legacy (PM9), and the event says the latch decided", async () => {
  await writeSignupLatch({ flow: "legacy", authUserId: "u1", at: NOW.toISOString() });
  const d = await decideSignupFlow({ flag: ON, audience: "pending", authUserId: "u1", now: NOW });
  expect(d).toEqual({ flow: "legacy", source: "latch" });
  // The super-property reads the final flow, not the flag (flag on, latch legacy).
  expect(mockSetFlow).toHaveBeenCalledWith("legacy");
  expect(mockTrackOnce).toHaveBeenCalledWith("signup_flow_resolved", "signup_flow_resolved", {
    flow: "legacy",
    source: "latch",
  });
});

it("a latch that agrees with the flag keeps the flag's source", async () => {
  await writeSignupLatch({ flow: "gk", authUserId: "u1", at: NOW.toISOString() });
  const on = await decideSignupFlow({ flag: ON, audience: "pending", authUserId: "u1", now: NOW });
  expect(on).toEqual({ flow: "gk", source: "remote" });
  await writeSignupLatch({ flow: "legacy", authUserId: "u1", at: NOW.toISOString() });
  const off = await decideSignupFlow({ flag: OFF, audience: "pending", authUserId: "u1", now: NOW });
  expect(off).toEqual({ flow: "legacy", source: "cache" });
});

it("pending, flag off: legacy whatever the latch, and the legacy latch is bound", async () => {
  await writeSignupLatch({ flow: "gk", authUserId: "u1", at: NOW.toISOString() });
  const d = await decideSignupFlow({ flag: OFF, audience: "pending", authUserId: "u1", now: NOW });
  expect(d.flow).toBe("legacy");
  await expect(readSignupLatch()).resolves.toEqual({ flow: "legacy", authUserId: "u1", at: NOW.toISOString() });
});

it("pending, flag on, no latch: new flow, latch bound", async () => {
  const d = await decideSignupFlow({ flag: ON, audience: "pending", authUserId: "u1", now: NOW });
  expect(d.flow).toBe("gk");
  await expect(readSignupLatch()).resolves.toEqual({ flow: "gk", authUserId: "u1", at: NOW.toISOString() });
});

it("active: the latch is cleared (activation) and no event is sent", async () => {
  await writeSignupLatch({ flow: "gk", authUserId: "u1", at: NOW.toISOString() });
  await decideSignupFlow({ flag: ON, audience: "active", authUserId: "u1" });
  expect(await readSignupLatch()).toBeNull();
  expect(mockTrackOnce).not.toHaveBeenCalled();
  expect(mockSetFlow).not.toHaveBeenCalled();
});

it("tracks signup_flow_resolved once per launch with the chosen flow and source", async () => {
  await decideSignupFlow({ flag: OFF, audience: "signed-out", authUserId: null });
  expect(mockTrackOnce).toHaveBeenCalledWith("signup_flow_resolved", "signup_flow_resolved", {
    flow: "legacy",
    source: "cache",
  });
});

it("registers the signup_flow super-property with every decision for a signed-out or pending audience", async () => {
  await decideSignupFlow({ flag: ON, audience: "signed-out", authUserId: null });
  expect(mockSetFlow).toHaveBeenLastCalledWith("gk");
  await decideSignupFlow({ flag: OFF, audience: "pending", authUserId: "u1", now: NOW });
  expect(mockSetFlow).toHaveBeenLastCalledWith("legacy");
  expect(mockSetFlow).toHaveBeenCalledTimes(2);
});
