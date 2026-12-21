/**
 * The generic signup step save: one profile write through the typed
 * wrapper, the fresh row handed to the auth context before the caller
 * navigates, inline error copy, no double write on a double tap, and the
 * step events `onboarding_step_completed` / `onboarding_step_error`
 * (jits-643p.24).
 *
 * Source: apps/mobile/lib/onboarding/use-step-save.ts
 */
import { act, renderHook } from "@testing-library/react-native";

const mockRefreshAthlete = jest.fn();
let mockAthlete: { id: string; status?: string | null } | null = { id: "a1" };
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ athlete: mockAthlete, refreshAthlete: mockRefreshAthlete }),
}));
const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: (...a: unknown[]) => mockTrack(...a) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
const mockUpdate = jest.fn();
jest.mock("@jits/shared/api/athlete-profile", () => ({
  updateMyAthleteProfile: (...a: unknown[]) => mockUpdate(...a),
}));

import { STEP_SAVE_COPY, useStepSave } from "@/lib/onboarding/use-step-save";
import { clearJustActivated, wasJustActivated } from "@/lib/onboarding/session";

const row = { id: "a1", first_name: "Ana" };

beforeEach(() => {
  jest.clearAllMocks();
  mockAthlete = { id: "a1" };
  clearJustActivated();
  mockRefreshAthlete.mockResolvedValue(true);
  mockUpdate.mockResolvedValue({ ok: true, data: row });
});

it("writes the fields for the signed-in athlete and refreshes auth with the returned row", async () => {
  const { result } = renderHook(() => useStepSave());
  let ok = false;
  await act(async () => {
    ok = await result.current.save({ first_name: "Ana" });
  });
  expect(ok).toBe(true);
  expect(mockUpdate).toHaveBeenCalledWith({ tag: "client" }, "a1", { first_name: "Ana" });
  expect(mockRefreshAthlete).toHaveBeenCalledWith(row);
  expect(result.current.error).toBeNull();
  expect(result.current.saving).toBe(false);
});

it("a second tap while saving writes nothing", async () => {
  let resolve!: (v: unknown) => void;
  mockUpdate.mockReturnValue(new Promise((r) => (resolve = r)));
  const { result } = renderHook(() => useStepSave());
  let first!: Promise<boolean>;
  let second = true;
  await act(async () => {
    first = result.current.save({ gender: "M" });
    second = await result.current.save({ gender: "M" });
  });
  expect(second).toBe(false);
  expect(result.current.saving).toBe(true);
  await act(async () => {
    resolve({ ok: true, data: row });
    await first;
  });
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  expect(result.current.saving).toBe(false);
});

it("a failed write shows the generic line and does not refresh", async () => {
  mockUpdate.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
  const { result } = renderHook(() => useStepSave());
  let ok = true;
  await act(async () => {
    ok = await result.current.save({ gender: "M" });
  });
  expect(ok).toBe(false);
  expect(result.current.error).toBe(STEP_SAVE_COPY.generic);
  expect(mockRefreshAthlete).not.toHaveBeenCalled();
  act(() => result.current.clearError());
  expect(result.current.error).toBeNull();
});

it("an Instagram CHECK violation names the handle", async () => {
  mockUpdate.mockResolvedValue({
    ok: false,
    error: { code: "UNKNOWN", message: "x", raw: { code: "23514", message: 'violates check constraint "chk_athletes_instagram_handle"' } },
  });
  const { result } = renderHook(() => useStepSave());
  await act(async () => {
    await result.current.save({ instagram_handle: "bad" });
  });
  expect(result.current.error).toBe(STEP_SAVE_COPY.instagram);
});

it("a thrown write is caught as the generic line", async () => {
  mockUpdate.mockRejectedValue(new Error("network"));
  const { result } = renderHook(() => useStepSave());
  let ok = true;
  await act(async () => {
    ok = await result.current.save({ gender: "F" });
  });
  expect(ok).toBe(false);
  expect(result.current.error).toBe(STEP_SAVE_COPY.generic);
});

it("with no athlete row it writes nothing", async () => {
  mockAthlete = null;
  const { result } = renderHook(() => useStepSave());
  let ok = true;
  await act(async () => {
    ok = await result.current.save({ gender: "F" });
  });
  expect(ok).toBe(false);
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(result.current.error).toBe(STEP_SAVE_COPY.generic);
});

describe("activation fallback", () => {
  it("a write that activates a pending athlete marks the session just-activated before the refresh", async () => {
    mockAthlete = { id: "a1", status: "pending" };
    const active = { ...row, status: "active" };
    mockUpdate.mockResolvedValue({ ok: true, data: active });
    let markedAtRefresh: boolean | null = null;
    mockRefreshAthlete.mockImplementation(async () => {
      markedAtRefresh = wasJustActivated();
      return true;
    });
    const { result } = renderHook(() => useStepSave());
    let ok = false;
    await act(async () => {
      ok = await result.current.save({ current_weight: 165 });
    });
    expect(ok).toBe(true);
    expect(markedAtRefresh).toBe(true);
    expect(mockRefreshAthlete).toHaveBeenCalledWith(active);
  });

  it("an athlete with no status yet counts as pending (the resolver's rule) and is marked on activation", async () => {
    mockAthlete = { id: "a1" };
    const active = { ...row, status: "active" };
    mockUpdate.mockResolvedValue({ ok: true, data: active });
    const { result } = renderHook(() => useStepSave());
    await act(async () => {
      await result.current.save({ current_weight: 165 });
    });
    expect(wasJustActivated()).toBe(true);
  });

  it("a pending athlete who stays pending is not marked", async () => {
    mockAthlete = { id: "a1", status: "pending" };
    mockUpdate.mockResolvedValue({ ok: true, data: { ...row, status: "pending" } });
    const { result } = renderHook(() => useStepSave());
    await act(async () => {
      await result.current.save({ gender: "M" });
    });
    expect(wasJustActivated()).toBe(false);
  });

  it("an already-active athlete saving is not marked", async () => {
    mockAthlete = { id: "a1", status: "active" };
    mockUpdate.mockResolvedValue({ ok: true, data: { ...row, status: "active" } });
    const { result } = renderHook(() => useStepSave());
    await act(async () => {
      await result.current.save({ gender: "M" });
    });
    expect(wasJustActivated()).toBe(false);
  });

  it("a failed write is not marked", async () => {
    mockAthlete = { id: "a1", status: "pending" };
    mockUpdate.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const { result } = renderHook(() => useStepSave());
    await act(async () => {
      await result.current.save({ gender: "M" });
    });
    expect(wasJustActivated()).toBe(false);
  });
});

describe("step events (jits-643p.24)", () => {
  async function saveWith(step?: "about" | "game") {
    const { result } = renderHook(() => useStepSave(step));
    await act(async () => {
      await result.current.save({ gender: "M" });
    });
  }

  it("a successful save tracks onboarding_step_completed with the step and its index, and nothing else", async () => {
    await saveWith("about");
    expect(mockTrack.mock.calls).toEqual([["onboarding_step_completed", { step: "about", step_index: 2 }]]);
    mockTrack.mockClear();
    await saveWith("game");
    expect(mockTrack.mock.calls).toEqual([["onboarding_step_completed", { step: "game", step_index: 3 }]]);
  });

  it("without a step it tracks nothing", async () => {
    await saveWith();
    mockUpdate.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    await saveWith();
    expect(mockTrack).not.toHaveBeenCalled();
  });

  it.each([
    ["a server refusal", { ok: false, error: { code: "UNKNOWN", message: "x", raw: { code: "P0001", message: "x" } } }, "server"],
    ["a check violation", { ok: false, error: { code: "UNKNOWN", message: "x", raw: { code: "23514", message: "violates check constraint" } } }, "validation"],
    ["a network failure", { ok: false, error: { code: "UNKNOWN", message: "x", raw: { code: "", message: "TypeError: Network request failed" } } }, "network"],
  ] as const)("%s tracks onboarding_step_error with its kind and no message", async (_label, res, kind) => {
    mockUpdate.mockResolvedValue(res);
    await saveWith("game");
    expect(mockTrack.mock.calls).toEqual([["onboarding_step_error", { step: "game", kind }]]);
  });

  it("a thrown write is a network error; no athlete row is a server error", async () => {
    mockUpdate.mockRejectedValue(new Error("offline"));
    await saveWith("about");
    expect(mockTrack).toHaveBeenLastCalledWith("onboarding_step_error", { step: "about", kind: "network" });
    mockAthlete = null;
    await saveWith("about");
    expect(mockTrack).toHaveBeenLastCalledWith("onboarding_step_error", { step: "about", kind: "server" });
  });

  it("a double tap that writes nothing tracks nothing", async () => {
    let resolve!: (v: unknown) => void;
    mockUpdate.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result } = renderHook(() => useStepSave("game"));
    let first!: Promise<boolean>;
    await act(async () => {
      first = result.current.save({ gender: "M" });
      await result.current.save({ gender: "M" });
    });
    expect(mockTrack).not.toHaveBeenCalled();
    await act(async () => {
      resolve({ ok: true, data: row });
      await first;
    });
    expect(mockTrack).toHaveBeenCalledTimes(1);
  });
});
