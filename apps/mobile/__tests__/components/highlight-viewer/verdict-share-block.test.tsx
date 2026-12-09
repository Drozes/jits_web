/**
 * Slice E, CONTRACT part 2 section 6.8 and D-3 (PM-TKS-62): the verdict's one
 * share slot. The block wraps the shipped highlight note and "Share match"
 * row and adds nothing of its own: the winner's payoff is the push and the
 * viewer's arrival bar (P-TKS-08 frame 2), so every outcome renders `shipped`
 * unchanged and the block never adds a Share control.
 */
import * as React from "react";
import { Text } from "react-native";
import { render } from "@testing-library/react-native";
import { VerdictShareBlock } from "@/components/highlight-viewer/verdict-share-block";

describe("VerdictShareBlock", () => {
  it.each([
    ["win", true],
    ["loss", false],
    ["draw", false],
    [null, false],
  ] as const)("outcome %s renders the shipped note and nothing else", (outcome, isWinner) => {
    const s = render(
      <VerdictShareBlock matchId="m1" outcome={outcome} isWinner={isWinner} shipped={<Text testID="shipped">note</Text>} />,
    );
    expect(s.getByTestId("shipped")).toBeTruthy();
    expect(s.queryByLabelText("Share to Instagram")).toBeNull();
    expect(s.toJSON()).toMatchObject({ type: "Text", children: ["note"] });
  });
});
