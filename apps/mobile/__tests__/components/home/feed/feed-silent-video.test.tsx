/** The card's video layer (specs/home-feed 5.4): only the playing card draws one. */
import { AccessibilityInfo } from "react-native";
import { act, render, screen } from "@testing-library/react-native";
import { FeedSilentVideo, HIDDEN_OPACITY } from "@/components/home/feed/feed-silent-video";
import { publishFeedPlayback, type FeedPlaybackEntry } from "@/lib/home-feed/autoplay/playback-store";
import { resetFakeVideo } from "../../../support/fake-expo-video";

jest.mock("expo-video", () => require("../../../support/fake-expo-video"));

const player = { id: 1 } as any;
let unbind: jest.Mock;
let controls: { bindView: jest.Mock; firstFrame: jest.Mock };

const entry = (over: Partial<FeedPlaybackEntry> = {}): FeedPlaybackEntry => ({
  postId: "a",
  player,
  epoch: 1,
  visible: false,
  controls,
  ...over,
});

const publish = (next: FeedPlaybackEntry | null) => act(() => publishFeedPlayback(next));

beforeEach(() => {
  resetFakeVideo();
  unbind = jest.fn();
  controls = { bindView: jest.fn(() => unbind), firstFrame: jest.fn() };
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
});

afterEach(() => publish(null));

const layer = () => screen.queryByTestId("feed-silent-video", { includeHiddenElements: true });
const video = () => screen.UNSAFE_queryByType(require("expo-video").VideoView);

it("draws nothing until this post holds the player", () => {
  render(<FeedSilentVideo postId="a" />);
  expect(layer()).toBeNull();
  publish(entry({ postId: "b" }));
  expect(layer()).toBeNull();
});

it("draws a silent cover video that takes no touches and no controls", () => {
  render(<FeedSilentVideo postId="a" />);
  publish(entry());
  expect(layer()!.props.pointerEvents).toBe("none");
  expect(layer()!.props.importantForAccessibility).toBe("no-hide-descendants");
  expect(video()!.props).toMatchObject({
    player,
    contentFit: "cover",
    nativeControls: false,
    allowsPictureInPicture: false,
    fullscreenOptions: { enable: false },
    allowsVideoFrameAnalysis: false,
    surfaceType: "textureView",
  });
  expect(controls.bindView).toHaveBeenCalledWith(player);
});

it("leaves the poster showing until it is revealed", () => {
  render(<FeedSilentVideo postId="a" />);
  publish(entry());
  const style = [layer()!.props.style].flat(3).reduce((all: object, s: object) => ({ ...all, ...s }), {});
  expect((style as { opacity?: number }).opacity).toBe(HIDDEN_OPACITY);
  expect(HIDDEN_OPACITY).toBeLessThan(0.02);
});

it("reports the first frame of the load it draws", () => {
  render(<FeedSilentVideo postId="a" />);
  publish(entry({ epoch: 7 }));
  act(() => video()!.props.onFirstFrameRender());
  expect(controls.firstFrame).toHaveBeenCalledWith(7);
});

it("remounts the view for a new load and unbinds when it loses the player", () => {
  render(<FeedSilentVideo postId="a" />);
  publish(entry());
  publish(entry({ visible: true }));
  expect(controls.bindView).toHaveBeenCalledTimes(1);
  publish(entry({ epoch: 2 }));
  expect(unbind).toHaveBeenCalledTimes(1);
  expect(controls.bindView).toHaveBeenCalledTimes(2);
  publish(null);
  expect(unbind).toHaveBeenCalledTimes(2);
  expect(layer()).toBeNull();
});

it("re-renders only the card gaining or losing playback", () => {
  const renders: Record<string, number> = { a: 0, b: 0, c: 0 };
  const { Profiler } = require("react");
  render(
    <>
      {["a", "b", "c"].map((id) => (
        <Profiler key={id} id={id} onRender={() => (renders[id] += 1)}>
          <FeedSilentVideo postId={id} />
        </Profiler>
      ))}
    </>,
  );
  publish(entry({ postId: "a" }));
  publish(entry({ postId: "a", visible: true }));
  const c = renders.c;
  publish(entry({ postId: "b", epoch: 2 }));
  expect(renders.c).toBe(c);
  expect(renders.a).toBeGreaterThan(1);
  expect(renders.b).toBeGreaterThan(1);
});
