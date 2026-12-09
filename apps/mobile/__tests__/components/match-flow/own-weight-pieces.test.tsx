/**
 * Slice B's own-weight pieces one by one (P-TKS-01 frame 2b, P-TKS-03 frames
 * 1b, 1c, 2c and 6, P-TKS-04 frame 7):
 *  - the edit sheet: Save from the finder, WEIGHT LOCKED with no edits left
 *    or on `weight_edit_limit`, the big change both ways, Fix it;
 *  - the NO CONTEST screen: the line per role and outcome, the three rows,
 *    Back to Arena through exitMatchTo;
 *  - the race strip on the live screen, only after a lost race;
 *  - the film card: the first ON runs the setup (consent sheet, then the
 *    prompts), the low-space alert inside the card with a solid amber rule,
 *    the two-athlete reason at the cap;
 *  - the one-time filming setup's outcomes.
 */
import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, renderHook, within } from "@testing-library/react-native";

jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: mockDismissTo, push: jest.fn(), back: jest.fn() }) }));
const mockReweigh = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  reweighOwnWeight: (...a: unknown[]) => mockReweigh(...a),
}));
const mockRecorder = { permission: { granted: false, canAskAgain: true } as { granted: boolean; canAskAgain: boolean } | null, requestPermission: jest.fn(), state: "idle" };
jest.mock("@/components/match-flow/match-recorder-context", () => ({ useMatchRecorder: () => mockRecorder }));
const mockGiveConsent = jest.fn();
jest.mock("@/lib/moderation/ai-consent", () => ({
  ...jest.requireActual("@/lib/moderation/ai-consent"),
  giveAiConsent: () => mockGiveConsent(),
}));

import type { WeightFlagView } from "@jits/shared/api/timekeeper";
import { toast } from "@/components/ui/toast";
import { OwnWeightEditSheet } from "@/components/match-flow/faceoff/own-weight-edit-sheet";
import { WeightDisputeNoContest } from "@/components/match-flow/faceoff/weight-dispute-no-contest";
import { OwnWeightRaceStrip } from "@/components/match-flow/faceoff/own-weight-race-strip";
import { OwnWeightFilmCard } from "@/components/match-flow/faceoff/own-weight-film-card";
import { TIMEKEEPER_COPY as C, SHIPPED_COPY } from "@/lib/match-flow/timekeeper-copy";
import { MatchSyncProvider } from "@/lib/match-flow/match-sync-context";
import { deriveMatchRoles, type MatchAthleteView } from "@/lib/match-flow/match-roles";
import { __resetRaceLostForTests, noteRaceLost } from "@/lib/match-flow/own-weight-race";
import { __resetFilmCardStoreForTests, entryOf, patchFilmCard } from "@/lib/match-flow/own-weight-film-store";
import { useFilmingSetup } from "@/lib/moderation/use-filming-setup";
import { __resetAiConsentForTests } from "@/lib/moderation/ai-consent";
import { AI_CONSENT_COPY } from "@/lib/moderation/moderation-copy";
import { lowSpaceText } from "@/lib/video/recording-space";
import type { MatchDetails } from "@jits/shared/api/queries";

const p = (id: string, name: string) => ({
  athlete_id: id,
  display_name: name,
  current_elo: 1500,
  current_weight: 170,
  profile_photo_url: null,
  role: "competitor",
  outcome: null,
  elo_before: null,
  elo_after: null,
  elo_delta: null,
  weight_division_gap: null,
});
const roles = deriveMatchRoles({ id: "M1", participants: [p("me", "Mina Reyes"), p("opp", "Dan Okafor")], challenger_id: "me" } as unknown as MatchDetails, "me")!;
const ME = roles.me as MatchAthleteView;
const OPP = roles.opponent as MatchAthleteView;

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  __resetRaceLostForTests();
  __resetFilmCardStoreForTests();
  mockRecorder.permission = { granted: false, canAskAgain: true };
  __resetAiConsentForTests({ athleteId: "me", consentAt: null, known: true });
});

describe("the own-weight edit sheet", () => {
  const sheet = (o: Partial<React.ComponentProps<typeof OwnWeightEditSheet>> = {}) => (
    <OwnWeightEditSheet
      visible
      matchId="M1"
      origin="finder"
      currentLbs={172.5}
      opponentWeightSeen={171.38}
      opponentName="D. Okafor"
      editsLeft={2}
      onSaved={jest.fn()}
      onClose={jest.fn()}
      {...o}
    />
  );

  it("the field (frame 2b) with Save from the finder; a small change saves this match's weight at once", async () => {
    const onSaved = jest.fn();
    mockReweigh.mockResolvedValue({ ok: true, data: { readAt: 1 } });
    const s = render(sheet({ onSaved }));
    s.getByText(C["TKS-041"]);
    s.getByText(C["TKS-042"]({ athleteB: "D. Okafor" }));
    s.getByText(C["TKS-043"]);
    expect(s.getByTestId("own-weight-edit-save").props.accessibilityLabel).toBe(C["TKS-A077"]);
    fireEvent.changeText(s.getByTestId("own-weight-edit-input"), "171.0");
    fireEvent.press(s.getByTestId("own-weight-edit-save"));
    await flush();
    expect(mockReweigh).toHaveBeenCalledWith({ tag: "client" }, "M1", 171);
    expect(onSaved).toHaveBeenCalled();
  });

  it("PM-TKS-88 m-3, m-5: from the face-off the button is TKS-N44; a failed save says TKS-N43, never the check plate's title", async () => {
    mockReweigh.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "server words" } });
    const s = render(sheet({ origin: "faceoff" }));
    expect(s.getByTestId("own-weight-edit-save").props.accessibilityLabel).toBe(C["TKS-N44"]);
    fireEvent.changeText(s.getByTestId("own-weight-edit-input"), "171.0");
    fireEvent.press(s.getByTestId("own-weight-edit-save"));
    await flush();
    expect(toast.error).toHaveBeenCalledWith({ text1: C["TKS-N43"], description: "Check your connection and try again." });
    expect(JSON.stringify((toast.error as jest.Mock).mock.calls)).not.toMatch(/Couldn't save your check|server words/);
  });

  it("an upward big change asks with the 'more' wording; Fix it goes back", async () => {
    const s = render(sheet());
    fireEvent.changeText(s.getByTestId("own-weight-edit-input"), "180");
    fireEvent.press(s.getByTestId("own-weight-edit-save"));
    s.getByText(C["TKS-N05"]({ from: "172.5", to: "180.0", d: "7.5" }));
    s.getByText(C["TKS-047"]({ w: "180.0" }));
    fireEvent.press(s.getByTestId("own-weight-edit-fix"));
    s.getByTestId("own-weight-edit-field");
    expect(mockReweigh).not.toHaveBeenCalled();
  });

  it("VISUAL-CONFORMANCE m-3, m-5: the edit sheet's kickers are mono caps in amber over a 3 pt amber left rule", () => {
    const locked = render(sheet({ editsLeft: 0 }));
    const kicker = locked.getByTestId("own-weight-edit-locked-kicker");
    expect(kicker.props.children).toBe(C["TKS-153"].toUpperCase());
    expect(String(kicker.props.className)).toMatch(/font-mono/);
    expect(String(kicker.props.className)).not.toMatch(/font-body/);
    locked.unmount();
    const big = render(sheet());
    fireEvent.changeText(big.getByTestId("own-weight-edit-input"), "180");
    fireEvent.press(big.getByTestId("own-weight-edit-save"));
    const bigKicker = big.getByTestId("own-weight-edit-big-kicker");
    expect(bigKicker.props.children).toBe(C["TKS-045"].toUpperCase());
    expect(String(bigKicker.props.className)).toMatch(/font-mono/);
  });

  it("no edits left (B-40): WEIGHT LOCKED instead of the field", () => {
    const onClose = jest.fn();
    const s = render(sheet({ editsLeft: 0, onClose }));
    s.getByText(C["TKS-153"]);
    s.getByText(C["TKS-154"]);
    s.getByText(C["TKS-155"]({ weightA: "172.5" }));
    expect(s.queryByTestId("own-weight-edit-input")).toBeNull();
    fireEvent.press(s.getByTestId("own-weight-edit-back"));
    expect(onClose).toHaveBeenCalled();
  });

  it("a weight_edit_limit refusal shows WEIGHT LOCKED, writes nothing else, and toasts nothing", async () => {
    mockReweigh.mockResolvedValue({ ok: false, error: { code: "WEIGHT_EDIT_LIMIT", message: "x" } });
    const s = render(sheet());
    fireEvent.changeText(s.getByTestId("own-weight-edit-input"), "171");
    fireEvent.press(s.getByTestId("own-weight-edit-save"));
    await flush();
    s.getByTestId("own-weight-edit-locked");
    expect(toast.error).not.toHaveBeenCalled();
  });

  /** REVIEW-HOLISTIC-MOBILE MINOR-4 (PM-TKS-93): the finder's refusals mapped as the face-off maps them. */
  const inSync = (el: React.ReactElement, reconcileNow: jest.Mock) => (
    <MatchSyncProvider value={{ onChannelStatus: jest.fn(), reconcileNow, markExiting: jest.fn(), subscribeSnapshot: () => () => undefined }}>{el}</MatchSyncProvider>
  );
  const saveRefused = async (code: string) => {
    mockReweigh.mockResolvedValue({ ok: false, error: { code, message: "server words" } });
    const onClose = jest.fn();
    const reconcileNow = jest.fn();
    const s = render(inSync(sheet({ onClose }), reconcileNow));
    fireEvent.changeText(s.getByTestId("own-weight-edit-input"), "171");
    fireEvent.press(s.getByTestId("own-weight-edit-save"));
    await flush();
    return { s, onClose, reconcileNow };
  };

  it("MINOR-4: the opponent's flag says Match on hold (the face-off's toast), closes the sheet and re-reads", async () => {
    const { onClose, reconcileNow } = await saveRefused("WEIGHT_FLAGGED");
    expect(toast.info).toHaveBeenCalledWith({ text1: SHIPPED_COPY.matchOnHold });
    expect(toast.error).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(reconcileNow).toHaveBeenCalled();
  });

  it.each(["MATCH_STARTED", "MATCH_NOT_PENDING", "NOT_PARTICIPANT"])("MINOR-4: %s (the match moved on) closes the sheet and re-reads, with no connection toast", async (code) => {
    const { onClose, reconcileNow } = await saveRefused(code);
    expect(toast.error).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(reconcileNow).toHaveBeenCalled();
  });

  it("negative (MINOR-4): an unknown refusal still says check your connection, keeps the sheet open and never shows the server's words", async () => {
    const { onClose, reconcileNow } = await saveRefused("UNKNOWN");
    expect(toast.error).toHaveBeenCalledWith({ text1: C["TKS-N43"], description: SHIPPED_COPY.checkConnection });
    expect(JSON.stringify((toast.error as jest.Mock).mock.calls)).not.toContain("server words");
    expect(onClose).not.toHaveBeenCalled();
    expect(reconcileNow).not.toHaveBeenCalled();
  });

  it("an invalid weight cannot be saved (negative)", () => {
    const s = render(sheet());
    fireEvent.changeText(s.getByTestId("own-weight-edit-input"), "0");
    expect(s.getByTestId("own-weight-edit-save").props.accessibilityState.disabled).toBe(true);
  });
});

describe("the NO CONTEST screen (P-TKS-04 frame 7)", () => {
  const flag = (o: Partial<WeightFlagView>): WeightFlagView => ({
    status: "closed",
    flaggerId: null,
    subjectId: null,
    openedAt: null,
    answerBy: null,
    answeredAt: null,
    answer: null,
    decideBy: null,
    before: null,
    after: null,
    myFlagUsed: false,
    cancelAllowed: true,
    outcome: null,
    ...o,
  });
  const screen = (f: WeightFlagView | null) =>
    render(<WeightDisputeNoContest matchId="M1" me={ME} opponent={OPP} flag={f} exitHref="/arena" exitLabel="Back to Arena" />);

  it("the flagged athlete after a re-weigh: never against them; the rows; Back to Arena", () => {
    const s = screen(flag({ flaggerId: "opp", subjectId: "me", outcome: "cancelled", answer: "reweighed" }));
    s.getByText("MATCH OVER");
    s.getByText("No contest");
    s.getByText("Match cancelled");
    s.getByText("D. Okafor cancelled after your re-weigh. This doesn't count against you.");
    for (const id of ["TKS-216", "TKS-217", "TKS-219", "TKS-220", "TKS-221"] as const) s.getByText(C[id]);
    s.getByText("RATING");
    fireEvent.press(s.getByTestId("weight-dispute-exit"));
    expect(mockDismissTo).toHaveBeenCalledWith("/arena");
  });

  it("the flagger after a re-weigh, and after the no-answer card (PM-TKS-40)", () => {
    screen(flag({ flaggerId: "me", subjectId: "opp", outcome: "cancelled", answer: "reweighed" })).getByText(C["TKS-V11"]({ athleteB: "D. Okafor" }));
    screen(flag({ flaggerId: "me", subjectId: "opp", outcome: "cancelled_no_answer" })).getByText(C["TKS-N16"]({ athleteB: "D. Okafor" }));
    screen(flag({ flaggerId: "opp", subjectId: "me", outcome: "cancelled_no_answer" })).getByText(C["TKS-N17"]({ athleteA: "D. Okafor" }));
  });

  it("the neutral lapse on both phones (TA-S31), and a read without the flag", () => {
    screen(flag({ flaggerId: "me", subjectId: "opp", outcome: "no_answer" })).getByText(C["TKS-N03"]);
    screen(null).getByText(C["TKS-N03"]);
  });
});

describe("the race strip (P-TKS-03 frame 6)", () => {
  it("nothing without a lost race; the two lines after one", () => {
    const s = render(<OwnWeightRaceStrip matchId="M1" opponentShortName="D. Okafor" />);
    expect(s.queryByTestId("own-weight-race-strip")).toBeNull();
    act(() => noteRaceLost("M1", { myWeight: 172.5 }));
    s.getByText(C["TKS-171"]);
    s.getByText(C["TKS-172"]({ weightA: "172.5", athleteB: "D. Okafor" }));
  });
});

describe("the film card", () => {
  const card = (mode: "timekeeper" | "two_athlete" = "two_athlete") => (
    <OwnWeightFilmCard matchId="M1" athleteId="me" mode={mode} opponentName="D. Okafor" opponentRecording={null} />
  );

  it("first time (frame 1b): the lines; one tap opens 'Before you film', Allow then the prompts, then ON", async () => {
    patchFilmCard("M1", { state: "off_first_time", settled: true });
    mockGiveConsent.mockImplementation(async () => {
      __resetAiConsentForTests({ athleteId: "me", consentAt: "2026-10-14T12:00:00Z", known: true });
      return true;
    });
    mockRecorder.requestPermission.mockImplementation(async () => {
      mockRecorder.permission = { granted: true, canAskAgain: true };
    });
    const s = render(card());
    s.getByText(C["TKS-143"]);
    s.getByText(C["TKS-144"]);
    fireEvent(s.getByTestId("own-weight-film-switch"), "valueChange", true);
    await flush();
    s.getByText(AI_CONSENT_COPY.allow);
    fireEvent.press(s.getByTestId("ai-consent-allow"));
    await flush();
    s.rerender(card());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 120));
    });
    expect(mockRecorder.requestPermission).toHaveBeenCalledTimes(1);
    expect(entryOf("M1").choice).toBe(true);
  });

  it("low space (frame 1c): the shipped alert inside the card, a solid amber rule, never dashed", () => {
    patchFilmCard("M1", { state: "off_low_space", lowSpace: { gbToFree: 0.3 }, settled: true });
    const s = render(card());
    const alert = s.getByTestId("own-weight-low-space");
    within(alert).getByText(lowSpaceText(0.3));
    expect(lowSpaceText(0.3)).toBe("Not enough space on this phone to record. Free up 0.3 GB.");
    expect(alert.props.style.borderStyle).toBeUndefined();
  });

  it("at the cap in a two-athlete match: the state line and the no-timekeeper reason, no switch", () => {
    patchFilmCard("M1", { state: "off_cap", settled: true });
    const s = render(card("two_athlete"));
    s.getByText(C["TKS-146"]);
    s.getByText(C["TKS-N01"]);
    expect(s.queryByText(C["TKS-147"])).toBeNull();
    expect(s.queryByTestId("own-weight-film-switch")).toBeNull();
  });
});

describe("the one-time filming setup", () => {
  it("consent and permission present: nothing needed, done at once", async () => {
    __resetAiConsentForTests({ athleteId: "me", consentAt: "2026-10-14T12:00:00Z", known: true });
    mockRecorder.permission = { granted: true, canAskAgain: true };
    const { result } = renderHook(() => useFilmingSetup("me"));
    expect(result.current.needed).toBe(false);
    let out: string | undefined;
    await act(async () => {
      out = await result.current.run();
    });
    expect(out).toBe("done");
    expect(mockRecorder.requestPermission).not.toHaveBeenCalled();
  });

  it("Not now: declined, the shipped note, no prompt", async () => {
    const { result } = renderHook(() => useFilmingSetup("me"));
    let pending: Promise<string> | undefined;
    act(() => {
      pending = result.current.run();
    });
    expect(result.current.sheet.visible).toBe(true);
    act(() => result.current.sheet.onNotNow());
    await act(async () => {
      expect(await pending).toBe("declined");
    });
    expect(toast.info).toHaveBeenCalledWith(AI_CONSENT_COPY.declinedNote);
    expect(mockRecorder.requestPermission).not.toHaveBeenCalled();
  });

  it("consent given, the camera denied: camera_denied", async () => {
    __resetAiConsentForTests({ athleteId: "me", consentAt: "2026-10-14T12:00:00Z", known: true });
    mockRecorder.requestPermission.mockImplementation(async () => {
      mockRecorder.permission = { granted: false, canAskAgain: false };
    });
    const { result } = renderHook(() => useFilmingSetup("me"));
    let out: string | undefined;
    await act(async () => {
      out = await result.current.run();
    });
    expect(out).toBe("camera_denied");
  });
});
