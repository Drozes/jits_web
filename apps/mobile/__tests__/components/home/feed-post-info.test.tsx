/** The post's text opens the reel as the cover does; names still open profiles. */
import { StyleSheet } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { FeedPostCard } from "@/components/home/feed/feed-post-card";
import { __resetBlocksForTests } from "@/lib/moderation/block-store";
import { homePost } from "../../support/home-feed";
import type { HomePost } from "@jits/shared/api/home-feed";

const hidden = { includeHiddenElements: true };
const post = homePost({ id: "a", athletes: ["me", "nico"], relation: "own", delta: 18, method: "Armbar" });

const blocks = (ids: string[] = [], loaded = true) =>
  __resetBlocksForTests({ athleteId: "me", loaded, settled: true, ids: new Set(ids) });

beforeEach(() => blocks());

function setup(drawn: HomePost = post) {
  const onOpen = jest.fn();
  const onOpenAthlete = jest.fn();
  const s = render(
    <FeedPostCard
      post={drawn}
      posterUrl={null}
      unseen={false}
      hidden={false}
      onOpen={onOpen}
      onOpenAthlete={onOpenAthlete}
      registerNode={() => {}}
      registerMedia={() => () => {}}
      onHeight={() => {}}
      onPosterError={() => {}}
      onPosterLoad={() => undefined}
    />,
  );
  return { s, onOpen, onOpenAthlete };
}

it.each([
  ["the method line", (s: ReturnType<typeof render>) => s.getByText(/^Armbar/, hidden)],
  ["the rating change", (s: ReturnType<typeof render>) => s.getByTestId("home-post-delta-a", hidden)],
  ["the faces", (s: ReturnType<typeof render>) => s.getByTestId("home-post-faces", hidden)],
])("opens the reel from a tap on %s", (_name, find) => {
  const { s, onOpen, onOpenAthlete } = setup();
  fireEvent.press(find(s));
  expect(onOpen).toHaveBeenCalledWith(post);
  expect(onOpenAthlete).not.toHaveBeenCalled();
});

it("opens the profile, not the reel, from a name", () => {
  const { s, onOpen, onOpenAthlete } = setup();
  fireEvent.press(s.getByRole("link", { name: "Nico Ferrowick, athlete profile" }));
  expect(onOpenAthlete).toHaveBeenCalledWith("nico");
  expect(onOpen).not.toHaveBeenCalled();
});

it("is no VoiceOver stop of its own: the cover already says and does this", () => {
  const { s } = setup();
  expect(s.getByTestId("home-post-info-a").props.accessible).toBe(false);
});

it("takes no Android or keyboard focus, and leaves the names reachable", () => {
  const { s } = setup();
  const row = s.getByTestId("home-post-info-a");
  expect(row.props.focusable).toBe(false);
  // "no" hides the row alone; "no-hide-descendants" would take the links too.
  expect(row.props.importantForAccessibility).toBe("no");
  expect(s.getByRole("link", { name: "Nico Ferrowick, athlete profile" })).toBeTruthy();
});

/** The same post, the opponent sent with no legal names. */
const nameless = (of: HomePost): HomePost => ({
  ...of,
  athletes: of.athletes.map((a) => (a.isViewer ? a : { ...a, firstName: null, lastName: null })) as HomePost["athletes"],
});
const link = (s: ReturnType<typeof render>) => s.queryByRole("link", { name: "Nico Ferrowick, athlete profile" });
const drawnStyle = (s: ReturnType<typeof render>) => StyleSheet.flatten(s.getByText("Nico Ferrowick", hidden).props.style);

describe("an own post's opponent with no profile to open", () => {
  it("is plain text, the same look, no link and no screen reader stop", () => {
    const linked = setup().s;
    const look = drawnStyle(linked);
    linked.unmount();

    const { s, onOpen, onOpenAthlete } = setup(nameless(post));
    expect(link(s)).toBeNull();
    const name = s.getByText("Nico Ferrowick", hidden);
    expect(name.props.accessibilityElementsHidden).toBe(true);
    expect(name.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(name.props.accessible).toBe(false);
    expect(name.props.className).toBe("font-heading text-ink");
    expect(drawnStyle(s)).toEqual({ ...look, flexShrink: 1 });
    // A tap on it is a tap on the post's text.
    fireEvent.press(name);
    expect(onOpen).toHaveBeenCalled();
    expect(onOpenAthlete).not.toHaveBeenCalled();
  });

  it("stays a link when blocked: the profile opens, and Unblock is there", () => {
    blocks(["nico"]);
    expect(link(setup(nameless(post)).s)).toBeTruthy();
  });

  it("stays a link until the blocks have been read", () => {
    blocks([], false);
    const { s } = setup(nameless(post));
    expect(link(s)).toBeTruthy();
    act(() => blocks());
    expect(link(s)).toBeNull();
  });

  it.each([
    ["first", { firstName: "Nico" }],
    ["last", { lastName: "Ferrowick" }],
  ])("stays a link with only the %s name sent", (_which, sent) => {
    const one = nameless(post);
    const athletes = one.athletes.map((a) => (a.isViewer ? a : { ...a, ...sent })) as HomePost["athletes"];
    expect(link(setup({ ...one, athletes }).s)).toBeTruthy();
  });

  it("is only judged on the viewer's own post", () => {
    const other = homePost({ id: "a", athletes: ["kit", "nico"] });
    const { s } = setup(nameless(other));
    expect(s.getByRole("link", { name: "Kit Vale, athlete profile" })).toBeTruthy();
    expect(link(s)).toBeTruthy();
  });
});
