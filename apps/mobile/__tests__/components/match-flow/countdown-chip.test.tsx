/**
 * The countdown chip family on the server's clock (CONTRACT.md part 2
 * section 6.2): `CountdownChip` counts down to a server instant through the
 * one helper, which every state read feeds (`noteStateServerNow`); TK-W1's
 * DeadlineChip and TK-D9's TimeoutChip render it with their shipped props.
 */
import * as React from "react";
import { act, render } from "@testing-library/react-native";

jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});

import { CountdownChip } from "@/components/match-flow/faceoff/countdown-chip";
import { DeadlineChip } from "@/components/match-flow/crew/deadline-chip";
import { TimeoutChip } from "@/components/match-flow/faceoff/timeout-chip";
import { noteStateServerNow, serverNow } from "@/components/match-flow/crew/use-seconds-left";

const NOW = Date.parse("2026-12-05T12:00:00.000Z");
const at = (s: number) => new Date(NOW + s * 1000).toISOString();
const text = (s: number) => `IN ${s}`;
const a11y = (s: number) => `In ${s} seconds`;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => jest.useRealTimers());

describe("CountdownChip", () => {
  it("counts whole seconds down to the instant, once a second, and speaks a11y", () => {
    const screen = render(<CountdownChip at={at(90)} text={text} a11y={a11y} testID="c" />);
    expect(screen.getByTestId("c-text").props.children).toBe("IN 90");
    expect(screen.getByTestId("c").props.accessibilityLabel).toBe("In 90 seconds");
    act(() => {
      jest.advanceTimersByTime(1_000);
    });
    expect(screen.getByTestId("c-text").props.children).toBe("IN 89");
  });

  it("renders nothing without an instant, and nothing before showFromS", () => {
    expect(render(<CountdownChip at={null} text={text} a11y={a11y} testID="c" />).queryByTestId("c")).toBeNull();
    const screen = render(<CountdownChip at={at(200)} text={text} a11y={a11y} showFromS={180} testID="c" />);
    expect(screen.queryByTestId("c")).toBeNull();
    act(() => {
      jest.advanceTimersByTime(20_000);
    });
    expect(screen.getByTestId("c-text").props.children).toBe("IN 180");
  });

  it("emphasises at emphasisFromS and under: bold text and the full rule, still", () => {
    const screen = render(<CountdownChip at={at(121)} text={text} a11y={a11y} emphasisFromS={120} icon="timer" testID="c" />);
    expect(screen.getByTestId("c-text").props.className).toBe("font-mono");
    act(() => {
      jest.advanceTimersByTime(1_000);
    });
    expect(screen.getByTestId("c-text").props.className).toBe("font-mono-bold");
  });

  it("counts on the server's clock: a state read's server_now moves every chip", () => {
    // The device is 30 s ahead of the server: the server says 11:59:30 at the read's midpoint.
    noteStateServerNow(new Date(NOW - 30_000).toISOString(), NOW - 100, NOW + 100);
    expect(Math.round((Date.now() - serverNow()) / 1000)).toBe(30);
    const screen = render(<CountdownChip at={at(60)} text={text} a11y={a11y} testID="c" />);
    expect(screen.getByTestId("c-text").props.children).toBe("IN 90");
  });

  it("ignores a read without server_now or with a bad round trip", () => {
    const before = serverNow();
    noteStateServerNow(null, NOW, NOW + 10);
    noteStateServerNow(new Date(NOW).toISOString(), NOW + 10, NOW);
    expect(serverNow()).toBe(before);
  });
});

describe("the shipped chips render it with their props", () => {
  it("DeadlineChip: TK-W1 with the timer icon and the 2:00 emphasis", () => {
    const screen = render(<DeadlineChip deadlineAt={new Date(serverNow() + 300_000).toISOString()} />);
    expect(screen.getByTestId("crew-deadline-text").props.children).toBe("CANCELS IN 5:00");
    expect(screen.getByTestId("crew-deadline").props.accessibilityRole).toBe("timer");
    screen.getByTestId("icon-Timer");
  });

  it("TimeoutChip: TK-D9", () => {
    const screen = render(<TimeoutChip timeoutAt={new Date(serverNow() + 179_000).toISOString()} />);
    expect(screen.getByTestId("timeout-chip-text").props.children).toBe("NO CONTEST IN 2:59");
    expect(screen.getByTestId("timeout-chip").props.accessibilityLabel).toBe("Match ends as no contest in 2 minutes 59 seconds");
  });
});
