/**
 * jits-jtqh: the setup wizard no longer loads every active gym, so the gym
 * Instagram field takes the stored handle from the picked gym itself. The
 * inviter's gym (`get_my_inviter_gym`'s `_gym_brief`) carries no handle, so
 * the wizard reads it by id (`gyms.select('instagram_handle').eq('id')`),
 * one single-row read per gym, and shows it as a pick with a handle would.
 * Since jits-643p.9 only a manager or admin edits it: a member sees a stored
 * handle read-only and no field at all when the gym has none.
 */
import * as React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/lib/theme/use-theme", () => ({
  useResolvedColorScheme: () => "dark",
  useThemedTokens: () => ({ textTertiary: "#8D929D", textSecondary: "#9CA3AF", textPrimary: "#E8EDF2", bgPrimary: "#0D0F14" }),
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy(
    {},
    {
      get: (_t: Record<string, unknown>, prop: string) =>
        prop === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${prop}` }),
    },
  );
});
jest.mock("@/lib/profile-setup/load-city-dataset", () => ({
  loadCityDataset: jest.fn(() => Promise.resolve(require("@jits/shared/geo"))),
}));

type Res = { data: unknown; error: unknown };
const mockHandlers: Record<string, () => Res> = {};
const mockRpc = jest.fn((fn: string, _args?: unknown) =>
  Promise.resolve(mockHandlers[fn] ? mockHandlers[fn]() : { data: null, error: null }),
);
/** `gyms` reads: [select columns, eq column, eq value]. */
const mockGymReads: unknown[][] = [];
const mockHandles: Record<string, string | null> = {};
/** A gate holds that gym's read until released (see `gate`). */
const mockGates: Record<string, Promise<void>> = {};
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    rpc: (fn: string, args: unknown) => mockRpc(fn, args),
    from: (table: string) => {
      const read: unknown[] = [];
      const chain = {
        select: (cols: string) => (read.push(table, cols), chain),
        eq: (col: string, val: string) => (read.push(col, val), chain),
        maybeSingle: () => {
          mockGymReads.push(read);
          const id = read[3] as string;
          const answer = () => ({ data: id in mockHandles ? { instagram_handle: mockHandles[id] } : null, error: null });
          return id in mockGates ? mockGates[id].then(answer) : Promise.resolve(answer());
        },
      };
      return chain;
    },
  },
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn() }) }));
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ signOut: jest.fn(), user: null }) }));
let mockSubmitOpts: { gymInstagramFor: (gymId: string) => unknown } | null = null;
jest.mock("@/lib/profile-setup/use-setup-submit", () => ({
  useSetupSubmit: (opts: { gymInstagramFor: (gymId: string) => unknown }) => {
    mockSubmitOpts = opts;
    return { loading: false, error: null, acceptTos: jest.fn(), submit: jest.fn(), clearGymError: jest.fn() };
  },
}));
jest.mock("@/components/profile-setup/identity-step", () => {
  const RN = require("react-native");
  const R = require("react");
  return {
    IdentityStep: ({ onNext }: { onNext: () => void }) =>
      R.createElement(RN.Pressable, { testID: "identity-next", onPress: onNext }, R.createElement(RN.Text, null, "Next")),
  };
});
jest.mock("@/lib/error-tracking/sentry", () => ({ addBreadcrumb: jest.fn() }));
jest.mock("expo-application", () => ({ nativeBuildVersion: "30" }));
jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3, High: 4 },
  getForegroundPermissionsAsync: jest.fn(() => Promise.resolve({ granted: false, canAskAgain: false, status: "denied" })),
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(() => Promise.resolve(false)),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
}));

import { SetupWizard } from "@/components/profile-setup/setup-wizard";
import { planGymInstagramWrite, type GymInstagramField } from "@/lib/profile-setup/gym-instagram";

const TORONTO = "Toronto, ON, Canada";
const ATHLETE = {
  id: "me-1",
  display_name: null,
  first_name: "Jordan",
  last_name: "Lee",
  current_weight: 155,
  primary_gym_id: null,
  status: "pending",
  gender: "male",
  date_of_birth: "1995-01-01",
  city: TORONTO,
  free_agent: false,
  instagram_handle: null,
  platform_role: "member",
};
const INVITER = {
  inviter_athlete_id: "a-inv",
  inviter_first_name: "Sam",
  gym: { id: "u7", name: "Lotus Club", city_label: "Calgary, AB, Canada", status: "active" },
};
const searchRow = (id: string, name: string, handle: string | null) => ({
  id,
  name,
  city: "Toronto",
  region: "ON",
  country: "Canada",
  city_label: TORONTO,
  instagram_handle: handle,
  is_listed: true,
  is_mine: false,
  tier: "city",
  score: 0.5,
});

const flush = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
const sleep = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

type Access = { isAdmin: boolean; managedGymIds: string[] };
const MEMBER: Access = { isAdmin: false, managedGymIds: [] };

async function renderTraining(
  access: Access = MEMBER,
  edit?: { athlete: typeof ATHLETE; currentGym: import("@/components/profile-setup/types").SelectedGym | null },
) {
  const s = render(
    <SetupWizard
      authUserId="u1"
      athlete={(edit?.athlete ?? ATHLETE) as never}
      currentGym={edit?.currentGym ?? null}
      cities={[]}
      waiverId="w1"
      hasAcceptedTos
      isEditing={!!edit}
      gymAccess={access}
    />,
  );
  fireEvent.press(s.getByTestId("identity-next"));
  await flush();
  return s;
}

async function pick(s: ReturnType<typeof render>, testID: string) {
  fireEvent.press(s.getByTestId("setup-gym"));
  await waitFor(() => expect(mockRpc.mock.calls.some((c) => c[0] === "search_gyms")).toBe(true));
  await sleep(60);
  const row = await waitFor(() => s.getByTestId(testID));
  fireEvent.press(row);
  await flush();
}

/** Holds gym `id`'s read until the returned release is called. */
function gate(id: string): () => Promise<void> {
  let release!: () => void;
  mockGates[id] = new Promise<void>((r) => (release = r));
  return async () => {
    delete mockGates[id];
    release();
    await flush();
  };
}

/** What the submit would write for the field as shown (as `useSetupSubmit` does). */
function plannedWrite(s: ReturnType<typeof render>, gymId: string) {
  const field = mockSubmitOpts?.gymInstagramFor(gymId) as GymInstagramField;
  return planGymInstagramWrite({ gymId, gymInstagram: s.getByTestId("setup-gym-instagram").props.value }, field);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGymReads.length = 0;
  for (const k of Object.keys(mockGates)) delete mockGates[k];
  for (const k of Object.keys(mockHandles)) delete mockHandles[k];
  for (const k of Object.keys(mockHandlers)) delete mockHandlers[k];
  mockHandlers.get_my_inviter_gym = () => ({ data: INVITER, error: null });
  mockHandlers.search_gyms = () => ({ data: [searchRow("g1", "Ronin Grappling Academy", "ronin.bjj")], error: null });
  mockSubmitOpts = null;
});

describe("picked gym Instagram handle (jits-jtqh)", () => {
  it("reads the inviter gym's stored handle by id and shows it read-only to a member", async () => {
    mockHandles.u7 = "lotus.club";
    const s = await renderTraining();
    await pick(s, "setup-gym-pinned-inviter:u7");

    await waitFor(() => expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@lotus.club"));
    expect(mockGymReads).toEqual([["gyms", "instagram_handle", "id", "u7"]]);
    expect(s.getByTestId("setup-gym-instagram").props.editable).toBe(false);
    expect(s.getByText("Already set for your gym. Only a gym manager can change it.")).toBeTruthy();
    // The submit sees the same field, so a member never writes over it.
    expect(mockSubmitOpts?.gymInstagramFor("u7")).toMatchObject({ readOnly: true, storedHandle: "lotus.club" });
  });

  it("an inviter gym with no stored handle hides the field from a member (jits-643p.9)", async () => {
    mockHandles.u7 = null;
    const s = await renderTraining();
    await pick(s, "setup-gym-pinned-inviter:u7");

    expect(mockGymReads).toEqual([["gyms", "instagram_handle", "id", "u7"]]);
    expect(s.queryByTestId("setup-gym-instagram")).toBeNull();
    expect(mockSubmitOpts?.gymInstagramFor("u7")).toMatchObject({ visible: false, canManage: false });
  });

  it("an inviter gym with no stored handle is blank and editable for its manager", async () => {
    mockHandles.u7 = null;
    const s = await renderTraining({ isAdmin: false, managedGymIds: ["u7"] });
    await pick(s, "setup-gym-pinned-inviter:u7");

    expect(s.getByTestId("setup-gym-instagram").props.value).toBe("");
    expect(s.getByTestId("setup-gym-instagram").props.editable).toBe(true);
    expect(mockSubmitOpts?.gymInstagramFor("u7")).toMatchObject({ visible: true, readOnly: false, storedHandle: null });
    fireEvent.changeText(s.getByTestId("setup-gym-instagram"), "@Lotus.Club");
    expect(plannedWrite(s, "u7")).toEqual({ gymId: "u7", handle: "lotus.club" });
  });

  it("a manager of the inviter gym can change the looked-up handle", async () => {
    mockHandles.u7 = "lotus.club";
    const s = await renderTraining({ isAdmin: false, managedGymIds: ["u7"] });
    await pick(s, "setup-gym-pinned-inviter:u7");

    await waitFor(() => expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@lotus.club"));
    expect(s.getByTestId("setup-gym-instagram").props.editable).toBe(true);
    // Unchanged: no write (before this fix a manager's blank field cleared it).
    expect(mockSubmitOpts?.gymInstagramFor("u7")).toMatchObject({ readOnly: false, storedHandle: "lotus.club" });
  });

  it("a search row brings its own handle: no gym read", async () => {
    const s = await renderTraining();
    await pick(s, "setup-gym-option-g1");

    expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@ronin.bjj");
    expect(mockGymReads).toEqual([]);
  });

  it("picking the inviter gym again reuses the first read", async () => {
    mockHandles.u7 = "lotus.club";
    const s = await renderTraining();
    await pick(s, "setup-gym-pinned-inviter:u7");
    await waitFor(() => expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@lotus.club"));
    await pick(s, "setup-gym-pinned-free_agent");
    expect(s.queryByTestId("setup-gym-instagram")).toBeNull();
    await pick(s, "setup-gym-pinned-inviter:u7");

    await waitFor(() => expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@lotus.club"));
    expect(mockGymReads).toHaveLength(1);
  });

  it("a search row with no handle is known to have none: no gym read", async () => {
    mockHandlers.search_gyms = () => ({ data: [searchRow("g1", "Ronin Grappling Academy", null)], error: null });
    mockHandles.g1 = "should.not.read";
    const s = await renderTraining();
    await pick(s, "setup-gym-option-g1");

    expect(mockGymReads).toEqual([]);
    expect(s.queryByTestId("setup-gym-instagram")).toBeNull();
  });

  it("a late read for an earlier pick never overwrites the gym picked after it", async () => {
    mockHandles.u7 = "lotus.club";
    const release = gate("u7");
    const s = await renderTraining();
    await pick(s, "setup-gym-pinned-inviter:u7");
    await pick(s, "setup-gym-option-g1");
    expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@ronin.bjj");

    await release();
    expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@ronin.bjj");
    expect(mockSubmitOpts?.gymInstagramFor("g1")).toMatchObject({ readOnly: true, storedHandle: "ronin.bjj" });
  });

  it("unmounting while a read is in flight is quiet", async () => {
    mockHandles.u7 = "lotus.club";
    const release = gate("u7");
    const s = await renderTraining();
    await pick(s, "setup-gym-pinned-inviter:u7");
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    s.unmount();
    await release();

    expect(errors).not.toHaveBeenCalled();
    expect(mockGymReads).toHaveLength(1);
    errors.mockRestore();
  });

  it("a member sees no field while the read is in flight, then the stored handle read-only; never a write", async () => {
    mockHandles.u7 = "lotus.club";
    const release = gate("u7");
    const s = await renderTraining();
    await pick(s, "setup-gym-pinned-inviter:u7");

    expect(s.queryByTestId("setup-gym-instagram")).toBeNull();
    expect(planGymInstagramWrite({ gymId: "u7", gymInstagram: "@my.club" }, mockSubmitOpts?.gymInstagramFor("u7") as GymInstagramField)).toBeNull();
    await release();
    expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@lotus.club");
    expect(s.getByTestId("setup-gym-instagram").props.editable).toBe(false);
    expect(plannedWrite(s, "u7")).toBeNull();
  });

  it("a manager who typed a handle before the read returns keeps it", async () => {
    mockHandles.u7 = "lotus.club";
    const release = gate("u7");
    const s = await renderTraining({ isAdmin: false, managedGymIds: ["u7"] });
    await pick(s, "setup-gym-pinned-inviter:u7");
    fireEvent.changeText(s.getByTestId("setup-gym-instagram"), "@my.club");
    await release();

    expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@my.club");
    expect(s.getByTestId("setup-gym-instagram").props.editable).toBe(true);
    expect(mockSubmitOpts?.gymInstagramFor("u7")).toMatchObject({ readOnly: false, storedHandle: "lotus.club" });
    expect(plannedWrite(s, "u7")).toEqual({ gymId: "u7", handle: "my.club" });
  });

  it("Edit Profile whose current gym read failed reads the handle by id and shows it read-only", async () => {
    mockHandles.u7 = "lotus.club";
    const s = await renderTraining(MEMBER, {
      athlete: { ...ATHLETE, primary_gym_id: "u7" as never, status: "active" },
      currentGym: null,
    });

    await waitFor(() => expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@lotus.club"));
    expect(mockGymReads).toEqual([["gyms", "instagram_handle", "id", "u7"]]);
    expect(s.getByTestId("setup-gym-instagram").props.editable).toBe(false);
    expect(mockSubmitOpts?.gymInstagramFor("u7")).toMatchObject({ readOnly: true, storedHandle: "lotus.club" });
    expect(plannedWrite(s, "u7")).toBeNull();
  });

  it("Edit Profile with its current gym read never reads the handle again", async () => {
    mockHandles.u7 = "lotus.club";
    const s = await renderTraining(MEMBER, {
      athlete: { ...ATHLETE, primary_gym_id: "u7" as never, status: "active" },
      currentGym: { id: "u7", name: "Lotus Club", cityLabel: null, listed: true, instagramHandle: null },
    });

    expect(mockGymReads).toEqual([]);
    expect(s.queryByTestId("setup-gym-instagram")).toBeNull();
  });

  it("Edit Profile: a manager of a gym with no handle sees it blank and editable", async () => {
    const s = await renderTraining({ isAdmin: false, managedGymIds: ["u7"] }, {
      athlete: { ...ATHLETE, primary_gym_id: "u7" as never, status: "active" },
      currentGym: { id: "u7", name: "Lotus Club", cityLabel: null, listed: true, instagramHandle: null },
    });

    expect(s.getByTestId("setup-gym-instagram").props.value).toBe("");
    expect(s.getByTestId("setup-gym-instagram").props.editable).toBe(true);
  });

  it("Edit Profile: an admin changes and clears the stored handle", async () => {
    const s = await renderTraining({ isAdmin: true, managedGymIds: [] }, {
      athlete: { ...ATHLETE, primary_gym_id: "u7" as never, status: "active" },
      currentGym: { id: "u7", name: "Lotus Club", cityLabel: null, listed: true, instagramHandle: "lotus.club" },
    });

    expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@lotus.club");
    expect(s.getByTestId("setup-gym-instagram").props.editable).toBe(true);
    expect(plannedWrite(s, "u7")).toBeNull();
    fireEvent.changeText(s.getByTestId("setup-gym-instagram"), "@lotus.hq");
    expect(plannedWrite(s, "u7")).toEqual({ gymId: "u7", handle: "lotus.hq" });
    fireEvent.changeText(s.getByTestId("setup-gym-instagram"), "");
    expect(plannedWrite(s, "u7")).toEqual({ gymId: "u7", handle: "" });
  });

  it("a failed read is retried on the next pick of that gym", async () => {
    const s = await renderTraining();
    await pick(s, "setup-gym-pinned-inviter:u7");
    expect(s.queryByTestId("setup-gym-instagram")).toBeNull();
    await pick(s, "setup-gym-pinned-free_agent");

    mockHandles.u7 = "lotus.club";
    await pick(s, "setup-gym-pinned-inviter:u7");
    await waitFor(() => expect(s.getByTestId("setup-gym-instagram").props.value).toBe("@lotus.club"));
    expect(mockGymReads).toHaveLength(2);
  });

  it("a failed read hides the field from a member, and leaves it blank and editable for a manager", async () => {
    // No row for u7: the read returns null (as on an error).
    const member = await renderTraining();
    await pick(member, "setup-gym-pinned-inviter:u7");
    expect(mockGymReads).toHaveLength(1);
    expect(member.queryByTestId("setup-gym-instagram")).toBeNull();
    member.unmount();

    const manager = await renderTraining({ isAdmin: false, managedGymIds: ["u7"] });
    await pick(manager, "setup-gym-pinned-inviter:u7");
    expect(manager.getByTestId("setup-gym-instagram").props.value).toBe("");
    expect(manager.getByTestId("setup-gym-instagram").props.editable).toBe(true);
  });
});
