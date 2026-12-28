/**
 * "Today" moves on at midnight although nothing else redraws the heading, and
 * the date is chosen before the first paint.
 */
import * as React from "react";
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

// `render` flushes every effect, so the order says which kind measured: a
// layout effect runs before any passive effect, and only then is the short date
// on the first painted frame.
it("measures in the layout phase, before the first paint", () => {
  const order: string[] = [];
  mockMeasureWidth.mockImplementation(() => order.push("measure"));
  function Passive() {
    React.useEffect(() => void order.push("passive"), []);
    return null;
  }
  render(
    <>
      <Passive />
      <DayHeading session={homePost({ id: "a", day: "2025-09-30" }).session} />
    </>,
  );
  expect(order.slice(0, 3)).toEqual(["measure", "measure", "passive"]);
});

it("turns Today into Yesterday at local midnight", async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 19, 23, 59, 0) });
  const s = render(<DayHeading session={homePost({ id: "a" }).session} />);
  expect(s.getByText("Today")).toBeTruthy();
  await act(async () => void jest.advanceTimersByTime(61_000));
  expect(s.getByText("Yesterday")).toBeTruthy();
});
