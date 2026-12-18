/**
 * PFA W0: the one square Avatar (design sheet SHIP AV-1-1).
 */
import * as React from "react";
import { StyleSheet, Text } from "react-native";
import { act, render } from "@testing-library/react-native";
import { Avatar, AVATAR_SIZES, avatarInitials, type AvatarSize } from "@/components/ui/avatar";
import { ON_MEDIA } from "@/lib/theme/palette";

jest.mock("@/lib/env", () => ({ env: { supabaseUrl: "https://example.supabase.co" } }));
jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  return {
    Image: (props: { testID?: string; source?: unknown; onError?: () => void }) =>
      R.createElement(RN.View, { testID: props.testID, source: props.source, onError: props.onError }),
  };
});

const flat = (s: unknown) => StyleSheet.flatten(s as never) as Record<string, unknown>;

describe("avatarInitials", () => {
  it("keeps the middle dot from first and last name", () => {
    expect(avatarInitials({ firstName: "dana", lastName: "okafor" })).toBe("D·O");
  });
  it("prefers first/last name over the display name", () => {
    expect(avatarInitials({ name: "Big Dog", firstName: "Dana", lastName: "Okafor" })).toBe("D·O");
  });
  it("uses the first and last word of the display name", () => {
    expect(avatarInitials({ name: "  Mary Ann  de Souza " })).toBe("M·S");
  });
  it("shows one letter for a single name or a lone last name", () => {
    expect(avatarInitials({ name: "Dana" })).toBe("D");
    expect(avatarInitials({ firstName: "Dana" })).toBe("D");
    expect(avatarInitials({ lastName: "Okafor" })).toBe("O");
  });
  it("shows ? when there is no name at all", () => {
    expect(avatarInitials({})).toBe("?");
    expect(avatarInitials({ name: "   ", firstName: null })).toBe("?");
  });
  it("keeps only the first initial at 20", () => {
    expect(avatarInitials({ firstName: "Dana", lastName: "Okafor" }, 20)).toBe("D");
    expect(avatarInitials({ firstName: "Dana", lastName: "Okafor" }, 24)).toBe("D·O");
  });
});

describe("Avatar", () => {
  it.each(AVATAR_SIZES.map((s) => [s]))("size %i: square, radius 2, initials never under 10px", (size) => {
    const { getByTestId } = render(<Avatar testID="av" size={size as AvatarSize} name="Dana Okafor" />);
    const plate = flat(getByTestId("av-plate").props.style);
    expect(plate.width).toBe(size);
    expect(plate.height).toBe(size);
    expect(plate.borderRadius).toBe(2);
    expect(plate.borderWidth).toBe(1);
    const text = getByTestId("av-initials");
    expect(flat(text.props.style).fontSize as number).toBeGreaterThanOrEqual(10);
    expect(text.props.children).toBe(size === 20 ? "D" : "D·O");
    expect(text.props.className).toContain("tabular-nums");
    expect(text.props.maxFontSizeMultiplier).toBe(1);
  });

  it("initials glyphs fit the plate (3 mono glyphs at 0.6em plus tracking)", () => {
    for (const size of AVATAR_SIZES) {
      const { getByTestId, unmount } = render(<Avatar testID="av" size={size} name="Dana Okafor" />);
      const style = flat(getByTestId("av-initials").props.style);
      const glyphs = size === 20 ? 1 : 3;
      const width = glyphs * 0.6 * (style.fontSize as number) + glyphs * (style.letterSpacing as number);
      expect(width).toBeLessThanOrEqual(size - 2);
      unmount();
    }
  });

  it("draws the plate in plate-bright with a hairline-strong edge", () => {
    const { getByTestId } = render(<Avatar testID="av" size={40} name="Dana" />);
    expect(getByTestId("av-plate").props.className).toContain("bg-surface-4");
    expect(getByTestId("av-plate").props.className).toContain("border-hairline-strong");
  });

  it("resolves a storage key to the public URL and shows the photo", () => {
    const { getByTestId, queryByTestId } = render(<Avatar testID="av" size={56} name="Dana" photoUrl="a/p.jpg?v=2" />);
    expect(getByTestId("av-photo").props.source).toEqual({
      uri: "https://example.supabase.co/storage/v1/object/public/athlete-photos/a/p.jpg?v=2",
    });
    expect(queryByTestId("av-initials")).toBeNull();
  });

  it("passes an absolute SSO URL through", () => {
    const { getByTestId } = render(<Avatar testID="av" size={40} name="Dana" photoUrl="https://cdn.example/p.png" />);
    expect((getByTestId("av-photo").props.source as { uri: string }).uri).toMatch(/^https:\/\/cdn\.example\/p\.png/);
  });

  it("falls back to initials when the photo fails to load", () => {
    const { getByTestId, queryByTestId } = render(<Avatar testID="av" size={40} name="Dana Okafor" photoUrl="a/p.jpg" />);
    act(() => getByTestId("av-photo").props.onError());
    expect(queryByTestId("av-photo")).toBeNull();
    expect(getByTestId("av-initials").props.children).toBe("D·O");
  });

  it("shows initials for a null photo", () => {
    const { getByTestId, queryByTestId } = render(<Avatar testID="av" size={40} name="Dana" photoUrl={null} />);
    expect(queryByTestId("av-photo")).toBeNull();
    expect(getByTestId("av-initials").props.children).toBe("D");
  });

  it("draws the ring, the live dot and the badge from 28 up", () => {
    const { getByTestId, queryByTestId, rerender } = render(<Avatar testID="av" size={28} name="D" ring live />);
    expect(getByTestId("av-ring").props.className).toBe("border-unseen-ring");
    expect(getByTestId("av-live").props.className).toContain("bg-positive");
    rerender(<Avatar testID="av" size={40} name="D" badge={<Text>FRIEND</Text>} />);
    expect(getByTestId("av-badge")).toBeTruthy();
    expect(queryByTestId("av-live")).toBeNull();
  });

  it.each([20, 24] as const)("draws no overlay at %i", (size) => {
    const { queryByTestId } = render(<Avatar testID="av" size={size} name="D" ring live badge={<Text>X</Text>} />);
    expect(queryByTestId("av-ring")).toBeNull();
    expect(queryByTestId("av-live")).toBeNull();
    expect(queryByTestId("av-badge")).toBeNull();
  });

  it("live wins over badge", () => {
    const { getByTestId, queryByTestId } = render(<Avatar testID="av" size={56} name="D" live badge={<Text>X</Text>} />);
    expect(getByTestId("av-live")).toBeTruthy();
    expect(queryByTestId("av-badge")).toBeNull();
  });

  it("onMedia uses the ON_MEDIA edge and dot", () => {
    const { getByTestId } = render(<Avatar testID="av" size={40} name="D" live onMedia />);
    const plate = getByTestId("av-plate");
    expect(plate.props.className).not.toContain("border-hairline-strong");
    expect(flat(plate.props.style).borderColor).toBe(ON_MEDIA.strong);
    const dot = flat(getByTestId("av-live").props.style);
    expect(dot.backgroundColor).toBe(ON_MEDIA.win);
    expect(dot.borderColor).toBe(ON_MEDIA.ground);
  });

  it("is an image labelled by the name, else first+last, else Athlete", () => {
    const { getByTestId, rerender } = render(<Avatar testID="av" size={40} name="Dana Okafor" />);
    expect(getByTestId("av").props.accessibilityRole).toBe("image");
    expect(getByTestId("av").props.accessibilityLabel).toBe("Dana Okafor");
    rerender(<Avatar testID="av" size={40} firstName="Sam" lastName="Lee" />);
    expect(getByTestId("av").props.accessibilityLabel).toBe("Sam Lee");
    rerender(<Avatar testID="av" size={40} />);
    expect(getByTestId("av").props.accessibilityLabel).toBe("Athlete");
  });

  it("decorative hides it from screen readers", () => {
    const { getByTestId } = render(<Avatar testID="av" size={40} name="Dana" decorative />);
    const root = getByTestId("av", { includeHiddenElements: true });
    expect(root.props.accessibilityLabel).toBeUndefined();
    expect(root.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(root.props.accessibilityElementsHidden).toBe(true);
  });
});
