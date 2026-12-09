/**
 * Dev control for `native-spikes-route.test.tsx`: with `__DEV__` true (a
 * Debug build) the route loads and renders the spike screen, so the release
 * test cannot pass merely because the route is broken.
 */
import * as React from "react";
import { render } from "@testing-library/react-native";

const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockBack, replace: jest.fn(), canGoBack: () => true }),
  useFocusEffect: jest.fn(),
}));

let mockScreenLoads = 0;
jest.mock("@/dev-spikes/native/native-spikes-screen", () => {
  mockScreenLoads += 1;
  const { Text } = require("react-native");
  const R = require("react");
  return { NativeSpikesScreen: () => R.createElement(Text, { testID: "spike-screen" }, "spikes") };
});

const g = globalThis as unknown as { __DEV__: boolean };
const realDev = g.__DEV__;
g.__DEV__ = true;
const Route = (require("@/app/(app)/settings/native-spikes") as { default: React.ComponentType }).default;
g.__DEV__ = realDev;

it("a dev build loads and renders the spike screen", () => {
  expect(mockScreenLoads).toBe(1);
  const s = render(<Route />);
  expect(s.getByTestId("spike-screen")).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
});
