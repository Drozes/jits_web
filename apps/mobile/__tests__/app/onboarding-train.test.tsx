/**
 * jits-643p.6 (specs/signup-gk section 5 row 4, boards G-07 / GK-07): Where
 * you train, 4 of 4. City first, then Home gym (Search gyms, the pick, Free
 * agent, Add a gym that isn't listed; Option E). Finish sends the free agent,
 * an existing gym or a new unlisted gym in ONE set_my_home_gym call, checks
 * activation and goes to You're in. The real gym search, New gym sheet and
 * Finish hook run; only the Supabase edges, the guard and the location hook
 * are stubbed.
 *
 * Source: apps/mobile/app/onboarding/train.tsx
 */
import * as React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/lib/theme/use-theme", () => ({
  useResolvedColorScheme: () => "dark",
  useThemedTokens: () => ({
    textTertiary: "#8D929D",
    textSecondary: "#9CA3AF",
    textPrimary: "#E8EDF2",
    bgPrimary: "#0D0F14",
    stateNegative: "#F00",
  }),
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
let mockHasInvite = false;
jest.mock("@/lib/onboarding/use-onboarding-guard", () => ({
  useOnboardingGuard: () => ({ status: "ready", resolved: "train", hasInvite: mockHasInvite }),
}));
let mockInviteGym: { ready: boolean; inviter: unknown } = { ready: true, inviter: null };
jest.mock("@/lib/onboarding/use-invite-onboarding", () => ({ useTrainInviterGym: () => mockInviteGym }));
let mockAccess: { isAdmin: boolean; managedGymIds: string[] } = { isAdmin: false, managedGymIds: [] };
jest.mock("@/lib/onboarding/use-train-data", () => ({
  useTrainData: () => ({ cities: [], access: mockAccess }),
}));
jest.mock("@/lib/profile-setup/signup-location/use-signup-location", () => ({
  // City's overlay open state is real React state, so a test can type a City.
  useSignupLocation: () => {
    const [cityOpen, setCityOpen] = require("react").useState(false);
    return {
      phase: "idle",
      showCard: false,
      requestLocation: jest.fn(),
      typeCity: jest.fn(),
      cityOpen,
      setCityOpen,
      cityHint: null,
      prefilledCity: null,
      gymOpenPending: false,
      clearGymOpen: jest.fn(),
    };
  },
}));

type Rpc = { data: unknown; error: unknown };
const mockHandlers: Record<string, (args: Record<string, unknown>) => Rpc> = {};
const mockRpc = jest.fn((fn: string, args: Record<string, unknown>) =>
  Promise.resolve(mockHandlers[fn] ? mockHandlers[fn](args ?? {}) : { data: null, error: null }),
);
const mockUpdates: Record<string, unknown>[] = [];
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    rpc: (fn: string, args: Record<string, unknown>) => mockRpc(fn, args),
    from: () => ({
      update: (payload: Record<string, unknown>) => ({
        eq: () => {
          mockUpdates.push(payload);
          return Promise.resolve({ error: null });
        },
      }),
    }),
  },
}));
const mockGetCurrentAthleteResult = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({
  ...jest.requireActual("@jits/shared/api/queries"),
  getCurrentAthleteResult: (...a: unknown[]) => mockGetCurrentAthleteResult(...a),
}));
const mockTrackOnce = jest.fn();
jest.mock("@/lib/analytics", () => ({ track: jest.fn(), trackOnce: (...a: unknown[]) => mockTrackOnce(...a) }));
let mockAthlete: Record<string, unknown> = {};
const mockRefreshAthlete = jest.fn(() => Promise.resolve(true));
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ user: { id: "u1" }, athlete: mockAthlete, refreshAthlete: mockRefreshAthlete }),
}));
const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), dismissTo: mockDismissTo }),
}));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), info: jest.fn(), error: jest.fn() } }));

import OnboardingTrainScreen from "@/app/onboarding/train";
import { ONBOARDING_TITLE_MAX_FONT_SCALE } from "@/components/onboarding/onboarding-title";
import { TRAIN_CITY_MAX_FONT_SCALE } from "@/components/onboarding/train-city-group";
import { SEARCH_GYMS, TRAIN_GYM_MAX_FONT_SCALE } from "@/components/onboarding/gym-search-field";
import { clearJustActivated, wasJustActivated } from "@/lib/onboarding/session";
import { GYM_COPY } from "@/lib/profile-setup/gym-copy";

const TORONTO = "Toronto, ON, Canada";
const PENDING = { id: "a1", status: "pending", first_name: "Ana", last_name: "Silva", city: TORONTO };
const gymRow = (id: string, name: string, handle: string | null = null) => ({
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
const emptyPreview = {
  normalized_name: "ronin bjj",
  core_key: "ronin",
  listed_exact: null,
  join_match: null,
  did_you_mean: [],
  blocked: null,
};

const calls = (fn: string) => mockRpc.mock.calls.filter((c) => c[0] === fn).map((c) => c[1]);
const sleep = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const finishEnabled = () => !screen.getByTestId("train-finish").props.accessibilityState?.disabled;

async function pressFinish() {
  await act(async () => {
    fireEvent.press(screen.getByTestId("train-finish"));
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUpdates.length = 0;
  clearJustActivated();
  mockAthlete = PENDING;
  mockHasInvite = false;
  mockInviteGym = { ready: true, inviter: null };
  mockAccess = { isAdmin: false, managedGymIds: [] };
  for (const k of Object.keys(mockHandlers)) delete mockHandlers[k];
  mockHandlers.search_gyms = () => ({ data: [gymRow("g1", "Ronin Grappling Academy", "ronin")], error: null });
  mockHandlers.preview_new_gym = () => ({ data: emptyPreview, error: null });
  mockHandlers.set_my_home_gym = () => ({ data: { outcome: "free_agent", gym: null }, error: null });
  mockGetCurrentAthleteResult.mockResolvedValue({ ok: true, data: { ...PENDING, status: "active" } });
});

it("draws GK-07: 4 of 4, the heading, City then Home gym, and the three plate rows", () => {
  render(<OnboardingTrainScreen />);
  expect(screen.getByText("Where do you train?")).toBeTruthy();
  const labels = screen.getAllByText(/^(City|Home gym)$/).map((n) => n.props.children);
  expect(labels).toEqual(["City", "Home gym"]);
  expect(screen.getByTestId("train-gym")).toBeTruthy();
  expect(screen.getByText("Free agent (no gym)")).toBeTruthy();
  expect(screen.getByText("Add a gym that isn’t listed")).toBeTruthy();
  expect(screen.getByText("Finish")).toBeTruthy();
  // The athlete has a city but no gym yet.
  expect(finishEnabled()).toBe(false);
});

it("largest text sizes: the closed City field's text caps at 2x so the 42pt row never clips it; the title caps at 2x (jits-643p.15)", () => {
  render(<OnboardingTrainScreen />);
  const texts = screen.getByTestId("train-city").findAll((n: { type: unknown }) => n.type === "Text");
  expect(texts.length).toBeGreaterThan(0);
  for (const t of texts) expect(t.props.maxFontSizeMultiplier).toBe(TRAIN_CITY_MAX_FONT_SCALE);
  expect(screen.getByRole("header", { name: "Where do you train?" }).props.maxFontSizeMultiplier).toBe(
    ONBOARDING_TITLE_MAX_FONT_SCALE,
  );
});

it("largest text sizes: the closed Search gyms field caps at 2x too, so its 42pt row never clips the placeholder (jits-643p.22)", () => {
  render(<OnboardingTrainScreen />);
  expect(TRAIN_GYM_MAX_FONT_SCALE).toBe(2);
  const texts = screen.getByTestId("train-gym").findAll((n: { type: unknown }) => n.type === "Text");
  expect(texts.length).toBeGreaterThan(0);
  for (const t of texts) expect(t.props.maxFontSizeMultiplier).toBe(TRAIN_GYM_MAX_FONT_SCALE);
  expect(within(screen.getByTestId("train-gym")).getByText(SEARCH_GYMS)).toBeTruthy();
  // Callout's 18pt line at the cap fits inside the 42pt row's 1pt edges.
  expect(18 * TRAIN_GYM_MAX_FONT_SCALE).toBeLessThanOrEqual(42 - 2);
  // No font-fit: it ends in an ellipsis if ever too wide, never collapses.
  for (const t of texts) expect(t.props.adjustsFontSizeToFit).toBeUndefined();
});

it("free agent: Finish sets free agent, verifies activation, marks the session and goes to You're in", async () => {
  render(<OnboardingTrainScreen />);
  fireEvent.press(screen.getByTestId("train-free-agent"));
  expect(screen.getByTestId("train-free-agent").props.accessibilityState).toMatchObject({ checked: true });
  expect(finishEnabled()).toBe(true);
  await pressFinish();
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
  expect(mockUpdates).toEqual([{ city: TORONTO, display_name: "Ana Silva" }]);
  expect(calls("set_my_home_gym")).toEqual([{ p_mode: "free_agent" }]);
  expect(mockTrackOnce).toHaveBeenCalledWith("athlete_activated:a1", "athlete_activated", {
    source: "onboarding",
    free_agent: true,
  });
  expect(wasJustActivated()).toBe(true);
});

it("an existing gym from Search gyms: the pick shows selected with its Gym Instagram, Finish sets it by id", async () => {
  mockHandlers.set_my_home_gym = () => ({
    data: { outcome: "set", gym: { id: "g1", name: "Ronin Grappling Academy", status: "active", city_label: TORONTO } },
    error: null,
  });
  render(<OnboardingTrainScreen />);
  fireEvent.press(screen.getByTestId("train-gym"));
  await waitFor(() => expect(calls("search_gyms").length).toBeGreaterThan(0));
  await sleep(60);
  fireEvent.press(screen.getByTestId("train-gym-option-g1"));
  const picked = screen.getByTestId("train-gym-picked");
  expect(within(picked).getByText("Ronin Grappling Academy")).toBeTruthy();
  expect(picked.props.accessibilityState).toMatchObject({ checked: true });
  expect(screen.getByTestId("train-gym-instagram")).toBeTruthy();
  await pressFinish();
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
  expect(calls("set_my_home_gym")).toEqual([{ p_mode: "existing", p_gym_id: "g1" }]);
  expect(mockTrackOnce).toHaveBeenCalledWith("athlete_activated:a1", "athlete_activated", {
    source: "onboarding",
    free_agent: false,
  });
});

it("Free agent after a pick keeps the pick listed so it can be picked back", async () => {
  render(<OnboardingTrainScreen />);
  fireEvent.press(screen.getByTestId("train-gym"));
  await waitFor(() => expect(calls("search_gyms").length).toBeGreaterThan(0));
  await sleep(60);
  fireEvent.press(screen.getByTestId("train-gym-option-g1"));
  fireEvent.press(screen.getByTestId("train-free-agent"));
  expect(screen.getByTestId("train-gym-picked").props.accessibilityState).toMatchObject({ checked: false });
  expect(screen.queryByTestId("train-gym-instagram")).toBeNull();
  fireEvent.press(screen.getByTestId("train-gym-picked"));
  expect(screen.getByTestId("train-gym-picked").props.accessibilityState).toMatchObject({ checked: true });
});

it("a new unlisted gym from Add a gym that isn't listed: the draft row is selected, Finish sends it as new", async () => {
  mockHandlers.set_my_home_gym = () => ({
    data: { outcome: "created", gym: { id: "n1", name: "Ronin BJJ", status: "unlisted", city_label: TORONTO } },
    error: null,
  });
  render(<OnboardingTrainScreen />);
  fireEvent.press(screen.getByTestId("train-add-gym"));
  await waitFor(() => expect(screen.getByTestId("new-gym-sheet")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("new-gym-name"), "Ronin BJJ");
  await waitFor(() => expect(calls("preview_new_gym").length).toBeGreaterThan(0));
  await waitFor(() =>
    expect(screen.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false }),
  );
  fireEvent.press(screen.getByTestId("new-gym-use"));
  await waitFor(() => expect(screen.queryByTestId("new-gym-sheet")).toBeNull());
  const draft = screen.getByTestId("train-gym-draft");
  expect(within(draft).getByText("Ronin BJJ")).toBeTruthy();
  expect(draft.props.accessibilityState).toMatchObject({ checked: true });
  await pressFinish();
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
  expect(calls("set_my_home_gym")).toEqual([{ p_mode: "new", p_name: "Ronin BJJ", p_city_label: TORONTO }]);
});

it("an activation that does not land shows the error and stays", async () => {
  mockGetCurrentAthleteResult.mockResolvedValue({ ok: true, data: { ...PENDING, status: "pending" } });
  render(<OnboardingTrainScreen />);
  fireEvent.press(screen.getByTestId("train-free-agent"));
  await pressFinish();
  await waitFor(() =>
    expect(screen.getByText("Profile saved but activation failed. Please try again.")).toBeTruthy(),
  );
  expect(mockReplace).not.toHaveBeenCalled();
  expect(mockTrackOnce).not.toHaveBeenCalled();
  expect(wasJustActivated()).toBe(false);
});

it("with no City, Search gyms and Finish stay off", () => {
  mockAthlete = { ...PENDING, city: null };
  render(<OnboardingTrainScreen />);
  fireEvent.press(screen.getByTestId("train-free-agent"));
  expect(finishEnabled()).toBe(false);
  expect(screen.getByTestId("train-gym").props.accessibilityState).toMatchObject({ disabled: true });
});

it("with no City, choosing a gym or Free agent shows why Finish is off", () => {
  mockAthlete = { ...PENDING, city: null };
  render(<OnboardingTrainScreen />);
  expect(screen.queryByTestId("train-city-needed")).toBeNull();
  fireEvent.press(screen.getByTestId("train-free-agent"));
  expect(screen.getByTestId("train-city-needed")).toBeTruthy();
  expect(screen.getByText("Add your city to finish.")).toBeTruthy();
});

it("with no City, adding an unlisted gym fills City from the gym's city and Finish turns on (QA fix)", async () => {
  mockAthlete = { ...PENDING, city: null };
  mockHandlers.set_my_home_gym = () => ({
    data: { outcome: "created", gym: { id: "n1", name: "Ronin BJJ", status: "unlisted", city_label: TORONTO } },
    error: null,
  });
  render(<OnboardingTrainScreen />);
  fireEvent.press(screen.getByTestId("train-add-gym"));
  await waitFor(() => expect(screen.getByTestId("new-gym-sheet")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("new-gym-name"), "Ronin BJJ");
  fireEvent.press(screen.getByTestId("new-gym-city"));
  await waitFor(() => expect(screen.getByTestId("new-gym-city-search")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("new-gym-city-search"), "toronto");
  await waitFor(() => expect(screen.getByTestId(`new-gym-city-option-${TORONTO}`)).toBeTruthy());
  fireEvent.press(screen.getByTestId(`new-gym-city-option-${TORONTO}`));
  await waitFor(() =>
    expect(screen.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false }),
  );
  fireEvent.press(screen.getByTestId("new-gym-use"));
  await waitFor(() => expect(screen.queryByTestId("new-gym-sheet")).toBeNull());
  expect(screen.getByTestId("train-gym-draft").props.accessibilityState).toMatchObject({ checked: true });
  expect(screen.queryByTestId("train-city-needed")).toBeNull();
  expect(finishEnabled()).toBe(true);
  await pressFinish();
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
  expect(calls("set_my_home_gym")).toEqual([{ p_mode: "new", p_name: "Ronin BJJ", p_city_label: TORONTO }]);
});

describe("City is never overwritten by a gym's city; an empty City is filled (jits-643p.9)", () => {
  const HAMILTON = "Hamilton";

  async function typeCity(text: string) {
    fireEvent.press(screen.getByTestId("train-city"));
    await waitFor(() => expect(screen.getByTestId("train-city-search")).toBeTruthy());
    fireEvent.changeText(screen.getByTestId("train-city-search"), text);
    await waitFor(() => expect(screen.getByTestId("train-city-free")).toBeTruthy());
    fireEvent.press(screen.getByTestId("train-city-free"));
    await waitFor(() => expect(screen.queryByTestId("train-city-search")).toBeNull());
  }

  async function openSheetInToronto() {
    fireEvent.press(screen.getByTestId("train-add-gym"));
    await waitFor(() => expect(screen.getByTestId("new-gym-sheet")).toBeTruthy());
    fireEvent.changeText(screen.getByTestId("new-gym-name"), "Ronin BJJ");
    fireEvent.press(screen.getByTestId("new-gym-city"));
    await waitFor(() => expect(screen.getByTestId("new-gym-city-search")).toBeTruthy());
    fireEvent.changeText(screen.getByTestId("new-gym-city-search"), "toronto");
    await waitFor(() => expect(screen.getByTestId(`new-gym-city-option-${TORONTO}`)).toBeTruthy());
    fireEvent.press(screen.getByTestId(`new-gym-city-option-${TORONTO}`));
  }

  async function addUnlistedGymInToronto() {
    await openSheetInToronto();
    await waitFor(() =>
      expect(screen.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false }),
    );
    fireEvent.press(screen.getByTestId("new-gym-use"));
    await waitFor(() => expect(screen.queryByTestId("new-gym-sheet")).toBeNull());
  }

  const cityLabel = () => screen.getByTestId("train-city").props.accessibilityLabel as string;

  async function finishAndReadCity() {
    await pressFinish();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
    return mockUpdates[0]?.city;
  }

  beforeEach(() => {
    mockAthlete = { ...PENDING, city: null };
  });

  it("a typed City stays when an unlisted gym in another city is added", async () => {
    mockHandlers.set_my_home_gym = () => ({
      data: { outcome: "created", gym: { id: "n1", name: "Ronin BJJ", status: "unlisted", city_label: TORONTO } },
      error: null,
    });
    render(<OnboardingTrainScreen />);
    await typeCity(HAMILTON);
    expect(cityLabel()).toMatch(/Hamilton/);
    await addUnlistedGymInToronto();
    expect(screen.getByTestId("train-gym-draft").props.accessibilityState).toMatchObject({ checked: true });
    expect(cityLabel()).toMatch(/Hamilton/);
    expect(cityLabel()).not.toMatch(/Toronto/);
    expect(await finishAndReadCity()).toBe(HAMILTON);
    expect(calls("set_my_home_gym")).toEqual([{ p_mode: "new", p_name: "Ronin BJJ", p_city_label: TORONTO }]);
  });

  it("a typed City stays when a listed gym in another city is picked", async () => {
    mockHandlers.set_my_home_gym = () => ({
      data: { outcome: "set", gym: { id: "g1", name: "Ronin Grappling Academy", status: "active", city_label: TORONTO } },
      error: null,
    });
    render(<OnboardingTrainScreen />);
    await typeCity(HAMILTON);
    fireEvent.press(screen.getByTestId("train-gym"));
    await waitFor(() => expect(calls("search_gyms").length).toBeGreaterThan(0));
    await sleep(60);
    fireEvent.press(screen.getByTestId("train-gym-option-g1"));
    expect(screen.getByTestId("train-gym-picked").props.accessibilityState).toMatchObject({ checked: true });
    expect(cityLabel()).toMatch(/Hamilton/);
    expect(cityLabel()).not.toMatch(/Toronto/);
    expect(await finishAndReadCity()).toBe(HAMILTON);
    expect(calls("set_my_home_gym")).toEqual([{ p_mode: "existing", p_gym_id: "g1" }]);
  });

  it("with no City, picking a listed gym (the New gym sheet's Use this) fills City from the gym", async () => {
    const listed = { id: "g1", name: "Ronin BJJ", city: "Toronto", region: "ON", country: "Canada", city_label: TORONTO };
    mockHandlers.preview_new_gym = () => ({
      data: { ...emptyPreview, listed_exact: { ...listed, instagram_handle: "roninto" } },
      error: null,
    });
    mockHandlers.set_my_home_gym = () => ({
      data: { outcome: "set", gym: { id: "g1", name: "Ronin BJJ", status: "active", city_label: TORONTO } },
      error: null,
    });
    render(<OnboardingTrainScreen />);
    await openSheetInToronto();
    await waitFor(() => expect(screen.getByTestId("new-gym-listed-exact-use")).toBeTruthy());
    fireEvent.press(screen.getByTestId("new-gym-listed-exact-use"));
    await waitFor(() => expect(screen.queryByTestId("new-gym-sheet")).toBeNull());
    expect(screen.getByTestId("train-gym-picked").props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByTestId("train-city-needed")).toBeNull();
    expect(cityLabel()).toMatch(/Toronto/);
    expect(finishEnabled()).toBe(true);
    expect(await finishAndReadCity()).toBe(TORONTO);
    expect(calls("set_my_home_gym")).toEqual([{ p_mode: "existing", p_gym_id: "g1" }]);
  });
});

it("Back dismisses to Your game (the previous step)", () => {
  render(<OnboardingTrainScreen />);
  fireEvent.press(screen.getByLabelText("Back"));
  expect(mockDismissTo).toHaveBeenCalledWith("/onboarding/game");
});

describe("the error line on a new gym choice", () => {
  async function pickG1ThenFreeAgent() {
    render(<OnboardingTrainScreen />);
    fireEvent.press(screen.getByTestId("train-gym"));
    await waitFor(() => expect(calls("search_gyms").length).toBeGreaterThan(0));
    await sleep(60);
    fireEvent.press(screen.getByTestId("train-gym-option-g1"));
    fireEvent.press(screen.getByTestId("train-free-agent"));
  }

  it("a gym refusal clears when the athlete picks another gym", async () => {
    mockHandlers.set_my_home_gym = () => ({ data: null, error: { code: "XX000", message: "boom" } });
    await pickG1ThenFreeAgent();
    await pressFinish();
    await waitFor(() => expect(screen.getByText(GYM_COPY.gymSaveFailed)).toBeTruthy());
    fireEvent.press(screen.getByTestId("train-gym-picked"));
    await waitFor(() => expect(screen.queryByText(GYM_COPY.gymSaveFailed)).toBeNull());
  });

  it("an activation error stays when the gym choice changes", async () => {
    mockGetCurrentAthleteResult.mockResolvedValue({ ok: true, data: { ...PENDING, status: "pending" } });
    await pickG1ThenFreeAgent();
    await pressFinish();
    const copy = "Profile saved but activation failed. Please try again.";
    await waitFor(() => expect(screen.getByText(copy)).toBeTruthy());
    fireEvent.press(screen.getByTestId("train-gym-picked"));
    await sleep(20);
    expect(screen.getByText(copy)).toBeTruthy();
  });
});

describe("invite path (jits-643p.8 S9, board GK-L-09 state 2)", () => {
  const SAM = {
    inviter_athlete_id: "a-sam",
    inviter_first_name: "Sam",
    gym: { id: "g-tor", name: "Toronto BJJ Academy", status: "active", city_label: TORONTO },
  };
  const NO_CITY = { ...PENDING, city: null };

  beforeEach(() => {
    mockHasInvite = true;
    mockInviteGym = { ready: true, inviter: SAM };
    mockAthlete = NO_CITY;
  });

  it("opens on Join {inviter} at {gym} preselected, Free agent and Pick a different gym, with no City row", () => {
    render(<OnboardingTrainScreen />);
    expect(screen.getByTestId("invite-banner")).toBeTruthy();
    expect(screen.getByText("If you pick a gym, your city comes from it.")).toBeTruthy();
    const join = screen.getByTestId("train-invite-join");
    expect(within(join).getByText("Join Sam at Toronto BJJ Academy")).toBeTruthy();
    expect(within(join).getByText("Toronto, ON")).toBeTruthy();
    expect(join.props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText("Free agent (no gym)")).toBeTruthy();
    expect(screen.getByText("Pick a different gym")).toBeTruthy();
    expect(screen.queryByText("City")).toBeNull();
    expect(screen.queryByTestId("train-gym-instagram")).toBeNull();
    expect(finishEnabled()).toBe(true);
  });

  it("row heights follow the board: Join 62, Free agent 56, Pick a different gym 52", () => {
    render(<OnboardingTrainScreen />);
    expect(screen.getByTestId("train-invite-join").props.className).toMatch(/\bmin-h-\[62px\]/);
    expect(screen.getByTestId("train-free-agent").props.className).toMatch(/\bmin-h-\[56px\]/);
    expect(screen.getByTestId("train-invite-pick-different").props.className).toMatch(/\bmin-h-\[52px\]/);
  });

  it("Finish joins the inviter's gym (the one gym write), its city on the athlete, then You're in", async () => {
    mockHandlers.set_my_home_gym = () => ({
      data: { outcome: "set", gym: { id: "g-tor", name: "Toronto BJJ Academy", status: "active", city_label: TORONTO } },
      error: null,
    });
    render(<OnboardingTrainScreen />);
    await pressFinish();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
    expect(mockUpdates).toEqual([{ city: TORONTO, display_name: "Ana Silva" }]);
    expect(calls("set_my_home_gym")).toEqual([{ p_mode: "existing", p_gym_id: "g-tor" }]);
    // No Gym Instagram on the invite rows: nothing else is written.
    expect(calls("set_gym_instagram_handle")).toEqual([]);
  });

  it("Free agent finishes with no city (left unset), as the old invite setup did", async () => {
    render(<OnboardingTrainScreen />);
    fireEvent.press(screen.getByTestId("train-free-agent"));
    expect(screen.getByTestId("train-free-agent").props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId("train-invite-join").props.accessibilityState).toMatchObject({ checked: false });
    expect(finishEnabled()).toBe(true);
    await pressFinish();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
    expect(mockUpdates).toEqual([{ display_name: "Ana Silva" }]);
    expect(calls("set_my_home_gym")).toEqual([{ p_mode: "free_agent" }]);
  });

  it("Pick a different gym opens the gym search on the standard step, city filled from the inviter's gym", async () => {
    render(<OnboardingTrainScreen />);
    fireEvent.press(screen.getByTestId("train-invite-pick-different"));
    await waitFor(() => expect(calls("search_gyms").length).toBeGreaterThan(0));
    expect(screen.queryByTestId("train-invite-join")).toBeNull();
    expect(screen.getAllByText(/^(City|Home gym)$/).map((n) => n.props.children)).toEqual(["City", "Home gym"]);
    await sleep(60);
    fireEvent.press(screen.getByTestId("train-gym-option-g1"));
    expect(screen.getByTestId("train-gym-picked").props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByTestId("invite-banner")).toBeTruthy();
  });

  it("no inviter gym (none, or the lookup failed or timed out): the standard step with the banner", () => {
    mockInviteGym = { ready: true, inviter: null };
    mockAthlete = PENDING;
    render(<OnboardingTrainScreen />);
    expect(screen.getByTestId("invite-banner")).toBeTruthy();
    expect(screen.queryByTestId("train-invite-join")).toBeNull();
    expect(screen.getAllByText(/^(City|Home gym)$/).map((n) => n.props.children)).toEqual(["City", "Home gym"]);
  });

  it("waits (loading) while the inviter gym is still being read", () => {
    mockInviteGym = { ready: false, inviter: null };
    render(<OnboardingTrainScreen />);
    expect(screen.queryByTestId("onboarding-train")).toBeNull();
  });
});

it("no invite: no banner", () => {
  render(<OnboardingTrainScreen />);
  expect(screen.queryByTestId("invite-banner")).toBeNull();
});

describe("Gym Instagram: only managers and admins edit an existing gym's (jits-643p.9)", () => {
  async function pickG1(handle: string | null) {
    mockHandlers.search_gyms = () => ({ data: [gymRow("g1", "Ronin Grappling Academy", handle)], error: null });
    mockHandlers.set_my_home_gym = () => ({
      data: { outcome: "set", gym: { id: "g1", name: "Ronin Grappling Academy", status: "active", city_label: TORONTO } },
      error: null,
    });
    mockHandlers.set_gym_instagram_handle = (args) => ({
      data: { gym_id: "g1", instagram_handle: args.p_handle || null, applied: true },
      error: null,
    });
    render(<OnboardingTrainScreen />);
    fireEvent.press(screen.getByTestId("train-gym"));
    await waitFor(() => expect(calls("search_gyms").length).toBeGreaterThan(0));
    await sleep(60);
    fireEvent.press(screen.getByTestId("train-gym-option-g1"));
  }

  it("a member, gym with a handle: shown read-only with the manager copy, nothing written", async () => {
    await pickG1("ronin");
    const field = screen.getByTestId("train-gym-instagram");
    expect(field.props.value).toBe("@ronin");
    expect(field.props.editable).toBe(false);
    expect(screen.getByText("Already set for your gym. Only a gym manager can change it.")).toBeTruthy();
    await pressFinish();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
    expect(calls("set_gym_instagram_handle")).toEqual([]);
  });

  it("a member, gym with no handle: no field, nothing written", async () => {
    await pickG1(null);
    expect(screen.queryByTestId("train-gym-instagram")).toBeNull();
    await pressFinish();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
    expect(calls("set_gym_instagram_handle")).toEqual([]);
  });

  it("the gym's manager sets a blank handle on Finish", async () => {
    mockAccess = { isAdmin: false, managedGymIds: ["g1"] };
    await pickG1(null);
    const field = screen.getByTestId("train-gym-instagram");
    expect(field.props.editable).toBe(true);
    expect(screen.getByText("Optional.")).toBeTruthy();
    fireEvent.changeText(field, "@Ronin.HQ");
    await pressFinish();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
    expect(calls("set_gym_instagram_handle")).toEqual([{ p_gym_id: "g1", p_handle: "ronin.hq" }]);
  });

  it("an admin changes an existing handle, and an unchanged one is not written", async () => {
    mockAccess = { isAdmin: true, managedGymIds: [] };
    await pickG1("ronin");
    const field = screen.getByTestId("train-gym-instagram");
    expect(field.props.value).toBe("@ronin");
    expect(field.props.editable).toBe(true);
    fireEvent.changeText(field, "@ronin.hq");
    await pressFinish();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
    expect(calls("set_gym_instagram_handle")).toEqual([{ p_gym_id: "g1", p_handle: "ronin.hq" }]);
  });

  it("a member creating a brand-new gym still sets its handle in the New gym sheet", async () => {
    mockHandlers.set_my_home_gym = () => ({
      data: { outcome: "created", gym: { id: "n1", name: "Ronin BJJ", status: "unlisted", city_label: TORONTO } },
      error: null,
    });
    render(<OnboardingTrainScreen />);
    fireEvent.press(screen.getByTestId("train-add-gym"));
    await waitFor(() => expect(screen.getByTestId("new-gym-sheet")).toBeTruthy());
    fireEvent.changeText(screen.getByTestId("new-gym-name"), "Ronin BJJ");
    fireEvent.changeText(screen.getByTestId("new-gym-instagram"), "@RoninBJJ");
    await waitFor(() => expect(calls("preview_new_gym").length).toBeGreaterThan(0));
    await waitFor(() =>
      expect(screen.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false }),
    );
    fireEvent.press(screen.getByTestId("new-gym-use"));
    await waitFor(() => expect(screen.queryByTestId("new-gym-sheet")).toBeNull());
    expect(screen.queryByTestId("train-gym-instagram")).toBeNull();
    await pressFinish();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
    expect(calls("set_my_home_gym")).toEqual([
      { p_mode: "new", p_name: "Ronin BJJ", p_city_label: TORONTO, p_instagram: "roninbjj" },
    ]);
    expect(calls("set_gym_instagram_handle")).toEqual([]);
  });

  it("a manager clears an existing handle", async () => {
    mockAccess = { isAdmin: false, managedGymIds: ["g1"] };
    await pickG1("ronin");
    fireEvent.changeText(screen.getByTestId("train-gym-instagram"), "");
    await pressFinish();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/done"));
    expect(calls("set_gym_instagram_handle")).toEqual([{ p_gym_id: "g1", p_handle: "" }]);
  });
});
