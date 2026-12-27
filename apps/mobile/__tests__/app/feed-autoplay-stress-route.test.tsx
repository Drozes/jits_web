/**
 * The autoplay stress screen is inert in a release bundle: the route requires
 * `dev-stress/` only under `__DEV__`, in a conditional expression Metro folds
 * before it collects dependencies (same shape as the native spikes route).
 */
import * as React from "react";
import { render } from "@testing-library/react-native";

declare const __dirname: string;
const fs = require("fs") as {
  readFileSync: (p: string, enc: string) => string;
  readdirSync: (p: string, o: { withFileTypes: true }) => { name: string; isDirectory(): boolean }[];
};
const path = require("path") as { join: (...p: string[]) => string; relative: (a: string, b: string) => string };

const mockBack = jest.fn();
jest.mock("expo-router", () => {
  const R = require("react");
  return {
    useRouter: () => ({ back: mockBack, replace: jest.fn(), canGoBack: () => true }),
    useFocusEffect: (cb: () => void) => R.useEffect(cb, [cb]),
  };
});

let mockScreenLoads = 0;
jest.mock("@/dev-stress/feed-autoplay-stress-screen", () => {
  mockScreenLoads += 1;
  return { FeedAutoplayStressScreen: () => null };
});

const g = globalThis as unknown as { __DEV__: boolean };
const realDev = g.__DEV__;
g.__DEV__ = false;
const Route = (require("@/app/(app)/settings/feed-autoplay-stress") as { default: React.ComponentType }).default;
g.__DEV__ = realDev;

const ROOT = path.join(__dirname, "..", "..");
const ROUTE = "app/(app)/settings/feed-autoplay-stress.tsx";

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : sources(full);
    return /\.(ts|tsx|js|jsx)$/.test(e.name) ? [full] : [];
  });
}

it("never loads the screen in a release build, and leaves at once", () => {
  render(<Route />);
  expect(mockScreenLoads).toBe(0);
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it("requires the screen only inside a `__DEV__ ?` conditional expression", () => {
  const src = fs.readFileSync(path.join(ROOT, ROUTE), "utf8");
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  expect(code).toMatch(/=\s*__DEV__\s*\?\s*\(require\("@\/dev-stress\/feed-autoplay-stress-screen"\)/);
  expect(code.match(/require\(/g)).toHaveLength(1);
  expect(code).not.toMatch(/^\s*import[^;]*dev-stress\//m);
});

it("nothing else in app/, components/ or lib/ reaches dev-stress/", () => {
  const offenders = ["app", "components", "lib"]
    .flatMap((d) => sources(path.join(ROOT, d)))
    .filter((f) => /dev-stress\//.test(fs.readFileSync(f, "utf8")))
    .map((f) => path.relative(ROOT, f));
  expect(offenders).toEqual([ROUTE]);
});
