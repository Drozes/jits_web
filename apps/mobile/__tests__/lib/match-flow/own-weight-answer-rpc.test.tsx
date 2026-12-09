/**
 * PM-TKS-56 at the wire (REVIEW-B-r1 M-1): the flagged athlete's answer must
 * reach the server with `p_opponent_weight_seen`, the flagger's raw
 * two-decimal rated weight from the state on screen. The Supabase client is
 * mocked, not the wrapper, so this checks what the RPC call actually
 * receives through Foundation's `answerWeightFlag`.
 *
 * Foundation's wrapper sends it since R-B1 (`answerWeightFlag`'s fourth
 * argument); the guard was flipped in the integration merge, with the
 * REMOVE-marked cast in `use-own-weight-faceoff.ts` deleted. The wrapper
 * sends a null argument as no key (the SQL default is NULL), so "kept"
 * reaches the server without `p_new_weight`.
 */
import { act, renderHook } from "@testing-library/react-native";
import type { MatchDetails } from "@jits/shared/api/queries";
import type { TimekeeperMatchState } from "@jits/shared/api/timekeeper";

const mockRpc = jest.fn();
jest.mock("@/lib/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/error-tracking/sentry", () => ({ captureMessage: jest.fn() }));

import { deriveMatchRoles } from "@/lib/match-flow/match-roles";
import { useOwnWeightFaceoff } from "@/lib/match-flow/use-own-weight-faceoff";
import { TK_STATE_ADDITIONS } from "../../support/timekeeper-state-additions";

const p = (id: string) => ({ athlete_id: id, display_name: id, current_elo: null, current_weight: null, profile_photo_url: null, role: "competitor", outcome: null, elo_before: null, elo_after: null, elo_delta: null, weight_division_gap: null });
const match = { id: "M1", participants: [p("me"), p("opp")], challenger_id: "opp", own_weight_only: true } as unknown as MatchDetails;
const roles = deriveMatchRoles(match, "me")!;

/** I am flagged by "opp", whose rated weight on my screen is 171.38. */
const flagged = {
  ...TK_STATE_ADDITIONS,
  mode: "two_athlete",
  readAt: 1,
  ready: [],
  weights: [
    { athleteId: "opp", weight: 171.38 },
    { athleteId: "me", weight: 172.5 },
  ],
  startBlockers: [],
  flag: { ...TK_STATE_ADDITIONS.flag, status: "open", flaggerId: "opp", subjectId: "me" },
} as unknown as TimekeeperMatchState;

async function answerKept() {
  mockRpc.mockResolvedValue({ data: null, error: null });
  const h = renderHook(() =>
    useOwnWeightFaceoff({ active: true, flow: { match, roles, tkState: flagged }, matchId: "M1", meId: "me", opponentId: "opp", sendHint: jest.fn() }),
  );
  await act(async () => {
    await h.result.current.answer(null);
  });
  const call = mockRpc.mock.calls.find((c) => c[0] === "answer_weight_flag");
  return call?.[1] as Record<string, unknown> | undefined;
}

beforeEach(() => jest.clearAllMocks());

it("the answer reaches answer_weight_flag with the match, and the kept weight as no new weight", async () => {
  const args = await answerKept();
  // The real call shape: the wrapper leaves a null argument out (its SQL default is NULL).
  expect(args).toEqual({ p_match_id: "M1", p_opponent_weight_seen: 171.38 });
  expect(args).not.toHaveProperty("p_new_weight");
});

it("the answer sends p_opponent_weight_seen, the flagger's raw two-decimal weight (PM-TKS-56)", async () => {
  const args = await answerKept();
  expect(args).toMatchObject({ p_opponent_weight_seen: 171.38 });
});
