/**
 * The step renderer's own-weight seams (timekeeper mode, simplified; CONTRACT.md
 * part 2 sections 5.2, 6.4, 6.6 and 7): an athlete on the own-weight rules
 * gets slice B's `OwnWeightFaceoffBody` on the face-off (mode from the match),
 * a legacy athlete the shipped `FaceoffBody`; an athlete's `summary` on a
 * cancelled match is the weight-dispute NO CONTEST screen; `LiveStage` gets
 * the countdown's length through the live seams (3 for legacy and timekeeper
 * mode, the server's or the starter's value for an own-weight two-athlete
 * match); the verdict gets its payoff rule. Every step is a probe.
 */
import * as React from "react";
import { render } from "@testing-library/react-native";
import type { MatchDetails } from "@jits/shared/api/queries";
import type { TimekeeperMatchState } from "@jits/shared/api/timekeeper";

jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));

const mockProps: Record<string, Record<string, unknown>> = {};
function mockProbe(name: string) {
  return (props: Record<string, unknown>) => {
    mockProps[name] = props;
    const RN = require("react-native");
    const R = require("react");
    return R.createElement(RN.View, { testID: `probe-${name}` });
  };
}
jest.mock("@/components/match-flow/countdown/live-stage", () => ({ LiveStage: mockProbe("live") }));
jest.mock("@/components/match-flow/steps/result-step", () => ({ ResultStep: mockProbe("result") }));
jest.mock("@/components/match-flow/steps/confirm-step", () => ({ ConfirmStep: mockProbe("confirm") }));
jest.mock("@/components/match-flow/steps/end-step", () => ({ EndStep: mockProbe("end") }));
jest.mock("@/components/match-flow/faceoff/faceoff-body", () => ({ FaceoffBody: mockProbe("faceoff") }));
jest.mock("@/components/match-flow/faceoff/own-weight-faceoff", () => ({ OwnWeightFaceoffBody: mockProbe("own-weight") }));
jest.mock("@/components/match-flow/faceoff/weight-dispute-no-contest", () => ({ WeightDisputeNoContest: mockProbe("no-contest") }));
jest.mock("@/components/match-flow/verdict/verdict-step", () => ({ VerdictStep: mockProbe("verdict") }));
jest.mock("@/components/match-flow/crew/crew-step", () => ({ CrewStep: mockProbe("crew") }));
jest.mock("@/components/match-flow/faceoff/faceoff-timekeeper", () => ({ FaceoffTimekeeper: mockProbe("faceoff-timekeeper") }));
jest.mock("@/components/match-flow/steps/timekeeper-done", () => ({ TimekeeperDone: mockProbe("timekeeper-done") }));
jest.mock("@/components/match-flow/match-upload-line", () => ({ MatchUploadLine: () => null }));
jest.mock("@/components/match-flow/match-recorder-context", () => ({ useMatchRecorder: () => ({ state: "idle" }) }));
jest.mock("@/lib/video/match-upload-store", () => ({ useMatchUpload: () => null }));

import { MatchStepRenderer } from "@/components/match-flow/match-step-renderer";
import { MatchFlowProvider } from "@/lib/match-flow/match-flow-context";
import { deriveMatchRoles } from "@/lib/match-flow/match-roles";
import type { MatchStep } from "@/lib/match-flow/step-router";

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
  elo_delta: 0,
  weight_division_gap: null,
});

type Kind = "legacy" | "own" | "tk";
function matchOf(kind: Kind, status: string, cancelReason: string | null = null): MatchDetails {
  return {
    id: "M1",
    status,
    cancel_reason: cancelReason,
    participants: [p("me", "Mina Park"), p("opp", "Demo Okafor")],
    challenger_id: "opp",
    own_weight_only: kind === "own",
    ...(kind === "tk"
      ? {
          requires_timekeeper: true,
          tk_weight_check_required: false,
          timekeeper_id: "tk",
          timekeeper: { id: "tk", display_name: "Jo Cruz", profile_photo_url: null },
        }
      : {}),
  } as unknown as MatchDetails;
}

const FLAG = { status: "cancelled", flaggerId: "opp", subjectId: "me" };
const STATE = (o: Partial<TimekeeperMatchState> = {}) =>
  ({ ready: [], startBlockers: [], weights: [], presence: "online", timeoutAt: null, ...o }) as unknown as TimekeeperMatchState;

function renderAs(
  kind: Kind,
  step: MatchStep,
  o: { status?: string; cancelReason?: string | null; tkState?: TimekeeperMatchState | null; starter?: number | null; viewer?: string } = {},
) {
  for (const k of Object.keys(mockProps)) delete mockProps[k];
  const status = o.status ?? (step === "live" ? "in_progress" : "pending");
  const match = matchOf(kind, status, o.cancelReason === undefined ? (status === "cancelled" ? "weight_dispute" : null) : o.cancelReason);
  const roles = deriveMatchRoles(match, o.viewer ?? "me")!;
  return render(
    <MatchFlowProvider match={match} roles={roles} tkState={o.tkState ?? null}>
      <MatchStepRenderer
        step={step}
        exitHref="/arena"
        exitLabel="Arena"
        matchId="M1"
        matchStatus={status}
        durationSeconds={300}
        startedAt="2026-10-20T10:00:00Z"
        pausedAt={null}
        totalPausedDuration={0}
        submissionTypes={[]}
        resultData={null}
        ownOutcome={null}
        confirmedAthleteIds={[]}
        extras={{ winnerId: null, submissionName: null, finishTimeSeconds: null, disputeLocksAt: null, completedAt: null }}
        recording={false}
        matchWeights={{ mine: 171, theirs: 168 }}
        setStep={jest.fn()}
        setResultData={jest.fn()}
        advanceToResult={jest.fn()}
        setFinishSeconds={jest.fn()}
        refresh={jest.fn()}
        starterCountdownSeconds={o.starter ?? null}
      />
    </MatchFlowProvider>,
  );
}

describe("the face-off variant", () => {
  it("a legacy athlete gets the shipped FaceoffBody on both phases", () => {
    for (const step of ["weight", "ready"] as const) {
      renderAs("legacy", step);
      expect(mockProps.faceoff).toMatchObject({ phase: step });
      expect(mockProps["own-weight"]).toBeUndefined();
    }
  });

  it.each([
    ["own", "two_athlete"],
    ["tk", "timekeeper"],
  ] as const)("an athlete on the own-weight rules (%s) gets OwnWeightFaceoffBody, mode %s", (kind, mode) => {
    renderAs(kind, "ready");
    expect(mockProps["own-weight"]).toMatchObject({ matchId: "M1", mode, durationSeconds: 300 });
    expect((mockProps["own-weight"].me as { athleteId: string }).athleteId).toBe("me");
    expect((mockProps["own-weight"].opponent as { athleteId: string }).athleteId).toBe("opp");
    expect(mockProps.faceoff).toBeUndefined();
  });

  it("the timekeeper keeps their own face-off", () => {
    renderAs("tk", "weight", { viewer: "tk" });
    expect(mockProps["faceoff-timekeeper"]).toBeDefined();
    expect(mockProps["own-weight"]).toBeUndefined();
  });
});

describe("the weight-dispute NO CONTEST screen", () => {
  it.each(["own", "tk"] as const)("an athlete's summary on a cancelled match (%s) mounts it with the closing flag", (kind) => {
    renderAs(kind, "summary", { status: "cancelled", tkState: STATE({ flag: FLAG } as never) });
    expect(mockProps["no-contest"]).toMatchObject({ matchId: "M1", flag: FLAG, exitHref: "/arena", exitLabel: "Arena" });
    expect(mockProps.verdict).toBeUndefined();
  });

  it("only a weight-dispute cancel on the own-weight rules mounts it (the router's predicate, REVIEW-FOUNDATION-r1 m1)", () => {
    renderAs("own", "summary", { status: "cancelled", cancelReason: "athlete_left" });
    expect(mockProps["no-contest"]).toBeUndefined();
    expect(mockProps.verdict).toBeDefined();
    renderAs("legacy", "summary", { status: "cancelled", cancelReason: "weight_dispute" });
    expect(mockProps["no-contest"]).toBeUndefined();
    expect(mockProps.verdict).toBeDefined();
  });

  it("no flag in hand reads null", () => {
    renderAs("own", "summary", { status: "cancelled" });
    expect(mockProps["no-contest"]).toMatchObject({ flag: null });
  });

  it("a completed match keeps the verdict, with its payoff rule", () => {
    renderAs("legacy", "summary", { status: "completed" });
    expect(mockProps.verdict).toMatchObject({ payoffRule: "fresh" });
    renderAs("tk", "summary", { status: "completed" });
    expect(mockProps.verdict).toMatchObject({ payoffRule: "first_view" });
    expect(mockProps["no-contest"]).toBeUndefined();
  });
});

describe("the countdown's length on LiveStage (section 7)", () => {
  it("legacy and timekeeper mode: 3", () => {
    renderAs("legacy", "live");
    expect(mockProps.live.countdownSeconds).toBe(3);
    renderAs("tk", "live", { tkState: STATE({ countdownSeconds: 10 } as never) });
    expect(mockProps.live.countdownSeconds).toBe(3);
  });

  it("own-weight two-athlete: the state's value, else the starter's, else null (the hold frame)", () => {
    renderAs("own", "live", { tkState: STATE({ countdownSeconds: 10 } as never), starter: 3 });
    expect(mockProps.live.countdownSeconds).toBe(10);
    renderAs("own", "live", { starter: 10 });
    expect(mockProps.live.countdownSeconds).toBe(10);
    renderAs("own", "live");
    expect(mockProps.live.countdownSeconds).toBeNull();
  });
});
