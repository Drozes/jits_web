/**
 * Every state of the Home "On the mat now" strip (spec 028, 5.2), its two
 * sheets, its routes and its screen reader labels. The data hook is stubbed;
 * it has its own tests.
 */
import * as React from "react";
import { Linking, StyleSheet } from "react-native";
import { act, fireEvent, render, renderHook, within } from "@testing-library/react-native";
import type { HomeMatPerson } from "@jits/shared/api/home-mat";
import type { HomeMatView } from "@/lib/home-mat/model";

let mockFontScale = 1;
let mockWidth = 390;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 3, fontScale: mockFontScale }),
}));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));
// A sheet shows its children only while presented, like the real modal.
jest.mock("@gorhom/bottom-sheet", () => {
  const R = require("react");
  const { View } = require("react-native");
  const BottomSheetModal = R.forwardRef((props: { children?: React.ReactNode }, ref: unknown) => {
    const [open, setOpen] = R.useState(false);
    R.useImperativeHandle(ref, () => ({ present: () => setOpen(true), dismiss: () => setOpen(false) }));
    return open ? R.createElement(View, null, props.children) : null;
  });
  const Pass = ({ children }: { children?: React.ReactNode }) => R.createElement(View, null, children);
  return { BottomSheetModal, BottomSheetView: Pass, BottomSheetBackdrop: () => null };
});

let mockInvitesOn = false;
jest.mock("@/lib/invites/use-invites-enabled", () => ({ useInvitesEnabled: () => mockInvitesOn }));

const mockRequestNearby = jest.fn(() => Promise.resolve());
const mockDismissAsk = jest.fn();
const mockUseHomeMat = jest.fn();
let mockView: HomeMatView = { kind: "loading" };
jest.mock("@/lib/home-mat/use-home-mat", () => ({
  useHomeMat: (...args: unknown[]) => {
    mockUseHomeMat(...args);
    return { view: mockView, requestNearby: mockRequestNearby, dismissAsk: mockDismissAsk };
  },
}));

import { HomeMatStrip } from "@/components/home/mat-strip/home-mat-strip";
import { useScreenCovered } from "@/lib/layout/screen-cover";
import {
  FACE_SIZE,
  HEADER_HEIGHT,
  INVITE_GAP,
  INVITE_HEIGHT,
  STRIP_MAX_FONT_SCALE,
  stripHeight,
} from "@/lib/home-mat/layout";

const person = (id: string, first: string, over: Partial<HomeMatPerson> = {}): HomeMatPerson => ({
  athlete_id: id,
  display_name: `${first} Lee`,
  first_name: first,
  last_name: "Lee",
  profile_photo_url: null,
  current_elo: 1618,
  gym_name: "Mat Club",
  relation: "friend",
  ...over,
});
const RUFUS = person("a1", "Rufus");
const PRIYA = person("a2", "Priya", { relation: "gym_mate" });
const SOFIA = person("a3", "Sofia", { relation: "nearby", gym_name: null, current_elo: null });

const ATHLETE = { id: "me" } as never;
interface StripProps {
  focused?: boolean;
  nearbyAsk?: boolean;
  inviteAllowed?: boolean;
}

function strip(view: HomeMatView, props: StripProps = {}) {
  mockView = view;
  const el = (p: StripProps) => (
    <HomeMatStrip
      athlete={ATHLETE}
      focused={p.focused ?? true}
      nearbyAsk={p.nearbyAsk ?? true}
      inviteAllowed={p.inviteAllowed ?? true}
    />
  );
  const utils = render(el(props));
  return { ...utils, update: (p: StripProps) => utils.rerender(el(p)) };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFontScale = 1;
  mockWidth = 390;
  mockInvitesOn = false;
});

const HEADER = "On the mat now. Open the Arena";
const VIEWS: [string, HomeMatView][] = [
  ["loading", { kind: "loading" }],
  ["people", { kind: "people", people: [RUFUS, PRIYA], ask: null }],
  ["one", { kind: "one", person: RUFUS }],
  ["nobody", { kind: "nobody", reason: "near" }],
  ["ask", { kind: "ask", ask: "turn_on" }],
];

it("hands the athlete, focus and flag to the hook", () => {
  strip({ kind: "loading" }, { focused: false, nearbyAsk: false });
  expect(mockUseHomeMat).toHaveBeenCalledWith("me", false, false);
});

describe.each([1, 1.4, 2, 3.1])("at text size %s", (fontScale) => {
  it.each([
    [true, false, 390],
    [false, false, 390],
    [true, true, 390],
    [false, true, 390],
    [true, true, 320],
    [false, true, 320],
  ])("every state has one fixed height (nearbyAsk %s, invites %s, %s wide)", (nearbyAsk, invites, width) => {
    mockFontScale = fontScale;
    mockInvitesOn = invites;
    mockWidth = width;
    const heights = VIEWS.filter(([name]) => nearbyAsk || name !== "ask").map(([, view]) => {
      const { getByTestId, unmount } = strip(view, { nearbyAsk });
      const height = StyleSheet.flatten(getByTestId("home-mat-strip").props.style).height;
      unmount();
      return height;
    });
    expect(new Set(heights)).toEqual(new Set([stripHeight(fontScale, nearbyAsk)]));
  });

  it.each([true, false])("caps the scaling of every line in the strip (invites %s)", (invites) => {
    mockFontScale = fontScale;
    mockInvitesOn = invites;
    for (const [, view] of VIEWS) {
      const { UNSAFE_root, unmount } = strip(view);
      const texts = UNSAFE_root.findAll((n: { type: unknown }) => n.type === "Text");
      for (const t of texts) {
        expect(t.props.maxFontSizeMultiplier).toBeLessThanOrEqual(STRIP_MAX_FONT_SCALE);
      }
      unmount();
    }
  });
});

it("loading draws the header and a skeleton", () => {
  const { getByTestId, getByLabelText } = strip({ kind: "loading" });
  getByTestId("home-mat-skeleton", { includeHiddenElements: true });
  getByLabelText("Loading");
  getByLabelText(HEADER);
});

it("the header opens the Arena", () => {
  const { getByLabelText } = strip({ kind: "loading" });
  fireEvent.press(getByLabelText(HEADER));
  expect(mockPush).toHaveBeenCalledWith("/arena");
});

it("faces show first name and relation, initials without a photo, and are labelled", () => {
  const { getByText, getByLabelText, getAllByText, queryByTestId } = strip({
    kind: "people",
    people: [RUFUS, PRIYA, SOFIA],
    ask: null,
  });
  getByText("Rufus");
  getByText("Friend");
  getByText("Gym-mate");
  getByText("Nearby");
  expect(getAllByText(/·L$/, { includeHiddenElements: true })).toHaveLength(3);
  getByLabelText("Rufus Lee, your friend, on the mat. Open");
  getByLabelText("Priya Lee, from your gym, on the mat. Open");
  getByLabelText("Sofia Lee, nearby, on the mat. Open");
  expect(queryByTestId("home-mat-ask-square")).toBeNull();
});

it("a face opens a sheet with name, rating, gym and both routes", () => {
  const { getByLabelText, getByText, queryByTestId, getByTestId } = strip({
    kind: "people",
    people: [RUFUS, PRIYA],
    ask: null,
  });
  expect(queryByTestId("home-mat-face-sheet")).toBeNull();
  fireEvent.press(getByLabelText("Rufus Lee, your friend, on the mat. Open"));
  getByText("Rufus Lee");
  getByText("1618");
  getByText("Mat Club");
  getByLabelText("Rating 1618");
  fireEvent.press(getByTestId("home-mat-face-profile"));
  expect(mockPush).toHaveBeenCalledWith("/athlete/a1");
  expect(queryByTestId("home-mat-face-sheet")).toBeNull();
});

it("the face sheet opens the Arena, and leaves out what it does not know", () => {
  const { getByLabelText, getByTestId, queryByText, queryByTestId } = strip({
    kind: "people",
    people: [SOFIA, RUFUS],
    ask: null,
  });
  fireEvent.press(getByLabelText("Sofia Lee, nearby, on the mat. Open"));
  expect(queryByText("Rating")).toBeNull();
  expect(queryByText("Mat Club")).toBeNull();
  fireEvent.press(getByTestId("home-mat-face-arena"));
  expect(mockPush).toHaveBeenCalledWith("/arena");
  expect(queryByTestId("home-mat-face-sheet")).toBeNull();
});

it("closes the sheet when Home loses focus", () => {
  const { getByLabelText, queryByTestId, update } = strip({ kind: "one", person: RUFUS });
  fireEvent.press(getByLabelText("Rufus Lee, your friend, on the mat. Open"));
  expect(queryByTestId("home-mat-face-sheet")).not.toBeNull();
  update({ focused: false });
  expect(queryByTestId("home-mat-face-sheet")).toBeNull();
});

it("one person reads as a sentence", () => {
  const { getByText } = strip({ kind: "one", person: RUFUS });
  getByText("Rufus is on the mat");
  getByText("Friend");
});

it.each([
  ["near", "Nobody you know or near you is on the mat"],
  ["known", "Nobody you know is on the mat"],
  ["unknown", "See who is on the mat"],
] as const)("nobody (%s) is a quiet row that opens the Arena", (reason, line) => {
  const { getByText, getByLabelText } = strip({ kind: "nobody", reason });
  getByText(line);
  fireEvent.press(getByLabelText(`${line}. Open the Arena`));
  expect(mockPush).toHaveBeenCalledWith("/arena");
});

it.each([
  ["near", "Nobody you know or near you is on the mat"],
  ["known", "Nobody you know is on the mat"],
] as const)('a wrapped "nobody" line (%s) cannot leave "mat" on its own', (reason, line) => {
  const { getByText } = strip({ kind: "nobody", reason });
  const drawn = getByText(line).props.children as string;
  expect(drawn.endsWith("on\u00a0the\u00a0mat")).toBe(true);
  expect(drawn.replace(/\u00a0/g, " ")).toBe(line);
});

describe("the invite button on the quiet row", () => {
  const NOBODY: HomeMatView = { kind: "nobody", reason: "near" };

  it.each([
    ["near", "Nobody you know or near you is on the mat"],
    ["known", "Nobody you know is on the mat"],
    ["unknown", "See who is on the mat"],
  ] as const)("sits beside the %s sentence as its own target", (reason, line) => {
    mockInvitesOn = true;
    const { getByText, getByLabelText, getByTestId } = strip({ kind: "nobody", reason });
    getByText(line);
    getByText("Invite");
    // Its own element, never inside the row: two targets and two spoken names.
    const row = getByTestId("home-mat-nobody");
    expect(within(row).queryByTestId("home-mat-invite")).toBeNull();

    fireEvent.press(getByLabelText("Invite a training partner"));
    expect(mockPush.mock.calls).toEqual([["/invite?from=home"]]);
    mockPush.mockClear();
    fireEvent.press(getByLabelText(`${line}. Open the Arena`));
    expect(mockPush.mock.calls).toEqual([["/arena"]]);
    mockPush.mockClear();
    fireEvent.press(getByLabelText(HEADER));
    expect(mockPush.mock.calls).toEqual([["/arena"]]);
  });

  it("is a secondary button of at least 44 pt, capped with the rest of the strip", () => {
    mockInvitesOn = true;
    const { getByTestId, getByText } = strip(NOBODY);
    const button = getByTestId("home-mat-invite");
    expect(button.props.className).toContain("bg-surface-3");
    expect(button.props.className).not.toContain("bg-cta");
    const style = StyleSheet.flatten(button.props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
    expect(style.borderRadius).toBeLessThanOrEqual(3);
    expect(getByText("Invite").props.maxFontSizeMultiplier).toBe(STRIP_MAX_FONT_SCALE);
  });

  it.each([
    ["invites are off", false, true],
    ["Home may not offer an invite", true, false],
  ])("is not drawn when %s: the row is as before", (_name, invites, allowed) => {
    mockInvitesOn = invites;
    mockWidth = 320;
    const { queryByTestId, queryByLabelText, getByTestId } = strip(NOBODY, { inviteAllowed: allowed });
    expect(queryByTestId("home-mat-invite")).toBeNull();
    expect(queryByLabelText("Invite a training partner")).toBeNull();
    expect(queryByTestId("home-mat-nobody-stacked")).toBeNull();
    expect(getByTestId("home-mat-nobody").props.className).toBe("flex-row items-center gap-[12px] px-[16px] py-[12px]");
  });

  it("is not drawn in any other state", () => {
    mockInvitesOn = true;
    for (const [name, view] of VIEWS.filter(([n]) => n !== "nobody")) {
      const { queryByTestId, unmount } = strip(view);
      expect([name, queryByTestId("home-mat-invite")]).toEqual([name, null]);
      unmount();
    }
  });

  it.each([
    [390, 1, false],
    [360, 1, false],
    [320, 1, true],
    [390, 1.12, true],
    [320, 3.1, true],
  ])("at %s wide and text size %s goes under the sentence: %s", (width, fontScale, under) => {
    mockInvitesOn = true;
    mockWidth = width;
    mockFontScale = fontScale;
    const { queryByTestId, getByTestId, getByText } = strip(NOBODY);
    getByTestId("home-mat-invite");
    expect(queryByTestId("home-mat-nobody-stacked") !== null).toBe(under);
    expect(getByText("Nobody you know or near you is on the mat").props.numberOfLines).toBe(2);
  });

  // The heights the strip had before the button: it must not have grown.
  it.each([
    [1, false, 146],
    [1.4, false, 159],
    [3.1, false, 159],
    [1, true, 146],
    [1.4, true, 205],
  ])("does not grow the strip (text size %s, nearbyAsk %s: %s)", (fontScale, nearbyAsk, height) => {
    expect(stripHeight(fontScale, nearbyAsk)).toBe(height);
  });

  it.each([0.82, 1, 1.12, 1.235, 1.353, 1.4])("fits a two-line sentence and the button under it at %s", (s) => {
    const row = 6 + Math.max(FACE_SIZE, 18 * 2 * s + INVITE_GAP + INVITE_HEIGHT) + 6;
    // The header and the bottom hairline take the rest.
    expect(row).toBeLessThanOrEqual(stripHeight(s, false) - HEADER_HEIGHT - 1);
  });
});

it("draws a rule under the strip and no other edge", () => {
  const { getByTestId } = strip({ kind: "loading" });
  const node = getByTestId("home-mat-strip");
  const drawn = StyleSheet.flatten(node.props.style) as Record<string, unknown>;
  expect(drawn.borderBottomWidth).toBe(1);
  for (const edge of ["borderWidth", "borderTopWidth", "borderLeftWidth", "borderRightWidth"]) {
    expect(drawn[edge]).toBeUndefined();
  }
  expect(node.props.className).toBeUndefined();
});

it("the full-width ask explains before the system prompt", () => {
  const { getByText, getByTestId, queryByTestId, queryByLabelText } = strip({ kind: "ask", ask: "turn_on" });
  getByText("See who is on the mat near you");
  getByText("Nobody you know is on right now.");
  expect(queryByLabelText(HEADER)).toBeNull();
  fireEvent.press(getByTestId("home-mat-ask-on"));
  getByText("See who is live near you");
  getByText("Looking does not show you to anyone");
  getByText("Only while the app is open");
  getByText("Your phone asks you next.");
  expect(mockRequestNearby).not.toHaveBeenCalled();
  fireEvent.press(getByTestId("home-mat-ask-primary"));
  expect(mockRequestNearby).toHaveBeenCalledTimes(1);
  expect(mockDismissAsk).not.toHaveBeenCalled();
  expect(queryByTestId("home-mat-ask-sheet")).toBeNull();
});

it("Not now on the strip and on the sheet are both remembered; closing is not", () => {
  const { getByTestId, getByLabelText, queryByTestId } = strip({ kind: "ask", ask: "turn_on" });
  fireEvent.press(getByTestId("home-mat-ask-not-now"));
  expect(mockDismissAsk).toHaveBeenCalledTimes(1);

  fireEvent.press(getByTestId("home-mat-ask-on"));
  fireEvent.press(getByLabelText("Close"));
  expect(queryByTestId("home-mat-ask-sheet")).toBeNull();
  expect(mockDismissAsk).toHaveBeenCalledTimes(1);

  fireEvent.press(getByTestId("home-mat-ask-on"));
  fireEvent.press(getByTestId("home-mat-ask-sheet-not-now"));
  expect(mockDismissAsk).toHaveBeenCalledTimes(2);
  expect(mockRequestNearby).not.toHaveBeenCalled();
});

it("a permanent refusal offers the phone's settings", async () => {
  const open = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
  const { getByTestId, getByText, queryByText } = strip({ kind: "ask", ask: "settings" });
  getByText("Turn on in Settings");
  fireEvent.press(getByTestId("home-mat-ask-on"));
  getByText("Location is off");
  expect(queryByText("Your phone asks you next.")).toBeNull();
  await act(async () => {
    fireEvent.press(getByTestId("home-mat-ask-primary"));
  });
  expect(open).toHaveBeenCalledTimes(1);
  expect(mockRequestNearby).not.toHaveBeenCalled();
});

it.each([
  ["turn_on", "Turn on nearby. See athletes on the mat near you", "Turn on"],
  ["settings", "Location is off for ELO RATED. How to turn it on in Settings", "Settings"],
] as const)("the %s square sits after the faces", (ask, label, line) => {
  const { getByLabelText, getByText, getByTestId } = strip({ kind: "people", people: [RUFUS], ask });
  getByText(line);
  fireEvent.press(getByLabelText(label));
  getByTestId("home-mat-ask-sheet");
});

it("never writes a distance", () => {
  for (const [, view] of VIEWS) {
    const { toJSON, unmount } = strip(view);
    expect(JSON.stringify(toJSON())).not.toMatch(/\bkm\b|metres|meters|under_\d/i);
    unmount();
  }
});

it("the faces row leaves the status bar tap to the list it sits in", () => {
  const { getByTestId } = strip({ kind: "people", people: [RUFUS, PRIYA], ask: null });
  expect(getByTestId("home-mat-faces").props.scrollsToTop).toBe(false);
});

it("says it covers the screen while the face sheet or the ask sheet is up", () => {
  const covered = renderHook(() => useScreenCovered());
  const { getByLabelText, getByTestId, queryByTestId } = strip({ kind: "people", people: [RUFUS], ask: "turn_on" });
  expect(covered.result.current).toBe(false);
  fireEvent.press(getByLabelText("Rufus Lee, your friend, on the mat. Open"));
  expect(covered.result.current).toBe(true);
  fireEvent.press(getByTestId("home-mat-face-arena"));
  expect(queryByTestId("home-mat-face-sheet")).toBeNull();
  expect(covered.result.current).toBe(false);
  fireEvent.press(getByTestId("home-mat-ask-square"));
  expect(covered.result.current).toBe(true);
  fireEvent.press(getByLabelText("Close"));
  expect(covered.result.current).toBe(false);
});

describe("one height per mount", () => {
  // Every state the strip can be in: "denied" is the Settings ask, "failed" the
  // quiet row that claims nothing.
  const STATES: HomeMatView[] = [
    { kind: "loading" },
    { kind: "people", people: [RUFUS, PRIYA], ask: null },
    { kind: "people", people: [RUFUS], ask: "turn_on" },
    { kind: "people", people: [RUFUS], ask: "settings" },
    { kind: "one", person: RUFUS },
    { kind: "nobody", reason: "near" },
    { kind: "nobody", reason: "known" },
    { kind: "nobody", reason: "unknown" },
    { kind: "ask", ask: "turn_on" },
    { kind: "ask", ask: "settings" },
  ];

  /** One strip kept mounted; a new athlete object redraws it past its memo. */
  function mounted(nearbyAsk: boolean) {
    const el = (ask: boolean) => <HomeMatStrip athlete={{ id: "me" } as never} focused nearbyAsk={ask} />;
    mockView = { kind: "loading" };
    const utils = render(el(nearbyAsk));
    const height = () => StyleSheet.flatten(utils.getByTestId("home-mat-strip").props.style).height;
    const show = (view: HomeMatView, ask: boolean) => {
      mockView = view;
      utils.rerender(el(ask));
    };
    return { ...utils, height, show };
  }

  it.each([1, 1.4, 2, 3.1])("keeps it through every state and Not now at text size %s", (fontScale) => {
    mockFontScale = fontScale;
    const s = mounted(true);
    const first = s.height();
    expect(first).toBe(stripHeight(fontScale, true));
    for (const view of STATES) {
      s.show(view, true);
      expect(s.height()).toBe(first);
    }
    fireEvent.press(s.getByTestId("home-mat-ask-not-now"));
    expect(mockDismissAsk).toHaveBeenCalledTimes(1);
    s.show({ kind: "nobody", reason: "known" }, true); // what the hook draws after it
    expect(s.height()).toBe(first);
  });

  it.each([1.4, 3.1])("keeps it when the flag's answer changes after the first draw, at text size %s", (fontScale) => {
    mockFontScale = fontScale;
    expect(stripHeight(fontScale, true)).toBeGreaterThan(stripHeight(fontScale, false));
    for (const first of [true, false]) {
      const s = mounted(first);
      for (const view of STATES) {
        s.show(view, !first);
        expect(s.height()).toBe(stripHeight(fontScale, first));
      }
      s.unmount();
    }
  });

  it("stops asking when the flag goes off, and never starts where there is no room", () => {
    const on = mounted(true);
    on.show({ kind: "loading" }, false);
    expect(mockUseHomeMat).toHaveBeenLastCalledWith("me", true, false);
    on.unmount();
    const off = mounted(false);
    off.show({ kind: "loading" }, true);
    expect(mockUseHomeMat).toHaveBeenLastCalledWith("me", true, false);
  });
});
