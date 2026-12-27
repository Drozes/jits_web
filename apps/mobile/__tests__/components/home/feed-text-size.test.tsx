/**
 * The new Home at large text: where its text stops growing, what gives way
 * first, which edges it draws, and where the "new highlights" button sits.
 * Jest lays nothing out, so sizes are handed to `onLayout`.
 */
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { StyleSheet } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";

let mockFontScale = 1;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 667, scale: 2, fontScale: mockFontScale }),
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));

import { DayHeading } from "@/components/home/feed/day-heading";
import { FeedPostCard, FeedPostGone } from "@/components/home/feed/feed-post-card";
import { FeedEmpty, FeedFooter } from "@/components/home/feed/feed-states";
import { NewHighlightsButton } from "@/components/home/feed/new-highlights-button";
import { dayHeading } from "@/lib/home-feed/copy";
import {
  dayHeadingHeight,
  FEED_MAX_FONT_SCALE,
  NEW_HIGHLIGHTS_MAX_FONT_SCALE,
  newHighlightsTop,
} from "@/lib/home-feed/layout";
import { STRIP_MAX_FONT_SCALE } from "@/lib/home-mat/layout";
import { TEXT_STEPS } from "@/lib/typography";
import { homePost } from "../../support/home-feed";

beforeEach(() => {
  mockFontScale = 1;
  jest.useFakeTimers({ now: new Date(2026, 11, 27, 12, 0, 0) });
});
afterEach(() => jest.useRealTimers());

type Node = ReturnType<ReturnType<typeof render>["getByTestId"]>;
const noop = () => {};
const session = (over: Parameters<typeof homePost>[0] = { id: "a" }) => homePost(over).session;
const style = (node: { props: { style?: unknown } }) => (StyleSheet.flatten(node.props.style as never) ?? {}) as Record<string, unknown>;
const hidden = { includeHiddenElements: true };

it("stops the feed's text where the strip's stops", () => {
  expect(FEED_MAX_FONT_SCALE).toBe(STRIP_MAX_FONT_SCALE);
});

it.each([
  ["day heading", <DayHeading key="h" session={session()} />],
  [
    "post card",
    <FeedPostCard
      key="c"
      post={homePost({ id: "a", athletes: ["me", "pablo"], relation: "friend", delta: 18 })}
      posterUrl={null}
      unseen
      hidden={false}
      onOpen={noop}
      onOpenAthlete={noop}
      registerNode={noop}
      registerMedia={() => noop}
      onHeight={noop}
      onPosterError={noop}
      onPosterLoad={() => undefined}
    />,
  ],
  ["removed post", <FeedPostGone key="g" postId="a" height={300} />],
  ["empty feed", <FeedEmpty key="e" failed={false} scope="for_you" hasGym onRetry={noop} onShowForYou={noop} />],
  ["failed page", <FeedFooter key="f" hasPosts hasMore loadingMore={false} failed onRetry={noop} />],
  ["end of feed", <FeedFooter key="d" hasPosts hasMore={false} loadingMore={false} failed={false} onRetry={noop} />],
  ["new highlights button", <NewHighlightsButton key="n" count={1} onPress={noop} />],
])("caps every line of the %s", (_name, element) => {
  const { UNSAFE_root } = render(element);
  const texts = UNSAFE_root.findAll((n: Node) => (n.type as unknown) === "Text");
  expect(texts.length).toBeGreaterThan(0);
  for (const t of texts) expect(t.props.maxFontSizeMultiplier).toBeLessThanOrEqual(FEED_MAX_FONT_SCALE);
});

describe("the date", () => {
  const measured = (day: string, room: number, natural: number) => {
    const s = render(<DayHeading session={session({ id: "a", day })} />);
    fireEvent(s.getByTestId("home-session-date"), "layout", { nativeEvent: { layout: { width: room } } });
    fireEvent(s.getByTestId("home-session-date-measure", hidden), "layout", {
      nativeEvent: { layout: { width: natural } },
    });
    return s;
  };
  const shown = (s: ReturnType<typeof render>) => {
    const node = s.getByTestId("home-session-date");
    return node.findAll((n: Node) => (n.type as unknown) === "Text")[0].props.children as string;
  };

  it("has a short form", () => {
    expect(dayHeading("2026-12-19", new Date(), "short")).toBe("Sat, Dec 19");
    expect(dayHeading("2025-12-19", new Date(), "short")).toBe("Fri, Dec 19, 2025");
    expect(dayHeading("2026-12-27", new Date(), "short")).toBe("Today");
  });

  it("stays long where it fits on the line", () => {
    expect(shown(measured("2026-12-19", 343, 313))).toBe("Saturday, December 19");
  });

  it("takes the short form where the long one does not fit, still on one line", () => {
    const s = measured("2026-09-30", 343, 371);
    expect(shown(s)).toBe("Wed, Sep 30");
    expect(s.getByText("Wed, Sep 30").props.numberOfLines).toBe(1);
    // VoiceOver keeps the long date.
    expect(s.getByLabelText(/^Wednesday, September 30\./)).toBeTruthy();
  });

  it("measures nothing for Today", () => {
    const s = render(<DayHeading session={session({ id: "a", day: "2026-12-27" })} />);
    expect(s.queryByTestId("home-session-date-measure", hidden)).toBeNull();
  });
});

describe("the session line", () => {
  it("cuts the gym name and never the count", () => {
    const s = render(<DayHeading session={session({ id: "a", gym: "A Very Long Gym Name", highlights: 13 })} />);
    const gym = s.getByTestId("home-session-gym");
    const count = s.getByTestId("home-session-count");
    expect(gym.props.children).toBe("A Very Long Gym Name");
    expect(style(gym).flexShrink).toBe(1);
    expect(gym.props.numberOfLines).toBe(1);
    expect(count.props.children).toBe("13 highlights");
    expect(style(count).flexShrink).toBe(0);
    expect(count.props.numberOfLines).toBe(1);
  });

  it("parts the two with a dot and the same gap on both sides, not a comma a cut name would leave floating", () => {
    const s = render(<DayHeading session={session({ id: "a", gym: "A Very Long Gym Name", highlights: 13 })} />);
    const dot = s.getByTestId("home-session-dot", hidden);
    expect(dot.props.children).toBe("\u00b7");
    expect(style(dot).flexShrink).toBe(0);
    expect(style(dot.parent!.parent!).columnGap).toBe(6);
    // VoiceOver still hears one sentence with a comma.
    expect(s.getByLabelText(/\. A Very Long Gym Name, 13 highlights$/)).toBeTruthy();
  });

  it("is the count alone with no gym", () => {
    const s = render(<DayHeading session={session({ id: "a", gym: null, highlights: 2 })} />);
    expect(s.queryByTestId("home-session-gym")).toBeNull();
    expect(s.queryByTestId("home-session-dot", hidden)).toBeNull();
    expect(s.getByTestId("home-session-count").props.children).toBe("2 highlights");
  });
});

it("draws a rule under the day heading and no other edge", () => {
  const rule = style(render(<DayHeading session={session()} />).getByTestId("home-session-rule"));
  expect(rule.borderBottomWidth).toBe(1);
  expect(rule.borderBottomColor).toBeTruthy();
  for (const edge of ["borderWidth", "borderTopWidth", "borderLeftWidth", "borderRightWidth"]) {
    expect(rule[edge]).toBeUndefined();
  }
});

it("has no one-edge border classed `border-hairline` in the new Home, which draws all four", () => {
  const root = join(__dirname, "../../../components/home");
  const bad: string[] = [];
  for (const dir of ["feed", "mat-strip"]) {
    for (const file of readdirSync(join(root, dir))) {
      readFileSync(join(root, dir, file), "utf8")
        .split("\n")
        .forEach((line, i) => {
          const classes = line.split(/[\s"'`{}()?:,]+/);
          if (classes.includes("border-hairline") && classes.some((c) => /^border-[trblxy](-|$)/.test(c))) {
            bad.push(`${dir}/${file}:${i + 1}`);
          }
        });
    }
  }
  expect(bad).toEqual([]);
});

it("sets the two faces side by side with a gap, neither over the other", () => {
  const s = render(
    <FeedPostCard
      post={homePost({ id: "a" })}
      posterUrl={null}
      unseen={false}
      hidden={false}
      onOpen={noop}
      onOpenAthlete={noop}
      registerNode={noop}
      registerMedia={() => noop}
      onHeight={noop}
      onPosterError={noop}
      onPosterLoad={() => undefined}
    />,
  );
  const faces = s.getByTestId("home-post-faces", hidden);
  expect(style(faces)).toMatchObject({ flexDirection: "row" });
  expect(style(faces).gap as number).toBeGreaterThan(0);
  const margins: [string, unknown][] = faces
    .findAll((n: Node) => (n.type as unknown) === "View")
    .flatMap((n: Node) => Object.entries(style(n)).filter(([key]) => /^margin/.test(key)));
  expect(margins.filter(([, value]) => (value as number) < 0)).toEqual([]);
});

it("stops the button's text before the feed's, so two digits stay clear of the NEW mark", () => {
  mockFontScale = 3.1;
  const s = render(<NewHighlightsButton count={88} onPress={noop} />);
  expect(NEW_HIGHLIGHTS_MAX_FONT_SCALE).toBe(1.3);
  expect(s.getByText("88 new highlights").props.maxFontSizeMultiplier).toBe(1.3);
});

describe.each([0.82, 1, 1.4, 3.1])("the new highlights button at text size %s", (fontScale) => {
  it("starts under the stuck day heading and keeps its 44 pt", () => {
    mockFontScale = fontScale;
    const s = render(<NewHighlightsButton count={1} onPress={noop} />);
    const top = style(s.getByTestId("home-new-highlights-slot")).top as number;
    expect(top).toBe(newHighlightsTop(fontScale));
    const scale = Math.min(fontScale, FEED_MAX_FONT_SCALE);
    const heading = 12 + (TEXT_STEPS["title-l"].lineHeight + TEXT_STEPS.body.lineHeight) * scale + 2 + 8 + 1;
    expect(dayHeadingHeight(fontScale)).toBeCloseTo(heading);
    expect(top).toBeGreaterThan(heading);
    expect(
      s.UNSAFE_root.findAll((n: Node) => (n.type as unknown) === "View").some((n: Node) => style(n).minHeight === 44),
    ).toBe(true);
  });
});
