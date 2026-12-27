/** "Today" moves on at midnight although nothing else redraws the heading. */
import { act, render } from "@testing-library/react-native";
import { DayHeading } from "@/components/home/feed/day-heading";
import { homePost } from "../../support/home-feed";

afterEach(() => jest.useRealTimers());

it("turns Today into Yesterday at local midnight", async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 19, 23, 59, 0) });
  const s = render(<DayHeading session={homePost({ id: "a" }).session} />);
  expect(s.getByText("Today")).toBeTruthy();
  await act(async () => void jest.advanceTimersByTime(61_000));
  expect(s.getByText("Yesterday")).toBeTruthy();
});
