/**
 * Signup G·K kit primitives (jits-643p.3, spec specs/signup-gk section 9):
 * StepBar, PinnedCtaBar, InsetFormGroup, SegmentedControl and GroupErrorLine.
 * States, accessibility props, and both themes (the scheme is switched per
 * test through the nativewind mock; icon colors must follow the tokens).
 */
import * as React from "react";
import { AccessibilityInfo, Dimensions, Keyboard, Platform, Pressable, StyleSheet, Text, TextInput } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { ChevronLeft, CircleAlert } from "lucide-react-native";

let mockScheme: "light" | "dark" = "light";
jest.mock("nativewind", () => ({
  ...jest.requireActual("nativewind"),
  useColorScheme: () => ({ colorScheme: mockScheme, setColorScheme: jest.fn() }),
}));
const mockSelect = jest.fn();
jest.mock("@/lib/motion/haptics", () => ({ haptics: { select: () => mockSelect(), press: jest.fn() } }));
jest.mock("@/lib/layout/window-insets", () => ({ useWindowInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));

import { StepBar, STEP_BAR_MAX_FONT_SCALE } from "@/components/ui/elo-system/step-bar";
import { PinnedCtaBar, PINNED_BAR_KEYBOARD_GAP } from "@/components/ui/elo-system/pinned-cta-bar";
import { InsetFormGroup, InsetFormRow } from "@/components/ui/elo-system/inset-form-group";
import { SegmentedControl } from "@/components/ui/elo-system/segmented-control";
import { GroupErrorLine } from "@/components/ui/elo-system/group-error-line";
import { WizardProgress } from "@/components/profile-setup/wizard-progress";
import { darkTokens, lightTokens } from "@/lib/tokens";

const THEMES = [
  ["light", lightTokens],
  ["dark", darkTokens],
] as const;
const RED = /(?<![-\w])(bg|border|text)-(cta|negative)\b/;
const flat = (n: { props: { style?: unknown } }) => (StyleSheet.flatten(n.props.style as never) ?? {}) as Record<string, number>;

beforeEach(() => {
  mockScheme = "light";
  mockSelect.mockClear();
});

describe("StepBar", () => {
  it.each(THEMES)("%s: back chevron in ink-2, 44pt, labelled Back", (scheme, tokens) => {
    mockScheme = scheme;
    const onBack = jest.fn();
    const u = render(<StepBar testID="sb" step={2} onBack={onBack} />);
    const back = u.getByTestId("sb-back");
    expect(back.props.accessibilityRole).toBe("button");
    expect(back.props.accessibilityLabel).toBe("Back");
    expect(back.props.className).toMatch(/h-\[44px\] w-\[44px\]/);
    expect(u.UNSAFE_getByType(ChevronLeft).props.color).toBe(tokens.textSecondary);
    fireEvent.press(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("progressbar 1 to 4 with now = step, red pips for done and current only", () => {
    const u = render(<StepBar step={3} />);
    const bar = u.getByLabelText("Signup progress");
    expect(bar.props.accessibilityRole).toBe("progressbar");
    expect(bar.props.accessibilityValue).toEqual({ min: 1, max: 4, now: 3 });
    const pips = bar.props.children as React.ReactElement<{ className: string }>[];
    expect(pips.map((p) => /\bbg-cta\b/.test(p.props.className))).toEqual([true, true, true, false]);
    expect(u.getByText("3 of 4").props.maxFontSizeMultiplier).toBe(STEP_BAR_MAX_FONT_SCALE);
  });

  it("the counter stays on one line and never squeezes: a 52pt floor that can grow (4 OF 4 at 1.3x)", () => {
    const counter = render(<StepBar step={4} />).getByText("4 of 4");
    expect(counter.props.numberOfLines).toBe(1);
    expect(counter.props.className).toMatch(/\bmin-w-\[52px\]/);
    expect(counter.props.className).toMatch(/\bshrink-0\b/);
    expect(counter.props.className).not.toMatch(/(^|\s)w-\[/);
  });

  it("pips may shrink when the track is narrow (320pt phone, large text); WizardProgress keeps 48pt pips", () => {
    const bar = render(<StepBar step={1} />).getByLabelText("Signup progress");
    expect(bar.props.className).toMatch(/\bflex-1\b/);
    for (const pip of bar.props.children as React.ReactElement<{ className: string }>[]) {
      expect(pip.props.className).toMatch(/\bw-12\b/);
      expect(pip.props.className).toMatch(/(^|\s)shrink(\s|$)/);
    }
  });

  it("step 1: no back button; the leading slot (Sign out) takes its place", () => {
    const u = render(<StepBar step={1} leading={<Text>Sign out</Text>} />);
    expect(u.queryByLabelText("Back")).toBeNull();
    expect(u.getByText("Sign out")).toBeTruthy();
  });

  it("the old wizard keeps its look and label", () => {
    const u = render(<WizardProgress currentIdx={0} total={2} label="Profile" />);
    expect(u.getByText("Step 1 of 2")).toBeTruthy();
    expect(u.getByLabelText("Profile setup progress").props.accessibilityValue).toEqual({ min: 1, max: 2, now: 1 });
  });
});

describe("PinnedCtaBar", () => {
  type L = (e?: { endCoordinates: { height: number } }) => void;
  let kb: Record<string, L[]> = {};
  const ORIGINAL_OS = Platform.OS;
  beforeEach(() => {
    kb = {};
    jest.spyOn(Keyboard, "addListener").mockImplementation(((ev: string, fn: L) => {
      (kb[ev] ??= []).push(fn);
      return { remove: jest.fn() };
    }) as never);
    jest.spyOn(Keyboard, "scheduleLayoutAnimation").mockImplementation(() => {});
  });
  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: ORIGINAL_OS, configurable: true });
    jest.restoreAllMocks();
  });

  it("panel fill, hairline top edge, clears the home indicator", () => {
    const u = render(<PinnedCtaBar testID="bar"><Text>CTA</Text></PinnedCtaBar>);
    const bar = u.getByTestId("bar");
    expect(bar.props.className).toMatch(/\bbg-surface-2\b/);
    expect(bar.props.className).toMatch(/\bborder-t\b.*\bborder-hairline\b/);
    expect(flat(bar)).toMatchObject({ marginBottom: 0, paddingBottom: 34 });
  });

  it("bottomPadding is a floor under the safe area", () => {
    const u = render(<PinnedCtaBar testID="bar" bottomPadding={24}><Text>CTA</Text></PinnedCtaBar>);
    expect(flat(u.getByTestId("bar")).paddingBottom).toBe(34);
  });

  it.each([
    ["ios", "keyboardWillShow", "keyboardWillHide"],
    ["android", "keyboardDidShow", "keyboardDidHide"],
  ])("%s: rides above the keyboard and comes back down", (os, show, hide) => {
    Object.defineProperty(Platform, "OS", { value: os, configurable: true });
    const u = render(<PinnedCtaBar testID="bar"><TextInput /></PinnedCtaBar>);
    act(() => kb[show].forEach((l) => l({ endCoordinates: { height: 320 } })));
    expect(flat(u.getByTestId("bar"))).toMatchObject({ marginBottom: 320, paddingBottom: PINNED_BAR_KEYBOARD_GAP });
    act(() => kb[hide].forEach((l) => l()));
    expect(flat(u.getByTestId("bar"))).toMatchObject({ marginBottom: 0, paddingBottom: 34 });
  });

  // A 412 x 915dp Android phone, edge-to-edge. The IME inset is 336dp from the
  // physical bottom (keyboard plus the nav bar strip under it); RN reports
  // `height` as ime - navBar (ReactRootView, API 30+) and `screenY` as the
  // keyboard's top.
  it.each([
    ["3-button nav (48dp)", 48],
    ["gesture nav (24dp)", 24],
  ])("android, %s: the bar's bottom edge sits on the keyboard's top", (_name, nav) => {
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });
    const realGet = Dimensions.get;
    jest.spyOn(Dimensions, "get").mockImplementation((dim) =>
      dim === "screen" ? { width: 412, height: 915, scale: 2.625, fontScale: 1 } : realGet(dim),
    );
    const ime = 336;
    const keyboardTop = 915 - ime;
    const u = render(<PinnedCtaBar testID="bar"><TextInput /></PinnedCtaBar>);
    act(() => kb.keyboardDidShow.forEach((l) => l({ endCoordinates: { height: ime - nav, screenY: keyboardTop } } as never)));
    const style = flat(u.getByTestId("bar"));
    // The column runs to the physical bottom (915); the bar's bottom is 915 - marginBottom.
    expect(915 - style.marginBottom).toBe(keyboardTop);
    // No safe-area padding while the keyboard is up (it covers the nav bar).
    expect(style.paddingBottom).toBe(PINNED_BAR_KEYBOARD_GAP);
  });

  it("reports its height", () => {
    const onHeight = jest.fn();
    const u = render(<PinnedCtaBar testID="bar" onHeightChange={onHeight}><Text>CTA</Text></PinnedCtaBar>);
    fireEvent(u.getByTestId("bar"), "layout", { nativeEvent: { layout: { height: 118 } } });
    expect(onHeight).toHaveBeenCalledWith(118);
  });
});

describe("InsetFormGroup", () => {
  it("plate card with hairline edge and faint dividers between rows only", () => {
    const u = render(
      <InsetFormGroup testID="g">
        <InsetFormRow label="Name" a11y="control"><TextInput accessibilityLabel="Name" /></InsetFormRow>
        <InsetFormRow label="Born" a11y="value"><Text>Mar 4, 1994</Text></InsetFormRow>
        {null}
        <InsetFormRow label="Weight" a11y="value"><Text>170</Text></InsetFormRow>
      </InsetFormGroup>,
    );
    const g = u.getByTestId("g");
    expect(g.props.className).toMatch(/\bbg-surface-3\b/);
    expect(g.props.className).toMatch(/\bborder-hairline\b/);
    expect(g.props.className).toMatch(/\brounded-md\b/);
    expect(g.props.className).not.toMatch(RED);
    expect(u.getAllByTestId("inset-form-divider")).toHaveLength(2);
    expect(u.getAllByTestId("inset-form-divider")[0].props.className).toMatch(/\bbg-hairline-faint\b/);
    expect(u.getByLabelText("Name")).toBeTruthy();
  });

  it("a TextInput row: the input takes the row label; the label text is hidden (no double read)", () => {
    const u = render(
      <InsetFormRow label="Email" a11y="control">
        <TextInput testID="email" />
      </InsetFormRow>,
    );
    expect(u.getByTestId("email").props.accessibilityLabel).toBe("Email");
    const label = u.getByText("Email", { includeHiddenElements: true });
    expect(label.props.accessibilityElementsHidden).toBe(true);
    expect(label.props.importantForAccessibility).toBe("no");
  });

  it("an input with its own label keeps it", () => {
    const u = render(
      <InsetFormRow label="Name" a11y="control">
        <TextInput testID="name" accessibilityLabel="Your name" />
      </InsetFormRow>,
    );
    expect(u.getByTestId("name").props.accessibilityLabel).toBe("Your name");
  });

  it("a chip button row (non-input control): the button takes the row label", () => {
    const u = render(
      <InsetFormRow label="Born" a11y="control">
        <Pressable testID="chip" accessibilityRole="button" onPress={jest.fn()}>
          <Text>Mar 4, 1994</Text>
        </Pressable>
      </InsetFormRow>,
    );
    expect(u.getByTestId("chip").props.accessibilityLabel).toBe("Born");
  });

  it("a plain value row is one element read as label, value", () => {
    const u = render(
      <InsetFormRow testID="row" label="Born" a11y="value">
        <Text>Mar 4, 1994</Text>
      </InsetFormRow>,
    );
    const row = u.getByTestId("row");
    expect(row.props.accessible).toBe(true);
    const label = u.getByText("Born");
    expect(label.props.accessibilityElementsHidden).toBeUndefined();
    expect(label.props.importantForAccessibility).toBeUndefined();
    expect(u.getByText("Mar 4, 1994").props.accessibilityLabel).toBeUndefined();
  });

  it("a control row with several children keeps the label readable", () => {
    const u = render(
      <InsetFormRow testID="row" label="Weight" a11y="control">
        <TextInput />
        <Text>lbs</Text>
      </InsetFormRow>,
    );
    expect(u.getByText("Weight").props.accessibilityElementsHidden).toBeUndefined();
    expect(u.getByTestId("row").props.accessible).toBeUndefined();
  });

  it("invalid: negative edge", () => {
    const u = render(<InsetFormGroup testID="g" invalid><InsetFormRow label="Name" a11y="value"><Text>x</Text></InsetFormRow></InsetFormGroup>);
    expect(u.getByTestId("g").props.className).toMatch(/\bborder-negative\b/);
  });
});

describe("SegmentedControl", () => {
  const OPTIONS = [
    { value: "male", label: "Male" },
    { value: "female", label: "Female" },
  ] as const;

  it.each(THEMES)("%s: radiogroup of radios; selected is plate-bright + ink check, never red", (scheme, tokens) => {
    mockScheme = scheme;
    const u = render(<SegmentedControl testID="sc" label="Gender" options={OPTIONS} value="female" onChange={jest.fn()} />);
    const group = u.getByTestId("sc");
    expect(group.props.accessibilityRole).toBe("radiogroup");
    expect(group.props.accessibilityLabel).toBe("Gender");
    const on = u.getByTestId("sc-female");
    const off = u.getByTestId("sc-male");
    expect(on.props.accessibilityRole).toBe("radio");
    expect(on.props.accessibilityState).toEqual({ checked: true });
    expect(off.props.accessibilityState).toEqual({ checked: false });
    expect(on.props.className).toMatch(/\bbg-surface-4\b.*\bborder-hairline-strong\b/);
    expect(off.props.className).toMatch(/\bbg-surface-3\b/);
    expect(on.props.className).not.toMatch(RED);
    expect(on.props.className).toMatch(/h-\[44px\]/);
    expect(JSON.stringify(u.toJSON())).toContain(tokens.textPrimary);
    expect(u.getByText("Female").props.className).toMatch(/\btext-ink\b/);
    expect(u.getByText("Male").props.className).toMatch(/\btext-ink-2\b/);
  });

  it("a new choice calls onChange with a select haptic; the current one does nothing", () => {
    const onChange = jest.fn();
    const u = render(<SegmentedControl testID="sc" label="Gender" options={OPTIONS} value="female" onChange={onChange} />);
    fireEvent.press(u.getByTestId("sc-female"));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.press(u.getByTestId("sc-male"));
    expect(onChange).toHaveBeenCalledWith("male");
    expect(mockSelect).toHaveBeenCalledTimes(1);
  });

  it("invalid with nothing chosen: negative edges", () => {
    const u = render(<SegmentedControl testID="sc" label="Gender" options={OPTIONS} value={null} onChange={jest.fn()} invalid />);
    expect(u.getByTestId("sc-male").props.className).toMatch(/\bborder-negative\b/);
  });

  it("accessibilityError is folded into every segment's label with a Required hint (not the error twice); firstOptionRef is the first segment", () => {
    const ref = React.createRef<React.ElementRef<typeof Pressable>>();
    const u = render(
      <SegmentedControl testID="sc" label="Gender" options={OPTIONS} value={null} onChange={jest.fn()} accessibilityError="Pick one to continue" firstOptionRef={ref} />,
    );
    for (const o of OPTIONS) {
      expect(u.getByTestId(`sc-${o.value}`).props.accessibilityLabel).toBe(`${o.label}, Pick one to continue`);
      expect(u.getByTestId(`sc-${o.value}`).props.accessibilityHint).toBe("Required");
    }
    expect((ref.current as unknown as { props: { testID: string } }).props.testID).toBe(`sc-${OPTIONS[0].value}`);
    // No error (absent or null): the plain option label and no hint.
    for (const error of [undefined, null]) {
      u.rerender(<SegmentedControl testID="sc" label="Gender" options={OPTIONS} value={null} onChange={jest.fn()} accessibilityError={error} />);
      for (const o of OPTIONS) {
        expect(u.getByTestId(`sc-${o.value}`).props.accessibilityLabel).toBe(o.label);
        expect(u.getByTestId(`sc-${o.value}`).props.accessibilityHint).toBeUndefined();
      }
    }
  });
});

describe("GroupErrorLine", () => {
  afterEach(() => (AccessibilityInfo.announceForAccessibility as unknown as jest.Mock).mockClear?.());

  it("stays mounted but empty without a message, so Android's live region announces the next one", () => {
    const u = render(<GroupErrorLine testID="err" className="mx-4" message={null} />);
    const line = u.getByTestId("err");
    expect(line.props.accessibilityLiveRegion).toBe("assertive");
    expect(line.props.children).toBeNull();
    expect(line.props.className ?? "").not.toMatch(/\bmt-3\b|\bmx-4\b/);
    u.rerender(<GroupErrorLine testID="err" className="mx-4" message="Pick one" />);
    expect(u.getByTestId("err")).toBe(line);
    expect(u.getByText("Pick one")).toBeTruthy();
    expect(u.getByTestId("err").props.className).toMatch(/\bmt-3\b.*\bmx-4\b/);
  });

  it("iOS: announces a new message by default, not with announce={false}", () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    announce.mockClear();
    const u = render(<GroupErrorLine message="First" />);
    u.rerender(<GroupErrorLine message="Second" />);
    expect(announce.mock.calls.map((c) => c[0])).toEqual(["First", "Second"]);
    announce.mockClear();
    render(<GroupErrorLine message="Quiet" announce={false} />);
    expect(announce).not.toHaveBeenCalled();
  });

  it("liveRegion={false} drops the Android live region and keeps the alert role", () => {
    const u = render(<GroupErrorLine testID="err" message="Tick both boxes to continue" liveRegion={false} />);
    const line = u.getByTestId("err");
    expect(line.props.accessibilityLiveRegion).toBe("none");
    expect(line.props.accessibilityRole).toBe("alert");
  });

  it.each(THEMES)("%s: an alert in negative, icon in the negative token", (scheme, tokens) => {
    mockScheme = scheme;
    const u = render(<GroupErrorLine testID="err" message="Tick both boxes to continue" />);
    const line = u.getByTestId("err");
    expect(line.props.accessibilityRole).toBe("alert");
    expect(line.props.accessibilityLiveRegion).toBe("assertive");
    expect(u.getByText("Tick both boxes to continue").props.className).toMatch(/\btext-negative\b/);
    expect(u.UNSAFE_getByType(CircleAlert).props.color).toBe(tokens.stateNegative);
  });
});
