/**
 * The native spikes (slice N, `tks-handoff/NATIVE-SPIKES.md`) are inert in a
 * release bundle. The route requires `dev-spikes/native/` only under
 * `__DEV__`, in a conditional expression Metro folds before it collects
 * dependencies, so a release bundle holds neither the spike code nor its
 * `expo-av` import (the `expo export` grep in NATIVE-SPIKES.md is the bundle
 * proof; this file pins the release behaviour and the source shape, and
 * `native-spikes-route-dev.test.tsx` is the dev control).
 *
 * `__DEV__` is set to false BEFORE the route module is first required, which
 * is what Metro's inlining does; each test file has its own module registry.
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
const mockReplace = jest.fn();
let mockCanGoBack = true;
jest.mock("expo-router", () => {
  const R = require("react");
  return {
    useRouter: () => ({ back: mockBack, replace: mockReplace, canGoBack: () => mockCanGoBack }),
    useFocusEffect: (cb: () => void) => R.useEffect(cb, [cb]),
  };
});

let mockScreenLoads = 0;
jest.mock("@/dev-spikes/native/native-spikes-screen", () => {
  mockScreenLoads += 1;
  return { NativeSpikesScreen: () => null };
});

const g = globalThis as unknown as { __DEV__: boolean };
const realDev = g.__DEV__;
g.__DEV__ = false;
const Route = (require("@/app/(app)/settings/native-spikes") as { default: React.ComponentType }).default;
g.__DEV__ = realDev;

const ROOT = path.join(__dirname, "..", "..");

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : sources(full);
    return /\.(ts|tsx|js|jsx)$/.test(e.name) ? [full] : [];
  });
}

beforeEach(() => {
  mockBack.mockClear();
  mockReplace.mockClear();
  mockCanGoBack = true;
});

describe("native spikes route in a release build (slice N)", () => {
  it("never loads the spike module", () => {
    expect(mockScreenLoads).toBe(0);
  });

  it("leaves the route at once", () => {
    render(<Route />);
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockScreenLoads).toBe(0);
  });

  it("with nothing below, replaces onto Home", () => {
    mockCanGoBack = false;
    render(<Route />);
    expect(mockReplace).toHaveBeenCalledWith("/");
  });
});

describe("native spikes source shape", () => {
  it("the one require sits in a `__DEV__ ?` conditional expression (the form Metro folds away)", () => {
    const src = fs.readFileSync(path.join(ROOT, "app/(app)/settings/native-spikes.tsx"), "utf8");
    const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code).toMatch(/=\s*__DEV__\s*\?\s*\(require\("@\/dev-spikes\/native\/native-spikes-screen"\)/);
    expect(code.match(/require\(/g)).toHaveLength(1);
    expect(code).not.toMatch(/^\s*import[^;]*dev-spikes/m);
  });

  it("nothing else in app/, components/ or lib/ reaches dev-spikes/", () => {
    const offenders = ["app", "components", "lib"]
      .flatMap((d) => sources(path.join(ROOT, d)))
      .filter((f) => /dev-spikes/.test(fs.readFileSync(f, "utf8")))
      .map((f) => path.relative(ROOT, f));
    expect(offenders).toEqual(["app/(app)/settings/native-spikes.tsx"]);
  });

  it("expo-av is imported only by the spike's candidate players", () => {
    const offenders = ["app", "components", "lib", "dev-spikes", "hooks", "modules"]
      .flatMap((d) => sources(path.join(ROOT, d)))
      .filter((f) => /from\s+["']expo-av["']|require\(["']expo-av["']\)/.test(fs.readFileSync(f, "utf8")))
      .map((f) => path.relative(ROOT, f));
    expect(offenders).toEqual(["dev-spikes/native/cue-players.ts"]);
  });
});
