/**
 * The standby read (P-TKS-02 frame 2b, B-09): when it reads, the poll only
 * while a standby is held, the push refresh, and "Not now" bounded and
 * reverted on failure.
 *
 * Source: apps/mobile/lib/match-flow/use-timekeeper-standby.ts
 */
import * as React from "react";
import { act, render } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("@/lib/arena/arena-store", () => ({ getLiveIntent: () => ({ live: false, decided: true }) }));
let mockFlag = { enabled: true, known: true };
jest.mock("@/lib/match-flow/use-timekeeper-enabled", () => ({ useTimekeeperEnabled: () => mockFlag }));
const mockGetStandby = jest.fn();
const mockDecline = jest.fn();
const mockGetIncoming = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  getMyTimekeeperStandby: (...a: unknown[]) => mockGetStandby(...a),
  declineTimekeeperStandby: (...a: unknown[]) => mockDecline(...a),
  getIncomingTimekeeperRequest: (...a: unknown[]) => mockGetIncoming(...a),
}));

import {
  __resetTimekeeperStandbyForTests,
  declineStandby,
  STANDBY_POLL_MS,
  useTimekeeperStandby,
  useTimekeeperStandbyValue,
} from "@/lib/match-flow/use-timekeeper-standby";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";
import {
  __resetTimekeeperNoticesForTests,
  getTimekeeperNotice,
  requestTimekeeperStandbyRefresh,
} from "@/lib/match-flow/timekeeper-notices";

const MATCH = "m-1";
const STANDBY = {
  matchId: MATCH,
  athletes: [],
  askedBy: { id: "a", displayName: "Marco Reyes" },
  seated: { id: "tk", displayName: "Jorge Cruz" },
  until: "2026-12-05T12:01:00.000Z",
  serverNow: null,
};

let seen: unknown = undefined;
function Owner() {
  useTimekeeperStandby("me");
  seen = useTimekeeperStandbyValue();
  return null;
}

async function flush() {
  await act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  __resetTimekeeperStandbyForTests();
  __resetTimekeeperNoticesForTests();
  mockGetStandby.mockReset().mockResolvedValue({ ok: true, data: null });
  mockDecline.mockReset().mockResolvedValue({ ok: true, data: undefined });
  mockGetIncoming.mockReset().mockResolvedValue({ ok: true, data: null });
  seen = undefined;
});

afterEach(() => {
  jest.useRealTimers();
});

it.each([
  ["off", { enabled: false, known: true }],
  ["unknown", { enabled: false, known: false }],
])("flag %s: never reads (timekeeper mode only, review m-5)", async (_n, flag) => {
  mockFlag = flag;
  render(<Owner />);
  await flush();
  expect(mockGetStandby).not.toHaveBeenCalled();
  mockFlag = { enabled: true, known: true };
});

it("reads once on mount and does not poll while nothing is held", async () => {
  render(<Owner />);
  await flush();
  expect(mockGetStandby).toHaveBeenCalledTimes(1);
  await act(async () => {
    jest.advanceTimersByTime(STANDBY_POLL_MS * 3);
  });
  await flush();
  expect(mockGetStandby).toHaveBeenCalledTimes(1);
  expect(seen).toBeNull();
});

it("polls every STANDBY_POLL_MS while a standby is held", async () => {
  mockGetStandby.mockResolvedValue({ ok: true, data: STANDBY });
  render(<Owner />);
  await flush();
  expect(seen).toEqual(STANDBY);
  await act(async () => {
    jest.advanceTimersByTime(STANDBY_POLL_MS);
  });
  await flush();
  expect(mockGetStandby).toHaveBeenCalledTimes(2);
});

it("re-reads on a standby push (the handlers' refresh request)", async () => {
  render(<Owner />);
  await flush();
  await act(async () => {
    requestTimekeeperStandbyRefresh();
  });
  await flush();
  expect(mockGetStandby).toHaveBeenCalledTimes(2);
});

it("a failed read keeps what is on screen, and never posts a release", async () => {
  mockGetStandby.mockResolvedValueOnce({ ok: true, data: STANDBY });
  render(<Owner />);
  await flush();
  mockGetStandby.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "" } });
  await act(async () => {
    requestTimekeeperStandbyRefresh();
  });
  await flush();
  expect(seen).toEqual(STANDBY);
  expect(getTimekeeperNotice()).toBeNull();
});

it("a failed check of my asks says nothing rather than claim a release", async () => {
  mockGetStandby.mockResolvedValueOnce({ ok: true, data: STANDBY });
  render(<Owner />);
  await flush();
  mockGetStandby.mockResolvedValue({ ok: true, data: null });
  mockGetIncoming.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "" } });
  await act(async () => {
    requestTimekeeperStandbyRefresh();
  });
  await flush();
  expect(seen).toBeNull();
  expect(getTimekeeperNotice()).toBeNull();
});

it("Not now: no reply within SEND_CEILING_MS is a failure, and the standby comes back on the next read", async () => {
  mockGetStandby.mockResolvedValue({ ok: true, data: STANDBY });
  render(<Owner />);
  await flush();
  mockDecline.mockImplementation(() => new Promise(() => undefined));
  let result: boolean | null = null;
  void declineStandby(MATCH).then((r) => (result = r));
  await act(async () => {
    jest.advanceTimersByTime(SEND_CEILING_MS);
  });
  await flush();
  expect(result).toBe(false);
  expect(seen).toEqual(STANDBY);
  // A refused Not now does not hide a later real release.
  mockGetStandby.mockResolvedValue({ ok: true, data: null });
  await act(async () => {
    requestTimekeeperStandbyRefresh();
  });
  await flush();
  expect(getTimekeeperNotice()).toMatchObject({ kind: "standby_released", matchId: MATCH, timekeeperName: "Jorge Cruz" });
});

describe("a read that never answers (holistic review MINOR-2)", () => {
  const hang = () => new Promise(() => undefined);

  it("is lost after SEND_CEILING_MS: no second read before it, and the next push refresh reads again", async () => {
    mockGetStandby.mockImplementationOnce(hang);
    render(<Owner />);
    await flush();
    expect(mockGetStandby).toHaveBeenCalledTimes(1);
    // Negative: inside the ceiling the read is still out, so a refresh starts no second one.
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS - 1);
      requestTimekeeperStandbyRefresh();
    });
    await flush();
    expect(mockGetStandby).toHaveBeenCalledTimes(1);
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    await flush();
    await act(async () => {
      requestTimekeeperStandbyRefresh();
    });
    await flush();
    expect(mockGetStandby).toHaveBeenCalledTimes(2);
  });

  it("a held standby's poll reads again once the hung read is lost, and the newer read lands", async () => {
    mockGetStandby.mockResolvedValueOnce({ ok: true, data: STANDBY });
    mockGetStandby.mockImplementationOnce(hang);
    mockGetStandby.mockResolvedValue({ ok: true, data: null });
    render(<Owner />);
    await flush();
    expect(seen).toEqual(STANDBY);
    await act(async () => {
      jest.advanceTimersByTime(STANDBY_POLL_MS);
    });
    await flush();
    expect(mockGetStandby).toHaveBeenCalledTimes(2);
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS);
    });
    await flush();
    expect(mockGetStandby).toHaveBeenCalledTimes(2);
    await act(async () => {
      jest.advanceTimersByTime(STANDBY_POLL_MS);
    });
    await flush();
    expect(mockGetStandby).toHaveBeenCalledTimes(3);
    expect(seen).toBeNull();
  });

  it("the lost read's late reply never lands over the newer read", async () => {
    let answerLost!: (v: unknown) => void;
    mockGetStandby.mockImplementationOnce(() => new Promise((r) => (answerLost = r)));
    mockGetStandby.mockResolvedValue({ ok: true, data: STANDBY });
    render(<Owner />);
    await flush();
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS);
    });
    await flush();
    await act(async () => {
      requestTimekeeperStandbyRefresh();
    });
    await flush();
    expect(seen).toEqual(STANDBY);
    await act(async () => {
      answerLost({ ok: true, data: null });
    });
    await flush();
    expect(seen).toEqual(STANDBY);
    expect(getTimekeeperNotice()).toBeNull();
  });
});

it("Not now refused as NOT_STANDBY (already over) still hides the banner", async () => {
  mockGetStandby.mockResolvedValue({ ok: true, data: STANDBY });
  render(<Owner />);
  await flush();
  mockDecline.mockResolvedValue({ ok: false, error: { code: "NOT_STANDBY", message: "" } });
  let result: boolean | null = null;
  await act(async () => {
    result = await declineStandby(MATCH);
  });
  expect(result).toBe(true);
  expect(seen).toBeNull();
});
