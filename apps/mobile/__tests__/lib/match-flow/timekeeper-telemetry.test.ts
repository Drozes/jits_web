/**
 * The three client events of plan section 13 (CONTRACT.md part 2 section 11):
 * one captureMessage each, tags prefixed `tk.` (scrubbed to the athlete id),
 * never throwing into a press. Emission at the named moments is each calling
 * slice's own test (X-12).
 */
const mockCaptureMessage = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({ captureMessage: (...a: unknown[]) => mockCaptureMessage(...a) }));

import {
  FILM_CARD_AT_READY_EVENT,
  TIMEKEEPER_BACKGROUNDED_EVENT,
  TIMEKEEPER_PERMISSION_EVENT,
  logFilmCardAtReady,
  logTimekeeperBackgrounded,
  logTimekeeperPermission,
} from "@/lib/match-flow/timekeeper-telemetry";

beforeEach(() => mockCaptureMessage.mockReset());

describe("timekeeper telemetry", () => {
  it("film card at Ready", () => {
    logFilmCardAtReady({ matchId: "M1", mode: "two_athlete", state: "off_cap" });
    expect(mockCaptureMessage).toHaveBeenCalledWith(FILM_CARD_AT_READY_EVENT, {
      level: "info",
      tags: { "tk.mode": "two_athlete", "tk.card_state": "off_cap" },
      extra: { match_id: "M1" },
    });
  });

  it("the timekeeper's permission answers", () => {
    logTimekeeperPermission({ matchId: "M1", permission: "microphone", result: "denied", surface: "post_accept" });
    expect(mockCaptureMessage).toHaveBeenCalledWith(TIMEKEEPER_PERMISSION_EVENT, {
      level: "info",
      tags: { "tk.permission": "microphone", "tk.result": "denied", "tk.surface": "post_accept" },
      extra: { match_id: "M1" },
    });
  });

  it("a timekeeper's time away, in whole seconds", () => {
    logTimekeeperBackgrounded({ matchId: "M1", phase: "after_start", secondsAway: 31.6 });
    expect(mockCaptureMessage).toHaveBeenCalledWith(TIMEKEEPER_BACKGROUNDED_EVENT, {
      level: "info",
      tags: { "tk.phase": "after_start" },
      extra: { match_id: "M1", seconds_away: 32 },
    });
  });

  it("every tag key carries the tk. prefix", () => {
    logFilmCardAtReady({ matchId: "M1", mode: "timekeeper", state: "on" });
    logTimekeeperPermission({ matchId: "M1", permission: "camera", result: "granted", surface: "faceoff" });
    logTimekeeperBackgrounded({ matchId: "M1", phase: "before_start", secondsAway: 5 });
    for (const [, opts] of mockCaptureMessage.mock.calls) {
      for (const key of Object.keys((opts as { tags: Record<string, string> }).tags)) expect(key.startsWith("tk.")).toBe(true);
    }
  });

  it("never throws into a press", () => {
    mockCaptureMessage.mockImplementation(() => {
      throw new Error("sentry down");
    });
    expect(() => logFilmCardAtReady({ matchId: "M1", mode: "timekeeper", state: "on" })).not.toThrow();
  });
});
