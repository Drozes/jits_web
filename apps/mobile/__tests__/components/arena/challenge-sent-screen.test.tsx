/**
 * The timekeeper-mode sent challenge as a pushed screen (P-TKS-01 frame 1,
 * PM-TKS-64, ACCEPTANCE F01.1-a to F01.1-f): the frame's strings by deck id
 * (or the shipped source the deck names), the VS plate without a rating,
 * the pre-pick list, the full-width Cancel challenge, and the screen leaving
 * on its own when the challenge ends, never over a match that was entered.
 *
 * Source: apps/mobile/components/arena/challenge-sent-screen.tsx
 */
import * as React from "react";
import { act, fireEvent, render, within } from "@testing-library/react-native";

jest.mock("react-native-reanimated", () => require("react-native-reanimated/mock"));
jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy({}, { get: (_t: Record<string, unknown>, prop: string) => (prop === "__esModule" ? true : stub) });
});
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
// Integration: the screen clears the status bar (a notch's top inset).
const mockInsets = { top: 47, bottom: 34, left: 0, right: 0 };
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => mockInsets }));

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn(() => true);
jest.mock("expo-router", () => ({ useRouter: () => ({ back: mockBack, replace: mockReplace, canGoBack: mockCanGoBack, push: jest.fn() }) }));

let mockFocused = true;
jest.mock("@/lib/navigation/use-screen-focused", () => ({ useScreenFocused: () => mockFocused }));

type Outgoing = { challengeId: string; opponentId: string; opponentName: string; createdAt?: string; expiresAt?: string } | null;
let mockOutgoing: Outgoing = null;
let mockInMatch = false;
const mockCancel = jest.fn(() => Promise.resolve());
jest.mock("@/lib/arena/arena-store", () => ({
  useArenaState: () => ({ outgoing: mockOutgoing, isBusy: false }),
  isInArenaMatch: () => mockInMatch,
  arenaActions: { cancelOutgoing: () => mockCancel() },
}));

jest.mock("@/components/arena/pre-pick-list", () => {
  const { Text } = require("react-native");
  return {
    PrePickList: ({ challengeId, opponentName }: { challengeId: string; opponentName: string }) => (
      <Text testID="mock-pre-pick-list">{`${challengeId}|${opponentName}`}</Text>
    ),
  };
});

import { ChallengeSentScreen, SENT_SCREEN_CLOSE_MS } from "@/components/arena/challenge-sent-screen";
import { CANCEL_CHALLENGE, waitingForText } from "@/components/arena/arena-plates";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { ARENA_HREF } from "@/lib/arena/constants";
import { StyleSheet } from "react-native";
import { typeStep } from "@/lib/typography";

const NOW = Date.parse("2026-12-05T12:00:00.000Z");
const ME = { id: "me-1", displayName: "Marco Reyes" };
const SENT: Outgoing = {
  challengeId: "ch-1",
  opponentId: "opp-1",
  opponentName: "Dayo Okafor",
  createdAt: new Date(NOW - 48_000).toISOString(),
  expiresAt: new Date(NOW + 552_000).toISOString(),
};

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  mockOutgoing = SENT;
  mockInMatch = false;
  mockFocused = true;
  mockBack.mockClear();
  mockReplace.mockClear();
  mockCanGoBack.mockImplementation(() => true);
  mockCancel.mockClear();
});
afterEach(() => jest.useRealTimers());

describe("frame 1: the sent challenge, pushed", () => {
  it("clears the status bar: the top bar sits under the top inset, as on the face-off (integration)", () => {
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    const style = s.getByTestId("challenge-sent-scroll").props.contentContainerStyle;
    expect(style.paddingTop).toBe(mockInsets.top + 8);
    expect(style.paddingBottom).toBe(16 + mockInsets.bottom);
  });

  it("item 7: the title is an accessible header View carrying the testID and the label; the Text inside is unchanged", () => {
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    const title = s.getByTestId("challenge-sent-title");
    expect(title.type).toBe("View");
    expect(title.props).toMatchObject({ accessible: true, accessibilityRole: "header", accessibilityLabel: waitingForText("D. Okafor") });
    // No layout change: the wrapper adds no style, and the line keeps its font and size.
    expect(title.props.style).toBeUndefined();
    const text = within(title).getByTestId("challenge-sent-title-text");
    expect(text.type).toBe("Text");
    expect(text.props.className).toBe("font-heading");
    expect(Object.assign({}, ...[text.props.style].flat(3).filter(Boolean))).toMatchObject({ fontSize: typeStep("title-l").fontSize });
    // Negative: the header role moved to the wrapper; the Text no longer claims one of its own.
    expect(text.props.accessibilityRole).toBeUndefined();
    expect(s.getAllByRole("header")).toHaveLength(1);
  });

  it("draws the top bar, the kicker with its countdown, the title, the plate, the list and Cancel challenge", () => {
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    expect(s.getByTestId("challenge-sent-top-label")).toHaveTextContent(C["TKS-002"]);
    expect(s.getByTestId("challenge-sent-back").props.accessibilityLabel).toBe(C["TKS-A001"]);
    expect(s.getByTestId("challenge-sent-back")).toHaveTextContent(C["TKS-001"]);
    expect(s.getByTestId("challenge-sent-kicker")).toHaveTextContent(C["TKS-003"]);
    expect(s.getByTestId("challenge-sent-left")).toHaveTextContent(/^\d+:\d{2} LEFT$/);
    expect(s.getByTestId("challenge-sent-title")).toHaveTextContent(waitingForText("D. Okafor"));
    expect(s.getByLabelText(C["TKS-A002"]({ athleteA: "M. Reyes", athleteB: "D. Okafor" }))).toBeTruthy();
    expect(s.getByTestId("challenge-sent-plate-left-name")).toBeTruthy();
    expect(s.getByTestId("mock-pre-pick-list")).toHaveTextContent("ch-1|Dayo Okafor");
    expect(s.getByTestId("challenge-sent-cancel")).toHaveTextContent(CANCEL_CHALLENGE);
    // No rating on the plate or anywhere (X-02).
    expect(s.queryByText(/ELO|UNRATED/)).toBeNull();
  });

  it("Cancel challenge cancels the outgoing challenge", async () => {
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    fireEvent.press(s.getByTestId("challenge-sent-cancel"));
    await act(async () => undefined);
    expect(mockCancel).toHaveBeenCalledTimes(1);
  });

  it("the back control returns to the Arena", () => {
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    fireEvent.press(s.getByTestId("challenge-sent-back"));
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});

describe("the challenge ended", () => {
  it("leaves by itself, after a short wait, while on top and no match was entered", () => {
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    mockOutgoing = null;
    s.rerender(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    expect(mockBack).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(SENT_SCREEN_CLOSE_MS);
    });
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it("never pops a match that was entered over it (accepted: the match's exit dismisses to the tabs)", () => {
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    mockOutgoing = null;
    mockInMatch = true;
    s.rerender(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    act(() => {
      jest.advanceTimersByTime(SENT_SCREEN_CLOSE_MS * 3);
    });
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("never leaves while another screen is on top of it", () => {
    mockFocused = false;
    mockOutgoing = null;
    render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    act(() => {
      jest.advanceTimersByTime(SENT_SCREEN_CLOSE_MS * 3);
    });
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("a different pending challenge is not this screen's: it draws nothing of it", () => {
    mockOutgoing = { ...SENT!, challengeId: "ch-2" };
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    expect(s.queryByTestId("mock-pre-pick-list")).toBeNull();
  });
});

describe("always a way back (holistic review NOTE-2)", () => {
  it("a cold or stale link (nothing under it, no challenge of this id): the top bar is drawn, and the screen replaces itself with the Arena tab", () => {
    mockCanGoBack.mockImplementation(() => false);
    mockOutgoing = null;
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    expect(s.getByTestId("challenge-sent-top-label")).toHaveTextContent(C["TKS-002"]);
    expect(s.getByTestId("challenge-sent-back").props.accessibilityLabel).toBe(C["TKS-A001"]);
    expect(s.queryByTestId("mock-pre-pick-list")).toBeNull();
    expect(StyleSheet.flatten(s.getByTestId("challenge-sent-screen").props.style)).toMatchObject({ paddingTop: mockInsets.top + 8 });
    act(() => {
      jest.advanceTimersByTime(SENT_SCREEN_CLOSE_MS);
    });
    expect(mockReplace).toHaveBeenCalledWith(ARENA_HREF);
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("the back control with nothing under it replaces the screen with the Arena tab", () => {
    mockCanGoBack.mockImplementation(() => false);
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    fireEvent.press(s.getByTestId("challenge-sent-back"));
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith(ARENA_HREF);
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("the top bar's back works on the ended screen too, before it leaves by itself", () => {
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    mockOutgoing = null;
    s.rerender(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    fireEvent.press(s.getByTestId("challenge-sent-back"));
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("negative: with a back stack it pops, never replaces (the in-app push)", () => {
    const s = render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    mockOutgoing = null;
    s.rerender(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    act(() => {
      jest.advanceTimersByTime(SENT_SCREEN_CLOSE_MS);
    });
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("negative: nothing under it but a match entered over it: no replace", () => {
    mockCanGoBack.mockImplementation(() => false);
    mockOutgoing = null;
    mockInMatch = true;
    render(<ChallengeSentScreen challengeId="ch-1" me={ME} />);
    act(() => {
      jest.advanceTimersByTime(SENT_SCREEN_CLOSE_MS * 3);
    });
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
  });
});
