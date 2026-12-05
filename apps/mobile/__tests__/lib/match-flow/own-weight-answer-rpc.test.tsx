/**
 * PM-TKS-56 at the wire (REVIEW-B-r1 M-1): the flagged athlete's answer must
 * reach the server with `p_opponent_weight_seen`, the flagger's raw
 * two-decimal rated weight from the state on screen. The Supabase client is
 * mocked, not the wrapper, so this checks what the RPC call actually
 * receives through Foundation's `answerWeightFlag`.
 *
 * Foundation's wrapper does not send the argument yet (request R-B1, in its
 * merge window). The wire assertion is therefore `it.failing` today: it
 * passes while the argument is dropped, and turns RED the day Foundation's
 * commit lands, which is the signal to delete `.failing` here and the
 * REMOVE-marked cast in `use-own-weight-faceoff.ts` in the same commit.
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

it("the answer reaches answer_weight_flag with the match and the kept weight (null)", async () => {
  const args = await answerKept();
  expect(args).toMatchObject({ p_match_id: "M1", p_new_weight: null });
});

// R-B1: delete `.failing` when Foundation's wrapper sends the argument (this case then fails until you do).
it.failing("the answer sends p_opponent_weight_seen, the flagger's raw two-decimal weight (PM-TKS-56)", async () => {
  const args = await answerKept();
  expect(args).toMatchObject({ p_opponent_weight_seen: 171.38 });
});
