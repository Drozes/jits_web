/**
 * jits-643p.6 (specs/signup-gk section 5 row 4): Finish on "Where you train"
 * writes City (and the derived display_name), then ONE `set_my_home_gym` for
 * the gym, free agent or new unlisted gym, checks activation on the fresh
 * guard row, tracks athlete_activated with source "onboarding", marks the
 * session "just activated" BEFORE refreshing the auth athlete, and replaces
 * to You're in. Before the activating gym write it re-arms the push hold,
 * bounded so a failed or hung storage write never blocks Finish. Tracks
 * `onboarding_step_completed` (train) on success and one closed-kind
 * `onboarding_step_error` per failed Finish (jits-643p.24).
 *
 * Source: apps/mobile/lib/onboarding/use-finish-signup.ts
 */
import { act, renderHook } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const mockUpdates: { table: string; payload: Record<string, unknown>; id?: unknown }[] = [];
let mockUpdateError: unknown = null;
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      update: (payload: Record<string, unknown>) => ({
        eq: (_col: string, id: unknown) => {
          mockUpdates.push({ table, payload, id });
          return Promise.resolve({ error: mockUpdateError });
        },
      }),
    }),
  },
}));
const mockSetMyHomeGym = jest.fn();
jest.mock("@jits/shared/api/gyms", () => ({
  ...jest.requireActual("@jits/shared/api/gyms"),
  setMyHomeGym: (...a: unknown[]) => mockSetMyHomeGym(...a),
}));
const mockGetCurrentAthleteResult = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({
  ...jest.requireActual("@jits/shared/api/queries"),
  getCurrentAthleteResult: (...a: unknown[]) => mockGetCurrentAthleteResult(...a),
}));
const mockSetGymInstagramHandle = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({
  ...jest.requireActual("@jits/shared/api/mutations"),
  setGymInstagramHandle: (...a: unknown[]) => mockSetGymInstagramHandle(...a),
}));
const mockTrackOnce = jest.fn();
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  trackOnce: (...a: unknown[]) => mockTrackOnce(...a),
}));
const mockMarkedAtRefresh: boolean[] = [];
const mockRefreshAthlete = jest.fn();
let mockAthlete: Record<string, unknown> | null = null;
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ user: { id: "u1" }, athlete: mockAthlete, refreshAthlete: mockRefreshAthlete }),
}));
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));
const mockToast = { success: jest.fn(), info: jest.fn(), error: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));

import { FINISH_COPY, useFinishSignup, type TrainValues } from "@/lib/onboarding/use-finish-signup";
import { clearJustActivated, wasJustActivated } from "@/lib/onboarding/session";
import { gymInstagramField, type GymInstagramField } from "@/lib/profile-setup/gym-instagram";
import { DEFER_PUSH_KEY, isPushDeferred } from "@/lib/invites/pending-invite";
import { DEVICE_WRITE_BUDGET_MS } from "@/lib/onboarding/settle-within";

const HIDDEN: GymInstagramField = { visible: false, readOnly: false, storedHandle: null, canManage: false };
const CITY = "Toronto, ON, Canada";
const PENDING = { id: "a1", status: "pending", first_name: "Ana", last_name: "Silva" };
const ACTIVE_ROW = { ...PENDING, status: "active", display_name: "Ana Silva" };
const GYM = { id: "g1", name: "Ronin Grappling", cityLabel: CITY, listed: true, instagramHandle: null };
const DRAFT = { name: "Ronin BJJ", cityLabel: CITY, instagram: "@roninbjj", staffClaim: true, typed: "ronin bjj" };

const freeAgent: TrainValues = { city: CITY, gymId: "free_agent", gymInstagram: "", gym: null, newGym: null };
const existing: TrainValues = { city: CITY, gymId: "g1", gymInstagram: "", gym: GYM, newGym: null };
const unlisted: TrainValues = { city: CITY, gymId: "new_gym", gymInstagram: "", gym: null, newGym: DRAFT };

function setup(field: GymInstagramField = HIDDEN) {
  return renderHook(() => useFinishSignup(field));
}

beforeEach(async () => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockUpdates.length = 0;
  mockMarkedAtRefresh.length = 0;
  mockUpdateError = null;
  clearJustActivated();
  mockAthlete = PENDING;
  mockSetMyHomeGym.mockResolvedValue({ ok: true, data: { outcome: "free_agent", gym: null } });
  mockGetCurrentAthleteResult.mockResolvedValue({ ok: true, data: ACTIVE_ROW });
  mockRefreshAthlete.mockImplementation(() => {
    mockMarkedAtRefresh.push(wasJustActivated());
    return Promise.resolve(true);
  });
});

it("free agent: writes City and the name, sets free agent, verifies, tracks, marks, then goes to You're in", async () => {
  const { result } = setup();
  let res: unknown;
  await act(async () => {
    res = await result.current.finish(freeAgent);
  });
  expect(res).toEqual({ ok: true });
  expect(mockUpdates).toEqual([{ table: "athletes", payload: { city: CITY, display_name: "Ana Silva" }, id: "a1" }]);
  expect(mockSetMyHomeGym).toHaveBeenCalledWith(expect.anything(), { mode: "free_agent" });
  expect(mockGetCurrentAthleteResult).toHaveBeenCalledWith(expect.anything(), "u1");
  expect(mockTrackOnce).toHaveBeenCalledWith("athlete_activated:a1", "athlete_activated", {
    source: "onboarding",
    free_agent: true,
  });
  expect(mockRefreshAthlete).toHaveBeenCalledWith(ACTIVE_ROW);
  expect(mockMarkedAtRefresh).toEqual([true]);
  expect(mockReplace).toHaveBeenCalledWith("/onboarding/done");
  expect(mockSetGymInstagramHandle).not.toHaveBeenCalled();
});

it("an existing gym: sets it by id, tracks free_agent false and says You joined on a join", async () => {
  mockSetMyHomeGym.mockResolvedValue({
    ok: true,
    data: { outcome: "joined", gym: { id: "g1", name: "Ronin Grappling", status: "active", city_label: CITY } },
  });
  const { result } = setup();
  await act(async () => {
    await result.current.finish(existing);
  });
  expect(mockSetMyHomeGym).toHaveBeenCalledWith(expect.anything(), { mode: "existing", gymId: "g1" });
  expect(mockTrackOnce).toHaveBeenCalledWith("athlete_activated:a1", "athlete_activated", {
    source: "onboarding",
    free_agent: false,
  });
  expect(mockToast.success).toHaveBeenCalledWith("You joined Ronin Grappling.");
  expect(mockReplace).toHaveBeenCalledWith("/onboarding/done");
});

it("a new unlisted gym: sends the draft as one set_my_home_gym 'new' call", async () => {
  const { result } = setup();
  await act(async () => {
    await result.current.finish(unlisted);
  });
  expect(mockSetMyHomeGym).toHaveBeenCalledTimes(1);
  expect(mockSetMyHomeGym).toHaveBeenCalledWith(expect.anything(), {
    mode: "new",
    name: "Ronin BJJ",
    cityLabel: CITY,
    instagram: "roninbjj",
    staffClaim: true,
  });
  expect(mockReplace).toHaveBeenCalledWith("/onboarding/done");
});

it("a gym refusal shows its copy, returns its code and never marks or leaves", async () => {
  mockSetMyHomeGym.mockResolvedValue({
    ok: false,
    error: { code: "GYM_EXISTS", message: "That gym is already listed.", hint: "gym_exists" },
  });
  const { result } = setup();
  let res: unknown;
  await act(async () => {
    res = await result.current.finish(unlisted);
  });
  expect(res).toEqual({ ok: false, code: "GYM_EXISTS" });
  expect(result.current.error).toBe("That gym is already listed.");
  expect(wasJustActivated()).toBe(false);
  expect(mockReplace).not.toHaveBeenCalled();
  expect(mockTrackOnce).not.toHaveBeenCalled();
});

it("activation check: a row still pending after the gym write is an error, no event, no Done", async () => {
  mockGetCurrentAthleteResult.mockResolvedValue({ ok: true, data: { ...ACTIVE_ROW, status: "pending" } });
  const { result } = setup();
  await act(async () => {
    await result.current.finish(freeAgent);
  });
  expect(result.current.error).toBe(FINISH_COPY.activationFailed);
  expect(mockTrackOnce).not.toHaveBeenCalled();
  expect(mockRefreshAthlete).not.toHaveBeenCalled();
  expect(wasJustActivated()).toBe(false);
  expect(mockReplace).not.toHaveBeenCalled();
});

it("activation check: a failed read is treated as not activated", async () => {
  mockGetCurrentAthleteResult.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
  const { result } = setup();
  await act(async () => {
    await result.current.finish(freeAgent);
  });
  expect(result.current.error).toBe(FINISH_COPY.activationFailed);
  expect(mockReplace).not.toHaveBeenCalled();
});

it("a failed athlete write stops before the gym write", async () => {
  mockUpdateError = { code: "500", message: "boom" };
  const { result } = setup();
  await act(async () => {
    await result.current.finish(freeAgent);
  });
  expect(result.current.error).toBe(FINISH_COPY.saveFailed);
  expect(mockSetMyHomeGym).not.toHaveBeenCalled();
});

it("a double tap sends one Finish", async () => {
  const { result } = setup();
  await act(async () => {
    await Promise.all([result.current.finish(freeAgent), result.current.finish(freeAgent)]);
  });
  expect(mockSetMyHomeGym).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledTimes(1);
});

it("a manager's Gym Instagram for their gym is written after the gym", async () => {
  mockSetGymInstagramHandle.mockResolvedValue({ ok: true, data: { applied: true, instagramHandle: "ronin" } });
  const field = gymInstagramField("g1", GYM, { managedGymIds: ["g1"], isAdmin: false });
  const { result } = setup(field);
  await act(async () => {
    await result.current.finish({ ...existing, gymInstagram: "@ronin" });
  });
  expect(mockSetGymInstagramHandle).toHaveBeenCalledWith(expect.anything(), { gymId: "g1", handle: "ronin" });
  expect(mockSetMyHomeGym.mock.invocationCallOrder[0]).toBeLessThan(
    mockSetGymInstagramHandle.mock.invocationCallOrder[0],
  );
  expect(mockReplace).toHaveBeenCalledWith("/onboarding/done");
});

it("a member never writes the Gym Instagram, even for a gym with none (jits-643p.9)", async () => {
  const field = gymInstagramField("g1", GYM, { managedGymIds: [], isAdmin: false });
  expect(field.visible).toBe(false);
  const { result } = setup(field);
  await act(async () => {
    await result.current.finish({ ...existing, gymInstagram: "@ronin" });
  });
  expect(mockSetMyHomeGym).toHaveBeenCalledTimes(1);
  expect(mockSetGymInstagramHandle).not.toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith("/onboarding/done");
});

describe("a typed gym Instagram the server did not store is said, not dropped (jits-643p.21)", () => {
  const RONIN = { id: "g9", name: "Ronin BJJ", status: "unlisted", city_label: CITY };
  const NOT_SAVED = "Gym Instagram not saved. Only a gym manager can set it.";

  it("a New gym draft with a handle that joins someone else's gym: You joined, plus the not-saved line", async () => {
    mockSetMyHomeGym.mockResolvedValue({ ok: true, data: { outcome: "joined", gym: RONIN } });
    const { result } = setup();
    await act(async () => {
      await result.current.finish(unlisted);
    });
    expect(mockSetMyHomeGym).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ instagram: "roninbjj" }));
    expect(mockToast.success).toHaveBeenCalledTimes(1);
    expect(mockToast.success).toHaveBeenCalledWith({ text1: "You joined Ronin BJJ.", description: NOT_SAVED });
    expect(mockToast.info).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith("/onboarding/done");
  });

  it("a New gym draft with no handle that joins: the plain You joined", async () => {
    mockSetMyHomeGym.mockResolvedValue({ ok: true, data: { outcome: "joined", gym: RONIN } });
    const { result } = setup();
    await act(async () => {
      await result.current.finish({ ...unlisted, newGym: { ...DRAFT, instagram: "" } });
    });
    expect(mockToast.success).toHaveBeenCalledWith("You joined Ronin BJJ.");
    expect(mockToast.info).not.toHaveBeenCalled();
  });

  it("a New gym the athlete created keeps its handle: no notice", async () => {
    mockSetMyHomeGym.mockResolvedValue({ ok: true, data: { outcome: "created", gym: RONIN } });
    const { result } = setup();
    await act(async () => {
      await result.current.finish(unlisted);
    });
    expect(mockToast.success).not.toHaveBeenCalled();
    expect(mockToast.info).not.toHaveBeenCalled();
    expect(mockToast.error).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith("/onboarding/done");
  });

  it("a typed handle the RPC answers applied:false for (gym with none): Gym Instagram not saved", async () => {
    mockSetMyHomeGym.mockResolvedValue({ ok: true, data: { outcome: "set", gym: { ...RONIN, id: "g1" } } });
    mockSetGymInstagramHandle.mockResolvedValue({
      ok: true,
      data: { gymId: "g1", applied: false, instagramHandle: null },
    });
    const field = gymInstagramField("g1", GYM, { managedGymIds: ["g1"], isAdmin: false });
    const { result } = setup(field);
    await act(async () => {
      await result.current.finish({ ...existing, gymInstagram: "@ronin" });
    });
    expect(mockSetGymInstagramHandle).toHaveBeenCalledWith(expect.anything(), { gymId: "g1", handle: "ronin" });
    expect(mockToast.info).toHaveBeenCalledWith({
      type: "info",
      text1: "Gym Instagram not saved",
      description: "Only a gym manager can set it.",
    });
  });

  it("applied:false on a gym that has a handle: not saved, and names the stored handle", async () => {
    mockSetMyHomeGym.mockResolvedValue({ ok: true, data: { outcome: "set", gym: { ...RONIN, id: "g1" } } });
    mockSetGymInstagramHandle.mockResolvedValue({
      ok: true,
      data: { gymId: "g1", applied: false, instagramHandle: "ronin_hq" },
    });
    const field = gymInstagramField("g1", { ...GYM, instagramHandle: "ronin_old" }, { managedGymIds: [], isAdmin: true });
    const { result } = setup(field);
    await act(async () => {
      await result.current.finish({ ...existing, gym: { ...GYM, instagramHandle: "ronin_old" }, gymInstagram: "@ronin" });
    });
    expect(mockToast.info).toHaveBeenCalledWith(
      expect.objectContaining({
        text1: "Gym Instagram not saved",
        description: "Only a gym manager can set it. Your gym is tagged as @ronin_hq.",
      }),
    );
  });

  it("a saved manager write shows nothing", async () => {
    mockSetMyHomeGym.mockResolvedValue({ ok: true, data: { outcome: "set", gym: { ...RONIN, id: "g1" } } });
    mockSetGymInstagramHandle.mockResolvedValue({ ok: true, data: { gymId: "g1", applied: true, instagramHandle: "ronin" } });
    const field = gymInstagramField("g1", GYM, { managedGymIds: ["g1"], isAdmin: false });
    const { result } = setup(field);
    await act(async () => {
      await result.current.finish({ ...existing, gymInstagram: "@ronin" });
    });
    expect(mockToast.info).not.toHaveBeenCalled();
    expect(mockToast.success).not.toHaveBeenCalled();
  });
});

describe("push hold", () => {
  it("re-arms the hold before the activating gym write, so the OS prompt waits past You're in", async () => {
    expect(await isPushDeferred()).toBe(false);
    let heldAtGymWrite: boolean | null = null;
    mockSetMyHomeGym.mockImplementation(async () => {
      heldAtGymWrite = await isPushDeferred();
      return { ok: true, data: { outcome: "free_agent", gym: null } };
    });
    const { result } = setup();
    await act(async () => {
      await result.current.finish(freeAgent);
    });
    expect(heldAtGymWrite).toBe(true);
    expect(await isPushDeferred()).toBe(true);
    expect(mockReplace).toHaveBeenCalledWith("/onboarding/done");
  });

  it("a stale hold (past the 4-day cap) is re-armed too", async () => {
    await AsyncStorage.setItem(DEFER_PUSH_KEY, String(Date.now() - 5 * 24 * 60 * 60 * 1000));
    expect(await isPushDeferred()).toBe(false);
    const { result } = setup();
    await act(async () => {
      await result.current.finish(freeAgent);
    });
    expect(await isPushDeferred()).toBe(true);
  });

  it("a failing hold write never blocks Finish", async () => {
    jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("disk full"));
    const { result } = setup();
    let res: unknown;
    await act(async () => {
      res = await result.current.finish(freeAgent);
    });
    expect(res).toEqual({ ok: true });
    expect(mockSetMyHomeGym).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/onboarding/done");
  });

  it("a hung hold write gives way after the budget and Finish goes on", async () => {
    jest.useFakeTimers();
    try {
      jest.spyOn(AsyncStorage, "setItem").mockImplementationOnce(() => new Promise<void>(() => {}));
      const { result } = setup();
      let res: unknown;
      let pending!: Promise<unknown>;
      await act(async () => {
        pending = result.current.finish(freeAgent);
      });
      expect(mockSetMyHomeGym).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(DEVICE_WRITE_BUDGET_MS);
        res = await pending;
      });
      expect(res).toEqual({ ok: true });
      expect(mockSetMyHomeGym).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith("/onboarding/done");
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("clearGymError", () => {
  it("clears a gym refusal", async () => {
    mockSetMyHomeGym.mockResolvedValue({
      ok: false,
      error: { code: "GYM_EXISTS", message: "That gym is already listed.", hint: "gym_exists" },
    });
    const { result } = setup();
    await act(async () => {
      await result.current.finish(unlisted);
    });
    expect(result.current.error).toBe("That gym is already listed.");
    act(() => result.current.clearGymError());
    expect(result.current.error).toBeNull();
  });

  it("keeps a save or activation error", async () => {
    mockGetCurrentAthleteResult.mockResolvedValue({ ok: true, data: { ...ACTIVE_ROW, status: "pending" } });
    const { result } = setup();
    await act(async () => {
      await result.current.finish(freeAgent);
    });
    act(() => result.current.clearGymError());
    expect(result.current.error).toBe(FINISH_COPY.activationFailed);
  });
});

describe("step events (jits-643p.24)", () => {
  const stepCalls = () => mockTrack.mock.calls.filter((c) => String(c[0]).startsWith("onboarding_step_"));

  async function finishWith(values: TrainValues) {
    const { result } = setup();
    await act(async () => {
      await result.current.finish(values);
    });
  }

  it("a Finish that activates tracks onboarding_step_completed for train", async () => {
    await finishWith(freeAgent);
    expect(stepCalls()).toEqual([["onboarding_step_completed", { step: "train", step_index: 4 }]]);
  });

  it("a gym refusal is a validation error, with no code or message sent", async () => {
    mockSetMyHomeGym.mockResolvedValue({
      ok: false,
      error: { code: "GYM_EXISTS", message: "That gym is already listed.", hint: "gym_exists" },
    });
    await finishWith(unlisted);
    expect(stepCalls()).toEqual([["onboarding_step_error", { step: "train", kind: "validation" }]]);
  });

  it("a row still pending after the gym write is an activation error", async () => {
    mockGetCurrentAthleteResult.mockResolvedValue({ ok: true, data: { ...ACTIVE_ROW, status: "pending" } });
    await finishWith(freeAgent);
    expect(stepCalls()).toEqual([["onboarding_step_error", { step: "train", kind: "activation" }]]);
  });

  it("a failed verify read keeps the read's kind", async () => {
    mockGetCurrentAthleteResult.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    await finishWith(freeAgent);
    expect(stepCalls()).toEqual([["onboarding_step_error", { step: "train", kind: "server" }]]);
  });

  it("a failed athlete write is a server error; a missing gym choice is validation", async () => {
    mockUpdateError = { code: "500", message: "boom" };
    await finishWith(freeAgent);
    expect(stepCalls()).toEqual([["onboarding_step_error", { step: "train", kind: "server" }]]);
    mockTrack.mockClear();
    mockUpdateError = null;
    await finishWith({ ...freeAgent, gymId: "" });
    expect(stepCalls()).toEqual([["onboarding_step_error", { step: "train", kind: "validation" }]]);
  });
});
