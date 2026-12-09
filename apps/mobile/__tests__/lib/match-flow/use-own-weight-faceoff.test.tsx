/**
 * `useOwnWeightFaceoff` on its own (slice B; plan 5.3, 5.4 C4, R4-02):
 *  - the cleared ready: one haptic, the sound only with the audio capability,
 *    never for an edit while I was not ready (negative);
 *  - Ready waits for the recording intent, but never longer than
 *    INTENT_WAIT_MS (Ready never waits on the card);
 *  - a refusal the screen cannot explain says the shipped title and the
 *    guidance, never the server's text (M-R4);
 *  - the presses are busy at once and one at a time.
 */
import { act, renderHook } from "@testing-library/react-native";
import type { MatchDetails } from "@jits/shared/api/queries";
import type { TimekeeperMatchState } from "@jits/shared/api/timekeeper";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/error-tracking/sentry", () => ({ captureMessage: jest.fn() }));
const mockHaptic = jest.fn();
jest.mock("@/lib/motion", () => ({ haptics: { timeWarning: () => mockHaptic("timeWarning") } }));
const mockIntent = jest.fn();
jest.mock("@/lib/match-flow/recording-intent", () => ({ persistRecordingIntent: (...a: unknown[]) => mockIntent(...a) }));
const mockMarkReady = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  markReady: (...a: unknown[]) => mockMarkReady(...a),
  getTimekeeperMatchState: jest.fn(async () => ({ ok: true, data: null })),
}));

import { toast } from "@/components/ui/toast";
import { deriveMatchRoles } from "@/lib/match-flow/match-roles";
import { INTENT_WAIT_MS, newer, useOwnWeightFaceoff, type OwnWeightFaceoffParams } from "@/lib/match-flow/use-own-weight-faceoff";
import { getTimekeeperMatchState } from "@jits/shared/api/timekeeper";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";
import { SHIPPED_COPY, TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { TK_STATE_ADDITIONS } from "../../support/timekeeper-state-additions";

const p = (id: string) => ({ athlete_id: id, display_name: id, current_elo: null, current_weight: null, profile_photo_url: null, role: "competitor", outcome: null, elo_before: null, elo_after: null, elo_delta: null, weight_division_gap: null });
const match = { id: "M1", participants: [p("me"), p("opp")], challenger_id: "me", own_weight_only: true } as unknown as MatchDetails;
const roles = deriveMatchRoles(match, "me")!;

let seq = 1;
function st(ready: string[], oppEditAt: string | null = null): TimekeeperMatchState {
  return {
    ...TK_STATE_ADDITIONS,
    mode: "two_athlete",
    readAt: seq++,
    ready: ready.map((athleteId) => ({ athleteId, readyAt: "2026-12-05T12:00:00Z" })),
    weights: [
      { athleteId: "me", weight: 172.5 },
      { athleteId: "opp", weight: 171.38 },
    ],
    weightUpdates: oppEditAt ? [{ athleteId: "opp", at: oppEditAt, source: "reweigh" }] : [],
    startBlockers: [],
  } as unknown as TimekeeperMatchState;
}

function mount(first: TimekeeperMatchState, extra: Partial<OwnWeightFaceoffParams> = {}) {
  return renderHook((s: TimekeeperMatchState) =>
    useOwnWeightFaceoff({ active: true, flow: { match, roles, tkState: s }, matchId: "M1", meId: "me", opponentId: "opp", sendHint: jest.fn(), ...extra }), {
    initialProps: first,
  });
}

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIntent.mockResolvedValue(undefined);
});

describe("the cleared ready (C4)", () => {
  it("one haptic; no sound without the audio capability", async () => {
    const h = mount(st(["me"]));
    await flush();
    h.rerender(st([], "2026-12-05T12:01:00Z"));
    await flush();
    expect(h.result.current.cleared).toBe(true);
    expect(h.result.current.updated).toBe(true);
    expect(mockHaptic).toHaveBeenCalledTimes(1);
    h.rerender(st([], "2026-12-05T12:01:00Z"));
    await flush();
    expect(mockHaptic).toHaveBeenCalledTimes(1);
  });

  it("the sound plays only when the capability gives one", async () => {
    const sound = jest.fn();
    const h = mount(st(["me"]), { playClearedSound: sound });
    await flush();
    h.rerender(st([], "2026-12-05T12:01:00Z"));
    await flush();
    expect(sound).toHaveBeenCalledTimes(1);
  });

  it("negative: an edit while I was not ready shows UPDATED but clears nothing and buzzes nothing", async () => {
    const h = mount(st([]));
    await flush();
    h.rerender(st([], "2026-12-05T12:01:00Z"));
    await flush();
    expect(h.result.current.updated).toBe(true);
    expect(h.result.current.cleared).toBe(false);
    expect(mockHaptic).not.toHaveBeenCalled();
  });

  it("negative: the edit already in hand when the face-off opened is not news", async () => {
    const h = mount(st([], "2026-12-05T11:59:00Z"));
    await flush();
    expect(h.result.current.updated).toBe(false);
  });
});

describe("Ready", () => {
  it("writes the intent first and never waits on it longer than INTENT_WAIT_MS", async () => {
    jest.useFakeTimers();
    try {
      mockIntent.mockReturnValue(new Promise(() => undefined));
      mockMarkReady.mockImplementation(async () => ({ ok: true, data: st(["me"]) }));
      const h = mount(st([]));
      await flush();
      act(() => {
        void h.result.current.ready();
      });
      expect(h.result.current.busy).toBe("ready");
      await flush();
      expect(mockIntent).toHaveBeenCalledWith("me", "M1", false);
      expect(mockMarkReady).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(INTENT_WAIT_MS);
      });
      await flush();
      expect(mockMarkReady).toHaveBeenCalledWith({ tag: "client" }, "M1", 171.38);
    } finally {
      jest.useRealTimers();
    }
  });

  it("a second press while one is in flight does nothing", async () => {
    let resolve: (v: unknown) => void = () => undefined;
    mockMarkReady.mockReturnValue(new Promise((r) => (resolve = r)));
    const h = mount(st([]));
    await flush();
    act(() => {
      void h.result.current.ready();
      void h.result.current.ready();
    });
    await flush();
    expect(mockMarkReady).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ ok: true, data: st(["me"]) }));
  });

  it("an unexplained refusal: TKS-N43 and the guidance, never the server's text (M-R4; PM-TKS-88 m-3)", async () => {
    mockMarkReady.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "server words" } });
    const h = mount(st([]));
    await flush();
    await act(async () => {
      await h.result.current.ready();
    });
    expect(toast.error).toHaveBeenCalledWith({ text1: TIMEKEEPER_COPY["TKS-N43"], description: SHIPPED_COPY.checkConnection });
    // Negative: never the legacy check plate's title, never the server's text.
    expect(JSON.stringify((toast.error as jest.Mock).mock.calls)).not.toContain(SHIPPED_COPY.couldNotSaveCheck);
    expect(JSON.stringify((toast.error as jest.Mock).mock.calls)).not.toMatch(/server words/);
  });
});

/**
 * REVIEW-HOLISTIC-MOBILE MAJOR-2 (PM-TKS-93): a stale refusal's re-read is bounded by SEND_CEILING_MS, and Ready
 * waits only until any state that landed after the refusal, whichever source delivers it (the wizard's poll here).
 */
describe("MAJOR-2: the stale re-read never latches Ready for good", () => {
  const mockRead = getTimekeeperMatchState as jest.Mock;
  const NEVER = () => new Promise<never>(() => {});
  afterEach(() => {
    mockRead.mockImplementation(async () => ({ ok: true, data: null }));
    jest.useRealTimers();
  });

  it("the re-read never answers: a newer poll state ends the wait at once", async () => {
    jest.useFakeTimers();
    mockRead.mockImplementation(NEVER);
    const h = mount(st([]));
    await flush();
    act(() => h.result.current.staleRefusal());
    await flush();
    expect(h.result.current.rereading).toBe(true);
    // Negative: the same state again (it landed before the refusal) does not end the wait.
    const before = h.result.current.state!;
    h.rerender(before);
    await flush();
    expect(h.result.current.rereading).toBe(true);
    // The wizard's poll lands a state after the refusal: Ready is free again.
    h.rerender({ ...st([]), readAt: Date.now() + 1 });
    await flush();
    expect(h.result.current.rereading).toBe(false);
  });

  it("the re-read never answers and no poll lands: the wait ends at the ceiling", async () => {
    jest.useFakeTimers();
    mockRead.mockImplementation(NEVER);
    const h = mount(st([]));
    await flush();
    act(() => h.result.current.staleRefusal());
    await flush();
    await act(async () => {
      jest.advanceTimersByTime(SEND_CEILING_MS - 1);
    });
    await flush();
    expect(h.result.current.rereading).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    await flush();
    expect(h.result.current.rereading).toBe(false);
  });

  it("negative: a re-read that answers ends the wait with its state, as shipped", async () => {
    const fresh = { ...st(["opp"]), readAt: Date.now() + 10_000 };
    mockRead.mockImplementation(async () => ({ ok: true, data: fresh }));
    const h = mount(st([]));
    await flush();
    act(() => h.result.current.staleRefusal());
    await flush();
    expect(h.result.current.rereading).toBe(false);
    expect(h.result.current.opponentReady).toBe(true);
  });
});

/**
 * REVIEW-HOLISTIC-MOBILE MINOR-1 (PM-TKS-93): two sources feed the face-off, so the fresher document is the later
 * server read (`serverNow`) when both carry one; the landing time only without it.
 */
describe("MINOR-1: the fresher state is the later server read", () => {
  const at = (serverNow: string | null, readAt: number) => ({ ...st([]), serverNow, readAt }) as TimekeeperMatchState;

  it("a poll that landed later but was read on the server earlier never replaces a press's reply", () => {
    const pressReply = at("2026-12-05T12:00:05.000Z", 100);
    const latePoll = at("2026-12-05T12:00:04.000Z", 200);
    expect(newer(pressReply, latePoll)).toBe(pressReply);
    expect(newer(latePoll, pressReply)).toBe(pressReply);
  });

  it("negative: without a server time on either side, the landing time decides (as before)", () => {
    const a = at(null, 100);
    const b = at("2026-12-05T12:00:04.000Z", 200);
    expect(newer(a, b)).toBe(b);
    expect(newer(b, a)).toBe(b);
    expect(newer(at(null, 300), at(null, 200))?.readAt).toBe(300);
  });

  it("through the hook: the press reply stays on screen when an older poll lands after it", async () => {
    const reply = { ...at("2026-12-05T12:00:05.000Z", Date.now()), ready: [{ athleteId: "me", readyAt: "2026-12-05T12:00:05Z" }] };
    mockMarkReady.mockImplementation(async () => ({ ok: true, data: reply }));
    const h = mount(at("2026-12-05T12:00:00.000Z", 1));
    await flush();
    await act(async () => {
      await h.result.current.ready();
    });
    await flush();
    expect(h.result.current.meReady).toBe(true);
    // The poll was read on the server before Ready committed, and lands after the reply.
    h.rerender({ ...at("2026-12-05T12:00:04.000Z", Date.now() + 5_000), ready: [] });
    await flush();
    expect(h.result.current.meReady).toBe(true);
  });
});
