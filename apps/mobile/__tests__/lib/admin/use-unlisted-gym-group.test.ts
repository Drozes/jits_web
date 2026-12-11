/**
 * `useUnlistedGymGroup` (jits-6mk1.7, spec 5.5 items 3 to 7): the group
 * read with its first-read ticks and prefill, ticks carried across a
 * re-read, the cancellation guard, and every write with its AQ-12 toast,
 * error mapping (`gym_exists` with its id, `not_admin`), re-read and
 * double-tap guard. Publish sends the manager grant atomically
 * (`grantManager`), never a separate add-manager call.
 */
import { act, renderHook } from "@testing-library/react-native";

const mockGet = jest.fn();
const mockPublish = jest.fn();
const mockMerge = jest.fn();
const mockRename = jest.fn();
const mockDetach = jest.fn();
jest.mock("@jits/shared/api/gyms", () => ({
  ADMIN_GYM_ERROR_MESSAGE: "Couldn't save. Try again.",
  adminGetUnlistedGymGroup: (...a: unknown[]) => mockGet(...a),
  adminPublishGym: (...a: unknown[]) => mockPublish(...a),
  adminMergeGyms: (...a: unknown[]) => mockMerge(...a),
  adminRenameUnlistedGym: (...a: unknown[]) => mockRename(...a),
  adminDetachAthlete: (...a: unknown[]) => mockDetach(...a),
}));
jest.mock("@jits/shared/api/mutations", () => ({ removeGymManager: jest.fn() }));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));

import { useUnlistedGymGroup } from "@/lib/admin/use-unlisted-gym-group";

const SAM = { id: "a1", display_name: "Sam Okafor", status: "active" };
const entry = (id: string, athletes: number, name = `ronin ${id}`) => ({
  gym_id: id,
  name,
  city_label: "Toronto, ON, Canada",
  instagram_handle: null,
  athlete_count: athletes,
  waiting_days: 2,
  created_at: null,
  staff_claim: null,
  athletes: [SAM],
});
const groupOf = (entries: ReturnType<typeof entry>[]) => ({
  group_id: entries[0].gym_id,
  entries,
  athlete_count: 4,
  entry_count: entries.length,
  waiting_days: 2,
  has_staff_claim: false,
  city_label: "Toronto, ON, Canada",
  likely_match: null,
});
const GROUP = groupOf([entry("u1", 3, "ronin bjj"), entry("u2", 1)]);
const FORM = { name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada", instagram: "" };
const refused = (hint: string, extra: Record<string, unknown> = {}) => ({
  ok: false,
  error: { code: "ADMIN_GYM_ACTION_FAILED", message: "x", hint, ...extra },
});

async function settle() {
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}

async function renderGroup(enabled = true) {
  const hook = renderHook(({ on }: { on: boolean }) => useUnlistedGymGroup("u1", on), { initialProps: { on: enabled } });
  await settle();
  return hook;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({ ok: true, data: GROUP });
  mockPublish.mockResolvedValue({ ok: true, data: { gym_id: "u1", manager_granted: true } });
  mockMerge.mockResolvedValue({ ok: true, data: { target_gym_id: "l1" } });
  mockRename.mockResolvedValue({ ok: true, data: { gym_id: "u1" } });
  mockDetach.mockResolvedValue({ ok: true, data: { athlete_id: "a1", gym_id: "u1", already_detached: false } });
});

describe("read", () => {
  it("reads nothing until enabled; then ticks every entry and prefills from the busiest", async () => {
    const hook = await renderGroup(false);
    expect(mockGet).not.toHaveBeenCalled();
    hook.rerender({ on: true });
    await settle();
    expect(mockGet).toHaveBeenCalledWith({ tag: "client" }, "u1");
    expect([...hook.result.current.ticked]).toEqual(["u1", "u2"]);
    expect(hook.result.current.form).toEqual(FORM);
  });

  it("a re-read keeps the admin's ticks and form edits", async () => {
    const hook = await renderGroup();
    act(() => {
      hook.result.current.toggle("u2");
      hook.result.current.setForm({ name: "Ronin Academy" });
    });
    mockGet.mockResolvedValue({ ok: true, data: groupOf([entry("u1", 3), entry("u2", 1), entry("u3", 1)]) });
    act(() => hook.result.current.reload());
    await settle();
    expect([...hook.result.current.ticked]).toEqual(["u1", "u3"]);
    expect(hook.result.current.form.name).toBe("Ronin Academy");
  });

  it("a refused read sets loadFailed; not_admin sets notAdmin", async () => {
    mockGet.mockResolvedValue(refused("invalid_arguments"));
    let hook = await renderGroup();
    expect(hook.result.current.loadFailed).toBe(true);
    expect(hook.result.current.notAdmin).toBe(false);
    expect(hook.result.current.gone).toBe(false);
    mockGet.mockResolvedValue(refused("not_admin"));
    hook = await renderGroup();
    expect(hook.result.current.notAdmin).toBe(true);
  });

  it.each(["gym_not_unlisted", "gym_not_found"])("%s clears the group, sets gone and toasts", async (hint) => {
    const hook = await renderGroup();
    expect(hook.result.current.group).not.toBeNull();
    mockGet.mockResolvedValue(refused(hint));
    act(() => hook.result.current.reload());
    await settle();
    expect(hook.result.current.group).toBeNull();
    expect(hook.result.current.gone).toBe(true);
    expect(hook.result.current.loadFailed).toBe(false);
    expect(mockToast.info).toHaveBeenCalledWith("This group was already handled.");
  });

  it("a failed re-read after a detach keeps the group with loadFailed", async () => {
    const hook = await renderGroup();
    mockGet.mockResolvedValue(refused("invalid_arguments"));
    await act(async () => {
      await hook.result.current.detach(GROUP.entries[0] as never, SAM);
    });
    await settle();
    expect(mockToast.success).toHaveBeenCalledWith("Detached Sam Okafor");
    expect(hook.result.current.loadFailed).toBe(true);
    expect(hook.result.current.group).not.toBeNull();
    expect(hook.result.current.gone).toBe(false);
  });

  it("ignores a read that lands after unmount (cancellation guard)", async () => {
    let resolve: (v: unknown) => void = () => {};
    mockGet.mockReturnValue(new Promise((r) => (resolve = r)));
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    const hook = renderHook(() => useUnlistedGymGroup("u1", true));
    hook.unmount();
    await act(async () => {
      resolve({ ok: true, data: GROUP });
    });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("publish", () => {
  const input = (grantManager: boolean) => ({
    survivor: GROUP.entries[0] as never,
    mergeEntryIds: ["u2"],
    form: { ...FORM, instagram: " @roninbjj " },
    grantManager,
  });

  it("sends the survivor, the merge ids and the atomic manager grant, then toasts", async () => {
    const hook = await renderGroup();
    let out: unknown;
    await act(async () => {
      out = await hook.result.current.publish(input(true));
    });
    expect(mockPublish).toHaveBeenCalledWith(
      { tag: "client" },
      { gymId: "u1", name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada", instagram: "@roninbjj", mergeEntryIds: ["u2"], grantManager: true },
    );
    expect(mockToast.success).toHaveBeenCalledWith("Published Ronin BJJ");
    expect(out).toEqual({ kind: "done" });
  });

  it("a requested grant that did not happen toasts the claimant's name", async () => {
    mockPublish.mockResolvedValue({ ok: true, data: { gym_id: "u1", manager_granted: false } });
    const hook = await renderGroup();
    await act(async () => {
      await hook.result.current.publish({ ...input(true), claimantName: "Jordan Lee" });
    });
    expect(mockToast.success).toHaveBeenCalledWith("Published Ronin BJJ");
    expect(mockToast.info).toHaveBeenCalledWith("Jordan Lee was not made a manager. They are no longer on this gym.");
  });

  it("no grant requested: manager_granted false toasts nothing extra", async () => {
    mockPublish.mockResolvedValue({ ok: true, data: { gym_id: "u1", manager_granted: false } });
    const hook = await renderGroup();
    await act(async () => {
      await hook.result.current.publish(input(false));
    });
    expect(mockToast.info).not.toHaveBeenCalled();
  });

  it("gym_exists returns the listed gym's id and toasts nothing", async () => {
    mockPublish.mockResolvedValue({ ok: false, error: { code: "GYM_EXISTS", message: "x", hint: "gym_exists", existingGymId: "l9" } });
    const hook = await renderGroup();
    let out: unknown;
    await act(async () => {
      out = await hook.result.current.publish(input(false));
    });
    expect(out).toEqual({ kind: "exists", existingGymId: "l9" });
    expect(mockToast.error).not.toHaveBeenCalled();
  });

  it.each(["gym_not_unlisted", "gym_name_invalid", "city_required", "invalid_arguments"])("%s toasts AQ-12", async (hint) => {
    mockPublish.mockResolvedValue(refused(hint));
    const hook = await renderGroup();
    let out: unknown;
    await act(async () => {
      out = await hook.result.current.publish(input(false));
    });
    expect(out).toEqual({ kind: "failed" });
    expect(mockToast.error).toHaveBeenCalledWith("Couldn't save. Try again.");
    expect(hook.result.current.notAdmin).toBe(false);
  });

  it("not_admin flags the redirect; a thrown call is a plain failure", async () => {
    mockPublish.mockResolvedValue(refused("not_admin"));
    const hook = await renderGroup();
    await act(async () => {
      await hook.result.current.publish(input(false));
    });
    expect(hook.result.current.notAdmin).toBe(true);
    mockPublish.mockRejectedValue(new Error("offline"));
    let out: unknown;
    await act(async () => {
      out = await hook.result.current.publish(input(false));
    });
    expect(out).toEqual({ kind: "failed" });
    expect(hook.result.current.busy).toBeNull();
  });

  it("a double tap publishes once", async () => {
    let resolve: (v: unknown) => void = () => {};
    mockPublish.mockReturnValue(new Promise((r) => (resolve = r)));
    const hook = await renderGroup();
    let first: Promise<unknown> = Promise.resolve();
    let second: unknown;
    await act(async () => {
      first = hook.result.current.publish(input(false));
      second = await hook.result.current.publish(input(false));
    });
    expect(hook.result.current.busy).toBe("publish");
    await act(async () => {
      resolve({ ok: true, data: { gym_id: "u1" } });
      await first;
    });
    expect(mockPublish).toHaveBeenCalledTimes(1);
    expect(second).toEqual({ kind: "failed" });
  });
});

describe("merge", () => {
  it("merges the ticked ids into the target and toasts", async () => {
    const hook = await renderGroup();
    let out: unknown;
    await act(async () => {
      out = await hook.result.current.merge(["u1", "u2"], { id: "l1", name: "Ronin GA" });
    });
    expect(mockMerge).toHaveBeenCalledWith({ tag: "client" }, { entryIds: ["u1", "u2"], targetGymId: "l1" });
    expect(mockToast.success).toHaveBeenCalledWith("Merged into Ronin GA");
    expect(out).toEqual({ kind: "done" });
  });

  it.each(["target_not_public", "gym_not_unlisted"])("%s toasts AQ-12", async (hint) => {
    mockMerge.mockResolvedValue(refused(hint));
    const hook = await renderGroup();
    await act(async () => {
      await hook.result.current.merge(["u1"], { id: "l1", name: "R" });
    });
    expect(mockToast.error).toHaveBeenCalledWith("Couldn't save. Try again.");
  });
});

describe("rename", () => {
  it("renames each ticked entry with the name and city, toasts once and re-reads", async () => {
    const hook = await renderGroup();
    await act(async () => {
      await hook.result.current.rename(["u1", "u2"], { ...FORM, name: " Ronin BJJ " });
    });
    await settle();
    expect(mockRename.mock.calls.map((c) => c[1])).toEqual([
      { gymId: "u1", name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada" },
      { gymId: "u2", name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada" },
    ]);
    expect(mockToast.success).toHaveBeenCalledTimes(1);
    expect(mockToast.success).toHaveBeenCalledWith("Renamed");
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it("stops at the first refusal, toasts AQ-12 and re-reads", async () => {
    mockRename.mockResolvedValueOnce(refused("gym_name_blocked"));
    const hook = await renderGroup();
    await act(async () => {
      await hook.result.current.rename(["u1", "u2"], FORM);
    });
    await settle();
    expect(mockRename).toHaveBeenCalledTimes(1);
    expect(mockToast.error).toHaveBeenCalledWith("Couldn't save. Try again.");
    expect(mockToast.success).not.toHaveBeenCalled();
    expect(mockGet).toHaveBeenCalledTimes(2);
  });
});

describe("detach", () => {
  it("detaches the athlete from that entry, toasts AQ-13 and re-reads", async () => {
    const hook = await renderGroup();
    await act(async () => {
      await hook.result.current.detach(GROUP.entries[1] as never, SAM);
    });
    await settle();
    expect(mockDetach).toHaveBeenCalledWith({ tag: "client" }, { gymId: "u2", athleteId: "a1" });
    expect(mockToast.success).toHaveBeenCalledWith("Detached Sam Okafor");
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it.each(["athlete_not_on_gym", "gym_not_unlisted", "athlete_not_found"])("%s toasts AQ-12 and re-reads", async (hint) => {
    mockDetach.mockResolvedValue(refused(hint));
    const hook = await renderGroup();
    await act(async () => {
      await hook.result.current.detach(GROUP.entries[0] as never, SAM);
    });
    await settle();
    expect(mockToast.error).toHaveBeenCalledWith("Couldn't save. Try again.");
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it("marks the athlete busy while in flight", async () => {
    let resolve: (v: unknown) => void = () => {};
    mockDetach.mockReturnValue(new Promise((r) => (resolve = r)));
    const hook = await renderGroup();
    let p: Promise<unknown> = Promise.resolve();
    act(() => {
      p = hook.result.current.detach(GROUP.entries[0] as never, SAM);
    });
    expect(hook.result.current.busy).toEqual({ detach: "a1" });
    await act(async () => {
      resolve({ ok: true, data: {} });
      await p;
    });
    expect(hook.result.current.busy).toBeNull();
  });
});
