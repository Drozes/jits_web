/**
 * The countdown contract (CONTRACT.md part 2 section 7; slice C): the
 * length comes from `countdownSeconds` (3 for a legacy and a timekeeper-mode
 * match, the server's 3 or 10 for an own-weight two-athlete match), GO is
 * `min(started_at + length, knownAt + length)`, the live clock reads 0:00
 * at GO for both lengths (the countdown never eats match time), a null
 * length holds the frame and never guesses, the legacy path keeps
 * `COUNTDOWN_MS`, and the long countdown carries the line SET YOUR PHONE
 * DOWN FACING THE MAT.
 */
import * as React from "react";
import { act, render } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: jest.fn() }) }));
const mockTick = jest.fn(() => Promise.resolve());
const mockGo = jest.fn(() => Promise.resolve());
jest.mock("@/lib/match-flow/use-haptics", () => ({
  matchHaptics: { countdownTick: () => mockTick(), countdownGo: () => mockGo(), matchStart: () => Promise.resolve() },
}));
const mockLiveProps = jest.fn();
jest.mock("@/components/match-flow/steps/live-step", () => ({
  LiveStep: (p: Record<string, unknown>) => {
    mockLiveProps(p);
    const R = require("react");
    const RN = require("react-native");
    return R.createElement(RN.View, { testID: "live-step" });
  },
}));
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));

import { calcElapsed } from "@jits/shared/hooks/use-session-match-timer";
import { COUNTDOWN_MS, countdownNumeral } from "@/components/match-flow/countdown/countdown";
import { LiveStage, clockStartFor, goInstant } from "@/components/match-flow/countdown/live-stage";
import { LEGACY_COUNTDOWN_SECONDS } from "@/lib/match-flow/step-seams";
import { __resetServerClockForTests, noteServerTime } from "@/lib/arena/incoming-challenges";

const NOW = Date.parse("2026-12-05T12:00:00.000Z");
const who = (name: string) => ({ displayName: name, currentElo: 1500, weightLbs: 170 });

function stage(startedAtMs: number, extra: Partial<React.ComponentProps<typeof LiveStage>> = {}) {
  const el = (more: Partial<React.ComponentProps<typeof LiveStage>> = {}) => (
    <LiveStage
      matchId="M1"
      me={who("Kai Reyes")}
      opponent={who("Mina Park")}
      durationSeconds={360}
      startedAt={new Date(startedAtMs).toISOString()}
      pausedAt={null}
      totalPausedDuration={0}
      recorder={{} as never}
      recording
      myWeight={170}
      opponentWeight={168}
      onEnded={jest.fn()}
      {...extra}
      {...more}
    />
  );
  const r = render(el());
  return { ...r, rerenderWith: (more: Partial<React.ComponentProps<typeof LiveStage>>) => r.rerender(el(more)) };
}

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());

describe("the clock reads 0:00 at GO for 3 s and 10 s (section 7.5)", () => {
  it.each([3, 10])("%s s: GO is started_at plus the countdown, and the match clock starts there", (seconds) => {
    const startedAt = new Date(NOW).toISOString();
    const go = NOW + seconds * 1000;
    const clockStart = clockStartFor(startedAt, seconds * 1000);
    expect(Date.parse(clockStart)).toBe(go);
    expect(calcElapsed(clockStart, null, 0, () => go)).toBe(0);
    expect(calcElapsed(clockStart, null, 0, () => go + 1_000)).toBe(1);
    // Never negative during the countdown.
    expect(calcElapsed(clockStart, null, 0, () => NOW)).toBe(0);
  });

  it.each([3, 10])("%s s through the stage: the live step mounts at GO with its clock started at GO", async (seconds) => {
    const s = stage(NOW, { countdownSeconds: seconds });
    s.getByTestId("match-countdown");
    await advance(seconds * 1000 - 1);
    s.getByTestId("match-countdown");
    await advance(1);
    s.getByTestId("live-step");
    expect(mockLiveProps).toHaveBeenLastCalledWith(expect.objectContaining({ startedAt: new Date(NOW + seconds * 1000).toISOString() }));
    expect(mockGo).toHaveBeenCalledTimes(1);
  });

  it("10 s: the numerals run 10 down to 1, one tick each", async () => {
    const s = stage(NOW, { countdownSeconds: 10 });
    expect(s.getByTestId("countdown-numeral")).toHaveTextContent("10");
    await advance(1_000);
    expect(s.getByTestId("countdown-numeral")).toHaveTextContent("9");
    for (let i = 0; i < 8; i++) await advance(1_000);
    expect(s.getByTestId("countdown-numeral")).toHaveTextContent("1");
    expect(mockTick).toHaveBeenCalledTimes(10);
  });

  it("the numeral cap follows the length; the legacy cap stays 3", () => {
    expect(countdownNumeral(9_500, 10)).toBe(10);
    expect(countdownNumeral(9_500)).toBe(3);
    expect(countdownNumeral(0, 10)).toBe(0);
  });
});

describe("GO is capped at one countdown after the length is known (section 7.3)", () => {
  it("a phone ahead of the server never waits more than one countdown", () => {
    expect(goInstant(new Date(NOW + 20_000).toISOString(), 10_000, NOW)).toBe(NOW + 10_000);
    expect(goInstant(new Date(NOW).toISOString(), 10_000, NOW + 4_000)).toBe(NOW + 10_000);
    expect(goInstant("not a date", 3_000, NOW)).toBe(NOW);
  });
});

describe("never a guess: a null length holds the frame (section 7.4)", () => {
  it("the hold frame: the header and caption, no numeral, no bar, no haptic, and no live step", async () => {
    const s = stage(NOW, { countdownSeconds: null });
    s.getByTestId("match-countdown");
    expect(s.getByTestId("countdown-numeral")).toHaveTextContent("");
    expect(s.queryByTestId("countdown-progress")).toBeNull();
    await advance(30_000);
    expect(s.queryByTestId("live-step")).toBeNull();
    expect(mockTick).not.toHaveBeenCalled();
    expect(mockGo).not.toHaveBeenCalled();
  });

  it("the value arrives: the countdown runs from its arrival, capped at one countdown, and GO lands", async () => {
    const s = stage(NOW, { countdownSeconds: null });
    await advance(2_000);
    s.rerenderWith({ countdownSeconds: 10 });
    // The server's GO (started_at + 10 s) is 8 s away; knownAt + 10 s is later, so the server's GO wins.
    expect(s.getByTestId("countdown-numeral")).toHaveTextContent("8");
    s.getByTestId("countdown-progress");
    await advance(8_000);
    s.getByTestId("live-step");
    expect(mockLiveProps).toHaveBeenLastCalledWith(expect.objectContaining({ startedAt: new Date(NOW + 10_000).toISOString() }));
  });

  it("the value arrives after GO already passed: straight to live, no GO buzz (as a mount past GO)", async () => {
    const s = stage(NOW, { countdownSeconds: null });
    await advance(12_000);
    s.rerenderWith({ countdownSeconds: 10 });
    await advance(0);
    s.getByTestId("live-step");
    expect(mockGo).not.toHaveBeenCalled();
  });
});

describe("the legacy path keeps COUNTDOWN_MS (section 7.6)", () => {
  it("COUNTDOWN_MS stays 3_000, and 3 is what the seams pass a legacy and a timekeeper match", () => {
    expect(COUNTDOWN_MS).toBe(3_000);
    expect(LEGACY_COUNTDOWN_SECONDS * 1000).toBe(COUNTDOWN_MS);
  });

  it("no countdownSeconds (the default): the shipped 3 s, no phone-down line", async () => {
    const s = stage(NOW);
    expect(s.getByTestId("countdown-numeral")).toHaveTextContent("3");
    expect(s.queryByTestId("countdown-line")).toBeNull();
    await advance(3_000);
    expect(mockLiveProps).toHaveBeenLastCalledWith(expect.objectContaining({ startedAt: new Date(NOW + 3_000).toISOString() }));
  });

  it("the long countdown carries SET YOUR PHONE DOWN FACING THE MAT; 3 s does not", () => {
    const long = stage(NOW, { countdownSeconds: 10 });
    expect(long.getByTestId("countdown-line")).toHaveTextContent("SET YOUR PHONE DOWN FACING THE MAT");
    long.unmount();
    const short = stage(NOW, { countdownSeconds: 3 });
    expect(short.queryByTestId("countdown-line")).toBeNull();
  });

  it("F03.7-a: the long countdown names the matchup over the numeral (TKS-174); 3 s and the legacy default do not", () => {
    const long = stage(NOW, { countdownSeconds: 10 });
    expect(long.getByTestId("countdown-header")).toHaveTextContent("K. REYES VS M. PARK");
    long.unmount();
    const short = stage(NOW, { countdownSeconds: 3 });
    expect(short.queryByTestId("countdown-header")).toBeNull();
    short.unmount();
    expect(stage(NOW).queryByTestId("countdown-header")).toBeNull();
  });
});

describe("timekeeper mode: the countdown names the athletes only (X-02, B-19)", () => {
  const seam = { id: "tk-1", name: "J. Cruz", canLeave: true, offline: false, timeoutAt: null };

  it("the plate in the chip's place: no rating and no weight; the live step gets names only", async () => {
    const s = stage(NOW, { timekeeper: seam });
    s.getByTestId("countdown-plate");
    expect(s.queryByTestId("faceoff-chip")).toBeNull();
    expect(JSON.stringify(s.toJSON())).not.toMatch(/1500|170|168|LBS/);
    await advance(3_000);
    const props = mockLiveProps.mock.calls.at(-1)?.[0] as { me: { currentElo: unknown; weightLbs: unknown } };
    expect(props.me).toEqual({ displayName: "Kai Reyes", currentElo: null, weightLbs: null });
  });

  it("negative: a two-athlete match keeps the shipped chip with its rating and weight", () => {
    const s = stage(NOW);
    s.getByTestId("faceoff-chip");
    expect(s.queryByTestId("countdown-plate")).toBeNull();
  });
});

describe("the countdown's clock (holistic review NOTE-1)", () => {
  const seam = { id: "tk-1", name: "J. Cruz", canLeave: true, offline: false, timeoutAt: null };
  // This phone runs 2 s ahead of the server; the server stamped started_at just now on its own clock.
  const SERVER_NOW = NOW - 2_000;
  beforeEach(() => noteServerTime(new Date(SERVER_NOW).toISOString(), NOW, "roundtrip"));
  afterEach(() => __resetServerClockForTests());

  it("timekeeper mode, a phone 2 s ahead: the numerals and GO run on the server's clock, so GO lands as the match clock reads 0:00", async () => {
    const s = stage(SERVER_NOW, { timekeeper: { ...seam } });
    expect(s.getByTestId("countdown-numeral")).toHaveTextContent("3");
    await advance(1_000);
    expect(s.getByTestId("countdown-numeral")).toHaveTextContent("2");
    await advance(1_999);
    s.getByTestId("match-countdown");
    expect(mockGo).not.toHaveBeenCalled();
    await advance(1);
    s.getByTestId("live-step");
    expect(mockGo).toHaveBeenCalledTimes(1);
    // The live step's clock starts at the server's GO, which this phone just reached on the server estimate.
    expect(mockLiveProps).toHaveBeenLastCalledWith(expect.objectContaining({ startedAt: new Date(SERVER_NOW + 3_000).toISOString() }));
  });

  it("negative: a two-athlete match keeps the device clock, as shipped (GO 1 s from now on this phone)", async () => {
    const s = stage(SERVER_NOW);
    expect(s.getByTestId("countdown-numeral")).toHaveTextContent("1");
    await advance(999);
    s.getByTestId("match-countdown");
    await advance(1);
    s.getByTestId("live-step");
    expect(mockGo).toHaveBeenCalledTimes(1);
  });
});
