/**
 * jits-6mk1.3 (spec gym-signup-private-gyms 5.1, 9.1 and 10 J3): the "Where
 * You Train" step with the real gym picker, New gym sheet and strict city.
 * Only the Supabase client (the gym RPCs) and the lazy city import are
 * mocked. Covers city-first gating, the picker sections and pinned rows in
 * every state, the inviter's gym, each preview card and the draft that is
 * stored without any write.
 */
import * as React from "react";
import { Modal } from "react-native";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";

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

type Rpc = { data: unknown; error: unknown };
const mockHandlers: Record<string, (args: Record<string, unknown>) => Rpc | Promise<Rpc>> = {};
const mockRpc = jest.fn((fn: string, args: Record<string, unknown>) =>
  Promise.resolve(mockHandlers[fn] ? mockHandlers[fn](args ?? {}) : { data: null, error: null }),
);
jest.mock("@/lib/supabase/client", () => ({
  supabase: { rpc: (fn: string, args: Record<string, unknown>) => mockRpc(fn, args) },
}));

import { TrainingStep } from "@/components/profile-setup/training-step";
import type { WizardValues } from "@/components/profile-setup/types";
import type { SetupSubmitOutcome } from "@/lib/profile-setup/use-setup-submit";

const TORONTO = "Toronto, ON, Canada";
const HIDDEN = { visible: false, readOnly: false, storedHandle: null, canManage: false };
const BASE: WizardValues = {
  firstName: "Jordan",
  lastName: "Lee",
  weight: "155",
  gymId: "",
  gender: "M",
  dateOfBirth: "1996-03-14",
  city: TORONTO,
  instagram: "",
  gymInstagram: "",
};

const row = (id: string, name: string, tier: string, cityLabel: string, listed = true) => ({
  id,
  name,
  city: cityLabel.split(", ")[0],
  region: cityLabel.split(", ")[1],
  country: cityLabel.split(", ")[2] ?? null,
  city_label: cityLabel,
  instagram_handle: null,
  is_listed: listed,
  is_mine: !listed,
  tier,
  score: 0.5,
});
const ROWS = [
  row("g1", "Ronin Grappling Academy", "city", TORONTO),
  row("u1", "Ronin BJJ", "city", TORONTO, false),
  row("g2", "Ronin Jiu Jitsu", "nearby", "Mississauga, ON, Canada"),
  row("g3", "Ronin BJJ", "other", "Austin, TX, USA"),
];
const emptyPreview = {
  normalized_name: "ronin bjj",
  core_key: "ronin",
  listed_exact: null,
  join_match: null,
  did_you_mean: [],
  blocked: null,
};

let latest: WizardValues = BASE;
function Harness({
  initial = {},
  onSubmit = jest.fn(),
}: {
  initial?: Partial<WizardValues>;
  onSubmit?: (v: WizardValues) => Promise<SetupSubmitOutcome | void> | void;
}) {
  const [values, setValues] = React.useState<WizardValues>({ ...BASE, ...initial });
  latest = values;
  return (
    <TrainingStep
      values={values}
      onChange={(p) => setValues((v) => ({ ...v, ...p }))}
      onSubmit={onSubmit}
      loading={false}
      isEditing={false}
      cities={[]}
      gymInstagram={HIDDEN}
    />
  );
}

const calls = (fn: string) => mockRpc.mock.calls.filter((c) => c[0] === fn).map((c) => c[1]);
const flush = () => act(async () => {
  await Promise.resolve();
});
/** Real time passes inside act, so FlatList's cell batch timer lands in it too. */
const sleep = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

async function openPicker(s: ReturnType<typeof render>) {
  fireEvent.press(s.getByTestId("setup-gym"));
  await waitFor(() => expect(calls("search_gyms").length).toBeGreaterThan(0));
  await sleep(60);
}
const typeQuery = (s: ReturnType<typeof render>, q: string) => fireEvent.changeText(s.getByTestId("setup-gym-search"), q);

async function openSheet(s: ReturnType<typeof render>, typed = "ronin bjj") {
  await openPicker(s);
  typeQuery(s, typed);
  await waitFor(() => expect(s.getByTestId("setup-gym-pinned-new_gym")).toBeTruthy());
  fireEvent.press(s.getByTestId("setup-gym-pinned-new_gym"));
  await waitFor(() => expect(s.getByTestId("new-gym-sheet")).toBeTruthy());
  await flush();
}

beforeEach(() => {
  jest.clearAllMocks();
  for (const k of Object.keys(mockHandlers)) delete mockHandlers[k];
  mockHandlers.search_gyms = () => ({ data: ROWS, error: null });
  mockHandlers.get_my_inviter_gym = () => ({ data: null, error: null });
  mockHandlers.preview_new_gym = () => ({ data: emptyPreview, error: null });
});

describe("city first (PM7)", () => {
  it("puts City above Home Gym and disables Home Gym with GS-1 until City has a value", async () => {
    const s = render(<Harness initial={{ city: "" }} />);
    const labels = s.getAllByText(/^(City|Home Gym)$/, { includeHiddenElements: true }).map((n) => n.props.children);
    expect(labels).toEqual(["City", "Home Gym"]);
    expect(s.getByText("Pick your city first.")).toBeTruthy();
    expect(s.getByTestId("setup-gym").props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(s.getByTestId("setup-gym"));
    await flush();
    expect(calls("search_gyms")).toHaveLength(0);
  });

  it("enables Home Gym with GS-2 once City is set", () => {
    const s = render(<Harness />);
    expect(s.getByText("Required to activate your profile and appear to other athletes.")).toBeTruthy();
    expect(s.getByTestId("setup-gym").props.accessibilityState).toMatchObject({ disabled: false });
  });
});

describe("gym picker (spec 5.1 step 2)", () => {
  it("browses the city on open, with sections, city lines, tags and the free agent row pinned", async () => {
    const s = render(<Harness />);
    await openPicker(s);
    expect(calls("search_gyms")[0]).toEqual({ p_query: "", p_city: TORONTO });
    expect(s.getByTestId("setup-gym-section-In your city · Toronto, ON")).toBeTruthy();
    expect(s.getByTestId("setup-gym-section-Nearby")).toBeTruthy();
    expect(s.getByTestId("setup-gym-section-Other cities")).toBeTruthy();
    const unlisted = s.getByTestId("setup-gym-option-u1");
    expect(within(unlisted).getByText("NOT LISTED YET")).toBeTruthy();
    expect(within(s.getByTestId("setup-gym-option-g2")).getByText("Mississauga, ON")).toBeTruthy();
    expect(s.getByTestId("setup-gym-pinned-free_agent")).toBeTruthy();
    // A new gym needs a typed name: no "Use" row on an empty query.
    expect(s.queryByTestId("setup-gym-pinned-new_gym")).toBeNull();
  });

  it("keeps server order (no client re-sort)", async () => {
    mockHandlers.search_gyms = () => ({
      data: [row("z", "Zeta", "city", TORONTO), row("a", "Alpha", "city", TORONTO)],
      error: null,
    });
    const s = render(<Harness />);
    await openPicker(s);
    const ids = s.getAllByTestId(/^setup-gym-option-/).map((n) => n.props.testID as string);
    expect(ids).toEqual(["setup-gym-option-z", "setup-gym-option-a"]);
  });

  it("goes loading at once, searches 2+ characters after the debounce, and pins the Use row", async () => {
    const s = render(<Harness />);
    await openPicker(s);
    typeQuery(s, "ronin bjj");
    expect(s.getByTestId("setup-gym-loading")).toBeTruthy();
    await waitFor(() => expect(calls("search_gyms")).toContainEqual({ p_query: "ronin bjj", p_city: TORONTO }));
    const use = s.getByTestId("setup-gym-pinned-new_gym");
    expect(within(use).getByText('Use "ronin bjj" as a new gym')).toBeTruthy();
    expect(within(use).getByText("Teammates can join it when they search.")).toBeTruthy();
  });

  it("does not search a 1-character query (it browses)", async () => {
    const s = render(<Harness />);
    await openPicker(s);
    typeQuery(s, "r");
    await sleep(250);
    expect(calls("search_gyms").every((a) => a.p_query === "")).toBe(true);
  });

  it("keeps the pinned rows on zero results (no dead end)", async () => {
    mockHandlers.search_gyms = (a) => ({ data: a.p_query ? [] : ROWS, error: null });
    const s = render(<Harness />);
    await openPicker(s);
    typeQuery(s, "zzz gym");
    await waitFor(() => expect(s.getByText("No matches.")).toBeTruthy());
    expect(s.getByTestId("setup-gym-pinned-new_gym")).toBeTruthy();
    expect(s.getByTestId("setup-gym-pinned-free_agent")).toBeTruthy();
  });

  it("shows GS-9 offline and keeps the pinned rows", async () => {
    mockHandlers.search_gyms = () => ({ data: null, error: { code: "", message: "Network request failed", details: "", hint: "" } });
    const s = render(<Harness />);
    await openPicker(s);
    expect(s.getByText("Couldn't load gyms. Check your connection and try again.")).toBeTruthy();
    expect(s.getByTestId("setup-gym-pinned-free_agent")).toBeTruthy();
  });

  it("shows the empty-city hint when the city has no listed gyms", async () => {
    mockHandlers.search_gyms = () => ({ data: [], error: null });
    const s = render(<Harness />);
    await openPicker(s);
    expect(s.getByText("No listed gyms in your city yet. Start typing to search, or add yours.")).toBeTruthy();
  });

  it("picks a listed gym without touching City", async () => {
    const s = render(<Harness initial={{ city: "Toronto" }} />);
    await openPicker(s);
    fireEvent.press(s.getByTestId("setup-gym-option-g2"));
    expect(latest).toMatchObject({ gymId: "g2", city: "Toronto", newGym: null });
    expect(latest.gym).toMatchObject({ id: "g2", listed: true });
    expect(s.getByTestId("setup-gym").props.accessibilityLabel).toBe("Home Gym, Ronin Jiu Jitsu (Mississauga, ON)");
    expect(s.queryByTestId("setup-gym-not-listed")).toBeNull();
  });

  it("picks the athlete's own unlisted gym with the tag and GS-22", async () => {
    const s = render(<Harness />);
    await openPicker(s);
    fireEvent.press(s.getByTestId("setup-gym-option-u1"));
    expect(latest.gymId).toBe("u1");
    expect(s.getByTestId("setup-gym-not-listed")).toBeTruthy();
    expect(s.getByText("Teammates can join it when they search. Our team adds it to the public list.")).toBeTruthy();
  });

  it("picks free agent", async () => {
    const s = render(<Harness />);
    await openPicker(s);
    fireEvent.press(s.getByTestId("setup-gym-pinned-free_agent"));
    expect(latest).toMatchObject({ gymId: "free_agent", gym: null, newGym: null });
    expect(s.getByTestId("setup-gym").props.accessibilityLabel).toBe("Home Gym, Free agent (no gym)");
  });
});

describe("inviter's gym (spec 2.1 item 6)", () => {
  it("pins Join {first name} at {gym} with the tag when unlisted, and picks it", async () => {
    mockHandlers.get_my_inviter_gym = () => ({
      data: {
        inviter_athlete_id: "a-inv",
        inviter_first_name: "Sam",
        gym: { id: "u7", name: "Lotus Club", city_label: "Calgary, AB, Canada", status: "unlisted" },
      },
      error: null,
    });
    const s = render(<Harness />);
    await openPicker(s);
    const pinned = await waitFor(() => s.getByTestId("setup-gym-pinned-inviter:u7"));
    expect(within(pinned).getByText("Join Sam at Lotus Club")).toBeTruthy();
    expect(within(pinned).getByText("NOT LISTED YET")).toBeTruthy();
    expect(within(pinned).getByText("Calgary, AB")).toBeTruthy();
    fireEvent.press(pinned);
    expect(latest).toMatchObject({ gymId: "u7", gym: { id: "u7", listed: false } });
    expect(s.getByTestId("setup-gym-not-listed")).toBeTruthy();
  });

  it("shows the selected check on the inviter row once it is the home gym", async () => {
    mockHandlers.get_my_inviter_gym = () => ({
      data: {
        inviter_athlete_id: "a-inv",
        inviter_first_name: "Sam",
        gym: { id: "u7", name: "Lotus Club", city_label: "Calgary, AB, Canada", status: "active" },
      },
      error: null,
    });
    const s = render(<Harness />);
    await openPicker(s);
    const before = await waitFor(() => s.getByTestId("setup-gym-pinned-inviter:u7"));
    expect(before.props.accessibilityState).toMatchObject({ selected: false });
    fireEvent.press(before);
    await openPicker(s);
    expect(s.getByTestId("setup-gym-pinned-inviter:u7").props.accessibilityState).toMatchObject({ selected: true });
  });

  it("leaves the row out when the inviter RPC fails", async () => {
    mockHandlers.get_my_inviter_gym = () => ({ data: null, error: { code: "", message: "x", details: "", hint: "" } });
    const s = render(<Harness />);
    await openPicker(s);
    expect(s.queryByText(/^Join /)).toBeNull();
    expect(s.getByTestId("setup-gym-pinned-free_agent")).toBeTruthy();
  });
});

describe("New gym sheet (spec 5.1 step 4)", () => {
  it("prefills a title-cased name and the step's list city, and previews them", async () => {
    const s = render(<Harness />);
    await openSheet(s);
    expect(s.getByTestId("new-gym-name").props.value).toBe("Ronin BJJ");
    expect(s.getByText('We tidy capitals for you (you typed "ronin bjj").')).toBeTruthy();
    expect(s.getByText("It's not listed yet. Teammates can join it when they search. Our team adds it to the public list.")).toBeTruthy();
    await waitFor(() => expect(s.getByTestId("new-gym-city").props.accessibilityLabel).toBe(`City, ${TORONTO}`));
    await waitFor(() => expect(calls("preview_new_gym")).toContainEqual({ p_name: "Ronin BJJ", p_city_label: TORONTO }));
    expect(s.getByText("Required")).toBeTruthy();
    expect(s.getByText("Optional")).toBeTruthy();
  });

  it("GS-12 shows only when the capitals were tidied (review S1)", async () => {
    const tidied = render(<Harness />);
    await openSheet(tidied, "Atos Bjj");
    expect(tidied.getByTestId("new-gym-name").props.value).toBe("Atos BJJ");
    expect(tidied.getByText('We tidy capitals for you (you typed "Atos Bjj").')).toBeTruthy();
    tidied.unmount();
    const asTyped = render(<Harness />);
    await openSheet(asTyped, "CrossFit Ronin");
    expect(asTyped.getByTestId("new-gym-name").props.value).toBe("CrossFit Ronin");
    expect(asTyped.queryByText(/We tidy capitals/)).toBeNull();
  });

  it("does not prefill a free-text step city (strict list only)", async () => {
    const s = render(<Harness initial={{ city: "Toronto" }} />);
    await openSheet(s);
    await flush();
    expect(s.getByTestId("new-gym-city").props.accessibilityLabel).toBe("City, Select your city");
    expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("stores the draft on Use {name}, with the staff claim, and writes nothing", async () => {
    const s = render(<Harness />);
    await openSheet(s);
    await waitFor(() => expect(calls("preview_new_gym").length).toBeGreaterThan(0));
    fireEvent.press(s.getByTestId("new-gym-staff-claim"));
    expect(s.getByTestId("new-gym-staff-claim").props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.changeText(s.getByTestId("new-gym-instagram"), "@roninbjj");
    await waitFor(() => expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false }));
    fireEvent.press(s.getByTestId("new-gym-use"));
    expect(latest.gymId).toBe("new_gym");
    expect(latest.newGym).toMatchObject({
      name: "Ronin BJJ",
      cityLabel: TORONTO,
      instagram: "@roninbjj",
      staffClaim: true,
      typed: "ronin bjj",
    });
    expect(s.queryByTestId("new-gym-sheet")).toBeNull();
    expect(s.getByTestId("setup-gym").props.accessibilityLabel).toBe("Home Gym, Ronin BJJ (Toronto, ON)");
    expect(s.getByTestId("setup-gym-not-listed")).toBeTruthy();
    expect(calls("set_my_home_gym")).toHaveLength(0);
  });

  it("listed_exact: GS-17 with Use this, and the primary is disabled", async () => {
    mockHandlers.preview_new_gym = () => ({
      data: {
        ...emptyPreview,
        listed_exact: { id: "g1", name: "Ronin BJJ", city: "Toronto", region: "ON", country: "Canada", city_label: TORONTO, instagram_handle: "roninto" },
      },
      error: null,
    });
    const s = render(<Harness />);
    await openSheet(s);
    await waitFor(() => expect(s.getByText("Ronin BJJ is already listed in Toronto, ON.")).toBeTruthy());
    expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(s.getByTestId("new-gym-listed-exact-use"));
    expect(latest).toMatchObject({ gymId: "g1", newGym: null, gymInstagram: "@roninto" });
    expect(s.queryByTestId("new-gym-sheet")).toBeNull();
  });

  it("join_match: GS-18 replaces the primary; Join them stores the draft for the server to join", async () => {
    mockHandlers.preview_new_gym = () => ({
      data: { ...emptyPreview, join_match: { gym_id: "u1", name: "Ronin B.J.J.", city_label: TORONTO, athlete_count: 3 } },
      error: null,
    });
    const s = render(<Harness />);
    await openSheet(s);
    await waitFor(() => expect(s.getByText("Ronin B.J.J. · 3 athletes · not listed yet. Join them?")).toBeTruthy());
    expect(within(s.getByTestId("new-gym-join")).getByText("Toronto, ON")).toBeTruthy();
    expect(s.queryByTestId("new-gym-use")).toBeNull();
    fireEvent.press(s.getByTestId("new-gym-join-them"));
    expect(latest.gymId).toBe("new_gym");
    expect(latest.newGym).toMatchObject({ name: "Ronin BJJ", cityLabel: TORONTO, joinName: "Ronin B.J.J." });
    expect(s.getByTestId("setup-gym").props.accessibilityLabel).toBe("Home Gym, Ronin B.J.J. (Toronto, ON)");
  });

  it("join_match uses 1 athlete in the singular", async () => {
    mockHandlers.preview_new_gym = () => ({
      data: { ...emptyPreview, join_match: { gym_id: "u1", name: "Ronin BJJ", city_label: TORONTO, athlete_count: 1 } },
      error: null,
    });
    const s = render(<Harness />);
    await openSheet(s);
    await waitFor(() => expect(s.getByText("Ronin BJJ · 1 athlete · not listed yet. Join them?")).toBeTruthy());
  });

  it("no join match from the server (another city in the province): Use {name} creates", async () => {
    const s = render(<Harness initial={{ city: "Etobicoke, ON, Canada" }} />);
    await openSheet(s);
    await waitFor(() => expect(calls("preview_new_gym")).toContainEqual({ p_name: "Ronin BJJ", p_city_label: "Etobicoke, ON, Canada" }));
    await flush();
    expect(s.queryByTestId("new-gym-join")).toBeNull();
    expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("did_you_mean: up to 3 listed gyms with Use this", async () => {
    mockHandlers.preview_new_gym = () => ({
      data: {
        ...emptyPreview,
        did_you_mean: [
          { id: "g1", name: "Ronin Grappling Academy", city: "Toronto", region: "ON", country: "Canada", city_label: TORONTO, instagram_handle: null, tier: "city", score: 0.6 },
        ],
      },
      error: null,
    });
    const s = render(<Harness />);
    await openSheet(s);
    await waitFor(() => expect(s.getByText("Did you mean?")).toBeTruthy());
    expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false });
    fireEvent.press(s.getByTestId("new-gym-dym-g1"));
    expect(latest).toMatchObject({ gymId: "g1", gym: { name: "Ronin Grappling Academy" } });
  });

  it("blocked: inline 9.4 copy under the name and the primary is disabled", async () => {
    mockHandlers.preview_new_gym = () => ({ data: { ...emptyPreview, blocked: "gym_name_blocked" }, error: null });
    const s = render(<Harness />);
    await openSheet(s);
    await waitFor(() => expect(s.getByText("That name isn't allowed. Try the gym's real name.")).toBeTruthy());
    expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("an invalid name shows the local copy without asking the server", async () => {
    const s = render(<Harness />);
    await openSheet(s);
    await waitFor(() => expect(calls("preview_new_gym").length).toBe(1));
    fireEvent.changeText(s.getByTestId("new-gym-name"), "www.ronin.com");
    expect(s.getByText("Enter a gym name (2 to 80 characters, no links).")).toBeTruthy();
    await sleep(350);
    expect(calls("preview_new_gym")).toHaveLength(1);
  });

  it("Cancel returns to the picker with the query kept", async () => {
    const s = render(<Harness />);
    await openSheet(s);
    fireEvent.press(s.getByTestId("new-gym-cancel"));
    await waitFor(() => expect(s.getByTestId("setup-gym-search").props.value).toBe("ronin bjj"));
    expect(s.queryByTestId("new-gym-sheet")).toBeNull();
    expect(latest.gymId).toBe("");
  });

  it("an unsupported city shows GS-14 and logs it once per sheet session", async () => {
    const s = render(<Harness initial={{ city: "Paris" }} />);
    await openSheet(s);
    fireEvent.press(s.getByTestId("new-gym-city"));
    await flush();
    fireEvent.changeText(s.getByTestId("new-gym-city-search"), "Parizzz");
    await waitFor(() =>
      expect(s.getAllByText("Only US and Canada cities for now. Pick Free agent (no gym) and you can add your gym later.").length).toBeGreaterThan(0),
    );
    fireEvent.changeText(s.getByTestId("new-gym-city-search"), "Parizzzz");
    fireEvent.press(s.getByTestId("new-gym-city-close"));
    fireEvent.press(s.getByTestId("new-gym-cancel"));
    await flush();
    expect(calls("log_gym_city_unsupported")).toEqual([{ p_city_text: "Parizzzz", p_gym_name: "Ronin BJJ" }]);
  });

  it("a GYM_EXISTS refusal at submit reopens the sheet on the stored draft", async () => {
    const onSubmit = jest.fn(() => Promise.resolve<SetupSubmitOutcome>({ ok: false, code: "GYM_EXISTS" }));
    const s = render(<Harness onSubmit={onSubmit} />);
    await openSheet(s);
    await waitFor(() => expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false }));
    fireEvent.press(s.getByTestId("new-gym-use"));
    expect(s.queryByTestId("new-gym-sheet")).toBeNull();
    await act(async () => {
      fireEvent.press(s.getByTestId("setup-submit"));
    });
    await waitFor(() => expect(s.getByTestId("new-gym-sheet")).toBeTruthy());
    expect(s.getByTestId("new-gym-name").props.value).toBe("Ronin BJJ");
  });
});

describe("Get Started gating", () => {
  it("is disabled with no gym choice and enabled with a draft", async () => {
    const s = render(<Harness />);
    expect(s.getByTestId("setup-submit").props.accessibilityState).toMatchObject({ disabled: true });
    await openSheet(s);
    await waitFor(() => expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false }));
    fireEvent.press(s.getByTestId("new-gym-use"));
    expect(s.getByTestId("setup-submit").props.accessibilityState).toMatchObject({ disabled: false });
  });
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
const visibleModals = (s: ReturnType<typeof render>) => s.UNSAFE_getAllByType(Modal).filter((m) => m.props.visible);

describe("one overlay for the picker and the New gym pane (review B1)", () => {
  it("never dismisses or presents a Modal between the search and the sheet, 5 round trips in a row, then picks", async () => {
    const s = render(<Harness />);
    await openPicker(s);
    expect(visibleModals(s)).toHaveLength(1);
    const overlay = visibleModals(s)[0];
    for (let i = 0; i < 5; i++) {
      typeQuery(s, "ronin bjj");
      await waitFor(() => expect(s.getByTestId("setup-gym-pinned-new_gym")).toBeTruthy());
      fireEvent.press(s.getByTestId("setup-gym-pinned-new_gym"));
      // The sheet is a pane INSIDE the same presented Modal: no second Modal,
      // no dismiss of the first.
      expect(s.getByTestId("setup-gym-pane")).toBeTruthy();
      expect(within(overlay).getByTestId("new-gym-sheet")).toBeTruthy();
      expect(visibleModals(s)).toEqual([overlay]);
      await flush();
      fireEvent.press(s.getByTestId("new-gym-cancel"));
      // Back on the search in the very same render: the field is live at once.
      expect(s.queryByTestId("new-gym-sheet")).toBeNull();
      expect(visibleModals(s)).toEqual([overlay]);
      expect(s.getByTestId("setup-gym-search").props.value).toBe("ronin bjj");
      await flush();
    }
    typeQuery(s, "ronin g");
    await waitFor(() => expect(s.getByTestId("setup-gym-option-g1")).toBeTruthy());
    fireEvent.press(s.getByTestId("setup-gym-option-g1"));
    expect(latest).toMatchObject({ gymId: "g1" });
    expect(visibleModals(s)).toHaveLength(0);
  });

  it("Android back on the sheet returns to the search instead of closing the overlay", async () => {
    const s = render(<Harness />);
    await openSheet(s);
    act(() => visibleModals(s)[0].props.onRequestClose());
    expect(s.queryByTestId("new-gym-sheet")).toBeNull();
    expect(s.getByTestId("setup-gym-search").props.value).toBe("ronin bjj");
    act(() => visibleModals(s)[0].props.onRequestClose());
    expect(visibleModals(s)).toHaveLength(0);
  });

  it("Use {name} closes the whole overlay (no picker reopens)", async () => {
    const s = render(<Harness />);
    await openSheet(s);
    await waitFor(() => expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false }));
    fireEvent.press(s.getByTestId("new-gym-use"));
    expect(visibleModals(s)).toHaveLength(0);
  });
});

describe("preview gating and races (review M1 and minor 3)", () => {
  it("keeps Use {name} disabled until the preview arrives", async () => {
    const reply = deferred<Rpc>();
    mockHandlers.preview_new_gym = () => reply.promise;
    const s = render(<Harness />);
    await openSheet(s);
    await sleep(350);
    expect(calls("preview_new_gym")).toHaveLength(1);
    expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: true });
    await act(async () => reply.resolve({ data: emptyPreview, error: null }));
    expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("allows Use {name} after a FAILED preview (offline), since the server checks again", async () => {
    mockHandlers.preview_new_gym = () => ({ data: null, error: { code: "", message: "Network request failed", details: "", hint: "" } });
    const s = render(<Harness />);
    await openSheet(s);
    await waitFor(() => expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false }));
  });

  it("keeps the last cards visible while the next preview is pending, with the primary disabled", async () => {
    const dym = {
      ...emptyPreview,
      did_you_mean: [
        { id: "g1", name: "Ronin Grappling Academy", city: "Toronto", region: "ON", country: "Canada", city_label: TORONTO, instagram_handle: null, tier: "city", score: 0.6 },
      ],
    };
    const second = deferred<Rpc>();
    let n = 0;
    mockHandlers.preview_new_gym = () => (++n === 1 ? { data: dym, error: null } : second.promise);
    const s = render(<Harness />);
    await openSheet(s);
    await waitFor(() => expect(s.getByText("Did you mean?")).toBeTruthy());
    fireEvent.changeText(s.getByTestId("new-gym-name"), "Ronin BJJ Downtown");
    await sleep(350);
    expect(n).toBe(2);
    expect(s.getByText("Did you mean?")).toBeTruthy();
    expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: true });
    await act(async () => second.resolve({ data: emptyPreview, error: null }));
    expect(s.queryByText("Did you mean?")).toBeNull();
    expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("drops an out-of-order preview reply for an older name", async () => {
    const first = deferred<Rpc>();
    const second = deferred<Rpc>();
    let n = 0;
    mockHandlers.preview_new_gym = () => (++n === 1 ? first.promise : second.promise);
    const s = render(<Harness />);
    await openSheet(s);
    await sleep(350);
    fireEvent.changeText(s.getByTestId("new-gym-name"), "Ronin BJJ Downtown");
    await sleep(350);
    expect(n).toBe(2);
    await act(async () => second.resolve({ data: emptyPreview, error: null }));
    await act(async () => first.resolve({ data: { ...emptyPreview, blocked: "gym_name_blocked" }, error: null }));
    expect(s.queryByText("That name isn't allowed. Try the gym's real name.")).toBeNull();
    expect(s.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("drops an out-of-order search reply for an older query", async () => {
    const older = deferred<Rpc>();
    mockHandlers.search_gyms = (a) => {
      if (a.p_query === "ro") return older.promise;
      if (a.p_query === "ron") return { data: [ROWS[0]], error: null };
      return { data: ROWS, error: null };
    };
    const s = render(<Harness />);
    await openPicker(s);
    typeQuery(s, "ro");
    await sleep(250);
    expect(calls("search_gyms").map((c) => c.p_query)).toContain("ro");
    typeQuery(s, "ron");
    await sleep(250);
    expect(calls("search_gyms").map((c) => c.p_query)).toContain("ron");
    expect(s.queryByTestId("setup-gym-option-g3")).toBeNull();
    expect(s.getByTestId("setup-gym-option-g1")).toBeTruthy();
    await act(async () => older.resolve({ data: [ROWS[3]], error: null }));
    expect(s.queryByTestId("setup-gym-option-g3")).toBeNull();
    expect(s.getByTestId("setup-gym-option-g1")).toBeTruthy();
  });
});
