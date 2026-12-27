/**
 * "Today" moves on at midnight although nothing else redraws the heading, and
 * the date is chosen before the first paint.
 */
import { act, render } from "@testing-library/react-native";
import { DayHeading } from "@/components/home/feed/day-heading";
import { homePost } from "../../support/home-feed";

const mockMeasureWidth = jest.fn();
jest.mock("@/lib/home-feed/measure-width", () => ({
  measureWidth: (...a: unknown[]) => mockMeasureWidth(...a),
}));

afterEach(() => {
  jest.useRealTimers();
  mockMeasureWidth.mockReset();
});

it("shows the short date on its first paint where the long one does not fit", () => {
  // As Fabric does: the widths are known inside the layout effect.
  mockMeasureWidth.mockImplementation((node: { props: { testID?: string } }, onWidth: (w: number) => void) =>
    onWidth(node.props.testID === "home-session-date-measure" ? 371 : 343),
  );
  // No layout event is ever fired.
  const s = render(<DayHeading session={homePost({ id: "a", day: "2025-09-30" }).session} />);
  expect(s.getByText("Tue, Sep 30, 2025")).toBeTruthy();
});

it("turns Today into Yesterday at local midnight", async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 19, 23, 59, 0) });
  const s = render(<DayHeading session={homePost({ id: "a" }).session} />);
  expect(s.getByText("Today")).toBeTruthy();
  await act(async () => void jest.advanceTimersByTime(61_000));
  expect(s.getByText("Yesterday")).toBeTruthy();
});
