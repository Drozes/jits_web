/**
 * The signup latch (specs/signup-gk 6.4, PM9): a flag flip to on must not jump
 * an athlete mid-wizard from the old signup into the new one, while a flip to
 * off (the kill switch) takes effect for everyone at once.
 *
 * AsyncStorage `elorated.signup-flow.latch.v1` = `{ flow, authUserId, at }`.
 * Written when a signup attempt starts: Welcome or Login's Register tapped
 * (signed out, so `authUserId` is null: "unbound"), or the launch gate first
 * routes a pending athlete (bound to that auth user). An unbound latch is
 * adopted by the next pending athlete on this device within a day. Cleared on
 * activation, on sign-out (`signOut` in `lib/auth/auth-context.tsx`, so every
 * sign-out button), and on a signed-out launch (which also covers an
 * involuntary sign-out, such as an expired session).
 *
 *  - Flag off: always legacy, whatever the latch says.
 *  - Flag on, latch legacy for this auth user (or unbound): legacy until activation.
 *  - Flag on, no latch, latch gk, or another user's latch: the new flow.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SignupFlow } from "@jits/shared/analytics";

export const SIGNUP_LATCH_KEY = "elorated.signup-flow.latch.v1";
/** An unbound latch older than this is ignored (an abandoned tap long ago). */
export const UNBOUND_LATCH_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export interface SignupLatch {
  flow: SignupFlow;
  authUserId: string | null;
  at: string;
}

export function parseSignupLatch(raw: string | null): SignupLatch | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<SignupLatch> | null;
    if (!v || (v.flow !== "legacy" && v.flow !== "gk") || typeof v.at !== "string") return null;
    if (v.authUserId !== null && typeof v.authUserId !== "string") return null;
    return { flow: v.flow, authUserId: v.authUserId, at: v.at };
  } catch {
    return null;
  }
}

/** Whether `latch` speaks for `authUserId` (bound to it, or a fresh unbound one). */
export function latchAppliesTo(latch: SignupLatch | null, authUserId: string | null, now: Date): boolean {
  if (!latch) return false;
  if (latch.authUserId !== null) return latch.authUserId === authUserId;
  const age = now.getTime() - Date.parse(latch.at);
  return Number.isFinite(age) && age >= 0 && age <= UNBOUND_LATCH_MAX_AGE_MS;
}

/**
 * The flow for a pending athlete (or a signed-out tap when `authUserId` is
 * null), and the latch to store afterwards (null: leave storage as is).
 */
export function applySignupLatch(input: {
  flagOn: boolean;
  latch: SignupLatch | null;
  authUserId: string | null;
  now: Date;
}): { flow: SignupFlow; write: SignupLatch | null } {
  const applies = latchAppliesTo(input.latch, input.authUserId, input.now);
  let flow: SignupFlow;
  if (!input.flagOn) flow = "legacy";
  else if (applies && input.latch?.flow === "legacy") flow = "legacy";
  else flow = "gk";

  const bound = applies && input.latch?.authUserId === input.authUserId && input.latch?.flow === flow;
  const write = bound ? null : { flow, authUserId: input.authUserId, at: input.now.toISOString() };
  return { flow, write };
}

export async function readSignupLatch(): Promise<SignupLatch | null> {
  try {
    return parseSignupLatch(await AsyncStorage.getItem(SIGNUP_LATCH_KEY));
  } catch {
    return null;
  }
}

export async function writeSignupLatch(latch: SignupLatch): Promise<void> {
  try {
    await AsyncStorage.setItem(SIGNUP_LATCH_KEY, JSON.stringify(latch));
  } catch {
    // Best effort: without a latch the flag alone decides.
  }
}

export async function clearSignupLatch(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SIGNUP_LATCH_KEY);
  } catch {
    // Best effort.
  }
}

/** A signup attempt starts signed out (Welcome or Register tapped): an unbound latch. */
export function startSignupAttempt(flow: SignupFlow, now: Date = new Date()): Promise<void> {
  return writeSignupLatch({ flow, authUserId: null, at: now.toISOString() });
}
