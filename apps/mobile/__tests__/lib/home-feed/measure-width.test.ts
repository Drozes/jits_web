/** The real measure behind the day heading's short date. */
import { measureWidth } from "@/lib/home-feed/measure-width";

type Callback = (x: number, y: number, width: number, height: number) => void;

it("hands over the node's width before it returns, calling measure on the node", () => {
  const node = {
    width: 343,
    measure(callback: Callback) {
      callback(0, 0, this.width, 24);
    },
  };
  const onWidth = jest.fn();
  measureWidth(node, onWidth);
  expect(onWidth.mock.calls).toEqual([[343]]);
});

it.each([
  ["a view not laid out", { measure: (callback: Callback) => callback(0, 0, 0, 0) }],
  ["a node that cannot be measured", {}],
  ["no node", null],
])("says nothing for %s", (_name, node) => {
  const onWidth = jest.fn();
  measureWidth(node, onWidth);
  expect(onWidth).not.toHaveBeenCalled();
});
