/**
 * The cards at the top of the feed, with the list's real scroll rules
 * (specs/home-feed 5.3): held while the reader is fully past them, live while
 * any part is on screen.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { HomeTop, type HomeTopProps } from "@/components/home/feed/home-top";
import { useFeedScroll } from "@/lib/home-feed/use-feed-scroll";
import type { HomeFeed } from "@/lib/home-feed/use-home-feed";

jest.mock("@/lib/motion", () => ({ useReduceMotion: () => false }));
jest.mock("@/lib/home-feed/use-home-feed", () => ({ AT_TOP_OFFSET: 8 }));
jest.mock("@/components/dashboard/home-cards", () => {
  const R = require("react");
  const RN = require("react-native");
  return {
    HomeAlerts: ({ cards }: { cards: { activeMatch: unknown } }) =>
      cards.activeMatch ? R.createElement(RN.Text, null, "Resume your match") : null,
    HomeOffers: ({ cards }: { cards: { offerPractice: boolean; dismissPractice: () => void } }) =>
      cards.offerPractice
        ? R.createElement(RN.Text, { onPress: cards.dismissPractice }, "Not now")
        : null,
  };
});
const mockStrip = jest.fn((_props: { inviteAllowed?: boolean }) => null);
jest.mock("@/components/home/mat-strip/home-mat-strip", () => ({
  HomeMatStrip: (props: { inviteAllowed?: boolean }) => mockStrip(props),
}));

interface Data {
  match?: boolean;
  practice?: boolean;
}

function setup(initial: Data = {}) {
  const feed = { sections: [], setAtTop: jest.fn(), showNew: jest.fn() } as unknown as HomeFeed;
  let scroll!: ReturnType<typeof useFeedScroll>;
  let change!: (next: Data) => void;
  function Harness() {
    const [data, setData] = React.useState<Data>(initial);
    change = (next) => setData((d) => ({ ...d, ...next }));
    scroll = useFeedScroll(feed);
    const cards = {
      activeMatch: data.match ? { id: "m1" } : null,
      timekeepingMatch: null,
      offerPractice: !!data.practice,
      dismissPractice: () => change({ practice: false }),
      photoNudge: { visible: false },
      nudgeMatches: 0,
    };
    const props = { athlete: { id: "me" }, focused: true, nearbyAsk: false, scope: "for_you" };
    return (
      <HomeTop
        {...(props as unknown as HomeTopProps)}
        cards={cards as unknown as HomeTopProps["cards"]}
        onScope={() => {}}
        cardsHold={scroll.cardsHold}
      />
    );
  }
  const s = render(<Harness />);
  const measure = (testID: string, height: number) =>
    fireEvent(s.getByTestId(testID), "layout", { nativeEvent: { layout: { height, width: 390, x: 0, y: 0 } } });
  return {
    s,
    /** The cards' natural height, without the space above them. */
    block: (height: number) => measure("home-cards-block", height),
    strip: (height: number) => measure("home-strip-slot", height),
    scrollTo: (y: number) =>
      act(() => scroll.onScroll({ nativeEvent: { contentOffset: { x: 0, y } } } as never)),
    change: (next: Data) => act(() => change(next)),
    touch: () => fireEvent(s.getByTestId("home-cards"), "touchStart"),
    style: () => s.getByTestId("home-cards").props.style,
  };
}

const heldAt = (height: number) => ({ height, overflow: "hidden" });

it("removes a card on Not now near the top after the reader was past it", () => {
  const t = setup({ practice: true });
  t.strip(150);
  t.block(134);
  t.scrollTo(600);
  t.scrollTo(40);
  t.touch();
  fireEvent.press(t.s.getByText("Not now"));
  expect(t.s.queryByText("Not now")).toBeNull();
  t.block(0);
  expect(t.style()).toBeUndefined();
});

it("ends the hold on a touch inside the block, and not on crossing its edge", () => {
  const t = setup({ practice: true });
  t.strip(150);
  t.block(134);
  t.scrollTo(600);
  t.scrollTo(40);
  expect(t.style()).toEqual(heldAt(150));
  t.touch();
  expect(t.style()).toBeUndefined();
});

it("follows a self-loading banner that goes and comes back near the top", () => {
  const t = setup();
  t.strip(150);
  t.block(100);
  t.scrollTo(600);
  t.scrollTo(40);
  t.block(0);
  expect(t.style()).toBeUndefined();
  t.block(100);
  expect(t.style()).toBeUndefined();
});

it("shows a Resume card near the top when there was no card", () => {
  const t = setup();
  t.strip(150);
  t.block(0);
  t.scrollTo(40);
  t.change({ match: true });
  expect(t.s.getByText("Resume your match")).toBeTruthy();
  expect(t.style()).toBeUndefined();
});

it("shows a Resume card after coming back up to the strip with no card", () => {
  const t = setup();
  t.strip(150);
  t.block(0);
  t.scrollTo(600);
  t.scrollTo(40);
  t.change({ match: true });
  expect(t.s.getByText("Resume your match")).toBeTruthy();
});

it("changes neither height nor content while the reader is past the block", () => {
  const t = setup({ practice: true });
  t.strip(150);
  t.block(134);
  for (const y of [600, 150]) {
    t.scrollTo(y);
    t.change({ match: true });
    t.block(250);
    t.change({ practice: false });
    t.block(100);
    expect(t.style()).toEqual(heldAt(150));
    expect(t.s.getByText("Not now")).toBeTruthy();
    expect(t.s.queryByText("Resume your match")).toBeNull();
  }
  // Back over the edge alone moves nothing; the next change is taken up.
  t.scrollTo(40);
  expect(t.style()).toEqual(heldAt(150));
  t.change({ practice: true });
  expect(t.style()).toBeUndefined();
  expect(t.s.getByText("Resume your match")).toBeTruthy();
});

it("takes up a held change at the top, at its new height", () => {
  const t = setup({ practice: true });
  t.strip(80);
  t.block(134);
  t.scrollTo(600);
  t.change({ practice: false });
  t.block(0);
  t.scrollTo(0);
  expect(t.style()).toBeUndefined();
  expect(t.s.queryByText("Not now")).toBeNull();
  // The strip's edge now stands for the block that went.
  t.scrollTo(100);
  expect(t.style()).toEqual(heldAt(0));
});

// specs/home-feed 5.2: the strip offers an invite by the rule the card follows.
it.each([
  ["nothing needs the athlete", {}, true],
  ["a match waits to be resumed", { match: true }, false],
  ["the practice offer shows", { practice: true }, false],
])("tells the strip whether it may offer an invite when %s", (_name, data: Data, allowed) => {
  setup(data);
  expect(mockStrip.mock.lastCall?.[0].inviteAllowed).toBe(allowed);
});
