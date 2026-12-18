/**
 * The signup latch (specs/signup-gk 6.4, PM9): flag off always wins; flag on
 * keeps an old-flow signup in progress on the old flow until activation.
 *
 * Source: apps/mobile/lib/onboarding/latch.ts
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  SIGNUP_LATCH_KEY,
  UNBOUND_LATCH_MAX_AGE_MS,
  applySignupLatch,
  clearSignupLatch,
  latchAppliesTo,
  parseSignupLatch,
  readSignupLatch,
  startSignupAttempt,
  writeSignupLatch,
  type SignupLatch,
} from "@/lib/onboarding/latch";

const NOW = new Date("2026-12-18T12:00:00Z");
const latch = (flow: "legacy" | "gk", authUserId: string | null, at = NOW.toISOString()): SignupLatch => ({
  flow,
  authUserId,
  at,
});

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe("applySignupLatch", () => {
  it.each([null, latch("gk", "u1"), latch("legacy", "u1")])("flag off is always legacy (kill switch): %j", (l) => {
    const r = applySignupLatch({ flagOn: false, latch: l, authUserId: "u1", now: NOW });
    expect(r.flow).toBe("legacy");
  });

  it("flag off binds a legacy latch so a later flip to on does not jump the athlete", () => {
    const r = applySignupLatch({ flagOn: false, latch: null, authUserId: "u1", now: NOW });
    expect(r.write).toEqual(latch("legacy", "u1"));
  });

  it("flag on, legacy latch for this user: stays legacy, nothing rewritten", () => {
    const r = applySignupLatch({ flagOn: true, latch: latch("legacy", "u1"), authUserId: "u1", now: NOW });
    expect(r).toEqual({ flow: "legacy", write: null });
  });

  it("flag on, no latch: new flow, latch bound to the user", () => {
    const r = applySignupLatch({ flagOn: true, latch: null, authUserId: "u1", now: NOW });
    expect(r).toEqual({ flow: "gk", write: latch("gk", "u1") });
  });

  it("flag on, gk latch for this user: new flow, nothing rewritten", () => {
    expect(applySignupLatch({ flagOn: true, latch: latch("gk", "u1"), authUserId: "u1", now: NOW })).toEqual({
      flow: "gk",
      write: null,
    });
  });

  it("flag on, another user's legacy latch does not apply and is replaced", () => {
    const r = applySignupLatch({ flagOn: true, latch: latch("legacy", "u2"), authUserId: "u1", now: NOW });
    expect(r).toEqual({ flow: "gk", write: latch("gk", "u1") });
  });

  it("a fresh unbound legacy latch (Register tapped with the flag off) is adopted and bound", () => {
    const tapped = latch("legacy", null, new Date(NOW.getTime() - 60_000).toISOString());
    const r = applySignupLatch({ flagOn: true, latch: tapped, authUserId: "u1", now: NOW });
    expect(r).toEqual({ flow: "legacy", write: latch("legacy", "u1") });
  });

  it("a stale unbound latch is ignored", () => {
    const old = latch("legacy", null, new Date(NOW.getTime() - UNBOUND_LATCH_MAX_AGE_MS - 1).toISOString());
    expect(applySignupLatch({ flagOn: true, latch: old, authUserId: "u1", now: NOW }).flow).toBe("gk");
  });
});

describe("latchAppliesTo", () => {
  it("bound latches apply only to their user; unbound ones within a day", () => {
    expect(latchAppliesTo(null, "u1", NOW)).toBe(false);
    expect(latchAppliesTo(latch("gk", "u1"), "u1", NOW)).toBe(true);
    expect(latchAppliesTo(latch("gk", "u1"), "u2", NOW)).toBe(false);
    expect(latchAppliesTo(latch("gk", null), "u1", NOW)).toBe(true);
    expect(latchAppliesTo(latch("gk", null, "garbage"), "u1", NOW)).toBe(false);
    expect(latchAppliesTo(latch("gk", null, new Date(NOW.getTime() + 60_000).toISOString()), "u1", NOW)).toBe(false);
  });
});

describe("parseSignupLatch", () => {
  it("rejects malformed records", () => {
    expect(parseSignupLatch(null)).toBeNull();
    expect(parseSignupLatch("{")).toBeNull();
    expect(parseSignupLatch(JSON.stringify({ flow: "new", authUserId: null, at: "x" }))).toBeNull();
    expect(parseSignupLatch(JSON.stringify({ flow: "gk", authUserId: 5, at: "x" }))).toBeNull();
    expect(parseSignupLatch(JSON.stringify({ flow: "gk", authUserId: null }))).toBeNull();
    expect(parseSignupLatch(JSON.stringify(latch("gk", null)))).toEqual(latch("gk", null));
  });
});

describe("storage", () => {
  it("writes, reads and clears elorated.signup-flow.latch.v1", async () => {
    await writeSignupLatch(latch("legacy", "u1"));
    expect(JSON.parse((await AsyncStorage.getItem(SIGNUP_LATCH_KEY)) ?? "null")).toEqual(latch("legacy", "u1"));
    await expect(readSignupLatch()).resolves.toEqual(latch("legacy", "u1"));
    await clearSignupLatch();
    await expect(readSignupLatch()).resolves.toBeNull();
  });

  it("startSignupAttempt stores an unbound latch", async () => {
    await startSignupAttempt("gk", NOW);
    await expect(readSignupLatch()).resolves.toEqual(latch("gk", null));
  });
});
