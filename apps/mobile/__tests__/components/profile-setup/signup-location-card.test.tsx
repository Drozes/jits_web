/**
 * jits-6mk1.10 (spec gym-signup-private-gyms, "Addendum: location at signup";
 * boards P-GS-L1 and P-GS-L2): the signup location card in the real setup
 * wizard and "Where you train" step. Only expo-location, the native build
 * number, Sentry, the gym RPCs and the lazy city import are mocked.
 *
 * Covers the build gate, every permission outcome (allow + match, allow + no
 * match, deny, prompt timeout, fix timeout, geocode timeout, already granted,
 * not askable, services off), Type my city, no re-ask and no Settings link.
 */
import * as React from "react";
import { AccessibilityInfo, Linking, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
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
jest.mock("@/lib/profile-setup/use-setup-submit", () => ({
  useSetupSubmit: () => ({ loading: false, error: null, acceptTos: jest.fn(), submit: jest.fn(), clearGymError: jest.fn() }),
}));
// The identity step is not under test: one button moves on.
jest.mock("@/components/profile-setup/identity-step", () => {
  const RN = require("react-native");
  const R = require("react");
  return {
    IdentityStep: ({ onNext }: { onNext: () => void }) =>
      R.createElement(RN.Pressable, { testID: "identity-next", onPress: onNext }, R.createElement(RN.Text, null, "Next")),
  };
});
const mockBreadcrumb = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({ addBreadcrumb: (c: unknown) => mockBreadcrumb(c) }));

let mockBuild: string | null = "30";
jest.mock("expo-application", () => ({
  get nativeBuildVersion() {
    return mockBuild;
  },
}));
const mockLocation = {
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
};
jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3, High: 4 },
  getForegroundPermissionsAsync: (...a: unknown[]) => mockLocation.getForegroundPermissionsAsync(...a),
  requestForegroundPermissionsAsync: (...a: unknown[]) => mockLocation.requestForegroundPermissionsAsync(...a),
  hasServicesEnabledAsync: (...a: unknown[]) => mockLocation.hasServicesEnabledAsync(...a),
  getLastKnownPositionAsync: (...a: unknown[]) => mockLocation.getLastKnownPositionAsync(...a),
  getCurrentPositionAsync: (...a: unknown[]) => mockLocation.getCurrentPositionAsync(...a),
  reverseGeocodeAsync: (...a: unknown[]) => mockLocation.reverseGeocodeAsync(...a),
}));

import { SetupWizard } from "@/components/profile-setup/setup-wizard";
import {
  SIGNUP_CITY_HINT,
  FROM_YOUR_LOCATION,
  SIGNUP_LOCATION_ASKED_KEY,
} from "@/lib/profile-setup/signup-location/use-signup-location";
import { loadCityDataset } from "@/lib/profile-setup/load-city-dataset";
import { __resetLocationPermissionCacheForTests } from "@/lib/location/permission-cache";

const TORONTO_PLACE = { city: "Toronto", region: "ON", country: "Canada", isoCountryCode: "CA" };
const fix = () => ({ coords: { latitude: 43.65, longitude: -79.38, accuracy: 30 }, timestamp: Date.now() });
const never = () => new Promise<never>(() => {});

const PROPS = {
  authUserId: "u1",
  athlete: null,
  gyms: [],
  cities: [],
  waiverId: "w1",
  hasAcceptedTos: true,
  gymAccess: { kind: "none" } as never,
};

const events = () => mockBreadcrumb.mock.calls.map((c) => (c[0] as { message: string }).message);
const flush = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });

async function toTraining(isEditing = false, athlete: unknown = null) {
  const s = render(<SetupWizard {...PROPS} athlete={athlete as never} isEditing={isEditing} />);
  fireEvent.press(s.getByTestId("identity-next"));
  await flush();
  return s;
}

const realDev = (global as { __DEV__?: boolean }).__DEV__;
const realOS = Platform.OS;
const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined as never);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => {});

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  __resetLocationPermissionCacheForTests();
  (global as { __DEV__?: boolean }).__DEV__ = false;
  Platform.OS = "ios";
  mockBuild = "30";
  mockLocation.getForegroundPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true, status: "undetermined" });
  mockLocation.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true, status: "granted" });
  mockLocation.hasServicesEnabledAsync.mockResolvedValue(true);
  mockLocation.getLastKnownPositionAsync.mockImplementation(() => Promise.resolve(fix()));
  mockLocation.getCurrentPositionAsync.mockImplementation(() => Promise.resolve(fix()));
  mockLocation.reverseGeocodeAsync.mockResolvedValue([TORONTO_PLACE]);
});
afterEach(() => {
  (global as { __DEV__?: boolean }).__DEV__ = realDev;
  Platform.OS = realOS;
  jest.useRealTimers();
});
afterAll(() => {
  openSettings.mockRestore();
  announce.mockRestore();
});

/** Every way out lands here: City search open, neutral hint, nothing red, no Settings. */
function expectSearchWithHint(s: ReturnType<typeof render>) {
  expect(s.getByTestId("setup-city-hint")).toHaveTextContent(SIGNUP_CITY_HINT);
  expect(s.getByTestId("setup-city-search")).toBeTruthy();
  expect(s.queryByTestId("signup-location-card")).toBeNull();
  expect(s.queryByText(/settings/i)).toBeNull();
  expect(openSettings).not.toHaveBeenCalled();
}

describe("build gate", () => {
  it("an old iOS build (29) never shows the card and never reads the permission", async () => {
    mockBuild = "29";
    const s = await toTraining();
    expect(s.queryByTestId("signup-location-card")).toBeNull();
    expect(mockLocation.getForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(events()).toEqual([]);
  });

  it("the new build (30) shows the card at the top of Where you train", async () => {
    const s = await toTraining();
    expect(s.getByTestId("signup-location-card")).toBeTruthy();
    expect(s.getByText("Find your city and gyms near you")).toHaveProp("accessibilityRole", "header");
    expect(s.getByText("We use your location once to fill in your city. You can change it.")).toBeTruthy();
    expect(s.getByTestId("signup-location-use")).toHaveProp("accessibilityLabel", "Use my location");
    expect(s.getByTestId("signup-location-type")).toHaveProp("accessibilityLabel", "Type my city");
    expect(events()).toEqual(["card_shown"]);
    // Use my location is the one red button; Get Started is neutral while the card shows.
    expect(s.getByTestId("signup-location-use").props.className).toContain("bg-cta");
    expect(s.getByTestId("setup-submit").props.className).not.toContain("bg-cta");
    fireEvent.press(s.getByTestId("signup-location-type"));
    await flush();
    fireEvent.press(s.getByTestId("setup-city-close"));
    await flush();
    expect(s.getByTestId("setup-submit").props.className).toContain("bg-cta");
  });

  it("Android is not build-gated (no purpose string)", async () => {
    Platform.OS = "android";
    mockBuild = "1";
    const s = await toTraining();
    expect(s.getByTestId("signup-location-card")).toBeTruthy();
  });

  it("Edit Profile and a city already on file never show it", async () => {
    const edit = await toTraining(true);
    expect(edit.queryByTestId("signup-location-card")).toBeNull();
    edit.unmount();
    const withCity = await toTraining(false, { city: "Austin, TX, USA" });
    expect(withCity.queryByTestId("signup-location-card")).toBeNull();
    expect(mockLocation.getForegroundPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe("Use my location", () => {
  it("allow + match: City is prefilled, tagged From your location, card gone", async () => {
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    expect(mockLocation.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(s.getByTestId("setup-city")).toHaveProp("accessibilityLabel", "City, Toronto, ON, Canada");
    expect(s.getByText(FROM_YOUR_LOCATION)).toBeTruthy();
    expect(s.queryByTestId("signup-location-card")).toBeNull();
    expect(s.queryByTestId("setup-city-search")).toBeNull();
    expect(events()).toEqual(["card_shown", "use_tapped", "permission_granted", "city_matched"]);
  });

  it("the prefilled city stays editable; the tag goes once it changes", async () => {
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    fireEvent.press(s.getByTestId("setup-city"));
    await flush();
    fireEvent.changeText(s.getByTestId("setup-city-search"), "Austin");
    await flush();
    fireEvent(s.getByTestId("setup-city-search"), "submitEditing");
    await flush();
    expect(s.getByTestId("setup-city")).toHaveProp("accessibilityLabel", "City, Austin");
    expect(s.queryByText(FROM_YOUR_LOCATION)).toBeNull();
    // An opening the athlete starts has no hint.
    fireEvent.press(s.getByTestId("setup-city"));
    await flush();
    expect(s.queryByTestId("setup-city-hint")).toBeNull();
  });

  it("allow + no match: City search with the neutral hint", async () => {
    mockLocation.reverseGeocodeAsync.mockResolvedValue([{ city: "London", region: "England", isoCountryCode: "GB" }]);
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    expectSearchWithHint(s);
    expect(events()).toEqual(["card_shown", "use_tapped", "permission_granted", "city_unmatched"]);
  });

  it("geocode error: same calm fallback", async () => {
    mockLocation.reverseGeocodeAsync.mockRejectedValue(new Error("network"));
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    expectSearchWithHint(s);
  });

  it("Don't Allow: City search with the hint, the card never returns and is never re-asked", async () => {
    mockLocation.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false, status: "denied" });
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    expectSearchWithHint(s);
    expect(events()).toEqual(["card_shown", "use_tapped", "permission_denied"]);

    // Close the search, go Back and forward again: no card, no second ask.
    fireEvent.press(s.getByTestId("setup-city-close"));
    await flush();
    fireEvent.press(s.getByLabelText("Back"));
    await flush();
    fireEvent.press(s.getByTestId("identity-next"));
    await flush();
    expect(s.queryByTestId("signup-location-card")).toBeNull();
    expect(mockLocation.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockLocation.getForegroundPermissionsAsync).toHaveBeenCalledTimes(2); // start-up read + readLocationOnce
  });

  it("a double tap asks once", async () => {
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    expect(mockLocation.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it("while locating the card stays with Use my location busy and Type my city disabled", async () => {
    jest.useFakeTimers();
    mockLocation.requestForegroundPermissionsAsync.mockImplementation(never);
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    expect(s.getByTestId("signup-location-use")).toHaveProp("accessibilityState", expect.objectContaining({ busy: true }));
    expect(s.getByTestId("signup-location-type")).toHaveProp("accessibilityState", expect.objectContaining({ disabled: true }));
  });

  it("permission prompt that never answers: after 30 s the City search opens with the hint", async () => {
    jest.useFakeTimers();
    mockLocation.requestForegroundPermissionsAsync.mockImplementation(never);
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    await flush();
    expectSearchWithHint(s);
    expect(events()).toContain("timeout");
  });

  it("no fix within the budget: timeout, same fallback", async () => {
    jest.useFakeTimers();
    mockLocation.getLastKnownPositionAsync.mockResolvedValue(null);
    mockLocation.getCurrentPositionAsync.mockImplementation(never);
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    await flush();
    expectSearchWithHint(s);
    expect(events()).toEqual(["card_shown", "use_tapped", "timeout"]);
  });

  it("geocoder that never answers: timeout after 10 s, same fallback", async () => {
    jest.useFakeTimers();
    mockLocation.reverseGeocodeAsync.mockImplementation(never);
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    await flush();
    expectSearchWithHint(s);
    expect(events()).toEqual(["card_shown", "use_tapped", "permission_granted", "timeout"]);
  });

  it("a city typed while locating wins over the fix", async () => {
    let grant!: (v: unknown) => void;
    mockLocation.requestForegroundPermissionsAsync.mockImplementation(() => new Promise((r) => (grant = r)));
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    fireEvent.press(s.getByTestId("setup-city"));
    await flush();
    fireEvent.changeText(s.getByTestId("setup-city-search"), "Austin");
    fireEvent(s.getByTestId("setup-city-search"), "submitEditing");
    await flush();
    await act(async () => grant({ granted: true, canAskAgain: true, status: "granted" }));
    await flush();
    expect(s.getByTestId("setup-city")).toHaveProp("accessibilityLabel", "City, Austin");
    expect(s.queryByText(FROM_YOUR_LOCATION)).toBeNull();
    expect(s.queryByTestId("setup-city-search")).toBeNull();
  });
});

describe("review round 1 (m1, m2, m4, m5)", () => {
  it("m1: Android denial keeps canAskAgain true, yet a remount never shows the card or asks again", async () => {
    Platform.OS = "android";
    mockLocation.requestForegroundPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true, status: "denied" });
    const first = await toTraining();
    fireEvent.press(first.getByTestId("signup-location-use"));
    await flush();
    expect(await AsyncStorage.getItem(SIGNUP_LOCATION_ASKED_KEY)).toBe("1");
    first.unmount();

    const again = await toTraining();
    expect(again.queryByTestId("signup-location-card")).toBeNull();
    expect(mockLocation.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(events().filter((e) => e === "card_shown")).toHaveLength(1);
  });

  it("m1: Type my city also counts as answered across a remount", async () => {
    const first = await toTraining();
    fireEvent.press(first.getByTestId("signup-location-type"));
    await flush();
    first.unmount();
    const again = await toTraining();
    expect(again.queryByTestId("signup-location-card")).toBeNull();
  });

  it("m1: the flag does not stop a silent prefill when permission is already granted", async () => {
    await AsyncStorage.setItem(SIGNUP_LOCATION_ASKED_KEY, "1");
    mockLocation.getForegroundPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true, status: "granted" });
    const s = await toTraining();
    expect(s.getByTestId("setup-city")).toHaveProp("accessibilityLabel", "City, Toronto, ON, Canada");
  });

  it("m2: Back while locating; a late no-match never pops the search on any step", async () => {
    let answer!: (v: unknown) => void;
    mockLocation.requestForegroundPermissionsAsync.mockImplementation(() => new Promise((r) => (answer = r)));
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    fireEvent.press(s.getByLabelText("Back"));
    await flush();
    await act(async () => answer({ granted: false, canAskAgain: true, status: "denied" }));
    await flush();
    expect(s.queryByTestId("setup-city-search")).toBeNull();
    fireEvent.press(s.getByTestId("identity-next"));
    await flush();
    expect(s.queryByTestId("setup-city-search")).toBeNull();
    expect(s.queryByTestId("signup-location-card")).toBeNull();
    expect(events()).toContain("permission_denied");
  });

  it("m2: Back with the hinted search open; coming back finds it closed and the hint gone", async () => {
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-type"));
    await flush();
    expect(s.getByTestId("setup-city-hint")).toBeTruthy();
    fireEvent.press(s.getByLabelText("Back"));
    await flush();
    fireEvent.press(s.getByTestId("identity-next"));
    await flush();
    expect(s.queryByTestId("setup-city-search")).toBeNull();
    fireEvent.press(s.getByTestId("setup-city"));
    await flush();
    expect(s.getByTestId("setup-city-search")).toBeTruthy();
    expect(s.queryByTestId("setup-city-hint")).toBeNull();
  });

  it("m4: an attempt stuck on an unguarded step frees the buttons after 45 s", async () => {
    jest.useFakeTimers();
    (loadCityDataset as jest.Mock).mockImplementationOnce(never);
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    await act(async () => {
      jest.advanceTimersByTime(44_000);
    });
    await flush();
    expect(s.getByTestId("signup-location-use")).toHaveProp("accessibilityState", expect.objectContaining({ busy: true }));
    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    await flush();
    expectSearchWithHint(s);
    expect(events()).toEqual(["card_shown", "use_tapped", "permission_granted", "timeout"]);
  });

  it("m5: VoiceOver hears the hint when the card opens the search, not on a plain opening", async () => {
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-type"));
    await flush();
    expect(announce).toHaveBeenCalledWith(SIGNUP_CITY_HINT, { queue: true });
    announce.mockClear();
    fireEvent.press(s.getByTestId("setup-city-close"));
    await flush();
    fireEvent.press(s.getByTestId("setup-city"));
    await flush();
    expect(announce).not.toHaveBeenCalled();
  });
});

describe("Type my city", () => {
  it("opens the City search with the hint and never asks for location", async () => {
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-type"));
    await flush();
    expectSearchWithHint(s);
    expect(mockLocation.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(events()).toEqual(["card_shown", "type_tapped"]);
  });
});

describe("permission states at start-up", () => {
  it("already granted: no card, one silent fix prefills City, never prompts", async () => {
    mockLocation.getForegroundPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true, status: "granted" });
    const s = await toTraining();
    expect(s.queryByTestId("signup-location-card")).toBeNull();
    expect(s.getByTestId("setup-city")).toHaveProp("accessibilityLabel", "City, Toronto, ON, Canada");
    expect(s.getByText(FROM_YOUR_LOCATION)).toBeTruthy();
    expect(mockLocation.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(s.queryByTestId("setup-city-search")).toBeNull();
    expect(events()).toEqual(["city_matched"]);
  });

  it("already granted but no fix: City is left alone, no search pops up", async () => {
    mockLocation.getForegroundPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true, status: "granted" });
    mockLocation.getLastKnownPositionAsync.mockRejectedValue(new Error("x"));
    mockLocation.getCurrentPositionAsync.mockRejectedValue(new Error("x"));
    const s = await toTraining();
    expect(s.getByTestId("setup-city")).toHaveProp("accessibilityLabel", "City, Select your city");
    expect(s.queryByTestId("setup-city-search")).toBeNull();
  });

  it("not askable (denied before or restricted): no card, no prompt, no Settings", async () => {
    mockLocation.getForegroundPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false, status: "denied" });
    const s = await toTraining();
    expect(s.queryByTestId("signup-location-card")).toBeNull();
    expect(mockLocation.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(s.queryByText(/settings/i)).toBeNull();
    expect(openSettings).not.toHaveBeenCalled();
    expect(events()).toEqual(["skipped_not_askable"]);
  });

  it("location services off: no card", async () => {
    mockLocation.hasServicesEnabledAsync.mockResolvedValue(false);
    const s = await toTraining();
    expect(s.queryByTestId("signup-location-card")).toBeNull();
    expect(events()).toEqual([]);
  });

  it("a permission read that throws hides the card", async () => {
    mockLocation.getForegroundPermissionsAsync.mockRejectedValue(new Error("x"));
    const s = await toTraining();
    expect(s.queryByTestId("signup-location-card")).toBeNull();
  });
});

describe("Home Gym opens after Use my location fills City (owner decision 2026-12-10, board L1 phone 3)", () => {
  const { Modal } = require("react-native");
  /** The City search Modal (the first SearchSelect on the step). */
  const cityModal = (s: ReturnType<typeof render>) => s.UNSAFE_getAllByType(Modal)[0];

  it("allow + match opens the picker on the empty query ('In your city'), with no City search", async () => {
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    expect(s.getByTestId("setup-city")).toHaveProp("accessibilityLabel", "City, Toronto, ON, Canada");
    expect(s.queryByTestId("setup-city-search")).toBeNull();
    expect(s.getByTestId("setup-gym-search").props.value).toBe("");
    // Opened by the app: no keyboard, so the city rows stay in view (review N3).
    expect(s.getByTestId("setup-gym-search").props.autoFocus).toBe(false);
    expect(s.getByTestId("setup-gym-pinned-free_agent")).toBeTruthy();
    // The picker asked search_gyms for the city's list (empty query, the step's city).
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
    const { supabase } = require("@/lib/supabase/client");
    expect(supabase.rpc).toHaveBeenCalledWith("search_gyms", expect.objectContaining({ p_query: "", p_city: "Toronto, ON, Canada" }));
    // Done closes it for good: it never pops again.
    fireEvent.press(s.getByTestId("setup-gym-close"));
    await flush();
    expect(s.queryByTestId("setup-gym-search")).toBeNull();
    // A manual open afterwards focuses the search as always.
    fireEvent.press(s.getByTestId("setup-gym"));
    await flush();
    expect(s.getByTestId("setup-gym-search").props.autoFocus).toBe(true);
  });

  it("never opens after the silent already-granted prefill", async () => {
    mockLocation.getForegroundPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true, status: "granted" });
    const s = await toTraining();
    expect(s.getByTestId("setup-city")).toHaveProp("accessibilityLabel", "City, Toronto, ON, Canada");
    expect(s.queryByTestId("setup-gym-search")).toBeNull();
  });

  it("never opens after a no match (the City search opens instead)", async () => {
    mockLocation.reverseGeocodeAsync.mockResolvedValue([{ city: "Paris", region: "IDF", country: "France", isoCountryCode: "FR" }]);
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    expectSearchWithHint(s);
    expect(s.queryByTestId("setup-gym-search")).toBeNull();
  });

  it("iOS: a City search the athlete opened while locating is fully dismissed first", async () => {
    let grant!: (v: unknown) => void;
    mockLocation.requestForegroundPermissionsAsync.mockImplementation(() => new Promise((r) => (grant = r)));
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    fireEvent.press(s.getByTestId("setup-city"));
    await flush();
    await act(async () => grant({ granted: true, canAskAgain: true, status: "granted" }));
    await flush();
    // City filled under the open search: the gym picker waits.
    expect(s.getByTestId("setup-city-search")).toBeTruthy();
    expect(s.queryByTestId("setup-gym-search")).toBeNull();
    fireEvent.press(s.getByTestId("setup-city-close"));
    await flush();
    // Closed, but the Modal has not reported its dismissal yet: still waiting.
    expect(s.queryByTestId("setup-gym-search")).toBeNull();
    await act(async () => cityModal(s).props.onDismiss());
    await flush();
    expect(s.getByTestId("setup-gym-search")).toBeTruthy();
  });

  it("iOS: a lost onDismiss falls back after CITY_DISMISS_FALLBACK_MS", async () => {
    const { CITY_DISMISS_FALLBACK_MS } = require("@/components/profile-setup/training-step");
    let grant!: (v: unknown) => void;
    mockLocation.requestForegroundPermissionsAsync.mockImplementation(() => new Promise((r) => (grant = r)));
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    fireEvent.press(s.getByTestId("setup-city"));
    await flush();
    await act(async () => grant({ granted: true, canAskAgain: true, status: "granted" }));
    await flush();
    jest.useFakeTimers();
    fireEvent.press(s.getByTestId("setup-city-close"));
    await flush();
    await act(async () => {
      jest.advanceTimersByTime(CITY_DISMISS_FALLBACK_MS - 50);
    });
    expect(s.queryByTestId("setup-gym-search")).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    await flush();
    expect(s.getByTestId("setup-gym-search")).toBeTruthy();
  });

  it("Android: opens as soon as the City search closes", async () => {
    Platform.OS = "android";
    let grant!: (v: unknown) => void;
    mockLocation.requestForegroundPermissionsAsync.mockImplementation(() => new Promise((r) => (grant = r)));
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    fireEvent.press(s.getByTestId("setup-city"));
    await flush();
    await act(async () => grant({ granted: true, canAskAgain: true, status: "granted" }));
    await flush();
    expect(s.queryByTestId("setup-gym-search")).toBeNull();
    fireEvent.press(s.getByTestId("setup-city-close"));
    await flush();
    expect(s.getByTestId("setup-gym-search")).toBeTruthy();
  });

  it("dropped when the athlete picks another city in that search", async () => {
    let grant!: (v: unknown) => void;
    mockLocation.requestForegroundPermissionsAsync.mockImplementation(() => new Promise((r) => (grant = r)));
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    fireEvent.press(s.getByTestId("setup-city"));
    await flush();
    await act(async () => grant({ granted: true, canAskAgain: true, status: "granted" }));
    await flush();
    fireEvent.changeText(s.getByTestId("setup-city-search"), "Austin");
    fireEvent(s.getByTestId("setup-city-search"), "submitEditing");
    await flush();
    await act(async () => cityModal(s).props.onDismiss());
    await flush();
    expect(s.getByTestId("setup-city")).toHaveProp("accessibilityLabel", "City, Austin");
    expect(s.queryByTestId("setup-gym-search")).toBeNull();
  });

  it("Back before it opens drops it: coming back never pops the picker", async () => {
    let grant!: (v: unknown) => void;
    mockLocation.requestForegroundPermissionsAsync.mockImplementation(() => new Promise((r) => (grant = r)));
    const s = await toTraining();
    fireEvent.press(s.getByTestId("signup-location-use"));
    await flush();
    fireEvent.press(s.getByTestId("setup-city"));
    await flush();
    await act(async () => grant({ granted: true, canAskAgain: true, status: "granted" }));
    await flush();
    fireEvent.press(s.getByTestId("setup-city-close"));
    await flush();
    fireEvent.press(s.getByLabelText("Back"));
    await flush();
    fireEvent.press(s.getByTestId("identity-next"));
    await flush();
    await act(async () => {
      for (const m of s.UNSAFE_getAllByType(Modal)) m.props.onDismiss?.();
    });
    await flush();
    expect(s.queryByTestId("setup-gym-search")).toBeNull();
  });
});
