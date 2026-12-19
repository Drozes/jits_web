/**
 * PFA M-2: Avatar32, the list-row face. Every caller prints the name beside
 * it, so the face is decorative (one screen-reader stop per row, not two).
 * Also the match-detail opponent row draws it square like everywhere else.
 */
import * as React from "react";
import { Text, View } from "react-native";
import { render } from "@testing-library/react-native";

type HostNode = ReturnType<typeof render>["UNSAFE_root"];
import { Avatar32 } from "@/components/ui/elo-system/avatar-32";

jest.mock("@/lib/env", () => ({ env: { supabaseUrl: "https://example.supabase.co" } }));
jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  return {
    Image: (props: { testID?: string; source?: unknown }) => R.createElement(RN.View, { testID: props.testID, source: props.source }),
  };
});
jest.mock("lucide-react-native", () => ({ ChevronRight: () => null }));
jest.mock("@/lib/theme/use-theme", () => ({ useThemedTokens: () => ({ textSecondary: "#B4B8C1" }) }));

describe("Avatar32", () => {
  it("is hidden from screen readers so the row's name is the only stop", () => {
    const v = render(
      <View accessible accessibilityLabel="Dana Okafor">
        <Avatar32 name="Dana Okafor" photoUrl="dana/profile.jpg" />
        <Text>Dana Okafor</Text>
      </View>,
    );
    expect(v.queryByRole("image")).toBeNull();
    const hidden = v.UNSAFE_root.findAll((n: HostNode) => n.props.importantForAccessibility === "no-hide-descendants");
    expect(hidden.length).toBeGreaterThan(0);
    expect(hidden[0].props.accessibilityElementsHidden).toBe(true);
  });

  it("still wraps a caller's className in a clip box", () => {
    const v = render(<Avatar32 name="Dana Okafor" className="opacity-50" />);
    const clip = v.UNSAFE_root.findAll((n: HostNode) => typeof n.props.className === "string" && n.props.className.includes("overflow-hidden"));
    expect(clip.length).toBeGreaterThan(0);
  });
});

describe("OpponentLinkRow", () => {
  it("draws the opponent face square (no rounded clip)", () => {
    const { OpponentLinkRow } = require("@/components/match-detail/opponent-link-row") as typeof import("@/components/match-detail/opponent-link-row");
    const v = render(
      <OpponentLinkRow
        opponent={{ display_name: "Dana Okafor", profile_photo_url: null, current_elo: 1500 } as never}
        onPress={() => undefined}
      />,
    );
    const rounded = v.UNSAFE_root.findAll((n: HostNode) => typeof n.props.className === "string" && n.props.className.includes("rounded-full"));
    expect(rounded).toHaveLength(0);
    expect(v.getByLabelText("View Dana Okafor's profile")).toBeTruthy();
  });
});
