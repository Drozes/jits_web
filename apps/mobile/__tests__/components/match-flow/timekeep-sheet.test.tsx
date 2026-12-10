/**
 * The asked person's sheet (P-TKS-02 frames 1 and 2; timekeeper mode spec
 * 4.2 Seat, 11): opened from a push (match only) or the realtime row (with
 * the request), it reads `get_timekeeper_request`, stamps `opened_at` once
 * (SEEN), counts down `ANSWER IN {m:ss}` (TK-T5) on the server clock, shows
 * who asked, the stacked matchup (PM-TKS-91 m-12), the match length and the
 * job in one line. When the timekeeper consent version is not current the
 * consent sits in the sheet and the primary is "Accept and film" (records
 * consent, then accepts); otherwise plain Accept. Which frame is decided when
 * the sheet opens and held while it is open (m-11). Decline is one tap, except
 * within 2 s of the request showing, when it asks first. It seats the
 * timekeeper on Accept and opens the match, closes on Decline, closes with
 * TK-T6 when the request is no longer open, and with TKS-N10 on
 * `update_required`. A request accepted elsewhere opens the match while this
 * person is still seated (spec 11). While it is up it marks itself open,
 * which holds the incoming-challenge prompt (spec 9.1).
 */
import * as React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});
jest.mock("@/lib/theme/use-theme", () => ({
  useResolvedColorScheme: () => "dark",
  useThemedTokens: () => jest.requireActual("@/lib/tokens").darkTokens,
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
// PostHog event 18 (timekeeper_request_answered), asserted in "product analytics" below.
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a), trackOnce: jest.fn() }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockRouter = { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));

const mockGetRequest = jest.fn();
const mockLatest = jest.fn();
const mockRespond = jest.fn();
const mockSeat = jest.fn();
const mockOpened = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  getTimekeeperRequest: (...a: unknown[]) => mockGetRequest(...a),
  getLatestTimekeeperRequest: (...a: unknown[]) => mockLatest(...a),
  respondTimekeeperRequest: (...a: unknown[]) => mockRespond(...a),
  getMyTimekeepingMatch: (...a: unknown[]) => mockSeat(...a),
  markTimekeeperRequestOpened: (...a: unknown[]) => mockOpened(...a),
}));
const mockConsent = { giveOk: true };
const mockGive = jest.fn();
jest.mock("@/lib/moderation/ai-consent", () => ({
  giveAiConsent: (...a: unknown[]) => {
    mockGive(...a);
    return Promise.resolve(mockConsent.giveOk);
  },
}));
const mockFocus = { focused: true };
jest.mock("@/lib/navigation/use-screen-focused", () => ({ useScreenFocused: () => mockFocus.focused }));
let mockRowListener: ((row: { id: string; matchId: string; status: string; expiresAt: string }) => void) | null = null;
jest.mock("@/lib/match-flow/use-incoming-timekeeper-requests", () => ({
  ...jest.requireActual("@/lib/match-flow/use-incoming-timekeeper-requests"),
  subscribeIncomingTimekeeperRequests: (cb: typeof mockRowListener) => {
    mockRowListener = cb;
    return () => {
      mockRowListener = null;
    };
  },
}));

const mockStartPrep = jest.fn();
const mockReleasePrep = jest.fn();
jest.mock("@/lib/video/capture-prep", () => ({
  startCapturePrep: (...a: unknown[]) => mockStartPrep(...a),
  releaseCapturePrep: (...a: unknown[]) => mockReleasePrep(...a),
}));

import { TimekeepSheet } from "@/components/match-flow/crew/timekeep-sheet";
import { DECLINE_CONFIRM_WINDOW_MS, TIMEKEEP_SHEET_POLL_MS } from "@/components/match-flow/crew/use-timekeep-sheet";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";
import { __resetIncomingTimekeeperRequestsForTests } from "@/lib/match-flow/use-incoming-timekeeper-requests";
import { isTimekeepSheetOpen, isTimekeepSheetOpenFor, wasTimekeepRequestShown } from "@/lib/match-flow/timekeep-sheet-store";
import { isInArenaMatch } from "@/lib/arena/arena-store";
import { toast } from "@/components/ui/toast";
import { AI_CONSENT_COPY } from "@/lib/moderation/moderation-copy";
import { SHIPPED_COPY, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { __resetServerClockForTests, noteServerTime } from "@/lib/arena/incoming-challenges";

const NOW = Date.parse("2026-10-20T10:00:00.000Z");
/** Real ids: the sheet treats a malformed match or request id as a closed request. */
const M1 = "0c1d2e3f-4a5b-4c6d-8e7f-0000000000a1";
const Q1 = "0c1d2e3f-4a5b-4c6d-8e7f-0000000000b1";
const REQUEST = {
  requestId: Q1,
  matchId: M1,
  status: "pending",
  expiresAt: new Date(NOW + 102_000).toISOString(),
  requestedBy: { id: "a", displayName: "Marco Reyes", avatarUrl: null },
  athletes: [
    { id: "a", displayName: "Marco Reyes" },
    { id: "b", displayName: "Dayo Okafor" },
  ],
  durationSeconds: 360,
  openedAt: null,
  consentCurrent: true,
  queuePosition: 1,
  serverNow: null,
};
/** Frame 1: the timekeeper consent version is not current on the server. */
const consentNotCurrent = { ok: true, data: { ...REQUEST, consentCurrent: false } };
const pending = { ok: true, data: REQUEST };
const withStatus = (status: string) => ({ ok: true, data: { ...REQUEST, status } });
/** `get_my_timekeeping_match`: the match this person is seated on as timekeeper. */
const seatedOn = (matchId: string) => ({
  ok: true,
  data: { matchId, status: "pending", startedAt: null, endedAt: null, athletes: [], reviewPending: false, editOpen: false, editClosesAt: null },
});
const OTHER_MATCH = "0c1d2e3f-4a5b-4c6d-8e7f-0000000000a2";

async function flush() {
  await act(async () => {
    await new Promise((r) => setImmediate(r));
  });
}

async function open(requestId: string | null = Q1) {
  const s = render(<TimekeepSheet matchId={M1} requestId={requestId} athleteId="tk-1" />);
  await flush();
  return s;
}

beforeEach(() => {
  jest.clearAllMocks();
  __resetIncomingTimekeeperRequestsForTests();
  jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate"] });
  mockRouter.canGoBack.mockReturnValue(true);
  mockFocus.focused = true;
  mockConsent.giveOk = true;
  mockOpened.mockResolvedValue({ ok: true, data: { openedAt: new Date(NOW).toISOString() } });
  mockGetRequest.mockResolvedValue(pending);
  mockLatest.mockResolvedValue({ ok: true, data: { requestId: Q1, status: "pending", inviteeId: "tk-1", inviteeName: "Jo Cruz", expiresAt: REQUEST.expiresAt } });
  mockRespond.mockResolvedValue({ ok: true, data: { matchId: M1 } });
  mockSeat.mockResolvedValue({ ok: true, data: null });
  __resetServerClockForTests();
});
afterEach(() => {
  jest.useRealTimers();
  __resetServerClockForTests();
});

const t6 = () => expect(toast.info).toHaveBeenCalledWith(C["TK-T6"]);
const HIDDEN = { includeHiddenElements: true } as const;

/**
 * The child indices from the rendered root down to the node with this testID:
 * its place in the tree. Anything that mounts or unmounts before it, in its
 * parent or in any ancestor, changes the path.
 */
type JsonNode = { props: { testID?: string }; children: (JsonNode | string)[] | null };
function pathTo(json: unknown, id: string, at: number[] = []): number[] | null {
  if (!json || typeof json !== "object") return null;
  const node = json as Partial<JsonNode>;
  if (node.props?.testID === id) return at;
  const kids = node.children ?? [];
  for (let i = 0; i < kids.length; i++) {
    const hit = pathTo(kids[i], id, [...at, i]);
    if (hit) return hit;
  }
  return null;
}
function nodeAt(json: unknown, path: number[]): JsonNode {
  return path.reduce((n, i) => n.children![i] as JsonNode, json as JsonNode);
}
function textOf(n: JsonNode | string): string {
  return typeof n === "string" ? n : (n.children ?? []).map(textOf).join("");
}
/** Past the 2 s in which Decline asks first (DECLINE_CONFIRM_WINDOW_MS). */
function pastConfirmWindow() {
  act(() => jest.advanceTimersByTime(DECLINE_CONFIRM_WINDOW_MS));
}

describe("timekeep sheet", () => {
  it("frame 2 (consent current): who asked, the countdown, the title, the matchup, the length, the job, Decline and plain Accept", async () => {
    const s = await open();
    expect(mockGetRequest).toHaveBeenCalledWith(expect.anything(), Q1);
    expect(mockLatest).not.toHaveBeenCalled();
    expect(s.getByTestId("timekeep-asked-by")).toHaveTextContent(C["TKS-097"]({ athleteA: "M. Reyes" }));
    expect(s.getByTestId("timekeep-asked-by")).toHaveTextContent("M. REYES ASKED YOU");
    expect(s.getByTestId("timekeep-answer-in")).toHaveTextContent(C["TK-T5"](102));
    // PM-TKS-88 m-11: spoken with TKS-A023's template, not read out as "ANSWER IN 1:42".
    expect(s.getByTestId("timekeep-answer-in").props.accessibilityLabel).toBe(C["TKS-A023"]({ spoken: "1 minutes 42 seconds" }));
    expect(s.getByTestId("timekeep-answer-in").props.accessibilityLabel).not.toBe(C["TK-T5"](102));
    s.getByText(C["TK-T1"]);
    s.getByLabelText(C["TKS-A022"]);
    // Challenger first, on the stacked matchup (m-12), read as one element.
    expect(s.getByTestId("timekeep-matchup").props.accessibilityLabel).toBe(C["TKS-A002"]({ athleteA: "M. Reyes", athleteB: "D. Okafor" }));
    expect(s.getByTestId("timekeep-matchup-left-name")).toHaveTextContent("M. Reyes");
    expect(s.getByTestId("timekeep-matchup-right-name")).toHaveTextContent("D. Okafor");
    expect(s.getByTestId("timekeep-minutes")).toHaveTextContent(C["TKS-100"]({ n: "6" }));
    expect(s.getByTestId("timekeep-what")).toHaveTextContent(C["TKS-101"]);
    expect(s.getByTestId("timekeep-decline")).toHaveTextContent(C["TK-T4"]);
    s.getByLabelText(C["TKS-A024"]);
    expect(s.getByTestId("timekeep-accept")).toHaveTextContent(C["TK-T3"]);
    // Frame 2 has no consent block and no must-allow line.
    expect(s.queryByTestId("timekeep-consent")).toBeNull();
    expect(s.queryByText(C["TKS-107"])).toBeNull();
    expect(s.queryByText(C["TKS-106"])).toBeNull();
    act(() => jest.advanceTimersByTime(1_000));
    expect(s.getByTestId("timekeep-answer-in")).toHaveTextContent(C["TK-T5"](101));
  });

  it("the shipped lines the board dropped (TK-T2, TK-T7, TK-T8) are gone, and no weight or rating number shows", async () => {
    const s = await open();
    // TK-T2 and TK-T7 left the deck module in the F-final cleanup: their shipped words.
    for (const words of [
      "You start the match, run the clock and record the result. Your rating isn't affected.",
      "Timekeepers record the match on video. ELO RATED analyses the film with AI.",
      C["TK-T8"],
    ]) {
      expect(s.queryByText(words)).toBeNull();
    }
    expect(s.queryByText(/LBS|ELO|UNRATED|\d+\.\d/)).toBeNull();
    // The matchup's halves hold the initials and the name, nothing else (X-02).
    for (const side of ["left", "right"]) {
      expect(s.getByTestId(`timekeep-matchup-${side}`)).toHaveTextContent(side === "left" ? "MRM. Reyes" : "DOD. Okafor");
    }
  });

  describe("m-12: the matchup is the board's stacked matchup, not the compact row plate", () => {
    it("each side stacks the initials over the name, and the large display VS sits between the sides", async () => {
      const s = await open();
      for (const [side, initials, name] of [
        ["left", "MR", "M. Reyes"],
        ["right", "DO", "D. Okafor"],
      ] as const) {
        expect(s.getByTestId(`timekeep-matchup-${side}`)).toHaveStyle({ flexDirection: "column" });
        // The half draws exactly two things: the initials block first, then the name under it.
        const half = nodeAt(s.toJSON(), pathTo(s.toJSON(), `timekeep-matchup-${side}`)!);
        expect(half.children).toHaveLength(2);
        expect(textOf(half.children![0])).toBe(initials);
        expect((half.children![1] as JsonNode).props.testID).toBe(`timekeep-matchup-${side}-name`);
        expect(s.getByTestId(`timekeep-matchup-${side}-name`)).toHaveTextContent(name);
      }
      // The VS band is decoration: hidden from screen readers, which read the group's TKS-A002 label.
      const vs = s.getByTestId("timekeep-matchup-vs", HIDDEN);
      expect(vs).toHaveTextContent(SHIPPED_COPY.vs);
      expect(vs.props.className).toContain("font-display");
      expect(vs).toHaveStyle({ fontSize: 48 });
      s.getByTestId("timekeep-matchup-slash", HIDDEN);
      expect(s.queryByTestId("timekeep-matchup-vs")).toBeNull();
      expect(s.getByTestId("timekeep-matchup").props.accessible).toBe(true);
      // Left half, right half, then the VS band drawn over the split between them.
      const json = s.toJSON();
      const left = pathTo(json, "timekeep-matchup-left")!;
      const right = pathTo(json, "timekeep-matchup-right")!;
      const band = pathTo(json, "timekeep-matchup-vs")!;
      expect(left.slice(0, -1)).toEqual(right.slice(0, -1));
      expect(left[left.length - 1]).toBeLessThan(right[right.length - 1]);
      expect(band.slice(0, left.length - 1)).toEqual(left.slice(0, -1));
    });

    it("negative: the compact VS plate (the old row) is no longer drawn on the sheet", async () => {
      const s = await open();
      expect(s.queryByTestId("vs-plate")).toBeNull();
      expect(s.queryByTestId("vs-plate-left")).toBeNull();
      expect(s.queryByTestId("vs-plate-left-name")).toBeNull();
      expect(s.queryByTestId("vs-plate-right-name")).toBeNull();
      // The sources agree: no VsPlate import, no compact size on the asked person's sheet.
      const fs = jest.requireActual<typeof import("node:fs")>("node:fs");
      const path = jest.requireActual<typeof import("node:path")>("node:path");
      const text = fs.readFileSync(path.resolve(__dirname, "../../../components/match-flow/crew/timekeep-sheet.tsx"), "utf8");
      expect(text).not.toMatch(/VsPlate|size="compact"/);
    });
  });

  it("frame 1 (consent not current): the consent block with the shipped words, Accept and film, and the must-allow line", async () => {
    mockGetRequest.mockResolvedValue(consentNotCurrent);
    const s = await open();
    s.getByTestId("timekeep-consent");
    s.getByText(AI_CONSENT_COPY.title);
    expect(s.getByTestId("timekeep-consent-body")).toHaveTextContent(AI_CONSENT_COPY.timekeeperBody);
    expect(s.queryByText(AI_CONSENT_COPY.body)).toBeNull();
    expect(s.getByTestId("timekeep-consent-privacy")).toHaveTextContent(AI_CONSENT_COPY.privacyLink);
    expect(s.getByTestId("timekeep-accept")).toHaveTextContent(C["TKS-106"]);
    expect(s.getByTestId("timekeep-must-allow")).toHaveTextContent(C["TKS-107"]);
    expect(s.getByTestId("timekeep-decline")).toHaveTextContent(C["TK-T4"]);
  });

  it("no match length: no length tag", async () => {
    mockGetRequest.mockResolvedValue({ ok: true, data: { ...REQUEST, durationSeconds: null } });
    const s = await open();
    expect(s.queryByTestId("timekeep-minutes")).toBeNull();
  });

  it("stamps opened_at once for a shown request (SEEN), not on every poll", async () => {
    await open();
    expect(mockOpened).toHaveBeenCalledTimes(1);
    expect(mockOpened).toHaveBeenCalledWith(expect.anything(), Q1);
    act(() => jest.advanceTimersByTime(TIMEKEEP_SHEET_POLL_MS * 2));
    await flush();
    expect(mockOpened).toHaveBeenCalledTimes(1);
  });

  it("does not stamp opened_at for a request that is no longer pending", async () => {
    mockGetRequest.mockResolvedValue(withStatus("expired"));
    await open();
    expect(mockOpened).not.toHaveBeenCalled();
  });

  it("a stamp that fails changes nothing on the sheet", async () => {
    mockOpened.mockRejectedValue(new Error("offline"));
    const s = await open();
    s.getByTestId("timekeep-accept");
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("feeds the read's server_now to the shared clock: ANSWER IN counts on the server's clock", async () => {
    // The server's clock is 30 s behind this phone's.
    mockGetRequest.mockResolvedValue({ ok: true, data: { ...REQUEST, serverNow: new Date(NOW - 30_000).toISOString() } });
    const s = await open();
    expect(s.getByTestId("timekeep-answer-in")).toHaveTextContent(C["TK-T5"](132));
  });

  it.each([
    [60_000, "ANSWER IN 2:42"],
    [-60_000, "ANSWER IN 0:42"],
  ])("TK-T5 counts on the server's clock: a phone %i ms off reads %s", async (aheadMs, text) => {
    // The Arena learned this phone's clock runs `aheadMs` ahead of the server's.
    noteServerTime(new Date(NOW - aheadMs).toISOString(), NOW, "roundtrip");
    const s = await open();
    expect(s.getByTestId("timekeep-answer-in")).toHaveTextContent(text);
  });

  it("from a push (the match only): finds the newest request sent to me, then reads it", async () => {
    await open(null);
    expect(mockLatest).toHaveBeenCalledWith(expect.anything(), M1);
    expect(mockGetRequest).toHaveBeenCalledWith(expect.anything(), Q1);
  });

  it("from a push, marks the request it found shown, so the listener never opens it again after the sheet closes", async () => {
    expect(wasTimekeepRequestShown(Q1)).toBe(false);
    await open(null);
    expect(wasTimekeepRequestShown(Q1)).toBe(true);
  });

  it("no request for me on that match: TK-T6 and close", async () => {
    mockLatest.mockResolvedValue({ ok: true, data: null });
    await open(null);
    t6();
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it("a malformed match id (a crafted elorated://match/x/timekeep link): TK-T6 and close, with no read and no retry", async () => {
    render(<TimekeepSheet matchId="x" requestId={null} athleteId="tk-1" />);
    await flush();
    t6();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(TIMEKEEP_SHEET_POLL_MS * 3));
    await flush();
    expect(mockLatest).not.toHaveBeenCalled();
    expect(mockGetRequest).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledTimes(1);
  });

  it("a malformed request param: TK-T6 and close, with no read", async () => {
    await open("not-a-request");
    t6();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(TIMEKEEP_SHEET_POLL_MS));
    await flush();
    expect(mockGetRequest).not.toHaveBeenCalled();
    expect(mockLatest).not.toHaveBeenCalled();
  });

  it("a request that is already over (a lapsed push): TK-T6 and close, Home from a cold start", async () => {
    mockRouter.canGoBack.mockReturnValue(false);
    mockGetRequest.mockResolvedValue(withStatus("expired"));
    await open();
    t6();
    expect(mockRouter.replace).toHaveBeenCalledWith("/");
  });

  it("Accept with consent current seats the timekeeper and opens the match, and records no consent", async () => {
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    expect(mockGive).not.toHaveBeenCalled();
    expect(mockRespond).toHaveBeenCalledWith(expect.anything(), Q1, true);
    expect(mockRouter.replace).toHaveBeenCalledWith(`/match/${M1}`);
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("Accept goes busy at once: a second tap sends nothing more", async () => {
    let resolve: (v: unknown) => void = () => undefined;
    mockRespond.mockReturnValue(new Promise((r) => (resolve = r)));
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    fireEvent.press(s.getByTestId("timekeep-accept"));
    expect(mockRespond).toHaveBeenCalledTimes(1);
    resolve({ ok: true, data: { matchId: M1 } });
    await flush();
  });

  it("Accept and film records the timekeeper consent, then accepts, in one tap", async () => {
    mockGetRequest.mockResolvedValue(consentNotCurrent);
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    expect(mockGive).toHaveBeenCalledWith("timekeeper");
    expect(mockGive.mock.invocationCallOrder[0]).toBeLessThan(mockRespond.mock.invocationCallOrder[0]);
    expect(mockRespond).toHaveBeenCalledWith(expect.anything(), Q1, true);
    expect(mockRouter.replace).toHaveBeenCalledWith(`/match/${M1}`);
    // No second sheet to answer: the consent is in this one.
    expect(s.queryByTestId("ai-consent-sheet")).toBeNull();
  });

  it("a consent that cannot be saved shows the shipped error, sends no accept, and keeps Accept and film", async () => {
    mockGetRequest.mockResolvedValue(consentNotCurrent);
    mockConsent.giveOk = false;
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    expect(s.getByTestId("timekeep-consent-error")).toHaveTextContent(AI_CONSENT_COPY.failed);
    expect(mockRespond).not.toHaveBeenCalled();
    expect(s.getByTestId("timekeep-accept")).toHaveTextContent(C["TKS-106"]);
    mockConsent.giveOk = true;
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    expect(mockRespond).toHaveBeenCalledWith(expect.anything(), Q1, true);
  });

  it("the privacy link opens the policy at section 4 and sends nothing", async () => {
    mockGetRequest.mockResolvedValue(consentNotCurrent);
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-consent-privacy"));
    expect(mockRouter.push).toHaveBeenCalledWith("/legal/privacy?section=4");
    expect(mockRespond).not.toHaveBeenCalled();
    expect(mockGive).not.toHaveBeenCalled();
  });

  it("Decline never needs consent: frame 1's Decline answers with no consent recorded", async () => {
    mockGetRequest.mockResolvedValue(consentNotCurrent);
    const s = await open();
    pastConfirmWindow();
    fireEvent.press(s.getByTestId("timekeep-decline"));
    await flush();
    expect(mockGive).not.toHaveBeenCalled();
    expect(mockRespond).toHaveBeenCalledWith(expect.anything(), Q1, false);
    expect(mockRespond).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it("the server's consent_required backstop: the consent block appears and the next Accept records consent first", async () => {
    mockRespond.mockResolvedValueOnce({ ok: false, error: { code: "CONSENT_REQUIRED", message: "x" } });
    const s = await open();
    expect(s.queryByTestId("timekeep-consent")).toBeNull();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    s.getByTestId("timekeep-consent");
    expect(s.getByTestId("timekeep-accept")).toHaveTextContent(C["TKS-106"]);
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    expect(mockGive).toHaveBeenCalledWith("timekeeper");
    expect(mockRespond).toHaveBeenCalledTimes(2);
  });

  describe("m-11: the consent block is decided when the sheet opens; nothing mounts or unmounts above Accept while it is open", () => {
    const acceptAt = (s: Awaited<ReturnType<typeof open>>) => pathTo(s.toJSON(), "timekeep-accept");
    async function poll() {
      act(() => jest.advanceTimersByTime(TIMEKEEP_SHEET_POLL_MS));
      await flush();
    }

    it("consent given on another device (a poll reads it current): frame 1 stays, Accept keeps its place and its words", async () => {
      mockGetRequest.mockResolvedValue(consentNotCurrent);
      const s = await open();
      const before = acceptAt(s);
      expect(before).not.toBeNull();
      mockGetRequest.mockResolvedValue(pending);
      await poll();
      expect(mockGetRequest).toHaveBeenCalledTimes(2);
      s.getByTestId("timekeep-consent");
      expect(s.getByTestId("timekeep-must-allow")).toHaveTextContent(C["TKS-107"]);
      expect(s.getByTestId("timekeep-accept")).toHaveTextContent(C["TKS-106"]);
      expect(acceptAt(s)).toEqual(before);
    });

    it("consent withdrawn or a new consent version (a poll reads it not current): no block mounts above Accept", async () => {
      const s = await open();
      const before = acceptAt(s);
      mockGetRequest.mockResolvedValue(consentNotCurrent);
      await poll();
      expect(mockGetRequest).toHaveBeenCalledTimes(2);
      expect(s.queryByTestId("timekeep-consent")).toBeNull();
      expect(s.getByTestId("timekeep-accept")).toHaveTextContent(C["TK-T3"]);
      expect(acceptAt(s)).toEqual(before);
    });

    it("the consent this sheet saves never unmounts the block above the busy Accept, nor after an accept with no reply", async () => {
      // Frame 2 at open, then the server's consent_required backstop brings the block (the tap's answer).
      mockRespond.mockResolvedValueOnce({ ok: false, error: { code: "CONSENT_REQUIRED", message: "x" } });
      mockRespond.mockReturnValueOnce(new Promise(() => undefined));
      const s = await open();
      fireEvent.press(s.getByTestId("timekeep-accept"));
      await flush();
      s.getByTestId("timekeep-consent");
      const before = acceptAt(s);
      // Accept and film: the consent is saved, the accept is in flight.
      fireEvent.press(s.getByTestId("timekeep-accept"));
      await flush();
      expect(mockGive).toHaveBeenCalledWith("timekeeper");
      expect(mockRespond).toHaveBeenCalledTimes(2);
      s.getByTestId("timekeep-consent");
      expect(acceptAt(s)).toEqual(before);
      // No reply within the ceiling: Accept is available again, in the same place, with the same words.
      act(() => jest.advanceTimersByTime(SEND_CEILING_MS));
      await flush();
      s.getByTestId("timekeep-consent");
      expect(s.getByTestId("timekeep-accept")).toHaveTextContent(C["TKS-106"]);
      expect(acceptAt(s)).toEqual(before);
    });

    it("negative: a sheet opened after the change takes the new frame (the decision is per open, not sticky)", async () => {
      mockGetRequest.mockResolvedValue(consentNotCurrent);
      const first = await open();
      first.getByTestId("timekeep-consent");
      first.unmount();
      mockGetRequest.mockResolvedValue(pending);
      const second = await open();
      expect(second.queryByTestId("timekeep-consent")).toBeNull();
      expect(second.getByTestId("timekeep-accept")).toHaveTextContent(C["TK-T3"]);
    });

    it("negative: the path check sees a line mounting above Accept (the failed-consent error, acceptable feedback after a tap)", async () => {
      mockGetRequest.mockResolvedValue(consentNotCurrent);
      mockConsent.giveOk = false;
      const s = await open();
      const before = acceptAt(s);
      fireEvent.press(s.getByTestId("timekeep-accept"));
      await flush();
      s.getByTestId("timekeep-consent-error");
      expect(acceptAt(s)).not.toEqual(before);
    });
  });

  it("update_required (this version cannot timekeep): TKS-N10 and close, not TK-T6", async () => {
    mockRespond.mockResolvedValue({ ok: false, error: { code: "UPDATE_REQUIRED", message: "x" } });
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    expect(toast.info).toHaveBeenCalledWith({ text1: C["TKS-N10"].title, description: C["TKS-N10"].body });
    expect(toast.info).not.toHaveBeenCalledWith(C["TK-T6"]);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockReleasePrep).toHaveBeenCalledWith(M1);
  });

  it("an accept with no reply within SEND_CEILING_MS ends busy and keeps the answer available", async () => {
    mockRespond.mockReturnValueOnce(new Promise(() => undefined));
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    act(() => jest.advanceTimersByTime(SEND_CEILING_MS));
    await flush();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    expect(mockRespond).toHaveBeenCalledTimes(2);
  });

  describe("Decline within 2 s of the request showing asks first (anti mis-tap)", () => {
    it("inside the window: an alert, nothing sent until its Decline", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
      const s = await open();
      fireEvent.press(s.getByTestId("timekeep-decline"));
      expect(alert).toHaveBeenCalledTimes(1);
      expect(mockRespond).not.toHaveBeenCalled();
      const [title, , buttons] = alert.mock.calls[0];
      // PM-TKS-88 m-6: the board's "Decline?" (TKS-N18), never the button's TK-T4 as the title.
      expect(title).toBe(C["TKS-N18"]);
      expect(title).not.toBe(C["TK-T4"]);
      expect(buttons?.map((b) => b.text)).toEqual([SHIPPED_COPY.back, C["TK-T4"]]);
      act(() => buttons?.[1].onPress?.());
      await flush();
      expect(mockRespond).toHaveBeenCalledWith(expect.anything(), Q1, false);
      expect(mockRouter.back).toHaveBeenCalledTimes(1);
      alert.mockRestore();
    });

    it("inside the window, Back keeps the sheet and sends nothing", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
      const s = await open();
      fireEvent.press(s.getByTestId("timekeep-decline"));
      const buttons = alert.mock.calls[0][2];
      act(() => buttons?.[0].onPress?.());
      await flush();
      expect(mockRespond).not.toHaveBeenCalled();
      s.getByTestId("timekeep-sheet");
      alert.mockRestore();
    });

    it("after the window: one tap, no alert", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
      const s = await open();
      pastConfirmWindow();
      fireEvent.press(s.getByTestId("timekeep-decline"));
      await flush();
      expect(alert).not.toHaveBeenCalled();
      expect(mockRespond).toHaveBeenCalledWith(expect.anything(), Q1, false);
      alert.mockRestore();
    });

    it("1.9 s in still asks; 2.0 s in does not", async () => {
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
      const s = await open();
      act(() => jest.advanceTimersByTime(DECLINE_CONFIRM_WINDOW_MS - 100));
      fireEvent.press(s.getByTestId("timekeep-decline"));
      expect(alert).toHaveBeenCalledTimes(1);
      act(() => jest.advanceTimersByTime(100));
      fireEvent.press(s.getByTestId("timekeep-decline"));
      await flush();
      expect(alert).toHaveBeenCalledTimes(1);
      expect(mockRespond).toHaveBeenCalledWith(expect.anything(), Q1, false);
      alert.mockRestore();
    });
  });


  it.each(["REQUEST_CLOSED", "NOT_REQUESTED", "TIMEKEEPER_BUSY", "ATHLETE_IN_TIMEKEEPER_MATCH"])("an accept refused %s: TK-T6 and close", async (code) => {
    mockRespond.mockResolvedValue({ ok: false, error: { code, message: "x" } });
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    t6();
    expect(mockRouter.back).toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("a failed send keeps the answer available", async () => {
    mockRespond.mockRejectedValueOnce(new Error("offline"));
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    expect(mockRouter.replace).not.toHaveBeenCalled();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    expect(mockRespond).toHaveBeenCalledTimes(2);
    expect(mockRouter.replace).toHaveBeenCalledWith(`/match/${M1}`);
  });

  it("Decline answers and closes, with no notice", async () => {
    const s = await open();
    pastConfirmWindow();
    fireEvent.press(s.getByTestId("timekeep-decline"));
    await flush();
    expect(mockRespond).toHaveBeenCalledWith(expect.anything(), Q1, false);
    expect(mockRouter.back).toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("withdrawn (its realtime row): TK-T6 and close", async () => {
    await open();
    act(() => mockRowListener?.({ id: Q1, matchId: M1, status: "cancelled", expiresAt: REQUEST.expiresAt }));
    t6();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    // Another request's row changes nothing.
    act(() => mockRowListener?.({ id: "q9", matchId: "M9", status: "cancelled", expiresAt: REQUEST.expiresAt }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it("my own decline's realtime row, arriving before the reply, is not a closed request: no TK-T6, one close", async () => {
    let resolve: (v: unknown) => void = () => undefined;
    mockRespond.mockReturnValue(new Promise((r) => (resolve = r)));
    const s = await open();
    pastConfirmWindow();
    fireEvent.press(s.getByTestId("timekeep-decline"));
    act(() => mockRowListener?.({ id: Q1, matchId: M1, status: "declined", expiresAt: REQUEST.expiresAt }));
    await flush();
    expect(toast.info).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
    resolve({ ok: true, data: { matchId: M1 } });
    await flush();
    expect(mockRespond).toHaveBeenCalledWith(expect.anything(), Q1, false);
    expect(toast.info).not.toHaveBeenCalled();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("my own accept's realtime row is not a closed request", async () => {
    let resolve: (v: unknown) => void = () => undefined;
    mockRespond.mockReturnValue(new Promise((r) => (resolve = r)));
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    act(() => mockRowListener?.({ id: Q1, matchId: M1, status: "accepted", expiresAt: REQUEST.expiresAt }));
    await flush();
    expect(toast.info).not.toHaveBeenCalled();
    expect(mockSeat).not.toHaveBeenCalled();
    resolve({ ok: true, data: { matchId: M1 } });
    await flush();
    expect(mockRouter.replace).toHaveBeenCalledWith(`/match/${M1}`);
    expect(mockRouter.replace).toHaveBeenCalledTimes(1);
  });

  it("lapsed while open (the countdown reaches 0:00): the server's read says expired, TK-T6 and close", async () => {
    // get_timekeeper_request reads a pending request past expires_at as expired, on the server's clock.
    mockGetRequest.mockImplementation(async () => (Date.now() >= Date.parse(REQUEST.expiresAt) ? withStatus("expired") : pending));
    await open();
    act(() => jest.advanceTimersByTime(101_000));
    await flush();
    expect(toast.info).not.toHaveBeenCalled();
    const reads = mockGetRequest.mock.calls.length;
    act(() => jest.advanceTimersByTime(1_000));
    await flush();
    // 0:00 asks the server at once (not at the next 4 s poll).
    expect(mockGetRequest.mock.calls.length).toBe(reads + 1);
    t6();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it("0:00 on a phone whose clock runs ahead: the server still has it open, so the sheet stays until the server says it lapsed", async () => {
    const s = await open();
    act(() => jest.advanceTimersByTime(102_000));
    await flush();
    expect(s.getByTestId("timekeep-answer-in")).toHaveTextContent("ANSWER IN 0:00");
    s.getByTestId("timekeep-accept");
    expect(toast.info).not.toHaveBeenCalled();
    expect(mockRouter.back).not.toHaveBeenCalled();
    mockGetRequest.mockResolvedValue(withStatus("expired"));
    act(() => jest.advanceTimersByTime(TIMEKEEP_SHEET_POLL_MS));
    await flush();
    t6();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it("a read refused NOT_REQUESTED (not sent to me): TK-T6 and close", async () => {
    mockGetRequest.mockResolvedValue({ ok: false, error: { code: "NOT_REQUESTED", message: "x" } });
    await open();
    t6();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it("a read that fails for another reason keeps the sheet; the next poll tries again", async () => {
    const s = await open();
    mockGetRequest.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    act(() => jest.advanceTimersByTime(TIMEKEEP_SHEET_POLL_MS));
    await flush();
    expect(toast.info).not.toHaveBeenCalled();
    s.getByTestId("timekeep-accept");
  });

  it("declined on my other device (the poll sees it): TK-T6 and close", async () => {
    await open();
    mockGetRequest.mockResolvedValue(withStatus("declined"));
    act(() => jest.advanceTimersByTime(TIMEKEEP_SHEET_POLL_MS));
    await flush();
    t6();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockSeat).not.toHaveBeenCalled();
  });

  // Only the asked person can accept (respond_timekeeper_request refuses
  // anyone else): accepted, not by this sheet, means this person accepted it
  // on another device, or before the app was killed (spec 11: the push is the
  // way back to the match).
  describe("accepted, not by this sheet", () => {
    it("reopened from the push after a kill, still seated: on to the match, with no notice", async () => {
      mockGetRequest.mockResolvedValue(withStatus("accepted"));
      mockSeat.mockResolvedValue(seatedOn(M1));
      await open(null);
      expect(mockLatest).toHaveBeenCalledWith(expect.anything(), M1);
      expect(mockSeat).toHaveBeenCalledWith(expect.anything());
      expect(mockRouter.replace).toHaveBeenCalledWith(`/match/${M1}`);
      expect(mockRouter.back).not.toHaveBeenCalled();
      expect(toast.info).not.toHaveBeenCalled();
      // Left once: later polls do nothing more.
      act(() => jest.advanceTimersByTime(TIMEKEEP_SHEET_POLL_MS * 2));
      await flush();
      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
    });

    it("on my other device while the sheet is up (its realtime row), still seated: on to the match, with no notice", async () => {
      mockSeat.mockResolvedValue(seatedOn(M1));
      await open();
      act(() => mockRowListener?.({ id: Q1, matchId: M1, status: "accepted", expiresAt: REQUEST.expiresAt }));
      await flush();
      expect(mockRouter.replace).toHaveBeenCalledWith(`/match/${M1}`);
      expect(mockRouter.back).not.toHaveBeenCalled();
      expect(toast.info).not.toHaveBeenCalled();
    });

    it("on my other device (the poll sees it), still seated: on to the match", async () => {
      mockSeat.mockResolvedValue(seatedOn(M1));
      await open();
      mockGetRequest.mockResolvedValue(withStatus("accepted"));
      act(() => jest.advanceTimersByTime(TIMEKEEP_SHEET_POLL_MS));
      await flush();
      expect(mockRouter.replace).toHaveBeenCalledWith(`/match/${M1}`);
      expect(toast.info).not.toHaveBeenCalled();
    });

    it.each([
      ["no longer seated (left before the start, or the match is over past its edit window)", { ok: true, data: null }],
      ["seated on another match", seatedOn(OTHER_MATCH)],
    ])("from the push, but %s: TK-T6 and close", async (_label, seat) => {
      mockGetRequest.mockResolvedValue(withStatus("accepted"));
      mockSeat.mockResolvedValue(seat);
      await open(null);
      t6();
      expect(mockRouter.back).toHaveBeenCalledTimes(1);
      expect(mockRouter.replace).not.toHaveBeenCalled();
    });

    it("its realtime row, but no longer seated: TK-T6 and close", async () => {
      await open();
      act(() => mockRowListener?.({ id: Q1, matchId: M1, status: "accepted", expiresAt: REQUEST.expiresAt }));
      await flush();
      t6();
      expect(mockRouter.back).toHaveBeenCalledTimes(1);
      expect(mockRouter.replace).not.toHaveBeenCalled();
    });

    it("a seat read that fails keeps the sheet, with no notice; the next poll asks again", async () => {
      mockGetRequest.mockResolvedValue(withStatus("accepted"));
      mockSeat.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN", message: "x" } }).mockResolvedValue(seatedOn(M1));
      await open(null);
      expect(mockRouter.replace).not.toHaveBeenCalled();
      expect(mockRouter.back).not.toHaveBeenCalled();
      expect(toast.info).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(TIMEKEEP_SHEET_POLL_MS));
      await flush();
      expect(mockRouter.replace).toHaveBeenCalledWith(`/match/${M1}`);
    });

    it("under another screen it never pops that screen: it opens the match once it is back on top", async () => {
      mockSeat.mockResolvedValue(seatedOn(M1));
      const s = await open();
      mockFocus.focused = false;
      s.rerender(<TimekeepSheet matchId={M1} requestId={Q1} athleteId="tk-1" />);
      act(() => mockRowListener?.({ id: Q1, matchId: M1, status: "accepted", expiresAt: REQUEST.expiresAt }));
      await flush();
      expect(mockRouter.replace).not.toHaveBeenCalled();
      expect(mockRouter.back).not.toHaveBeenCalled();
      mockFocus.focused = true;
      s.rerender(<TimekeepSheet matchId={M1} requestId={Q1} athleteId="tk-1" />);
      await flush();
      expect(mockRouter.replace).toHaveBeenCalledWith(`/match/${M1}`);
      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
      expect(toast.info).not.toHaveBeenCalled();
    });
  });

  it("under another screen it never pops that screen: it closes with TK-T6 once it is back on top", async () => {
    const s = await open();
    mockFocus.focused = false;
    s.rerender(<TimekeepSheet matchId={M1} requestId={Q1} athleteId="tk-1" />);
    act(() => mockRowListener?.({ id: Q1, matchId: M1, status: "expired", expiresAt: REQUEST.expiresAt }));
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
    mockFocus.focused = true;
    s.rerender(<TimekeepSheet matchId={M1} requestId={Q1} athleteId="tk-1" />);
    t6();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it("marks itself open while it is up (the Arena holds the challenge prompt), and shown", async () => {
    const s = await open();
    expect(isTimekeepSheetOpen()).toBe(true);
    expect(isTimekeepSheetOpenFor(M1)).toBe(true);
    expect(wasTimekeepRequestShown(Q1)).toBe(true);
    s.unmount();
    expect(isTimekeepSheetOpen()).toBe(false);
  });

  it("is never a match screen: the asked person stays in the Arena (no useArenaMatchScreen)", async () => {
    const s = await open();
    expect(isInArenaMatch()).toBe(false);
    s.unmount();
    expect(isInArenaMatch()).toBe(false);
  });

  // Dynamic capture bitrate 16.3 E11 (jits-n2im.33.6, bitrate half): the
  // capture prep starts while the asked person reads the sheet, and is kept
  // only when the sheet hands off to the match.
  describe("capture prep", () => {
    it("starts when a pending request is shown, keyed by the match", async () => {
      await open();
      expect(mockStartPrep).toHaveBeenCalledWith(M1, { matchId: M1 });
      expect(mockReleasePrep).not.toHaveBeenCalled();
    });

    it("not before a request is shown", async () => {
      mockGetRequest.mockReturnValue(new Promise(() => undefined));
      await open();
      expect(mockStartPrep).not.toHaveBeenCalled();
    });

    it("Decline releases it", async () => {
      const s = await open();
      pastConfirmWindow();
    fireEvent.press(s.getByTestId("timekeep-decline"));
      await flush();
      expect(mockReleasePrep).toHaveBeenCalledWith(M1);
    });

    it("a lapsed or withdrawn request (over) releases it", async () => {
      await open();
      act(() => mockRowListener?.({ id: Q1, matchId: M1, status: "cancelled", expiresAt: REQUEST.expiresAt }));
      expect(mockReleasePrep).toHaveBeenCalledWith(M1);
    });

    it("an unmount without a handoff releases it", async () => {
      const s = await open();
      s.unmount();
      expect(mockReleasePrep).toHaveBeenCalledWith(M1);
    });

    it("an accepted answer hands it off: not released, even on unmount", async () => {
      const s = await open();
      fireEvent.press(s.getByTestId("timekeep-accept"));
      await flush();
      expect(mockRouter.replace).toHaveBeenCalledWith(`/match/${M1}`);
      s.unmount();
      expect(mockReleasePrep).not.toHaveBeenCalled();
    });

    it("accepted elsewhere and still seated (on to the match) hands it off too", async () => {
      mockSeat.mockResolvedValue(seatedOn(M1));
      const s = await open();
      act(() => mockRowListener?.({ id: Q1, matchId: M1, status: "accepted", expiresAt: REQUEST.expiresAt }));
      await flush();
      expect(mockRouter.replace).toHaveBeenCalledWith(`/match/${M1}`);
      s.unmount();
      expect(mockReleasePrep).not.toHaveBeenCalled();
    });

    it("the server's consent_required answer does not release it", async () => {
      mockRespond.mockResolvedValueOnce({ ok: false, error: { code: "CONSENT_REQUIRED", message: "x" } });
      const s = await open();
      fireEvent.press(s.getByTestId("timekeep-accept"));
      await flush();
      s.getByTestId("timekeep-consent");
      expect(mockReleasePrep).not.toHaveBeenCalled();
    });
  });
});

describe("product analytics (PostHog event 18)", () => {
  const answered = () => mockTrack.mock.calls.filter(([e]) => e === "timekeeper_request_answered").map(([, p]) => p);

  it("an accepted request sends accepted true with the match id, once", async () => {
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    expect(answered()).toEqual([{ match_id: M1, accepted: true }]);
  });

  it("a declined request sends accepted false", async () => {
    mockGetRequest.mockResolvedValue(consentNotCurrent);
    const s = await open();
    pastConfirmWindow();
    fireEvent.press(s.getByTestId("timekeep-decline"));
    await flush();
    expect(answered()).toEqual([{ match_id: M1, accepted: false }]);
  });

  it("a refused answer sends nothing", async () => {
    mockRespond.mockResolvedValue({ ok: false, error: { code: "UPDATE_REQUIRED", message: "x" } });
    const s = await open();
    fireEvent.press(s.getByTestId("timekeep-accept"));
    await flush();
    expect(answered()).toEqual([]);
  });
});
