/**
 * `useUnlistedGymQueue` (jits-6mk1.7, spec 5.5 item 2, AQ-11/12): the queue
 * and recent merges, no admin RPC until enabled, the cancellation guard,
 * Undo with its toasts and double-tap guard, the not_admin redirect flag,
 * and the kept-manager prompt data after an undo (B6 reviewer's condition).
 */
import { act, renderHook } from "@testing-library/react-native";

const mockList = jest.fn();
const mockMerges = jest.fn();
const mockUndo = jest.fn();
const mockGet = jest.fn();
jest.mock("@jits/shared/api/gyms", () => ({
  ADMIN_GYM_ERROR_MESSAGE: "Couldn't save. Try again.",
  adminListUnlistedGymGroups: (...a: unknown[]) => mockList(...a),
  adminListGymMerges: (...a: unknown[]) => mockMerges(...a),
  adminUndoGymMerge: (...a: unknown[]) => mockUndo(...a),
  adminGetUnlistedGymGroup: (...a: unknown[]) => mockGet(...a),
}));
const mockRemove = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({ removeGymManager: (...a: unknown[]) => mockRemove(...a) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));

import { useUnlistedGymQueue } from "@/lib/admin/use-unlisted-gym-queue";

const GROUP = { group_id: "g1", entries: [], athlete_count: 3, entry_count: 2, waiting_days: 4, has_staff_claim: false, city_label: null, likely_match: null };
const MERGE = {
  merge_log_id: 7,
  merged_gym_id: "u1",
  merged_gym_name: "ronin bjj",
  merged_city_label: null,
  target_gym_id: "l1",
  target_gym_name: "Ronin GA",
  via: "merge",
  athlete_count: 2,
  actor_athlete_id: null,
  actor_display_name: null,
  created_at: null,
  undone_at: null,
  can_undo: true,
};
const UNDO_OK = { ok: true, data: { merge_log_id: 7, gym_id: "u1", target_gym_id: "l1", status: "unlisted", athletes_moved_back: 2, cleared_staff_claim_athlete_id: null, claimant_manager_kept: false } };
const refused = (hint: string) => ({ ok: false, error: { code: "ADMIN_GYM_ACTION_FAILED", message: "x", hint } });

async function settle() {
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}

async function renderQueue(enabled = true) {
  const hook = renderHook(({ on }: { on: boolean }) => useUnlistedGymQueue(on), { initialProps: { on: enabled } });
  await settle();
  return hook;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockList.mockResolvedValue({ ok: true, data: [GROUP] });
  mockMerges.mockResolvedValue({ ok: true, data: [MERGE] });
  mockUndo.mockResolvedValue(UNDO_OK);
  mockRemove.mockResolvedValue({ ok: true, data: undefined });
});

it("reads nothing until enabled, then the queue and the last 20 merges", async () => {
  const hook = await renderQueue(false);
  expect(mockList).not.toHaveBeenCalled();
  hook.rerender({ on: true });
  await settle();
  expect(mockList).toHaveBeenCalledWith({ tag: "client" });
  expect(mockMerges).toHaveBeenCalledWith({ tag: "client" }, { limit: 20 });
  expect(hook.result.current.groups).toEqual([GROUP]);
  expect(hook.result.current.merges).toEqual([MERGE]);
  expect(hook.result.current.isLoading).toBe(false);
});

it("a failed list read sets loadFailed; not_admin sets notAdmin", async () => {
  mockList.mockResolvedValue(refused("gym_not_found"));
  let hook = await renderQueue();
  expect(hook.result.current.loadFailed).toBe(true);
  expect(hook.result.current.notAdmin).toBe(false);
  mockList.mockResolvedValue(refused("not_admin"));
  hook = await renderQueue();
  expect(hook.result.current.notAdmin).toBe(true);
});

it("a failed merges read only fails its own section", async () => {
  mockMerges.mockResolvedValue(refused("x"));
  const hook = await renderQueue();
  expect(hook.result.current.loadFailed).toBe(false);
  expect(hook.result.current.mergesFailed).toBe(true);
});

it("ignores a read that lands after unmount (cancellation guard)", async () => {
  let resolve: (v: unknown) => void = () => {};
  mockList.mockReturnValue(new Promise((r) => (resolve = r)));
  const spy = jest.spyOn(console, "error").mockImplementation(() => {});
  const hook = renderHook(() => useUnlistedGymQueue(true));
  hook.unmount();
  await act(async () => {
    resolve({ ok: true, data: [GROUP] });
  });
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
});

it("Undo toasts Merge undone, re-reads, and returns no kept manager", async () => {
  const hook = await renderQueue();
  let kept: unknown = "unset";
  await act(async () => {
    kept = await hook.result.current.undo(MERGE as never);
  });
  await settle();
  expect(mockUndo).toHaveBeenCalledWith({ tag: "client" }, 7);
  expect(mockToast.success).toHaveBeenCalledWith("Merge undone");
  expect(kept).toBeNull();
  expect(mockList).toHaveBeenCalledTimes(2);
});

it("Undo with a kept manager returns the claimant's name from the restored entry", async () => {
  mockUndo.mockResolvedValue({ ok: true, data: { ...UNDO_OK.data, cleared_staff_claim_athlete_id: "a9", claimant_manager_kept: true } });
  mockGet.mockResolvedValue({ ok: true, data: { entries: [{ athletes: [{ id: "a9", display_name: "Jordan Lee", status: "active" }] }] } });
  const hook = await renderQueue();
  let kept: unknown;
  await act(async () => {
    kept = await hook.result.current.undo(MERGE as never);
  });
  expect(mockGet).toHaveBeenCalledWith({ tag: "client" }, "u1");
  expect(kept).toEqual({ athleteId: "a9", name: "Jordan Lee", targetGymId: "l1", targetName: "Ronin GA" });

  await act(async () => {
    await hook.result.current.removeManager(kept as never);
  });
  expect(mockRemove).toHaveBeenCalledWith({ tag: "client" }, { gymId: "l1", athleteId: "a9" });
  expect(mockToast.success).toHaveBeenCalledWith("Removed Jordan Lee as manager");
});

it("a failed manager removal toasts AQ-12", async () => {
  mockRemove.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
  const hook = await renderQueue();
  let ok: boolean | undefined;
  await act(async () => {
    ok = await hook.result.current.removeManager({ athleteId: "a9", name: "Jo", targetGymId: "l1", targetName: "R" });
  });
  expect(ok).toBe(false);
  expect(mockToast.error).toHaveBeenCalledWith("Couldn't save. Try again.");
});

it("a refused Undo toasts AQ-12 and re-reads; not_admin flags the redirect", async () => {
  mockUndo.mockResolvedValue(refused("already_undone"));
  const hook = await renderQueue();
  await act(async () => {
    await hook.result.current.undo(MERGE as never);
  });
  await settle();
  expect(mockToast.error).toHaveBeenCalledWith("Couldn't save. Try again.");
  expect(mockList).toHaveBeenCalledTimes(2);

  mockUndo.mockResolvedValue(refused("not_admin"));
  await act(async () => {
    await hook.result.current.undo(MERGE as never);
  });
  expect(hook.result.current.notAdmin).toBe(true);
});

it("a thrown Undo is a plain failure", async () => {
  mockUndo.mockRejectedValue(new Error("offline"));
  const hook = await renderQueue();
  await act(async () => {
    await hook.result.current.undo(MERGE as never);
  });
  expect(mockToast.error).toHaveBeenCalledWith("Couldn't save. Try again.");
  expect(hook.result.current.undoingId).toBeNull();
});

it("a double tap sends one Undo", async () => {
  let resolve: (v: unknown) => void = () => {};
  mockUndo.mockReturnValue(new Promise((r) => (resolve = r)));
  const hook = await renderQueue();
  let first: Promise<unknown> = Promise.resolve();
  let second: unknown;
  await act(async () => {
    first = hook.result.current.undo(MERGE as never);
    second = await hook.result.current.undo(MERGE as never);
  });
  expect(hook.result.current.undoingId).toBe(7);
  await act(async () => {
    resolve(UNDO_OK);
    await first;
  });
  expect(mockUndo).toHaveBeenCalledTimes(1);
  expect(second).toBeNull();
});
