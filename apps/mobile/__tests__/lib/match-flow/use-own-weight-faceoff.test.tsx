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
import { INTENT_WAIT_MS, useOwnWeightFaceoff, type OwnWeightFaceoffParams } from "@/lib/match-flow/use-own-weight-faceoff";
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
