/**
 * jits-6mk1.3 (spec gym-signup-private-gyms 5.1 step 6): the athletes write
 * carries no gym fields; the gym is set by ONE set_my_home_gym call after it.
 *
 * After a verified activation, the submit hands the verified athlete row to
 * `refreshAthlete` as its fallback, so a failed context refresh can never
 * leave a "pending" athlete in auth and route the just-activated athlete back
 * into setup (as Edit Profile).
 *
 * jits-02vo.5: the athletes write (current_weight, instagram_handle) and the
 * gym (set_my_home_gym) land BEFORE set_gym_instagram_handle. applied=false is
 * not an error, but the typed handle was not stored, so the toast says so
 * (jits-643p.21; since jr_be 20261220100000 only a brand-new gym's creator,
 * its managers and platform admins set a gym's handle).
 */
import { act, renderHook } from "@testing-library/react-native";

const mockSelectArgs: string[] = [];
const mockCalls: string[] = [];
const mockUpdates: Record<string, unknown>[] = [];
type RpcRes = { data: unknown; error: unknown };
let mockRpcResult: RpcRes = { data: null, error: null };
/** set_my_home_gym replies, consumed in order; the last one repeats. */
let mockHomeGym: RpcRes[] = [];
let mockInsertCount = 0;
let mockStatus = "active";
/** Whether the waiver acknowledgement already exists (select finds a row). */
let mockAckExists = true;
const VERIFIED = { id: "me-1", auth_user_id: "u-1", status: "active", display_name: "A B" };
let mockAuthAthlete: { status: string } | null = null;
const mockTrackOnce = jest.fn();
jest.mock("@/lib/analytics", () => ({
  track: jest.fn(),
  trackOnce: (...a: unknown[]) => mockTrackOnce(...a),
}));

function mockChain(result: unknown) {
  const chain: Record<string, unknown> = {};
  for (const m of ["eq", "is", "select"]) chain[m] = () => chain;
  chain.maybeSingle = () => Promise.resolve(result);
  chain.single = () => Promise.resolve(result);
  chain.then = (resolve: (v: unknown) => unknown) => resolve(result);
  return chain;
}

jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      update: (payload: Record<string, unknown>) => {
        mockCalls.push(`update:${table}`);
        mockUpdates.push(payload);
        return mockChain({ error: null });
      },
      insert: () => {
        mockCalls.push(`insert:${table}`);
        if (table === "athletes") mockInsertCount += 1;
        return mockChain({ data: { id: "new-1" }, error: null });
      },
      select: (cols: string) => {
        mockSelectArgs.push(`${table}:${cols}`);
        if (table === "athletes") return mockChain({ data: { ...VERIFIED, status: mockStatus }, error: null });
        return mockChain({ data: mockAckExists ? { id: "ack-1" } : null, error: null });
      },
    }),
    rpc: (fn: string, args: unknown) => {
      mockCalls.push(`rpc:${fn}:${JSON.stringify(args)}`);
      if (fn === "set_my_home_gym") {
        return Promise.resolve(mockHomeGym.length > 1 ? mockHomeGym.shift() : mockHomeGym[0]);
      }
      return Promise.resolve(mockRpcResult);
    },
  },
}));

const mockRefreshAthlete = jest.fn((_fallback?: unknown) => Promise.resolve(false));
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ refreshAthlete: mockRefreshAthlete, athlete: mockAuthAthlete }),
}));
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));
const mockToast = { success: jest.fn(), info: jest.fn(), error: jest.fn() };
// Getter: imports are hoisted above this const, so read it lazily.
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));

import { ATHLETE_GUARD_SELECT } from "@jits/shared/api/queries";
import { useSetupSubmit } from "@/lib/profile-setup/use-setup-submit";
import { gymInstagramField, type GymInstagramField } from "@/lib/profile-setup/gym-instagram";
import type { WizardValues } from "@/components/profile-setup/types";

const VALUES: WizardValues = {
  firstName: "A",
  lastName: "B",
  weight: "180",
  gender: "male",
  dateOfBirth: "1990-01-01",
  city: "Toronto",
  gymId: "g1",
  instagram: " @Marcus.Reyes ",
  gymInstagram: "@AtosAustin",
};

const SET_G1: RpcRes = {
  data: { outcome: "set", gym: { id: "g1", name: "Atos", city_label: "Austin, TX, USA", status: "active" } },
  error: null,
};
const homeGymCalls = () => mockCalls.filter((c) => c.startsWith("rpc:set_my_home_gym"));

// Only a manager or admin ever writes an existing gym's handle (jits-643p.9).
const MANAGER_BLANK_GYM: GymInstagramField = {
  visible: true,
  readOnly: false,
  storedHandle: null,
  canManage: true,
};

function renderSubmit(
  isEditing: boolean,
  field: GymInstagramField = MANAGER_BLANK_GYM,
  athleteId: string | null = "me-1",
  hasGymField?: boolean,
  analyticsSource?: "profile_setup" | "invite_setup",
) {
  return renderHook(() =>
    useSetupSubmit({
      athleteId,
      authUserId: "u-1",
      waiverId: "w1",
      isEditing,
      onAfterTos: jest.fn(),
      gymInstagramFor: () => field,
      hasGymField,
      analyticsSource,
    }),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCalls.length = 0;
  mockUpdates.length = 0;
  mockSelectArgs.length = 0;
  mockInsertCount = 0;
  mockStatus = "active";
  mockAckExists = true;
  mockAuthAthlete = null;
  mockHomeGym = [SET_G1];
  mockRpcResult = {
    data: { gym_id: "g1", instagram_handle: "atosaustin", applied: true },
    error: null,
  };
});

describe("useSetupSubmit activation", () => {
  it("passes the verified active row to refreshAthlete, then routes home", async () => {
    const { result } = renderSubmit(false);

    await act(async () => {
      await result.current.submit(VALUES);
    });

    expect(mockSelectArgs).toContain(`athletes:${ATHLETE_GUARD_SELECT}`);
    expect(mockRefreshAthlete).toHaveBeenCalledWith(VERIFIED);
    expect(mockReplace).toHaveBeenCalledWith("/");
    expect(result.current.error).toBeNull();
  });
});

describe("useSetupSubmit Instagram handles (jits-02vo.5)", () => {
  it("saves weight and the normalized athlete handle, with no gym fields, then sets the gym once", async () => {
    const { result } = renderSubmit(false);
    await act(async () => {
      await result.current.submit(VALUES);
    });

    expect(mockUpdates[0]).toMatchObject({ current_weight: 180, instagram_handle: "marcus.reyes" });
    expect(mockUpdates[0]).not.toHaveProperty("primary_gym_id");
    expect(mockUpdates[0]).not.toHaveProperty("free_agent");
    expect(homeGymCalls()).toEqual([
      `rpc:set_my_home_gym:${JSON.stringify({ p_mode: "existing", p_gym_id: "g1" })}`,
    ]);
    expect(mockCalls.indexOf("update:athletes")).toBeLessThan(mockCalls.indexOf(homeGymCalls()[0]));
  });

  it("writes a blank athlete handle as null (clears it)", async () => {
    const { result } = renderSubmit(true);
    await act(async () => {
      await result.current.submit({ ...VALUES, instagram: "  " });
    });
    expect(mockUpdates[0]).toMatchObject({ instagram_handle: null });
  });

  it("sets the gym (set_my_home_gym) BEFORE calling set_gym_instagram_handle", async () => {
    const { result } = renderSubmit(false);
    await act(async () => {
      await result.current.submit(VALUES);
    });

    const updateIdx = mockCalls.findIndex((c) => c.startsWith("rpc:set_my_home_gym"));
    const rpcIdx = mockCalls.findIndex((c) => c.startsWith("rpc:set_gym_instagram_handle"));
    expect(updateIdx).toBeGreaterThanOrEqual(0);
    expect(rpcIdx).toBeGreaterThan(updateIdx);
    expect(mockCalls[rpcIdx]).toBe(
      `rpc:set_gym_instagram_handle:${JSON.stringify({ p_gym_id: "g1", p_handle: "atosaustin" })}`,
    );
    expect(mockToast.info).not.toHaveBeenCalled();
    expect(mockToast.error).not.toHaveBeenCalled();
  });

  it("treats applied=false as success: says the handle was not saved, names the existing one, still routes on", async () => {
    mockRpcResult = {
      data: { gym_id: "g1", instagram_handle: "existing", applied: false },
      error: null,
    };
    const { result } = renderSubmit(false);
    await act(async () => {
      await result.current.submit(VALUES);
    });

    expect(result.current.error).toBeNull();
    expect(mockToast.error).not.toHaveBeenCalled();
    expect(mockToast.info).toHaveBeenCalledWith(
      expect.objectContaining({
        text1: "Gym Instagram not saved",
        description: "Only a gym manager can set it. Your gym is tagged as @existing.",
      }),
    );
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("folds applied=false into the edit-mode success toast", async () => {
    mockRpcResult = {
      data: { gym_id: "g1", instagram_handle: "existing", applied: false },
      error: null,
    };
    const { result } = renderSubmit(true);
    await act(async () => {
      await result.current.submit(VALUES);
    });

    expect(mockToast.success).toHaveBeenCalledWith({
      text1: "Profile updated successfully",
      description: "Gym Instagram not saved. Only a gym manager can set it. Your gym is tagged as @existing.",
    });
    expect(mockReplace).toHaveBeenCalledWith("/(app)/profile");
  });

  it("a manager clearing a stored handle to \"\" (applied=true) shows no notice", async () => {
    mockRpcResult = {
      data: { gym_id: "g1", instagram_handle: null, applied: true },
      error: null,
    };
    const stored = { ...MANAGER_BLANK_GYM, storedHandle: "atos" };
    const { result } = renderSubmit(true, stored);
    await act(async () => {
      await result.current.submit({ ...VALUES, gymInstagram: "" });
    });

    expect(mockCalls.filter((c) => c.startsWith("rpc:set_gym_instagram_handle"))).toEqual([
      `rpc:set_gym_instagram_handle:${JSON.stringify({ p_gym_id: "g1", p_handle: "" })}`,
    ]);
    expect(mockToast.success).toHaveBeenCalledWith("Profile updated successfully");
    expect(mockToast.info).not.toHaveBeenCalled();
    expect(mockToast.error).not.toHaveBeenCalled();
  });

  it("applied=false on a gym with no handle: Gym Instagram not saved (jits-643p.21)", async () => {
    mockRpcResult = {
      data: { gym_id: "g1", instagram_handle: null, applied: false },
      error: null,
    };
    const { result } = renderSubmit(false);
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(mockToast.info).toHaveBeenCalledWith({
      type: "info",
      text1: "Gym Instagram not saved",
      description: "Only a gym manager can set it.",
    });
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("does not block the saved profile when the gym RPC fails", async () => {
    mockRpcResult = {
      data: null,
      error: { code: "P0001", hint: "not_authorized", message: "x", details: "" },
    };
    const { result } = renderSubmit(true);
    await act(async () => {
      await result.current.submit(VALUES);
    });

    expect(result.current.error).toBeNull();
    expect(mockToast.error).toHaveBeenCalledWith(
      expect.objectContaining({ description: "You can't set this gym's Instagram handle." }),
    );
    expect(mockReplace).toHaveBeenCalledWith("/(app)/profile");
  });

  it("a member never calls the RPC: not for a gym with a handle, not for one without (jits-643p.9)", async () => {
    const member = { managedGymIds: [], isAdmin: false };
    for (const gym of [{ id: "g1", instagramHandle: "atos" }, { id: "g1", instagramHandle: null }]) {
      const { result } = renderSubmit(true, gymInstagramField("g1", gym, member));
      await act(async () => {
        await result.current.submit({ ...VALUES, gymInstagram: "@somethingelse" });
      });
    }
    expect(homeGymCalls()).toHaveLength(2);
    expect(mockCalls.some((c) => c.startsWith("rpc:set_gym_instagram_handle"))).toBe(false);
  });

  it("an admin sets, changes and clears an existing gym's handle", async () => {
    const admin = { managedGymIds: [], isAdmin: true };
    const blank = gymInstagramField("g1", { id: "g1", instagramHandle: null }, admin);
    const stored = gymInstagramField("g1", { id: "g1", instagramHandle: "atos" }, admin);
    for (const [field, typed] of [[blank, "@AtosAustin"], [stored, "@ronin"], [stored, ""]] as const) {
      const { result } = renderSubmit(true, field);
      await act(async () => {
        await result.current.submit({ ...VALUES, gymInstagram: typed });
      });
    }
    expect(mockCalls.filter((c) => c.startsWith("rpc:set_gym_instagram_handle"))).toEqual([
      `rpc:set_gym_instagram_handle:${JSON.stringify({ p_gym_id: "g1", p_handle: "atosaustin" })}`,
      `rpc:set_gym_instagram_handle:${JSON.stringify({ p_gym_id: "g1", p_handle: "ronin" })}`,
      `rpc:set_gym_instagram_handle:${JSON.stringify({ p_gym_id: "g1", p_handle: "" })}`,
    ]);
  });

  it("skips the RPC for a read-only gym handle and for free agents", async () => {
    const readOnly = { ...MANAGER_BLANK_GYM, readOnly: true, canManage: false, storedHandle: "atos" };
    const first = renderSubmit(true, readOnly);
    await act(async () => {
      await first.result.current.submit(VALUES);
    });
    const hidden = { visible: false, readOnly: false, storedHandle: null, canManage: false };
    const second = renderSubmit(true, hidden);
    await act(async () => {
      await second.result.current.submit({ ...VALUES, gymId: "free_agent" });
    });

    expect(mockCalls.some((c) => c.startsWith("rpc:set_gym_instagram_handle"))).toBe(false);
    expect(homeGymCalls()[1]).toBe(`rpc:set_my_home_gym:${JSON.stringify({ p_mode: "free_agent" })}`);
  });
});

const hintError = (hint: string, details = "") => ({
  data: null,
  error: { code: "P0001", hint, message: hint, details },
});
const NEW_DRAFT = {
  name: "Ronin BJJ",
  cityLabel: "Toronto, ON, Canada",
  instagram: "@RoninBJJ",
  staffClaim: true,
  typed: "ronin bjj",
};
const NEW_VALUES = { ...VALUES, gymId: "new_gym", newGym: NEW_DRAFT, gymInstagram: "" };
const NEW_GYM_FIELD = { visible: false, readOnly: false, storedHandle: null, canManage: false };

describe("useSetupSubmit set_my_home_gym (jits-6mk1.3)", () => {
  it("sends a New gym draft as mode new with the cleaned Instagram and staff claim, and skips the gym handle RPC", async () => {
    mockHomeGym = [
      {
        data: { outcome: "created", gym: { id: "u1", name: "Ronin BJJ", city_label: "Toronto, ON, Canada", status: "unlisted" } },
        error: null,
      },
    ];
    const { result } = renderSubmit(false, NEW_GYM_FIELD);
    await act(async () => {
      await result.current.submit(NEW_VALUES);
    });
    expect(homeGymCalls()).toEqual([
      `rpc:set_my_home_gym:${JSON.stringify({
        p_mode: "new",
        p_name: "Ronin BJJ",
        p_city_label: "Toronto, ON, Canada",
        p_instagram: "roninbjj",
        p_staff_claim: true,
      })}`,
    ]);
    expect(mockCalls.some((c) => c.startsWith("rpc:set_gym_instagram_handle"))).toBe(false);
    expect(mockToast.success).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  const JOINED: RpcRes = {
    data: { outcome: "joined", gym: { id: "u9", name: "Ronin BJJ", city_label: "Toronto, ON, Canada", status: "unlisted" } },
    error: null,
  };

  it("shows GS-23 on a joined outcome, plus the not-saved line for the typed handle (jits-643p.21)", async () => {
    mockHomeGym = [JOINED];
    const { result } = renderSubmit(false, NEW_GYM_FIELD);
    await act(async () => {
      await result.current.submit(NEW_VALUES);
    });
    expect(mockToast.success).toHaveBeenCalledTimes(1);
    expect(mockToast.success).toHaveBeenCalledWith({
      text1: "You joined Ronin BJJ.",
      description: "Gym Instagram not saved. Only a gym manager can set it.",
    });
    expect(mockToast.info).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("shows the plain GS-23 on a joined outcome with no handle typed", async () => {
    mockHomeGym = [JOINED];
    const { result } = renderSubmit(false, NEW_GYM_FIELD);
    await act(async () => {
      await result.current.submit({ ...NEW_VALUES, newGym: { ...NEW_DRAFT, instagram: " " } });
    });
    expect(mockToast.success).toHaveBeenCalledWith("You joined Ronin BJJ.");
  });

  it("Edit Profile: a joined New gym draft with a handle says so too", async () => {
    mockHomeGym = [JOINED];
    const { result } = renderSubmit(true, NEW_GYM_FIELD);
    await act(async () => {
      await result.current.submit(NEW_VALUES);
    });
    expect(mockToast.success).toHaveBeenCalledWith({
      text1: "You joined Ronin BJJ.",
      description: "Gym Instagram not saved. Only a gym manager can set it.",
    });
    expect(mockReplace).toHaveBeenCalledWith("/(app)/profile");
  });

  it("sends free agent as mode free_agent", async () => {
    mockHomeGym = [{ data: { outcome: "free_agent", gym: null }, error: null }];
    const { result } = renderSubmit(false, NEW_GYM_FIELD);
    await act(async () => {
      await result.current.submit({ ...VALUES, gymId: "free_agent" });
    });
    expect(homeGymCalls()).toEqual([`rpc:set_my_home_gym:${JSON.stringify({ p_mode: "free_agent" })}`]);
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it.each([
    ["gym_name_invalid", "Enter a gym name (2 to 80 characters, no links)."],
    ["gym_name_blocked", "That name isn't allowed. Try the gym's real name."],
    ["city_required", "Pick a city from the list."],
    ["too_many_unlisted_gyms", "You've added 3 gyms already. Pick one of them, or choose Free agent for now."],
    ["rate_limited", "Too many new gyms today. Try again tomorrow."],
    ["gym_not_selectable", "That gym isn't available. Pick another one."],
    ["invalid_instagram_handle", "That Instagram handle isn't valid."],
  ])("keeps the athlete on the step with inline copy on %s (profile saved)", async (hint, copy) => {
    mockHomeGym = [hintError(hint)];
    const { result } = renderSubmit(false, NEW_GYM_FIELD);
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.submit(NEW_VALUES);
    });
    expect(result.current.error).toBe(copy);
    expect(result.current.loading).toBe(false);
    expect(mockUpdates).toHaveLength(1);
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockRefreshAthlete).not.toHaveBeenCalled();
    expect(outcome).toEqual({ ok: false, code: expect.any(String) });
  });

  it("returns GYM_EXISTS so the step can reopen the sheet on the listed gym", async () => {
    mockHomeGym = [hintError("gym_exists", "g-listed")];
    const { result } = renderSubmit(false, NEW_GYM_FIELD);
    let outcome: unknown;
    await act(async () => {
      outcome = await result.current.submit(NEW_VALUES);
    });
    expect(outcome).toEqual({ ok: false, code: "GYM_EXISTS" });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("retries gym_changed_retry once inside the wrapper and succeeds", async () => {
    mockHomeGym = [hintError("gym_changed_retry"), SET_G1];
    const { result } = renderSubmit(false);
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(homeGymCalls()).toHaveLength(2);
    expect(result.current.error).toBeNull();
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("shows the retry copy when gym_changed_retry also fails the second time", async () => {
    mockHomeGym = [hintError("gym_changed_retry")];
    const { result } = renderSubmit(false);
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(homeGymCalls()).toHaveLength(2);
    expect(result.current.error).toBe("Couldn't save. Try again.");
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("shows the connection fallback for an unexpected failure", async () => {
    mockHomeGym = [{ data: null, error: { code: "", message: "TypeError: Network request failed", details: "", hint: "" } }];
    const { result } = renderSubmit(false);
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(result.current.error).toBe("Couldn't save your gym. Check your connection and try again.");
  });

  it("a retry after a refusal updates the inserted row instead of inserting again", async () => {
    mockHomeGym = [hintError("rate_limited"), SET_G1];
    const { result } = renderSubmit(false, MANAGER_BLANK_GYM, null);
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(mockInsertCount).toBe(1);
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(mockInsertCount).toBe(1);
    expect(mockCalls).toContain("update:athletes");
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("records the waiver acknowledgement after the profile insert and BEFORE set_my_home_gym (review minor 1)", async () => {
    mockAckExists = false;
    mockHomeGym = [hintError("gym_exists", "g-listed")];
    const { result } = renderSubmit(false, NEW_GYM_FIELD, null);
    await act(async () => {
      await result.current.submit(NEW_VALUES);
    });
    const order = mockCalls.map((c) => c.split(":").slice(0, 2).join(":"));
    const insertAthlete = order.indexOf("insert:athletes");
    const insertAck = order.indexOf("insert:waiver_acknowledgements");
    const gym = order.indexOf("rpc:set_my_home_gym");
    expect(insertAthlete).toBeGreaterThanOrEqual(0);
    expect(insertAck).toBeGreaterThan(insertAthlete);
    expect(gym).toBeGreaterThan(insertAck);
    // A gym refusal still leaves the legal agreement saved.
    expect(result.current.error).not.toBeNull();
  });

  it.each([
    ["RPC_MISSING", { code: "PGRST202", message: "Could not find the function", details: "", hint: "" }],
    ["NOT_AUTHORIZED", { code: "P0001", message: "not authorized", details: "", hint: "not_authorized" }],
    ["an unexpected failure", { code: "", message: "TypeError: Network request failed", details: "", hint: "" }],
  ])("shows the neutral copy for %s on a screen with no gym field (invite setup)", async (_label, error) => {
    mockHomeGym = [{ data: null, error }];
    const { result } = renderSubmit(false, NEW_GYM_FIELD, "me-1", false);
    await act(async () => {
      await result.current.submit({ ...VALUES, gymId: "free_agent" });
    });
    expect(result.current.error).toBe("Couldn't save. Try again.");
  });

  it("keeps the gym copy for those failures on the setup step (it has a gym field)", async () => {
    mockHomeGym = [{ data: null, error: { code: "P0001", message: "not authorized", details: "", hint: "not_authorized" } }];
    const { result } = renderSubmit(false);
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(result.current.error).toBe("Sign in again to pick your gym.");
  });

  it("clearGymError drops a gym refusal but never a profile save error (review minor 5)", async () => {
    mockHomeGym = [hintError("gym_exists", "g-listed")];
    const { result } = renderSubmit(false, NEW_GYM_FIELD);
    await act(async () => {
      await result.current.submit(NEW_VALUES);
    });
    expect(result.current.error).not.toBeNull();
    act(() => result.current.clearGymError());
    expect(result.current.error).toBeNull();

    mockStatus = "pending";
    mockHomeGym = [SET_G1];
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(result.current.error).toBe("Profile saved but activation failed. Please try again.");
    act(() => result.current.clearGymError());
    expect(result.current.error).toBe("Profile saved but activation failed. Please try again.");
  });

  it("ignores a second tap while a submit runs", async () => {
    const { result } = renderSubmit(false);
    await act(async () => {
      await Promise.all([result.current.submit(VALUES), result.current.submit(VALUES)]);
    });
    expect(homeGymCalls()).toHaveLength(1);
    expect(mockUpdates).toHaveLength(1);
  });

  it("reports an activation failure after the gym is set", async () => {
    mockStatus = "pending";
    const { result } = renderSubmit(false);
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(result.current.error).toBe("Profile saved but activation failed. Please try again.");
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe("athlete_activated (PostHog, spec posthog-analytics row 5)", () => {
  it("fires once via trackOnce keyed by the athlete id after the verified activation", async () => {
    mockAuthAthlete = { status: "pending" };
    const { result } = renderSubmit(false);
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(mockTrackOnce).toHaveBeenCalledTimes(1);
    expect(mockTrackOnce).toHaveBeenCalledWith("athlete_activated:me-1", "athlete_activated", {
      source: "profile_setup",
      free_agent: false,
    });
    // Before the context refresh (the refresh can fail; activation already happened).
    expect(mockTrackOnce.mock.invocationCallOrder[0]).toBeLessThan(
      mockRefreshAthlete.mock.invocationCallOrder[0],
    );
  });

  it("keys on the inserted row for a brand-new signup", async () => {
    const { result } = renderSubmit(false, MANAGER_BLANK_GYM, null);
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(mockTrackOnce).toHaveBeenCalledWith("athlete_activated:new-1", "athlete_activated", {
      source: "profile_setup",
      free_agent: false,
    });
  });

  it("carries invite_setup and free_agent from the invite screen", async () => {
    mockHomeGym = [{ data: { outcome: "free_agent", gym: null }, error: null }];
    const { result } = renderSubmit(false, NEW_GYM_FIELD, "me-1", false, "invite_setup");
    await act(async () => {
      await result.current.submit({ ...VALUES, gymId: "free_agent" });
    });
    expect(mockTrackOnce).toHaveBeenCalledWith("athlete_activated:me-1", "athlete_activated", {
      source: "invite_setup",
      free_agent: true,
    });
  });

  it("a New gym draft is not a free agent", async () => {
    mockHomeGym = [
      {
        data: { outcome: "created", gym: { id: "u1", name: "Ronin BJJ", city_label: "Toronto, ON, Canada", status: "unlisted" } },
        error: null,
      },
    ];
    const { result } = renderSubmit(false, NEW_GYM_FIELD);
    await act(async () => {
      await result.current.submit(NEW_VALUES);
    });
    expect(mockTrackOnce.mock.calls[0]?.[2]).toEqual({ source: "profile_setup", free_agent: false });
  });

  it("sends nothing when the gym call refuses or activation is not verified", async () => {
    mockHomeGym = [hintError("gym_exists", "g-listed")];
    const refused = renderSubmit(false, NEW_GYM_FIELD);
    await act(async () => {
      await refused.result.current.submit(NEW_VALUES);
    });
    expect(refused.result.current.error).not.toBeNull();
    mockHomeGym = [SET_G1];
    mockStatus = "pending";
    const { result } = renderSubmit(false);
    await act(async () => {
      await result.current.submit(VALUES);
    });
    expect(result.current.error).toBe("Profile saved but activation failed. Please try again.");
    expect(mockTrackOnce).not.toHaveBeenCalled();
  });

  it("sends nothing in Edit Profile or for an athlete who was already active", async () => {
    const edit = renderSubmit(true);
    await act(async () => {
      await edit.result.current.submit(VALUES);
    });
    mockAuthAthlete = { status: "active" };
    const again = renderSubmit(false);
    await act(async () => {
      await again.result.current.submit(VALUES);
    });
    expect(mockTrackOnce).not.toHaveBeenCalled();
  });
});
