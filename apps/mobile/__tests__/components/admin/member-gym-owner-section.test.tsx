/**
 * Admin > Members gym-owner picker (jits-jtqh): it searches listed gyms on
 * the server (`search_gyms` with listed-only, through `useListedGymSearch`)
 * instead of loading every active gym, which PostgREST caps at 1,000 rows.
 * Gyms the member already owns are left out, and the pick is granted with
 * `addGymManager`.
 */
import * as React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textTertiary: "#999", textSecondary: "#999", textPrimary: "#fff", bgPrimary: "#000" }),
  useResolvedColorScheme: () => "dark",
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
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
const mockSearch = jest.fn();
jest.mock("@jits/shared/api/gyms", () => ({ searchGyms: (...a: unknown[]) => mockSearch(...a) }));
const mockAdd = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({
  addGymManager: (...a: unknown[]) => mockAdd(...a),
  removeGymManager: jest.fn(),
}));
const mockManaged = { gyms: [{ gym_id: "g-owned", gym_name: "Owned Gym", city: "Toronto" }], isLoading: false, reload: jest.fn() };
jest.mock("@/lib/admin/use-managed-gyms", () => ({ useManagedGyms: () => mockManaged }));

import {
  GYM_OWNER_SEARCH_ERROR,
  GYM_OWNER_SEARCH_HINT,
  MemberGymOwnerSection,
} from "@/components/admin/member-gym-owner-section";
import { LISTED_SEARCH_DEBOUNCE_MS } from "@/lib/admin/use-listed-gym-search";

const MEMBER = { id: "m1", display_name: "Dana Okafor", platform_role: "member", primary_gym_name: null } as never;
const row = (id: string, name: string, listed = true) => ({
  id,
  name,
  city: "Toronto",
  region: "ON",
  country: "Canada",
  city_label: "Toronto, ON, Canada",
  instagram_handle: null,
  is_listed: listed,
  is_mine: false,
  tier: "city",
  score: 0.5,
});

const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

async function search(s: ReturnType<typeof render>, q: string) {
  fireEvent.press(s.getByTestId("admin-gym-owner-gym"));
  await wait(10);
  fireEvent.changeText(s.getByTestId("admin-gym-owner-gym-search"), q);
  await wait(LISTED_SEARCH_DEBOUNCE_MS + 50);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAdd.mockResolvedValue({ ok: true, data: null });
});

describe("MemberGymOwnerSection gym search (jits-jtqh)", () => {
  it("shows the search hint and runs no search before 2 letters", async () => {
    const s = render(<MemberGymOwnerSection member={MEMBER} />);
    fireEvent.press(s.getByTestId("admin-gym-owner-gym"));
    await wait(10);
    expect(s.getByText(GYM_OWNER_SEARCH_HINT)).toBeTruthy();
    fireEvent.changeText(s.getByTestId("admin-gym-owner-gym-search"), "r");
    await wait(LISTED_SEARCH_DEBOUNCE_MS + 50);
    expect(mockSearch).not.toHaveBeenCalled();
    expect(s.getByText(GYM_OWNER_SEARCH_HINT)).toBeTruthy();
  });

  it("searches listed gyms on the server, leaves out owned gyms, and grants the pick", async () => {
    mockSearch.mockResolvedValue({ ok: true, data: [row("g1", "Ronin BJJ"), row("g-owned", "Owned Gym"), row("u1", "Mine", false)] });
    const s = render(<MemberGymOwnerSection member={MEMBER} />);
    await search(s, "ron");

    expect(mockSearch).toHaveBeenCalledWith({ tag: "client" }, { query: "ron", city: null, listedOnly: true, limit: 20 });
    await waitFor(() => expect(s.getByTestId("admin-gym-owner-gym-option-g1")).toBeTruthy());
    expect(s.queryByTestId("admin-gym-owner-gym-option-g-owned")).toBeNull();
    expect(s.queryByTestId("admin-gym-owner-gym-option-u1")).toBeNull();
    expect(s.getByText("Toronto, ON")).toBeTruthy();

    fireEvent.press(s.getByTestId("admin-gym-owner-gym-option-g1"));
    await wait(10);
    expect(s.getByTestId("admin-gym-owner-gym")).toHaveTextContent(/Ronin BJJ/);
    fireEvent.press(s.getByText("Make Gym Owner"));
    await wait(10);
    expect(mockAdd).toHaveBeenCalledWith({ tag: "client" }, { gymId: "g1", athleteId: "m1" });
    expect(mockManaged.reload).toHaveBeenCalled();
  });

  it("shows the error copy when the search fails", async () => {
    mockSearch.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const s = render(<MemberGymOwnerSection member={MEMBER} />);
    await search(s, "ronin");
    await waitFor(() => expect(s.getByText(GYM_OWNER_SEARCH_ERROR)).toBeTruthy());
  });
});
