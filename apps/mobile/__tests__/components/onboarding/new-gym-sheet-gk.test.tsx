/**
 * jits-643p.9 owner QA (specs/signup-gk 5.1 row 4): the signup G·K New gym
 * sheet laid out for the keyboard. The preview cards ("Did you mean?", at
 * most 3, server order) sit right under Gym name; "Use {name}" is pinned in
 * the bar that rides the keyboard (and steps aside while "Join them?" shows);
 * return keys run Gym name, City (skipped when filled), Gym Instagram, Done;
 * "Use this" dismisses the keyboard and applies the gym. The state and rules
 * are the old sheet's (`useNewGymSheet`), so copy and validation are shared.
 *
 * Source: apps/mobile/components/onboarding/new-gym-sheet-gk.tsx,
 * apps/mobile/lib/onboarding/use-new-gym-keyboard-flow.ts
 */
import * as React from "react";
import { Keyboard, Platform, ScrollView, TextInput } from "react-native";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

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
const mockHandlers: Record<string, (args: Record<string, unknown>) => Rpc> = {};
const mockRpc = jest.fn((fn: string, args: Record<string, unknown>) =>
  Promise.resolve(mockHandlers[fn] ? mockHandlers[fn](args ?? {}) : { data: null, error: null }),
);
jest.mock("@/lib/supabase/client", () => ({
  supabase: { rpc: (fn: string, args: Record<string, unknown>) => mockRpc(fn, args) },
}));

import { GK_DID_YOU_MEAN_MAX, NewGymSheetGk } from "@/components/onboarding/new-gym-sheet-gk";
import { revealOffset, REVEAL_GAP } from "@/lib/onboarding/use-new-gym-keyboard-flow";
import { CITY_DISMISS_FALLBACK_MS } from "@/lib/onboarding/use-gym-overlay";
import { GYM_COPY } from "@/lib/profile-setup/gym-copy";

const TORONTO = "Toronto, ON, Canada";
const listed = (id: string, name: string) => ({
  id,
  name,
  city: "Toronto",
  region: "ON",
  country: "Canada",
  city_label: TORONTO,
  instagram_handle: null,
  tier: "city",
  score: 0.4,
});
const preview = (over: Record<string, unknown> = {}) => ({
  normalized_name: "ronin bjj",
  core_key: "ronin",
  listed_exact: null,
  join_match: null,
  did_you_mean: [],
  blocked: null,
  ...over,
});

type KbListener = (e?: { endCoordinates: { height: number } }) => void;
let kb: Record<string, KbListener[]> = {};
const ORIGINAL_OS = Platform.OS;

beforeEach(() => {
  jest.clearAllMocks();
  for (const k of Object.keys(mockHandlers)) delete mockHandlers[k];
  mockHandlers.preview_new_gym = () => ({ data: preview(), error: null });
  kb = {};
  jest.spyOn(Keyboard, "addListener").mockImplementation(((ev: string, fn: KbListener) => {
    (kb[ev] ??= []).push(fn);
    return { remove: jest.fn() };
  }) as never);
  jest.spyOn(Keyboard, "scheduleLayoutAnimation").mockImplementation(() => {});
});
afterEach(() => {
  Object.defineProperty(Platform, "OS", { value: ORIGINAL_OS, configurable: true });
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const handlers = () => ({ onCancel: jest.fn(), onUseDraft: jest.fn(), onUseExisting: jest.fn() });
function renderSheet(stepCity = TORONTO, h = handlers()) {
  render(<NewGymSheetGk typed="ronin bjj" stepCity={stepCity} {...h} />);
  return h;
}
/** testIDs in document order. */
function order(): string[] {
  const ids: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    const node = n as { props?: { testID?: string }; children?: unknown };
    if (node.props?.testID) ids.push(node.props.testID);
    walk(node.children);
  };
  walk(screen.toJSON());
  return ids;
}
async function cityPrefilled() {
  await waitFor(() => expect(screen.getByTestId("new-gym-city").props.accessibilityLabel).toContain(TORONTO));
}
async function previewSettled() {
  await waitFor(() => expect(mockRpc).toHaveBeenCalledWith("preview_new_gym", expect.anything()));
  await waitFor(() =>
    expect(screen.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: false }),
  );
}

describe("layout", () => {
  it("Did you mean? sits right under Gym name, before City, Instagram, the claim and Cancel", async () => {
    mockHandlers.preview_new_gym = () => ({
      data: preview({ did_you_mean: [listed("d1", "Ronin Grappling Academy")] }),
      error: null,
    });
    renderSheet();
    await waitFor(() => expect(screen.getByTestId("new-gym-did-you-mean")).toBeTruthy());
    const ids = order();
    const at = (id: string) => ids.indexOf(id);
    expect(at("new-gym-name")).toBeLessThan(at("new-gym-did-you-mean"));
    expect(at("new-gym-did-you-mean")).toBeLessThan(at("new-gym-city"));
    expect(at("new-gym-city")).toBeLessThan(at("new-gym-instagram"));
    expect(at("new-gym-instagram")).toBeLessThan(at("new-gym-staff-claim"));
    expect(at("new-gym-staff-claim")).toBeLessThan(at("new-gym-cancel"));
    expect(screen.getByText(GYM_COPY.didYouMean)).toBeTruthy();
  });

  it(`shows at most ${GK_DID_YOU_MEAN_MAX} matches, in server order, leaving out the listed exact match`, async () => {
    const rows = [listed("x", "Ronin BJJ"), ...["a", "b", "c", "d"].map((id) => listed(id, `Ronin ${id}`))];
    mockHandlers.preview_new_gym = () => ({ data: preview({ listed_exact: rows[0], did_you_mean: rows }), error: null });
    renderSheet();
    await waitFor(() => expect(screen.getByTestId("new-gym-did-you-mean")).toBeTruthy());
    const dym = order().filter((id) => id.startsWith("new-gym-dym-"));
    expect(dym).toEqual(["new-gym-dym-a", "new-gym-dym-b", "new-gym-dym-c"]);
    expect(screen.getByTestId("new-gym-listed-exact")).toBeTruthy();
  });

  it("Use {name} is pinned in the bar, outside the scroll; Cancel stays in the scroll", async () => {
    renderSheet();
    await previewSettled();
    const bar = screen.getByTestId("new-gym-cta-bar");
    expect(within(bar).getByTestId("new-gym-use")).toBeTruthy();
    expect(within(bar).getByText("Use Ronin BJJ")).toBeTruthy();
    const scroll = screen.getByTestId("new-gym-scroll");
    expect(within(scroll).queryByTestId("new-gym-use")).toBeNull();
    expect(within(scroll).getByTestId("new-gym-cancel")).toBeTruthy();
  });

  it.each([
    ["ios", "keyboardWillShow", "keyboardWillHide"],
    ["android", "keyboardDidShow", "keyboardDidHide"],
  ])("%s: the bar rides above the keyboard and comes back down", async (os, show, hide) => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    renderSheet();
    await previewSettled();
    const lift = () => {
      const s = screen.getByTestId("new-gym-cta-bar").props.style;
      return (Array.isArray(s) ? Object.assign({}, ...s) : s).marginBottom;
    };
    expect(lift()).toBe(0);
    act(() => kb[show].forEach((l) => l({ endCoordinates: { height: 320 } })));
    expect(lift()).toBe(320);
    act(() => kb[hide].forEach((l) => l()));
    expect(lift()).toBe(0);
  });

  it("Use {name} stays off until the preview for the name and city arrives, then stores the draft", async () => {
    const h = renderSheet();
    expect(screen.getByTestId("new-gym-use").props.accessibilityState).toMatchObject({ disabled: true });
    await previewSettled();
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    fireEvent.press(screen.getByTestId("new-gym-use"));
    expect(dismiss).toHaveBeenCalled();
    expect(h.onUseDraft).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Ronin BJJ", cityLabel: TORONTO, joinName: null, typed: "ronin bjj" }),
    );
  });

  it("Join them?: the bar steps aside (the card holds the primary) and a spacer keeps the scroll above the keyboard", async () => {
    mockHandlers.preview_new_gym = () => ({
      data: preview({ join_match: { gym_id: "j1", name: "Ronin BJJ", city_label: TORONTO, athlete_count: 3 } }),
      error: null,
    });
    const h = renderSheet();
    await waitFor(() => expect(screen.getByTestId("new-gym-join")).toBeTruthy());
    expect(screen.queryByTestId("new-gym-cta-bar")).toBeNull();
    expect(screen.queryByTestId("new-gym-use")).toBeNull();
    act(() => (kb.keyboardWillShow ?? kb.keyboardDidShow).forEach((l) => l({ endCoordinates: { height: 300 } })));
    expect(screen.getByTestId("new-gym-keyboard-spacer").props.style).toMatchObject({ height: 300 });
    await waitFor(() => expect(screen.getByTestId("new-gym-join-them").props.accessibilityState).toMatchObject({ disabled: false }));
    fireEvent.press(screen.getByTestId("new-gym-join-them"));
    expect(h.onUseDraft).toHaveBeenCalledWith(expect.objectContaining({ joinName: "Ronin BJJ" }));
  });

  it("Use this on a suggestion dismisses the keyboard and applies the listed gym", async () => {
    mockHandlers.preview_new_gym = () => ({
      data: preview({ did_you_mean: [listed("d1", "Ronin Grappling Academy")] }),
      error: null,
    });
    const h = renderSheet();
    await waitFor(() => expect(screen.getByTestId("new-gym-dym-d1")).toBeTruthy());
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    fireEvent.press(screen.getByTestId("new-gym-dym-d1"));
    expect(dismiss).toHaveBeenCalled();
    expect(h.onUseExisting).toHaveBeenCalledWith({
      id: "d1",
      name: "Ronin Grappling Academy",
      cityLabel: TORONTO,
      listed: true,
      instagramHandle: null,
    });
  });
});

describe("return keys", () => {
  const focused = (spy: jest.SpyInstance) =>
    spy.mock.contexts.map((c) => (c as { props: { testID?: string } }).props.testID);

  it("Gym name says Next and Gym Instagram says Done", async () => {
    renderSheet();
    await cityPrefilled();
    expect(screen.getByTestId("new-gym-name").props.returnKeyType).toBe("next");
    expect(screen.getByTestId("new-gym-name").props.submitBehavior).toBe("submit");
    expect(screen.getByTestId("new-gym-instagram").props.returnKeyType).toBe("done");
  });

  it("City already filled: Gym name's Next skips City and focuses Gym Instagram", async () => {
    const focus = jest.spyOn(TextInput.prototype, "focus");
    renderSheet();
    await cityPrefilled();
    fireEvent(screen.getByTestId("new-gym-name"), "submitEditing");
    expect(focused(focus)).toEqual(["new-gym-instagram"]);
    expect(screen.queryByTestId("new-gym-city-search")).toBeNull();
  });

  it.each(["ios", "android"])(
    "%s: City empty: Next opens the City search, and a pick moves on to Gym Instagram once it is gone",
    async (os) => {
      Object.defineProperty(Platform, "OS", { value: os, configurable: true });
      const focus = jest.spyOn(TextInput.prototype, "focus");
      renderSheet("");
      fireEvent(screen.getByTestId("new-gym-name"), "submitEditing");
      await waitFor(() => expect(screen.getByTestId("new-gym-city-search")).toBeTruthy());
      fireEvent.changeText(screen.getByTestId("new-gym-city-search"), "toronto");
      await waitFor(() => expect(screen.getByTestId(`new-gym-city-option-${TORONTO}`)).toBeTruthy());
      focus.mockClear();
      fireEvent.press(screen.getByTestId(`new-gym-city-option-${TORONTO}`));
      if (os === "ios") {
        // Waits for the City overlay's onDismiss (or the fallback), not the close.
        expect(focused(focus)).toEqual([]);
        const modal = screen.UNSAFE_getAllByType(require("react-native").Modal).find((m) => m.props.onDismiss);
        act(() => modal?.props.onDismiss());
      }
      await waitFor(() => expect(focused(focus)).toContain("new-gym-instagram"));
      expect(screen.getByTestId("new-gym-city").props.accessibilityLabel).toContain(TORONTO);
    },
  );

  /** iOS: the City overlay's Modal finished dismissing. */
  const cityDismissed = () => {
    const modal = screen.UNSAFE_getAllByType(require("react-native").Modal).find((m) => m.props.onDismiss);
    act(() => modal?.props.onDismiss());
  };
  /** Lets the Android close settle (InteractionManager), or iOS run its dismiss. */
  const settle = async (os: string) => {
    if (os === "ios") cityDismissed();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  };
  /** Next from Gym name with City empty, then a pick of Toronto in the search. */
  async function chainAndPick() {
    fireEvent(screen.getByTestId("new-gym-name"), "submitEditing");
    await waitFor(() => expect(screen.getByTestId("new-gym-city-search")).toBeTruthy());
    fireEvent.changeText(screen.getByTestId("new-gym-city-search"), "toronto");
    await waitFor(() => expect(screen.getByTestId(`new-gym-city-option-${TORONTO}`)).toBeTruthy());
    fireEvent.press(screen.getByTestId(`new-gym-city-option-${TORONTO}`));
  }

  it.each(["ios", "android"])("%s: City closed without a pick: the chain stops (no jump to Gym Instagram)", async (os) => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    const focus = jest.spyOn(TextInput.prototype, "focus");
    renderSheet("");
    fireEvent(screen.getByTestId("new-gym-name"), "submitEditing");
    await waitFor(() => expect(screen.getByTestId("new-gym-city-search")).toBeTruthy());
    focus.mockClear();
    fireEvent.press(screen.getByTestId("new-gym-city-close"));
    await settle(os);
    expect(focused(focus)).toEqual([]);
  });

  it.each(["ios", "android"])("%s: a City picked by tapping the field (not from Next) does not move focus", async (os) => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    const focus = jest.spyOn(TextInput.prototype, "focus");
    renderSheet("");
    fireEvent.press(screen.getByTestId("new-gym-city"));
    await waitFor(() => expect(screen.getByTestId("new-gym-city-search")).toBeTruthy());
    fireEvent.changeText(screen.getByTestId("new-gym-city-search"), "toronto");
    await waitFor(() => expect(screen.getByTestId(`new-gym-city-option-${TORONTO}`)).toBeTruthy());
    focus.mockClear();
    fireEvent.press(screen.getByTestId(`new-gym-city-option-${TORONTO}`));
    await settle(os);
    expect(focused(focus)).toEqual([]);
  });

  it("ios: City reopened by hand before the pick's move lands, then closed without a pick: no jump to Gym Instagram", async () => {
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    const focus = jest.spyOn(TextInput.prototype, "focus");
    renderSheet("");
    await chainAndPick();
    // The overlay has not finished dismissing yet; the athlete taps City again.
    fireEvent.press(screen.getByTestId("new-gym-city"));
    await waitFor(() => expect(screen.getByTestId("new-gym-city-search")).toBeTruthy());
    fireEvent.press(screen.getByTestId("new-gym-city-close"));
    focus.mockClear();
    cityDismissed();
    await act(async () => {
      await new Promise((r) => setTimeout(r, CITY_DISMISS_FALLBACK_MS + 50));
    });
    expect(focused(focus)).toEqual([]);
  });

  it("ios: with no onDismiss, the fallback moves on to Gym Instagram after CITY_DISMISS_FALLBACK_MS", async () => {
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    jest.useFakeTimers();
    const focus = jest.spyOn(TextInput.prototype, "focus");
    renderSheet("");
    await chainAndPick();
    focus.mockClear();
    act(() => jest.advanceTimersByTime(CITY_DISMISS_FALLBACK_MS - 1));
    expect(focused(focus)).toEqual([]);
    act(() => jest.advanceTimersByTime(1));
    expect(focused(focus)).toEqual(["new-gym-instagram"]);
  });

  it("ios: onDismiss moves focus once and clears the fallback timer", async () => {
    Object.defineProperty(Platform, "OS", { value: "ios", configurable: true });
    jest.useFakeTimers();
    const focus = jest.spyOn(TextInput.prototype, "focus");
    renderSheet("");
    const set = jest.spyOn(global, "setTimeout");
    await chainAndPick();
    const fallbacks = set.mock.calls
      .map((c, i) => (c[1] === CITY_DISMISS_FALLBACK_MS ? set.mock.results[i].value : null))
      .filter(Boolean);
    expect(fallbacks).toHaveLength(1);
    const clear = jest.spyOn(global, "clearTimeout");
    focus.mockClear();
    cityDismissed();
    expect(focused(focus)).toEqual(["new-gym-instagram"]);
    expect(clear).toHaveBeenCalledWith(fallbacks[0]);
    act(() => jest.advanceTimersByTime(CITY_DISMISS_FALLBACK_MS * 2));
    expect(focused(focus)).toEqual(["new-gym-instagram"]);
  });

  it("Gym Instagram's Done dismisses the keyboard", async () => {
    renderSheet();
    await cityPrefilled();
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    fireEvent(screen.getByTestId("new-gym-instagram"), "submitEditing");
    expect(dismiss).toHaveBeenCalled();
  });

  it("Gym Instagram is scrolled into view when it takes focus below the fold", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
    renderSheet();
    await cityPrefilled();
    fireEvent(screen.getByTestId("new-gym-scroll"), "layout", { nativeEvent: { layout: { height: 300 } } });
    // The field's slot: the nearest ancestor of the input with an onLayout.
    let node = screen.getByTestId("new-gym-instagram").parent;
    while (node && !node.props.onLayout) node = node.parent;
    act(() => node?.props.onLayout({ nativeEvent: { layout: { y: 420, height: 80 } } }));
    fireEvent(screen.getByTestId("new-gym-instagram"), "focus");
    expect(scrollTo).toHaveBeenCalledWith({ y: 420 + 80 + REVEAL_GAP - 300, animated: true });
  });

  it("the keyboard shrinking the scroll view while Gym Instagram has focus scrolls it back into view", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
    renderSheet();
    await cityPrefilled();
    const scroll = screen.getByTestId("new-gym-scroll");
    fireEvent(scroll, "layout", { nativeEvent: { layout: { height: 700 } } });
    let node = screen.getByTestId("new-gym-instagram").parent;
    while (node && !node.props.onLayout) node = node.parent;
    act(() => node?.props.onLayout({ nativeEvent: { layout: { y: 420, height: 80 } } }));
    fireEvent(screen.getByTestId("new-gym-instagram"), "focus");
    // In view at full height: no scroll yet.
    expect(scrollTo).not.toHaveBeenCalled();
    // The keyboard arrives and the scroll view shrinks above the bar.
    fireEvent(scroll, "layout", { nativeEvent: { layout: { height: 300 } } });
    expect(scrollTo).toHaveBeenCalledWith({ y: 420 + 80 + REVEAL_GAP - 300, animated: true });
    // Once it has lost focus, a height change leaves the scroll alone.
    scrollTo.mockClear();
    fireEvent(screen.getByTestId("new-gym-instagram"), "blur");
    fireEvent(scroll, "layout", { nativeEvent: { layout: { height: 250 } } });
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe("revealOffset", () => {
  it("below the fold: bottom edge lands the gap above the viewport's bottom", () => {
    expect(revealOffset({ y: 500, h: 60 }, { y: 0, h: 400 })).toBe(500 + 60 + REVEAL_GAP - 400);
  });
  it("above the viewport: top lands the gap under the top", () => {
    expect(revealOffset({ y: 100, h: 60 }, { y: 300, h: 400 })).toBe(100 - REVEAL_GAP);
  });
  it("in view, or nothing measured: no scroll", () => {
    expect(revealOffset({ y: 100, h: 60 }, { y: 0, h: 400 })).toBeNull();
    expect(revealOffset(null, { y: 0, h: 400 })).toBeNull();
    expect(revealOffset({ y: 100, h: 60 }, { y: 0, h: 0 })).toBeNull();
  });
});
