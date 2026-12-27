/** The post's text opens the reel as the cover does; names still open profiles. */
import { fireEvent, render } from "@testing-library/react-native";
import { FeedPostCard } from "@/components/home/feed/feed-post-card";
import { homePost } from "../../support/home-feed";

const hidden = { includeHiddenElements: true };
const post = homePost({ id: "a", athletes: ["me", "pablo"], relation: "own", delta: 18, method: "Armbar" });

function setup() {
  const onOpen = jest.fn();
  const onOpenAthlete = jest.fn();
  const s = render(
    <FeedPostCard
      post={post}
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
  fireEvent.press(s.getByRole("link", { name: "Pablo Hurtado, athlete profile" }));
  expect(onOpenAthlete).toHaveBeenCalledWith("pablo");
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
  expect(s.getByRole("link", { name: "Pablo Hurtado, athlete profile" })).toBeTruthy();
});
