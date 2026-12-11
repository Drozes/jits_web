/**
 * Own Profile with an unlisted gym (spec gym-signup-private-gyms 5.3, J5;
 * board P-GS-E2 frame 2): the gym line carries the `NOT LISTED YET` tag
 * (GS-5) and one info line (GS-22); both go once the gym is `active`. Other
 * statuses (and no gym) render the plain meta line as before.
 *
 * Sources: apps/mobile/components/profile/profile-meta-line.tsx,
 *          apps/mobile/components/profile/profile-header.tsx
 */
import * as React from "react";
import { render } from "@testing-library/react-native";

jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  return { Image: (props: Record<string, unknown>) => R.createElement(RN.View, props) };
});
jest.mock("@/lib/env", () => ({ env: { supabaseUrl: "https://example.supabase.co" } }));

import { ProfileHeader } from "@/components/profile/profile-header";

const TAG = "NOT LISTED YET";
const INFO = "Teammates can join it when they search. Our team adds it to the public list.";

const athlete = {
  display_name: "Jordan Lee",
  current_elo: 1500,
  highest_elo: 1500,
  current_weight: 155,
  profile_photo_url: null,
  gender: "M",
};

describe("ProfileHeader gym status", () => {
  it("unlisted: the gym name, the NOT LISTED YET tag, the rest of the meta line and the info line", () => {
    const { getByTestId, getByText, queryByText } = render(
      <ProfileHeader athlete={athlete} gymName="Ronin BJJ" gymStatus="unlisted" />,
    );
    expect(getByText("Ronin BJJ")).toBeTruthy();
    expect(getByTestId("profile-gym-not-listed")).toHaveTextContent(TAG);
    expect(getByText("·  155 lbs  ·  M")).toBeTruthy();
    expect(getByTestId("profile-gym-unlisted-info")).toHaveTextContent(INFO);
    // The joined plain line is not drawn as well.
    expect(queryByText("Ronin BJJ  ·  155 lbs  ·  M")).toBeNull();
  });

  it("unlisted: the gym row is one accessible element, and the Info icon is hidden from screen readers", () => {
    const { getByTestId } = render(<ProfileHeader athlete={athlete} gymName="Ronin BJJ" gymStatus="unlisted" />);
    const row = getByTestId("profile-gym-meta");
    expect(row.props.accessible).toBe(true);
    expect(row.props.accessibilityLabel).toBe("Ronin BJJ, not listed yet, 155 lbs, M");
    const info = getByTestId("profile-gym-unlisted-info");
    const iconWrap = info.children[0] as unknown as { props: Record<string, unknown> };
    expect(iconWrap.props.accessibilityElementsHidden).toBe(true);
    expect(iconWrap.props.importantForAccessibility).toBe("no-hide-descendants");
  });

  it("unlisted with no weight or gender: the label is the gym and the tag only", () => {
    const { getByTestId } = render(
      <ProfileHeader athlete={{ ...athlete, current_weight: null, gender: null }} gymName="Ronin BJJ" gymStatus="unlisted" />,
    );
    expect(getByTestId("profile-gym-meta").props.accessibilityLabel).toBe("Ronin BJJ, not listed yet");
  });

  it("unlisted with no weight or gender: the tag and info line, no dangling separator", () => {
    const { getByTestId, queryByText } = render(
      <ProfileHeader athlete={{ ...athlete, current_weight: null, gender: null }} gymName="Ronin BJJ" gymStatus="unlisted" />,
    );
    expect(getByTestId("profile-gym-not-listed")).toBeTruthy();
    expect(queryByText(/^·/)).toBeNull();
    // The No-Gi / Sub-Only fallback is for a profile with no meta at all.
    expect(queryByText("No-Gi")).toBeNull();
  });

  it.each(["active", "merged", "inactive", null])("status %s: plain meta line, no tag, no info line", (status) => {
    const { getByText, queryByText, queryByTestId } = render(
      <ProfileHeader athlete={athlete} gymName="Ronin BJJ" gymStatus={status} />,
    );
    expect(getByText("Ronin BJJ  ·  155 lbs  ·  M")).toBeTruthy();
    expect(queryByText(TAG)).toBeNull();
    expect(queryByText(INFO)).toBeNull();
    expect(queryByTestId("profile-gym-unlisted-info")).toBeNull();
  });

  it("no gym (free agent): no tag even with a stale unlisted status", () => {
    const { getByText, queryByText } = render(
      <ProfileHeader athlete={athlete} gymName={null} gymStatus="unlisted" />,
    );
    expect(getByText("155 lbs  ·  M")).toBeTruthy();
    expect(queryByText(TAG)).toBeNull();
  });

  it("no meta at all keeps the No-Gi / Sub-Only fallback", () => {
    const { getByText } = render(
      <ProfileHeader athlete={{ ...athlete, current_weight: null, gender: null }} gymName={null} />,
    );
    expect(getByText("No-Gi")).toBeTruthy();
  });
});
