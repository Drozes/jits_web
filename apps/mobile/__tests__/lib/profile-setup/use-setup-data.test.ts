/**
 * A failed athlete read in the setup wizard is an error, not "no row yet".
 *
 * Treated as "no row", the wizard's submit takes the INSERT path, which RLS
 * refuses (athletes has no INSERT policy), and the athlete is stuck. It must
 * surface through the screen's existing error / Try Again state instead.
 */
import { act, renderHook, waitFor } from "@testing-library/react-native";

type Res = { data: unknown; error: unknown };
const mockTables: Record<string, Res[]> = {};

/** Every builder method chains; `maybeSingle` / `order` / `limit` resolve. */
function mockBuilder(table: string) {
  const next = () => mockTables[table].shift() ?? { data: null, error: null };
  const chain: Record<string, unknown> = {};
  for (const m of ["select", "eq", "limit"]) chain[m] = () => chain;
  chain.maybeSingle = () => Promise.resolve(next());
  chain.order = () => Promise.resolve(next());
  return chain;
}

let mockRpc: Res | "throw" = { data: null, error: null };
const mockRpcCalls: [string, unknown][] = [];

jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    from: (t: string) => mockBuilder(t),
    rpc: (fn: string, args: unknown) => {
      mockRpcCalls.push([fn, args]);
      if (mockRpc === "throw") throw new Error("boom");
      return Promise.resolve(mockRpc);
    },
  },
}));

import { NA_CITIES } from "@jits/shared/geo";
import {
  ATHLETE_READ_FAILED_MESSAGE,
  FALLBACK_CITY_SUGGESTIONS,
  buildCitySuggestions,
  useSetupData,
} from "@/lib/profile-setup/use-setup-data";

const ATHLETE = {
  id: "me-1",
  display_name: null,
  first_name: null,
  last_name: null,
  current_weight: null,
  primary_gym_id: null,
  status: "pending",
  gender: null,
  date_of_birth: null,
  city: null,
  free_agent: false,
  instagram_handle: null,
  platform_role: "member",
};

function seed(athlete: Res) {
  mockTables.athletes = [athlete];
  // No gym list read (jits-jtqh): only the current gym is read, by id.
  mockTables.gyms = [];
  mockTables.waivers = [{ data: { id: "w1" }, error: null }];
  mockTables.waiver_acknowledgements = [{ data: null, error: null }];
  mockTables.gym_managers = [{ data: [], error: null }];
}

const MISSING_RPC = { code: "PGRST202", message: "Could not find the function", details: "", hint: "" };

beforeEach(() => {
  mockRpc = { data: null, error: MISSING_RPC };
  mockRpcCalls.length = 0;
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("useSetupData", () => {
  it("surfaces a failed athlete read as an error with no data", async () => {
    seed({ data: null, error: { code: "PGRST000", message: "network" } });
    const { result } = renderHook(() => useSetupData("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(ATHLETE_READ_FAILED_MESSAGE);
    expect(result.current.data).toBeNull();
  });

  it("recovers on reload (the Try Again button)", async () => {
    seed({ data: null, error: { code: "PGRST000", message: "network" } });
    const { result } = renderHook(() => useSetupData("u-1"));
    await waitFor(() => expect(result.current.error).toBe(ATHLETE_READ_FAILED_MESSAGE));

    seed({ data: ATHLETE, error: null });
    await act(async () => {
      await result.current.reload();
    });

    expect(result.current.error).toBeNull();
    expect(result.current.data?.athlete?.id).toBe("me-1");
    expect(result.current.data?.isEditing).toBe(false);
  });

  it("loads the gyms the athlete manages for the gym Instagram field", async () => {
    seed({ data: { ...ATHLETE, platform_role: "admin" }, error: null });
    mockTables.gym_managers = [{ data: [{ gym_id: "g1", gyms: { name: "Gym", city: null } }], error: null }];
    const { result } = renderHook(() => useSetupData("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data?.managedGymIds).toEqual(["g1"]);
    expect(result.current.data?.isAdmin).toBe(true);
  });

  it("reads the current gym whatever its status (an unlisted gym keeps its tag in edit)", async () => {
    seed({ data: { ...ATHLETE, primary_gym_id: "u1", status: "active" }, error: null });
    mockTables.gyms.push({
      data: { id: "u1", name: "Ronin BJJ", city: "Toronto", region: "ON", country: "Canada", status: "unlisted", instagram_handle: null },
      error: null,
    });
    const { result } = renderHook(() => useSetupData("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data?.currentGym).toEqual({
      id: "u1",
      name: "Ronin BJJ",
      cityLabel: "Toronto, ON, Canada",
      listed: false,
      instagramHandle: null,
    });
  });

  it("a current gym that is a merged entry is read as its target, listed (jits-6mk1.5)", async () => {
    seed({ data: { ...ATHLETE, primary_gym_id: "m1", status: "active" }, error: null });
    mockTables.gyms.push(
      {
        data: { id: "m1", name: "ronin bjj", city: "Toronto", region: "ON", country: "Canada", status: "merged", instagram_handle: null, merged_into_id: "t1" },
        error: null,
      },
      {
        data: { id: "t1", name: "Ronin Grappling Academy", city: "Toronto", region: "ON", country: "Canada", status: "active", instagram_handle: "ronin", merged_into_id: null },
        error: null,
      },
    );
    const { result } = renderHook(() => useSetupData("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data?.currentGym).toEqual({
      id: "t1",
      name: "Ronin Grappling Academy",
      cityLabel: "Toronto, ON, Canada",
      listed: true,
      instagramHandle: "ronin",
    });
  });

  it("a merged entry whose target cannot be read keeps its own name and no NOT LISTED YET tag", async () => {
    seed({ data: { ...ATHLETE, primary_gym_id: "m1", status: "active" }, error: null });
    mockTables.gyms.push(
      {
        data: { id: "m1", name: "ronin bjj", city: "Toronto", region: "ON", country: "Canada", status: "merged", instagram_handle: null, merged_into_id: "t1" },
        error: null,
      },
      { data: null, error: { code: "PGRST000", message: "network" } },
    );
    const { result } = renderHook(() => useSetupData("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data?.currentGym).toMatchObject({ id: "m1", name: "ronin bjj", listed: true });
  });

  it("an inactive current gym is not \"not listed yet\" (no tag in Edit Profile, as on Profile)", async () => {
    seed({ data: { ...ATHLETE, primary_gym_id: "i1", status: "active" }, error: null });
    mockTables.gyms.push({
      data: { id: "i1", name: "Old Gym", city: "Toronto", region: "ON", country: "Canada", status: "inactive", instagram_handle: null, merged_into_id: null },
      error: null,
    });
    const { result } = renderHook(() => useSetupData("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data?.currentGym).toMatchObject({ id: "i1", name: "Old Gym", listed: true });
  });

  it("has no current gym for a free agent", async () => {
    seed({ data: { ...ATHLETE, primary_gym_id: "u1", free_agent: true }, error: null });
    const { result } = renderHook(() => useSetupData("u-1"));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data?.currentGym).toBeNull();
  });

  it("still treats a successful read with no row as a fresh setup", async () => {
    seed({ data: null, error: null });
    const { result } = renderHook(() => useSetupData("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.data?.athlete).toBeNull();
  });
});

describe("City suggestions (jits-n1f3)", () => {
  const SUGGESTED = [
    { city_label: "Toronto, ON, Canada", city: "Toronto", region: "ON", country: "Canada", gym_count: 9 },
    { city_label: "Austin, TX, USA", city: "Austin", region: "TX", country: "USA", gym_count: 4 },
  ];

  it("uses gym_city_suggestions labels in server order (the search-result label shape)", async () => {
    seed({ data: ATHLETE, error: null });
    mockRpc = { data: SUGGESTED, error: null };
    const { result } = renderHook(() => useSetupData("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockRpcCalls).toEqual([["gym_city_suggestions", { p_limit: 20 }]]);
    expect(result.current.data?.cities).toEqual(["Toronto, ON, Canada", "Austin, TX, USA"]);
  });

  it("falls back to the static metro list on an older backend without the RPC (never a gym list read, jits-jtqh)", async () => {
    seed({ data: ATHLETE, error: null });
    const fromSpy = jest.spyOn(require("@/lib/supabase/client").supabase, "from");
    const { result } = renderHook(() => useSetupData("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.data?.cities).toEqual(FALLBACK_CITY_SUGGESTIONS);
    expect(fromSpy).not.toHaveBeenCalledWith("gyms");
    expect(result.current.data).not.toHaveProperty("gyms");
  });

  it("a throwing RPC call never fails the load (static metro list)", async () => {
    seed({ data: ATHLETE, error: null });
    mockRpc = "throw";
    const { result } = renderHook(() => useSetupData("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.data?.cities).toEqual(FALLBACK_CITY_SUGGESTIONS);
  });

  it("an empty RPC result gives the static metro list", async () => {
    seed({ data: ATHLETE, error: null });
    mockRpc = { data: [], error: null };
    const { result } = renderHook(() => useSetupData("u-1"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data?.cities).toEqual(FALLBACK_CITY_SUGGESTIONS);
  });

  it("buildCitySuggestions: dedupes labels; the static metro list on error, an empty list or null", () => {
    expect(buildCitySuggestions({ ok: true, data: [...SUGGESTED, SUGGESTED[0]] })).toEqual([
      "Toronto, ON, Canada",
      "Austin, TX, USA",
    ]);
    expect(buildCitySuggestions({ ok: true, data: [] })).toEqual(FALLBACK_CITY_SUGGESTIONS);
    expect(buildCitySuggestions({ ok: false, error: { code: "RPC_MISSING", message: "x" } })).toEqual(
      FALLBACK_CITY_SUGGESTIONS,
    );
    expect(buildCitySuggestions(null)).toEqual(FALLBACK_CITY_SUGGESTIONS);
  });

  it("every fallback label is a verbatim NA_CITIES label (what a typed search commits)", () => {
    expect(FALLBACK_CITY_SUGGESTIONS.length).toBeGreaterThanOrEqual(8);
    for (const label of FALLBACK_CITY_SUGGESTIONS) expect(NA_CITIES).toContain(label);
    expect(new Set(FALLBACK_CITY_SUGGESTIONS).size).toBe(FALLBACK_CITY_SUGGESTIONS.length);
  });
});
