/**
 * The VS plate, its seat footer and formatLbs (CONTRACT.md part 2 section
 * 6.1; Foundation, frozen props): short names, the weight line only when a
 * weight is given (one decimal always, PM-TKS-38), the tag, the rating slot
 * only when filled (never in timekeeper mode, X-02), readiness, and the seat
 * footer's three marks, AWAY and NOT READY distinct (X-03).
 */
import * as React from "react";
import { render, within } from "@testing-library/react-native";
import { formatLbs, VsPlate, VsPlateSeatFooter } from "@/components/match-flow/faceoff/vs-plate";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";

const ME = { athleteId: "me", displayName: "Marco Reyes" };
const OPP = { athleteId: "opp", displayName: "Dayo Okafor" };

describe("formatLbs", () => {
  it.each([
    [173, "173.0"],
    [172.5, "172.5"],
    [171.44, "171.4"],
    [171.45, "171.5"],
    [127.04999, "127.0"],
  ])("%s lbs reads %s", (lbs, text) => {
    expect(formatLbs(lbs)).toBe(text);
  });
});

describe("VsPlate", () => {
  it("draws the short names, the weights with one decimal, the tag and the readiness", () => {
    const screen = render(
      <VsPlate
        size="big"
        left={{ ...ME, weightLbs: 172.5, readiness: "not_ready" }}
        right={{ ...OPP, weightLbs: 171, tag: "OPPONENT", readiness: "ready" }}
      />,
    );
    expect(screen.getByTestId("vs-plate-left-name").props.children).toBe("M. Reyes");
    expect(screen.getByTestId("vs-plate-right-name").props.children).toBe("D. Okafor");
    expect(screen.getByTestId("vs-plate-left-weight").props.children).toBe("172.5 LBS");
    expect(screen.getByTestId("vs-plate-right-weight").props.children).toBe("171.0 LBS");
    expect(screen.getByTestId("vs-plate-right-tag").props.children).toBe("OPPONENT");
    expect(screen.getByTestId("vs-plate-left-readiness").props.accessibilityLabel).toBe("NOT READY");
    expect(screen.getByTestId("vs-plate-right-readiness").props.accessibilityLabel).toBe("READY");
    // The VS is decoration: hidden from screen readers.
    screen.getByText("VS", { includeHiddenElements: true });
  });

  it("draws no weight line, tag, rating or readiness it was not given, and -- LBS for a null weight", () => {
    const screen = render(<VsPlate size="compact" left={{ ...ME, weightLbs: null }} right={OPP} />);
    expect(screen.getByTestId("vs-plate-left-weight").props.children).toBe("-- LBS");
    expect(screen.queryByTestId("vs-plate-right-weight")).toBeNull();
    expect(screen.queryByTestId("vs-plate-right-tag")).toBeNull();
    expect(screen.queryByTestId("vs-plate-left-rating")).toBeNull();
    expect(screen.queryByTestId("vs-plate-left-readiness")).toBeNull();
  });

  it("fills the rating slot only when given one (PM-TKS-24)", () => {
    const screen = render(<VsPlate size="big" left={{ ...ME, rating: { elo: 1512 } }} right={{ ...OPP, rating: { elo: null } }} />);
    expect(screen.getByTestId("vs-plate-left-rating").props.children).toBe("ELO 1512");
    expect(screen.getByTestId("vs-plate-right-rating").props.children).toBe("UNRATED");
  });

  it("places the footer inside the plate, under both athletes", () => {
    const screen = render(
      <VsPlate size="big" left={ME} right={OPP} footer={<VsPlateSeatFooter timekeeperName="Jo Cruz" state="ready" />} testID="plate" />,
    );
    within(screen.getByTestId("plate")).getByTestId("vs-plate-seat");
  });
});

describe("the red your-side rule (orchestrator ruling on REVIEW-FOUNDATION-r1 N8)", () => {
  it("marks the left side only when the viewer is one of the two athletes", () => {
    expect(render(<VsPlate size="big" left={ME} right={OPP} viewerIsAthlete />).getByTestId("vs-plate-your-side")).toBeTruthy();
  });

  it("marks no side on the asked person's or the timekeeper's phone (the default)", () => {
    expect(render(<VsPlate size="compact" left={ME} right={OPP} />).queryByTestId("vs-plate-your-side")).toBeNull();
  });
});

describe("VsPlateSeatFooter", () => {
  it.each([
    ["ready", "READY", "Timed by Jo Cruz, ready"],
    ["not_ready", "NOT READY", "Timed by Jo Cruz, not ready"],
    ["away", "AWAY", "Timed by Jo Cruz, away"],
  ] as const)("%s: the mark and the group label", (state, words, label) => {
    const screen = render(<VsPlateSeatFooter timekeeperName="Jo Cruz" state={state} />);
    expect(screen.getByTestId("vs-plate-seat").props.accessibilityLabel).toBe(label);
    expect(screen.getByTestId("vs-plate-seat-mark").props.accessibilityLabel).toBe(words);
    expect(screen.getByTestId("vs-plate-seat-name").props.children).toBe("J. CRUZ");
  });

  it.each([
    ["ready", C["TK-K4"], C["TKS-A040"]],
    ["not_ready", C["TK-K3"], C["TKS-A034"]],
    ["away", C["TKS-163"], C["TKS-A042"]],
  ] as const)("PM-TKS-88 m-1: %s reads its words, the TIMED BY label and the group label from the deck", (state, words, label) => {
    const screen = render(<VsPlateSeatFooter timekeeperName="Jo Cruz" state={state} />);
    expect(screen.getByTestId("vs-plate-seat-mark").props.accessibilityLabel).toBe(words);
    expect(screen.getByTestId("vs-plate-seat").props.accessibilityLabel).toBe(label({ timekeeper: "Jo Cruz" }));
    screen.getByText(C["TKS-133"]);
    // Negative: the other marks' words never show for this state.
    for (const other of [C["TK-K4"], C["TK-K3"], C["TKS-163"]].filter((w) => w !== words)) {
      expect(screen.queryByText(other)).toBeNull();
    }
  });

  it("AWAY and NOT READY carry different marks (a ring and a dot), never only a colour (X-03)", () => {
    const dotOf = (state: "away" | "not_ready") => {
      const mark = render(<VsPlateSeatFooter timekeeperName="Jo Cruz" state={state} />).getByTestId("vs-plate-seat-mark");
      const dot = (mark.children[0] as unknown as { props: { style: Record<string, unknown> } }).props.style;
      return { fill: dot.backgroundColor ?? null, ring: dot.borderWidth ?? 0 };
    };
    const away = dotOf("away");
    const notReady = dotOf("not_ready");
    expect(away.ring).toBe(1);
    expect(away.fill).toBeNull();
    expect(notReady.ring).toBe(0);
    expect(notReady.fill).not.toBeNull();
  });
});
