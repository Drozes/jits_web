/**
 * Signup G·K onboarding pieces (jits-643p.3, spec specs/signup-gk sections 4
 * and 9): ConsentBlock (ink-3 required-box edge, kit decision 21; the missed
 * state; focus to the first unticked box on every failed tap, per platform;
 * the error read through the focused box's hint, not a second iOS
 * announcement; legal links), PushPrimingCard and PhotoAvatar, in both themes.
 */
import * as React from "react";
import * as RN from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { Bell, Camera } from "lucide-react-native";

let mockScheme: "light" | "dark" = "light";
jest.mock("nativewind", () => ({
  ...jest.requireActual("nativewind"),
  useColorScheme: () => ({ colorScheme: mockScheme, setColorScheme: jest.fn() }),
}));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));

import { ConsentBlock } from "@/components/onboarding/consent-block";
import { CONSENT_COPY } from "@/components/onboarding/consent-copy";
import { ConsentVersionLine } from "@/components/onboarding/consent-waiver";
import { PUSH_PRIMING_COPY, PushPrimingCard } from "@/components/onboarding/push-priming-card";
import { PhotoAvatar } from "@/components/onboarding/photo-avatar";
import { darkTokens, lightTokens } from "@/lib/tokens";

const THEMES = [
  ["light", lightTokens],
  ["dark", darkTokens],
] as const;
const DASHES = [String.fromCharCode(0x2014), String.fromCharCode(0x2013)];

beforeEach(() => {
  mockScheme = "light";
  mockPush.mockClear();
  // RN's jest setup makes these jest.fn()s, so a spy on them is the same mock
  // across tests: clear the calls each time.
  for (const fn of ["sendAccessibilityEvent", "setAccessibilityFocus", "announceForAccessibility"] as const) {
    (RN.AccessibilityInfo[fn] as unknown as jest.Mock).mockClear?.();
  }
});

function consent(over: Partial<React.ComponentProps<typeof ConsentBlock>> = {}) {
  const props = {
    termsChecked: false,
    waiverChecked: false,
    onToggleTerms: jest.fn(),
    onToggleWaiver: jest.fn(),
    errorAttempt: 0,
    ...over,
  };
  return { props, u: render(<ConsentBlock {...props} />) };
}

/** Runs `requestAnimationFrame` callbacks at once, so focus lands inside the render's act. */
const syncFrames = () =>
  jest.spyOn(global, "requestAnimationFrame").mockImplementation((cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });

describe("ConsentBlock", () => {
  it("two checkboxes, unticked, with an ink-3 edge (not hairline-strong)", () => {
    const { u, props } = consent();
    for (const id of ["consent-terms", "consent-waiver"]) {
      const row = u.getByTestId(id);
      expect(row.props.accessibilityRole).toBe("checkbox");
      expect(row.props.accessibilityState).toEqual({ checked: false });
      const box = u.getByTestId(`${id}-box`);
      expect(box.props.className).toMatch(/\bborder-ink-3\b/);
      expect(box.props.className).not.toMatch(/hairline-strong|negative/);
      expect(box.props.className).toMatch(/\bh-5 w-5\b/);
    }
    expect(u.getByTestId("consent-terms").props.accessibilityLabel).toBe(CONSENT_COPY.terms);
    fireEvent.press(u.getByTestId("consent-terms"));
    fireEvent.press(u.getByTestId("consent-waiver"));
    expect(props.onToggleTerms).toHaveBeenCalledTimes(1);
    expect(props.onToggleWaiver).toHaveBeenCalledTimes(1);
    expect(u.queryByText(CONSENT_COPY.error)).toBeNull();
  });

  it.each(THEMES)("%s: ticked is plate-bright with an ink check, edge stays ink-3", (scheme, tokens) => {
    mockScheme = scheme;
    const { u } = consent({ termsChecked: true });
    expect(u.getByTestId("consent-terms").props.accessibilityState).toEqual({ checked: true });
    const box = u.getByTestId("consent-terms-box");
    expect(box.props.className).toMatch(/\bbg-surface-4\b.*\bborder-ink-3\b/);
    expect(JSON.stringify(box.props.children.props)).toContain(tokens.textPrimary);
  });

  it("missed: negative edge on the unticked box and row only, alert line, focus on the first unticked box", () => {
    syncFrames();
    const focus = jest.spyOn(RN.AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {});
    const { u } = consent({ termsChecked: true, waiverChecked: false, errorAttempt: 1 });
    expect(u.getByTestId("consent-waiver-box").props.className).toMatch(/\bborder-negative\b/);
    expect(u.getByTestId("consent-waiver").props.className).toMatch(/\bborder-negative\b/);
    expect(u.getByTestId("consent-terms-box").props.className).toMatch(/\bborder-ink-3\b/);
    expect(u.getByTestId("consent-terms").props.className).toMatch(/\bborder-transparent\b/);
    expect(u.getByTestId("consent-error").props.accessibilityRole).toBe("alert");
    expect(u.getByText(CONSENT_COPY.error)).toBeTruthy();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus.mock.calls[0][1]).toBe("focus");
    expect((focus.mock.calls[0][0] as unknown as { props: { testID: string } }).props.testID).toBe("consent-waiver");
    // The missed box's label carries the error (heard with VoiceOver hints off
    // too) and its hint adds only "Required"; the ticked box reads as before.
    expect(u.getByTestId("consent-waiver").props.accessibilityLabel).toBe(
      "I accept the injury waiver and release (Section 5), Tick both boxes to continue",
    );
    expect(u.getByTestId("consent-waiver").props.accessibilityHint).toBe("Required");
    expect(u.getByTestId("consent-terms").props.accessibilityLabel).toBe(CONSENT_COPY.terms);
    expect(u.getByTestId("consent-terms").props.accessibilityHint).toBeUndefined();
    u.unmount();
    jest.restoreAllMocks();
  });

  it("every failed tap moves focus again (keyed on errorAttempt, not on the error showing)", () => {
    syncFrames();
    const focus = jest.spyOn(RN.AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {});
    const { u, props } = consent({ errorAttempt: 1 });
    u.rerender(<ConsentBlock {...props} errorAttempt={2} />);
    expect(focus).toHaveBeenCalledTimes(2);
    for (const call of focus.mock.calls) {
      expect((call[0] as unknown as { props: { testID: string } }).props.testID).toBe("consent-terms");
    }
    // A tick alone does not move focus.
    u.rerender(<ConsentBlock {...props} errorAttempt={2} termsChecked />);
    expect(focus).toHaveBeenCalledTimes(2);
    u.unmount();
    jest.restoreAllMocks();
  });

  it("Android: focus goes through setAccessibilityFocus(findNodeHandle(row))", () => {
    syncFrames();
    const original = RN.Platform.OS;
    Object.defineProperty(RN.Platform, "OS", { value: "android", configurable: true });
    const setFocus = jest.spyOn(RN.AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => {});
    const send = jest.spyOn(RN.AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {});
    // The real module object (the `import * as RN` namespace is a copy).
    const rn = require("react-native") as typeof RN;
    const handle = jest.fn((_: unknown) => 42);
    const realHandle = Object.getOwnPropertyDescriptor(rn, "findNodeHandle")!;
    Object.defineProperty(rn, "findNodeHandle", { value: handle, configurable: true });
    const { u } = consent({ errorAttempt: 1 });
    expect(handle).toHaveBeenCalledTimes(1);
    expect((handle.mock.calls[0][0] as unknown as { props: { testID: string } }).props.testID).toBe("consent-terms");
    expect(setFocus).toHaveBeenCalledWith(42);
    expect(send).not.toHaveBeenCalled();
    Object.defineProperty(rn, "findNodeHandle", realHandle);
    Object.defineProperty(RN.Platform, "OS", { value: original, configurable: true });
    u.unmount();
    jest.restoreAllMocks();
  });

  it("iOS: the error is spoken once per tap, by the focus move onto the box whose label carries it (no announcement on top)", () => {
    syncFrames();
    const focus = jest.spyOn(RN.AccessibilityInfo, "sendAccessibilityEvent").mockImplementation(() => {});
    const announce = jest.spyOn(RN.AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    const { u, props } = consent({ errorAttempt: 1 });
    expect(focus).toHaveBeenCalledTimes(1);
    expect(u.getByTestId("consent-terms").props.accessibilityLabel).toBe(`${CONSENT_COPY.terms}, ${CONSENT_COPY.error}`);
    u.rerender(<ConsentBlock {...props} errorAttempt={2} />);
    expect(focus).toHaveBeenCalledTimes(2);
    expect(announce).not.toHaveBeenCalled();
    u.unmount();
    jest.restoreAllMocks();
  });

  it("no error: both labels are the plain sentences, with no hint", () => {
    const { u } = consent({ errorAttempt: 0 });
    expect(u.getByTestId("consent-terms").props.accessibilityLabel).toBe(CONSENT_COPY.terms);
    expect(u.getByTestId("consent-waiver").props.accessibilityLabel).toBe(CONSENT_COPY.release);
    expect(u.getByTestId("consent-terms").props.accessibilityHint).toBeUndefined();
    expect(u.getByTestId("consent-waiver").props.accessibilityHint).toBeUndefined();
    u.unmount();
  });

  it("Android: the error line is no live region (focus lands on the missed box, whose label reads the error)", () => {
    syncFrames();
    const original = RN.Platform.OS;
    Object.defineProperty(RN.Platform, "OS", { value: "android", configurable: true });
    jest.spyOn(RN.AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => {});
    try {
      const { u } = consent({ termsChecked: true, errorAttempt: 1 });
      expect(u.getByText(CONSENT_COPY.error)).toBeTruthy();
      expect(u.getByTestId("consent-error").props.accessibilityLiveRegion).toBe("none");
      expect(u.getByTestId("consent-waiver").props.accessibilityLabel).toBe(`${CONSENT_COPY.release}, ${CONSENT_COPY.error}`);
      expect(u.getByTestId("consent-waiver").props.accessibilityHint).toBe("Required");
      u.unmount();
    } finally {
      Object.defineProperty(RN.Platform, "OS", { value: original, configurable: true });
      jest.restoreAllMocks();
    }
  });

  it("the error line empties once both are ticked, and stays mounted", () => {
    const { u } = consent({ termsChecked: true, waiverChecked: true, errorAttempt: 1 });
    expect(u.queryByText(CONSENT_COPY.error)).toBeNull();
    expect(u.getByTestId("consent-error").props.children).toBeNull();
  });

  it("legal links: Section 5 of the Terms, Terms and Privacy; custom actions for screen readers", () => {
    const { u } = consent();
    fireEvent.press(u.getByText("Section 5"));
    expect(mockPush).toHaveBeenLastCalledWith("/legal/terms?section=5");
    fireEvent.press(u.getByText("Privacy Policy"));
    expect(mockPush).toHaveBeenLastCalledWith("/legal/privacy");
    const row = u.getByTestId("consent-terms");
    expect(row.props.accessibilityActions.map((a: { name: string }) => a.name)).toEqual(["terms", "privacy"]);
    fireEvent(row, "accessibilityAction", { nativeEvent: { actionName: "terms" } });
    expect(mockPush).toHaveBeenLastCalledWith("/legal/terms");
    const fr = render(<ConsentBlock termsChecked={false} waiverChecked={false} onToggleTerms={jest.fn()} onToggleWaiver={jest.fn()} errorAttempt={0} lang="fr" />);
    fireEvent.press(fr.getByText("Section 5"));
    expect(mockPush).toHaveBeenLastCalledWith("/legal/terms?lang=fr&section=5");
  });

  it("copy: the waiver line, the version line, no dashes", () => {
    const { u } = consent();
    expect(u.getByTestId("consent-waiver-line")).toHaveTextContent(/including for negligence\. Read Section 5\.$/);
    expect(render(<ConsentVersionLine />).getByText(CONSENT_COPY.version).props.className).toMatch(/\btext-ink-3\b/);
    for (const s of [...Object.values(CONSENT_COPY), ...Object.values(PUSH_PRIMING_COPY)]) {
      for (const d of DASHES) expect(s).not.toContain(d);
    }
  });
});

describe("PushPrimingCard", () => {
  it.each(THEMES)("%s: plate card, ink bell, title is a header", (scheme, tokens) => {
    mockScheme = scheme;
    const u = render(<PushPrimingCard testID="pp" />);
    expect(u.getByTestId("pp").props.className).toMatch(/\bbg-surface-3\b/);
    expect(u.getByTestId("pp").props.className).toMatch(/\bborder-hairline\b/);
    expect(u.getByText(PUSH_PRIMING_COPY.title).props.accessibilityRole).toBe("header");
    expect(u.getByText(PUSH_PRIMING_COPY.body).props.className).toMatch(/\btext-ink-2\b/);
    expect(u.UNSAFE_getByType(Bell).props.color).toBe(tokens.textPrimary);
  });
});

describe("PhotoAvatar", () => {
  it.each(THEMES)("%s: no photo shows initials, camera mark and Add photo", (scheme, tokens) => {
    mockScheme = scheme;
    const onPick = jest.fn();
    const u = render(<PhotoAvatar testID="av" displayName="Mattie Sponagle" photoUrl={null} onPick={onPick} />);
    const square = u.getByTestId("av-square");
    expect(square.props.accessibilityRole).toBe("button");
    expect(square.props.accessibilityLabel).toBe("Add photo");
    expect(u.getByText("MS")).toBeTruthy();
    expect(u.UNSAFE_getByType(Camera).props.color).toBe(tokens.textPrimary);
    expect(u.queryByTestId("av-source")).toBeNull();
    expect(u.queryByTestId("av-remove")).toBeNull();
    fireEvent.press(u.getByTestId("av-pick"));
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it("a Google photo: source line, Change photo and Remove", () => {
    const onRemove = jest.fn();
    const u = render(
      <PhotoAvatar testID="av" displayName="M S" photoUrl="https://lh3.googleusercontent.com/a/x" source="google" onPick={jest.fn()} onRemove={onRemove} />,
    );
    expect(u.getByTestId("av-square").props.accessibilityLabel).toBe("Change photo");
    expect(u.getByText("From your Google account").props.className).toMatch(/\btext-ink-3\b/);
    expect(u.getByText("Change photo")).toBeTruthy();
    fireEvent.press(u.getByTestId("av-remove"));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(u.UNSAFE_queryByType(Camera)).toBeNull();
  });

  it("busy: spinner, presses ignored", () => {
    const onPick = jest.fn();
    const u = render(<PhotoAvatar testID="av" displayName="M S" photoUrl={null} onPick={onPick} busy />);
    expect(u.getByTestId("av-busy")).toBeTruthy();
    expect(u.getByTestId("av-square").props.accessibilityState).toEqual({ busy: true, disabled: true });
    fireEvent.press(u.getByTestId("av-square"));
    expect(onPick).not.toHaveBeenCalled();
  });
});
