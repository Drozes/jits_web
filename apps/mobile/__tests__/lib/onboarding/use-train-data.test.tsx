/**
 * jits-643p.21 (review nits of jits-643p.9): `useTrainData` gives "Where you
 * train" its City suggestions and the gym manager access. Platform admins and
 * founders count as admins; a failed manager read falls back to no managed
 * gyms (a manager is treated as a member, nothing is written) and never
 * blocks the City suggestions.
 *
 * Source: apps/mobile/lib/onboarding/use-train-data.ts
 */
import { act, renderHook } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockGetGymCitySuggestions = jest.fn();
jest.mock("@jits/shared/api/gyms", () => ({
  ...jest.requireActual("@jits/shared/api/gyms"),
  getGymCitySuggestions: (...a: unknown[]) => mockGetGymCitySuggestions(...a),
}));
const mockGetManagedGyms = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({
  ...jest.requireActual("@jits/shared/api/queries"),
  getManagedGyms: (...a: unknown[]) => mockGetManagedGyms(...a),
}));

import { useTrainData } from "@/lib/onboarding/use-train-data";
import { FALLBACK_CITY_SUGGESTIONS } from "@/lib/profile-setup/use-setup-data";

/** Renders and lets both reads settle (their state updates land inside act). */
async function render(athleteId: string | null, role: string | null) {
  const hook = renderHook(() => useTrainData(athleteId, role));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return hook;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetGymCitySuggestions.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
  mockGetManagedGyms.mockResolvedValue([]);
});

it("a founder counts as an admin", async () => {
  const { result } = await render("a1", "founder");
  expect(result.current.access.isAdmin).toBe(true);
  expect(mockGetManagedGyms).toHaveBeenCalledWith(expect.anything(), "a1");
});

it("an admin counts as an admin; a member and a missing role do not", async () => {
  expect((await render("a1", "admin")).result.current.access.isAdmin).toBe(true);
  expect((await render("a1", "member")).result.current.access.isAdmin).toBe(false);
  expect((await render("a1", null)).result.current.access.isAdmin).toBe(false);
});

it("the managed gyms come from getManagedGyms", async () => {
  mockGetManagedGyms.mockResolvedValue([{ gymId: "g1" }, { gymId: "g2" }]);
  const { result } = await render("a1", "member");
  expect(result.current.access).toEqual({ managedGymIds: ["g1", "g2"], isAdmin: false });
});

it("a failed getManagedGyms (a rejection) falls back to no managed gyms and keeps the City suggestions", async () => {
  mockGetManagedGyms.mockRejectedValue(new Error("network"));
  mockGetGymCitySuggestions.mockResolvedValue({ ok: true, data: [{ city_label: "Toronto, ON, Canada" }] });
  const { result } = await render("a1", "member");
  expect(mockGetManagedGyms).toHaveBeenCalled();
  expect(result.current.cities).toEqual(["Toronto, ON, Canada"]);
  expect(result.current.access).toEqual({ managedGymIds: [], isAdmin: false });
});

it("a failed getManagedGyms for a founder still leaves them an admin", async () => {
  mockGetManagedGyms.mockRejectedValue(new Error("network"));
  const { result } = await render("a1", "founder");
  expect(mockGetManagedGyms).toHaveBeenCalled();
  expect(result.current.access).toEqual({ managedGymIds: [], isAdmin: true });
});

it("with no athlete id it does not read managed gyms; failed City suggestions fall back to the metro list", async () => {
  const { result } = await render(null, "member");
  expect(mockGetGymCitySuggestions).toHaveBeenCalled();
  expect(mockGetManagedGyms).not.toHaveBeenCalled();
  expect(result.current.cities).toEqual([...FALLBACK_CITY_SUGGESTIONS]);
});
