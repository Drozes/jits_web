/**
 * Edit Profile (the setup wizard with `isEditing`) and the athlete's current
 * gym (spec gym-signup-private-gyms 5.3, J5 item 1; jits-6mk1.5):
 * - an unlisted current gym shows with the `NOT LISTED YET` tag and GS-22;
 * - a listed one shows neither (GS-2 helper);
 * - a merged entry is read as its target (`readCurrentGym`), and the field
 *   shows and keeps the target even though `primary_gym_id` is the old id,
 *   and Save sends the target id to `set_my_home_gym`.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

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
jest.mock("@/lib/supabase/client", () => ({
  supabase: { rpc: jest.fn(() => Promise.resolve({ data: null, error: null })) },
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn() }) }));
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ signOut: jest.fn(), user: null }) }));
const mockSubmit = jest.fn();
jest.mock("@/lib/profile-setup/use-setup-submit", () => ({
  useSetupSubmit: () => ({ loading: false, error: null, acceptTos: jest.fn(), submit: mockSubmit, clearGymError: jest.fn() }),
}));
const mockIdentityProps: Array<{ storedDob?: string | null }> = [];
jest.mock("@/components/profile-setup/identity-step", () => {
  const RN = require("react-native");
  const R = require("react");
  return {
    IdentityStep: (props: { onNext: () => void; storedDob?: string | null }) => {
      mockIdentityProps.push(props);
      return R.createElement(RN.Pressable, { testID: "identity-next", onPress: props.onNext }, R.createElement(RN.Text, null, "Next"));
    },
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
import type { SelectedGym } from "@/components/profile-setup/types";

const GS22 = "Teammates can join it when they search. Our team adds it to the public list.";
const GS2 = "Required to activate your profile and appear to other athletes.";

const ATHLETE = {
  id: "me-1",
  display_name: "Jordan Lee",
  first_name: "Jordan",
  last_name: "Lee",
  current_weight: 155,
  primary_gym_id: "u1",
  status: "active",
  gender: "male",
  date_of_birth: "1995-01-01",
  city: "Toronto, ON, Canada",
  free_agent: false,
  instagram_handle: null,
  platform_role: "member",
};

const flush = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });

async function renderEdit(currentGym: SelectedGym | null, athlete = ATHLETE) {
  const s = render(
    <SetupWizard
      authUserId="u1"
      athlete={athlete as never}
      cities={[]}
      waiverId="w1"
      hasAcceptedTos
      isEditing
      currentGym={currentGym}
      gymAccess={{ isAdmin: false, managedGymIds: [] }}
    />,
  );
  fireEvent.press(s.getByTestId("identity-next"));
  await flush();
  return s;
}

describe("Edit Profile current gym (jits-6mk1.5)", () => {
  beforeEach(() => jest.clearAllMocks());

  it("an unlisted current gym shows with the NOT LISTED YET tag and the GS-22 line", async () => {
    const s = await renderEdit({ id: "u1", name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada", listed: false, instagramHandle: null });
    expect(s.getByTestId("setup-gym").props.accessibilityLabel).toBe("Home Gym, Ronin BJJ (Toronto, ON)");
    expect(s.getByTestId("setup-gym-not-listed")).toHaveTextContent("NOT LISTED YET");
    expect(s.getByText(GS22)).toBeTruthy();
  });

  it("a listed current gym shows no tag and the GS-2 helper", async () => {
    const s = await renderEdit({ id: "u1", name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada", listed: true, instagramHandle: null });
    expect(s.getByTestId("setup-gym").props.accessibilityLabel).toBe("Home Gym, Ronin BJJ (Toronto, ON)");
    expect(s.queryByTestId("setup-gym-not-listed")).toBeNull();
    expect(s.queryByText(GS22)).toBeNull();
    expect(s.getByText(GS2)).toBeTruthy();
  });

  it("a merged current gym (primary_gym_id m1, read as target t1) shows the target, untagged", async () => {
    const s = await renderEdit(
      { id: "t1", name: "Ronin Grappling Academy", cityLabel: "Toronto, ON, Canada", listed: true, instagramHandle: null },
      { ...ATHLETE, primary_gym_id: "m1" },
    );
    expect(s.getByTestId("setup-gym").props.accessibilityLabel).toBe("Home Gym, Ronin Grappling Academy (Toronto, ON)");
    expect(s.queryByTestId("setup-gym-not-listed")).toBeNull();
  });

  it("an inactive current gym (read as listed) shows no tag and the GS-2 helper, as on Profile", async () => {
    const s = await renderEdit({ id: "u1", name: "Old Gym", cityLabel: "Toronto, ON, Canada", listed: true, instagramHandle: null });
    expect(s.queryByTestId("setup-gym-not-listed")).toBeNull();
    expect(s.queryByText(GS22)).toBeNull();
    expect(s.getByText(GS2)).toBeTruthy();
  });

  it("Save on a merged current gym submits the target id (set_my_home_gym existing t1)", async () => {
    const s = await renderEdit(
      { id: "t1", name: "Ronin Grappling Academy", cityLabel: "Toronto, ON, Canada", listed: true, instagramHandle: null },
      { ...ATHLETE, primary_gym_id: "m1" },
    );
    await act(async () => {
      fireEvent.press(s.getByTestId("setup-submit"));
    });
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    const values = mockSubmit.mock.calls[0][0];
    expect(values).toMatchObject({ gymId: "t1", gym: { id: "t1" } });
    const { homeGymInput } = jest.requireActual("@/lib/profile-setup/use-setup-submit") as typeof import("@/lib/profile-setup/use-setup-submit");
    expect(homeGymInput(values)).toEqual({ mode: "existing", gymId: "t1" });
  });
});

describe("Edit Profile grandfathers the stored date of birth (minimum age 18)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIdentityProps.length = 0;
  });

  const renderWizard = (isEditing: boolean, athlete: typeof ATHLETE | null) =>
    render(
      <SetupWizard
        authUserId="u1"
        athlete={athlete as never}
        cities={[]}
        waiverId="w1"
        hasAcceptedTos
        isEditing={isEditing}
        currentGym={null}
        gymAccess={{ isAdmin: false, managedGymIds: [] }}
      />,
    );

  it("Edit Profile hands the identity step the saved date of birth", () => {
    renderWizard(true, { ...ATHLETE, date_of_birth: "2010-05-05" });
    expect(mockIdentityProps[mockIdentityProps.length - 1].storedDob).toBe("2010-05-05");
  });

  it("setup (and a pending account, which is not editing) hands it none: the strict gate", () => {
    renderWizard(false, { ...ATHLETE, status: "pending", date_of_birth: "2010-05-05" });
    expect(mockIdentityProps[mockIdentityProps.length - 1].storedDob).toBeNull();
  });
});
