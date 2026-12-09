/**
 * Home's timekeeper banners (P-TKS-02 frames 2b, 2c, 2d and 4; ACCEPTANCE
 * F02.2b-a to c, F02.2c-a and b, F02.2d-a to g (slice A parts), F02.4-a):
 * one state-table test per frame, asserting the strings by deck id, plus the
 * negatives (no Go live when live, no banner for a lapsed or answered
 * request, no release notice after the athlete's own Not now or when they
 * are being asked).
 *
 * Source: apps/mobile/components/dashboard/timekeeper-banners.tsx,
 * apps/mobile/lib/match-flow/use-timekeeper-standby.ts,
 * apps/mobile/lib/match-flow/timekeeper-notices.ts
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy({}, { get: (_t: Record<string, unknown>, prop: string) => (prop === "__esModule" ? true : stub) });
});
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));

let mockLive = { live: false, decided: true };
const mockGoLive = jest.fn(() => Promise.resolve(true));
jest.mock("@/lib/arena/arena-store", () => ({
  getLiveIntent: () => mockLive,
  arenaActions: { goLive: () => mockGoLive() },
}));

let mockFlag = { enabled: true, known: true };
jest.mock("@/lib/match-flow/use-timekeeper-enabled", () => ({ useTimekeeperEnabled: () => mockFlag }));

const mockGetMyTimekeeping = jest.fn();
const mockGetIncoming = jest.fn();
const mockGetRequest = jest.fn();
const mockGetStandby = jest.fn();
const mockDeclineStandby = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  getMyTimekeeping: (...a: unknown[]) => mockGetMyTimekeeping(...a),
  getIncomingTimekeeperRequest: (...a: unknown[]) => mockGetIncoming(...a),
  getTimekeeperRequest: (...a: unknown[]) => mockGetRequest(...a),
  getMyTimekeeperStandby: (...a: unknown[]) => mockGetStandby(...a),
  declineTimekeeperStandby: (...a: unknown[]) => mockDeclineStandby(...a),
}));

import { TimekeeperBanners } from "@/components/dashboard/timekeeper-banners";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import {
  __resetTimekeeperNoticesForTests,
  awayReasonSentence,
  nothingCountsSentence,
  postTimekeeperNotice,
  swappedNotLiveBody,
} from "@/lib/match-flow/timekeeper-notices";
import { __resetTimekeeperStandbyForTests, useTimekeeperStandby } from "@/lib/match-flow/use-timekeeper-standby";
import {
  __resetIncomingTimekeeperRequestsForTests,
  notePendingTimekeeperRequest,
} from "@/lib/match-flow/use-incoming-timekeeper-requests";
import { __resetServerClockForTests } from "@/lib/arena/incoming-challenges";
import { __resetTimekeepingMatchStoreForTests, refreshMyTimekeepingMatch } from "@/lib/match-flow/timekeeping-match-store";

const ME = "me-1";
const MATCH = "11111111-1111-4111-8111-111111111111";
const REQ = "22222222-2222-4222-8222-222222222222";

function StandbyOwner() {
  useTimekeeperStandby(ME);
  return null;
}

/** Home's open-match refresh (`useMyActiveMatch`): the timekeeping slot's read, which carries the ended seat. */
function SlotRead() {
  React.useEffect(() => refreshMyTimekeepingMatch({} as never, ME), []);
  return null;
}

function Home({ withOwner = false, withSlot = false }: { withOwner?: boolean; withSlot?: boolean }) {
  return (
    <>
      {withOwner ? <StandbyOwner /> : null}
      {withSlot ? <SlotRead /> : null}
      <TimekeeperBanners athleteId={ME} refreshKey={0} />
    </>
  );
}

async function flush(n = 8) {
  await act(async () => {
    for (let i = 0; i < n; i++) await Promise.resolve();
  });
}

const STANDBY = {
  matchId: MATCH,
  athletes: [],
  askedBy: { id: "a", displayName: "Marco Reyes" },
  seated: { id: "tk", displayName: "Jorge Cruz" },
  until: new Date(Date.now() + 60_000).toISOString(),
  serverNow: null,
};

beforeEach(() => {
  jest.useRealTimers();
  __resetTimekeeperNoticesForTests();
  __resetTimekeepingMatchStoreForTests();
  __resetTimekeeperStandbyForTests();
  __resetIncomingTimekeeperRequestsForTests();
  __resetServerClockForTests();
  mockLive = { live: false, decided: true };
  mockPush.mockReset();
  mockGoLive.mockClear();
  mockGetMyTimekeeping.mockReset().mockResolvedValue({ ok: true, data: { match: null, endedSeat: null } });
  mockGetIncoming.mockReset().mockResolvedValue({ ok: true, data: null });
  mockGetRequest.mockReset();
  mockGetStandby.mockReset().mockResolvedValue({ ok: true, data: null });
  mockDeclineStandby.mockReset().mockResolvedValue({ ok: true, data: undefined });
});

describe("frame 2b: standby", () => {
  it("draws STANDBY, TKS-109 with the seated short name, and Not now (labelled TKS-A029)", async () => {
    mockGetStandby.mockResolvedValue({ ok: true, data: STANDBY });
    const s = render(<Home withOwner />);
    await flush();
    expect(s.getByTestId("home-tk-standby-kicker")).toHaveTextContent(C["TKS-079"]);
    expect(s.getByTestId("home-tk-standby-body")).toHaveTextContent(C["TKS-109"]({ timekeeper: "J. Cruz" }));
    expect(s.getByTestId("home-tk-standby-body")).toHaveTextContent("J. Cruz is timing. You're next if J. Cruz can't.");
    expect(s.getByLabelText(C["TKS-A029"])).toBeTruthy();
    expect(s.getByTestId("home-tk-standby-not-now")).toHaveTextContent("Not now");
  });

  it("Not now leaves the standby, hides the banner, and posts no release notice", async () => {
    mockGetStandby.mockResolvedValue({ ok: true, data: STANDBY });
    const s = render(<Home withOwner />);
    await flush();
    mockGetStandby.mockResolvedValue({ ok: true, data: null });
    fireEvent.press(s.getByTestId("home-tk-standby-not-now"));
    await flush();
    expect(mockDeclineStandby).toHaveBeenCalledWith({ tag: "client" }, MATCH);
    expect(s.queryByTestId("home-tk-standby")).toBeNull();
    expect(s.queryByTestId("home-tk-notice")).toBeNull();
  });

  it("released (the standby ends with no ask for me): TKS-V02 and TKS-V03, then the live line or Go live", async () => {
    mockGetStandby.mockResolvedValueOnce({ ok: true, data: STANDBY });
    const s = render(<Home withOwner />);
    await flush();
    expect(s.getByTestId("home-tk-standby")).toBeTruthy();
    // The next read (a foreground, a push, the poll) finds nothing: released.
    mockGetStandby.mockResolvedValue({ ok: true, data: null });
    const { requestTimekeeperStandbyRefresh } = require("@/lib/match-flow/timekeeper-notices");
    await act(async () => {
      requestTimekeeperStandbyRefresh();
    });
    await flush();
    expect(s.queryByTestId("home-tk-standby")).toBeNull();
    expect(s.getByTestId("home-tk-notice-title")).toHaveTextContent(C["TKS-V02"]);
    expect(s.getByTestId("home-tk-notice-body")).toHaveTextContent(C["TKS-V03"]({ timekeeper: "J. Cruz" }));
    expect(s.getByTestId("home-tk-notice-go-live")).toBeTruthy();
  });

  it("not released when the queue is asking me for that match (the sheet opens instead)", async () => {
    mockGetStandby.mockResolvedValueOnce({ ok: true, data: STANDBY });
    const s = render(<Home withOwner />);
    await flush();
    mockGetStandby.mockResolvedValue({ ok: true, data: null });
    mockGetIncoming.mockResolvedValue({ ok: true, data: { requestId: REQ, matchId: MATCH, expiresAt: new Date(Date.now() + 60_000).toISOString() } });
    mockGetRequest.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "" } });
    const { requestTimekeeperStandbyRefresh } = require("@/lib/match-flow/timekeeper-notices");
    await act(async () => {
      requestTimekeeperStandbyRefresh();
    });
    await flush();
    expect(s.queryByTestId("home-tk-notice")).toBeNull();
  });
});

describe("frames 2c and 2d: the released timekeeper", () => {
  it("2c after a swap, live going in: TKS-110 and TKS-111, no Go live", async () => {
    mockLive = { live: true, decided: true };
    postTimekeeperNotice({ kind: "seat_ended", matchId: MATCH, reason: "swapped" });
    const s = render(<Home />);
    await flush();
    expect(s.getByTestId("home-tk-notice-title")).toHaveTextContent(C["TKS-110"]);
    expect(s.getByTestId("home-tk-notice-body")).toHaveTextContent(C["TKS-111"]);
    expect(s.queryByTestId("home-tk-notice-go-live")).toBeNull();
  });

  it("2c after a swap, not live going in: no still-live sentence, a secondary Go live", async () => {
    postTimekeeperNotice({ kind: "seat_ended", matchId: MATCH, reason: "swapped" });
    const s = render(<Home />);
    await flush();
    expect(s.getByTestId("home-tk-notice-body")).toHaveTextContent(swappedNotLiveBody());
    expect(s.queryByText(/still live/)).toBeNull();
    expect(s.getByTestId("home-tk-notice-go-live")).toHaveTextContent(C["TKS-114"]);
    // PM-TKS-88 m-9: spoken as TKS-N28, never the Arena toggle's "Go live" that the harness taps by label.
    expect(s.getByTestId("home-tk-notice-go-live").props.accessibilityLabel).toBe(C["TKS-N28"]);
    expect(s.getByTestId("home-tk-notice-go-live").props.accessibilityLabel).not.toBe(C["TKS-114"]);
  });

  it("2d away, not live going in (the drawn frame): TK-K17, TKS-113, Go live, which goes live and dismisses", async () => {
    mockGetMyTimekeeping.mockResolvedValue({
      ok: true,
      data: { match: null, endedSeat: { matchId: MATCH, reason: "away_prestart", endedAt: "", athletes: [] } },
    });
    const s = render(<Home withSlot />);
    await flush();
    expect(s.getByTestId("home-tk-notice-title")).toHaveTextContent(C["TK-K17"]);
    expect(s.getByTestId("home-tk-notice-body")).toHaveTextContent(C["TKS-113"]);
    fireEvent.press(s.getByTestId("home-tk-notice-go-live"));
    await flush();
    expect(mockGoLive).toHaveBeenCalledTimes(1);
    expect(s.queryByTestId("home-tk-notice")).toBeNull();
  });

  it.each([
    ["seat_failed", C["TKS-V06"]],
    ["camera_denied", C["TKS-V05"]],
    ["consent_refused", C["TKS-V07"]],
    ["away_prestart", awayReasonSentence()],
  ])("2d %s, live going in: the reason then TKS-V08, no Go live", async (reason, line) => {
    mockLive = { live: true, decided: true };
    mockGetMyTimekeeping.mockResolvedValue({
      ok: true,
      data: { match: null, endedSeat: { matchId: MATCH, reason, endedAt: "", athletes: [] } },
    });
    const s = render(<Home withSlot />);
    await flush();
    expect(s.getByTestId("home-tk-notice-body")).toHaveTextContent(`${line} ${C["TKS-V08"]}`);
    expect(s.queryByTestId("home-tk-notice-go-live")).toBeNull();
  });

  it("Go live that did not go live keeps the notice (review m-2)", async () => {
    postTimekeeperNotice({ kind: "seat_ended", matchId: MATCH, reason: "camera_denied" });
    mockGoLive.mockResolvedValueOnce(false);
    const s = render(<Home />);
    await flush();
    fireEvent.press(s.getByTestId("home-tk-notice-go-live"));
    await flush();
    expect(mockGoLive).toHaveBeenCalledTimes(1);
    expect(s.getByTestId("home-tk-notice")).toBeTruthy();
    mockGoLive.mockResolvedValueOnce("ignored" as never);
    fireEvent.press(s.getByTestId("home-tk-notice-go-live"));
    await flush();
    expect(s.getByTestId("home-tk-notice")).toBeTruthy();
  });

  it("2d not live going in ends 'Nothing counts against you.' with Go live", async () => {
    postTimekeeperNotice({ kind: "seat_ended", matchId: MATCH, reason: "camera_denied" });
    const s = render(<Home />);
    await flush();
    expect(s.getByTestId("home-tk-notice-body")).toHaveTextContent(`${C["TKS-V05"]} ${nothingCountsSentence()}`);
    expect(s.getByTestId("home-tk-notice-go-live")).toBeTruthy();
  });

  it("no ended seat: no notice", async () => {
    const s = render(<Home />);
    await flush();
    expect(s.queryByTestId("home-tk-notice")).toBeNull();
  });
});

describe("frame 4: reopen a pending request from Home", () => {
  const pendingRead = (secondsLeft: number, status = "pending") => ({
    ok: true,
    data: {
      requestId: REQ,
      matchId: MATCH,
      status,
      expiresAt: new Date(Date.now() + secondsLeft * 1000).toISOString(),
      requestedBy: { id: "a", displayName: "Marco Reyes", avatarUrl: null },
      athletes: [],
      durationSeconds: 360,
      openedAt: null,
      consentCurrent: true,
      queuePosition: 1,
      serverNow: null,
    },
  });

  it("draws TKS-122 with the countdown, TKS-123 with the requester, and Open (TKS-A032) to the sheet", async () => {
    mockGetIncoming.mockResolvedValue({ ok: true, data: { requestId: REQ, matchId: MATCH, expiresAt: new Date(Date.now() + 40_000).toISOString() } });
    mockGetRequest.mockResolvedValue(pendingRead(40));
    const s = render(<Home />);
    await flush();
    expect(s.getByTestId("home-tk-request-kicker")).toHaveTextContent(/^TIMEKEEPER REQUEST · 0:(39|40)$/);
    expect(s.getByTestId("home-tk-request-body")).toHaveTextContent(C["TKS-123"]({ athleteA: "M. Reyes" }));
    expect(s.getByLabelText(C["TKS-A032"])).toHaveTextContent(C["TKS-124"]);
    fireEvent.press(s.getByTestId("home-tk-request-open"));
    expect(mockPush).toHaveBeenCalledWith(`/match/${MATCH}/timekeep?request=${REQ}`);
  });

  it("no banner for a lapsed request", async () => {
    notePendingTimekeeperRequest({ id: REQ, matchId: MATCH, status: "pending", expiresAt: new Date(Date.now() - 1000).toISOString() });
    mockGetIncoming.mockResolvedValue({ ok: true, data: null });
    mockGetRequest.mockResolvedValue(pendingRead(-1));
    const s = render(<Home />);
    await flush();
    expect(s.queryByTestId("home-tk-request")).toBeNull();
  });

  it("no banner once the request is answered (the read says not pending)", async () => {
    mockGetIncoming.mockResolvedValue({ ok: true, data: { requestId: REQ, matchId: MATCH, expiresAt: new Date(Date.now() + 40_000).toISOString() } });
    mockGetRequest.mockResolvedValue(pendingRead(40, "declined"));
    const s = render(<Home />);
    await flush();
    expect(s.queryByTestId("home-tk-request")).toBeNull();
  });

  it("the banner goes when the request's row closes", async () => {
    mockGetIncoming.mockResolvedValue({ ok: true, data: { requestId: REQ, matchId: MATCH, expiresAt: new Date(Date.now() + 40_000).toISOString() } });
    mockGetRequest.mockResolvedValue(pendingRead(40));
    const s = render(<Home />);
    await flush();
    expect(s.getByTestId("home-tk-request")).toBeTruthy();
    await act(async () => {
      notePendingTimekeeperRequest({ id: REQ, matchId: MATCH, status: "accepted", expiresAt: "" });
    });
    await flush();
    expect(s.queryByTestId("home-tk-request")).toBeNull();
  });
});

describe("one read for the ended seat (F-final, slice A deviation 14)", () => {
  it("the banners make no read of their own: the ended seat is the open-match store's", async () => {
    const s = render(<Home />);
    await flush();
    expect(mockGetMyTimekeeping).not.toHaveBeenCalled();
    expect(s.queryByTestId("home-tk-notice")).toBeNull();
  });
});

describe("timekeeper mode only (review m-5)", () => {
  it.each([
    ["off", { enabled: false, known: true }],
    ["unknown", { enabled: false, known: false }],
  ])("flag %s: no read and no banner", async (_n, flag) => {
    mockFlag = flag;
    postTimekeeperNotice({ kind: "seat_ended", matchId: MATCH, reason: "camera_denied" });
    const s = render(<Home withOwner />);
    await flush();
    expect(mockGetMyTimekeeping).not.toHaveBeenCalled();
    expect(mockGetIncoming).not.toHaveBeenCalled();
    expect(mockGetStandby).not.toHaveBeenCalled();
    expect(s.queryByTestId("home-tk-notice")).toBeNull();
    mockFlag = { enabled: true, known: true };
  });
});
