/**
 * The highlight viewer route (jits-s6mi.4, Flat Stories jits-19w7.2):
 * registered as a Stack.Screen in the signed-in stack beside `video/[id]`,
 * presented as a transparent modal with no native animation and no native
 * swipe-back (S25), reads `id` and a validated `source`, picks lane or
 * single-reel mode, and every link into it is built one way.
 */
import * as React from "react";
import { render } from "@testing-library/react-native";

declare const __dirname: string;
const fs = require("fs") as { existsSync: (p: string) => boolean; readdirSync: (p: string) => string[]; readFileSync: (p: string, e: string) => string };
const path = require("path") as { join: (...parts: string[]) => string };

const captured: { name: string; options?: Record<string, unknown> }[] = [];
let mockParams: Record<string, string | undefined> = {};

jest.mock("expo-router", () => {
  const Screen = (props: { name: string; options?: Record<string, unknown> }) => {
    captured.push(props);
    return null;
  };
  const Stack = (props: { children: React.ReactNode }) => {
    const R = require("react");
    return R.createElement(R.Fragment, null, props.children);
  };
  Stack.Screen = Screen;
  return { Stack, useLocalSearchParams: () => mockParams, useSegments: () => ["(app)", "(tabs)"] };
});
jest.mock("@/lib/theme/use-theme", () => ({ useThemedTokens: () => ({}) }));
jest.mock("@/lib/arena/arena-bootstrap", () => ({ ArenaBootstrap: () => null }));
jest.mock("@/components/notifications/bell-bootstrap", () => ({ BellBootstrap: () => null }));
jest.mock("@/lib/moderation/moderation-bootstrap", () => ({ ModerationBootstrap: () => null }));
jest.mock("@/lib/video/capture-bitrate-bootstrap", () => ({ CaptureBitrateBootstrap: () => null }));
// The route's own sheet provider: a marker context, so a test can tell the
// viewer rendered inside it (a native modal sits above the root provider).
jest.mock("@gorhom/bottom-sheet", () => {
  const R = require("react");
  const { View } = require("react-native");
  const Ctx = R.createContext(false);
  return {
    __SheetHostContext: Ctx,
    BottomSheetModalProvider: (p: { children: React.ReactNode }) =>
      R.createElement(Ctx.Provider, { value: true }, R.createElement(View, { testID: "route-sheet-provider" }, p.children)),
  };
});
const mockViewer = jest.fn((_p: unknown) => null);
jest.mock("@/components/highlight-viewer/transition/viewer-shell", () => ({
  ViewerShell: (p: unknown) => mockViewer(p),
}));

import AppLayout from "@/app/(app)/_layout";
import HighlightViewerRoute from "@/app/(app)/highlight/[id]";
import { highlightHref, parseHighlightSource } from "@/lib/highlight/discovery";
import { __resetReelSessionsForTests, createReelSession } from "@/lib/highlight/reel-viewer-session";
import type { ReelItem } from "@/lib/highlight/reel-types";

const APP_DIR = path.join(__dirname, "..", "..", "app", "(app)");

describe("highlight viewer route", () => {
  it("is registered in the (app) Stack right after video/[id] as a transparent modal: no header, no native animation, no swipe-back (S25)", () => {
    captured.length = 0;
    render(<AppLayout />);
    const names = captured.map((s) => s.name);
    expect(names).toContain("highlight/[id]");
    expect(names.indexOf("highlight/[id]")).toBe(names.indexOf("video/[id]") + 1);
    expect(captured.find((s) => s.name === "highlight/[id]")?.options).toEqual({
      headerShown: false,
      presentation: "transparentModal",
      animation: "none",
      gestureEnabled: false,
      contentStyle: { backgroundColor: "transparent" },
    });
  });

  it("lives at app/(app)/highlight/[id].tsx (pushed over the tabs, not a tab)", () => {
    expect(fs.existsSync(path.join(APP_DIR, "highlight", "[id].tsx"))).toBe(true);
    expect(fs.readdirSync(path.join(APP_DIR, "(tabs)"))).not.toContain("highlight");
  });

  it.each([
    ["push", "push"],
    ["bell", "bell"],
    ["home", "home"],
    ["profile", "profile"],
    ["match_detail", "match_detail"],
    ["summary", "summary"],
    [undefined, "match_detail"],
    ["evil", "match_detail"],
  ])("passes id and source %s -> %s", (raw, expected) => {
    mockParams = { id: "h1", source: raw };
    mockViewer.mockClear();
    render(<HighlightViewerRoute />);
    expect(mockViewer).toHaveBeenCalledWith({ mode: { kind: "single", highlightId: "h1", source: expected } });
  });

  it("a lane link with a live session opens lane mode over that session", () => {
    __resetReelSessionsForTests();
    const item = { highlightId: "h1", version: 1 } as ReelItem;
    const session = createReelSession({ items: [item], startIndex: 0, lane: "home", originRect: { x: 1, y: 2, width: 104, height: 185 } });
    mockParams = { id: "h1", source: "home", lane: "home", session: session!.token };
    mockViewer.mockClear();
    render(<HighlightViewerRoute />);
    expect(mockViewer).toHaveBeenCalledWith({ mode: { kind: "lane", session } });
  });

  it("a lane link whose session is gone falls back to single-reel mode, still reporting its lane", () => {
    __resetReelSessionsForTests();
    mockParams = { id: "h1", source: "matches", lane: "matches", session: "gone" };
    mockViewer.mockClear();
    render(<HighlightViewerRoute />);
    expect(mockViewer).toHaveBeenCalledWith({ mode: { kind: "single", highlightId: "h1", source: "matches" } });
  });

  it("PM-TKS-82: arrival=share is handed to the viewer, and only that exact value", () => {
    mockParams = { id: "h1", source: "push", arrival: "share" };
    mockViewer.mockClear();
    render(<HighlightViewerRoute />);
    expect(mockViewer).toHaveBeenCalledWith({ mode: { kind: "single", highlightId: "h1", source: "push", arrivalShare: true } });
    for (const arrival of ["", "other", "SHARE"]) {
      mockParams = { id: "h1", source: "push", arrival };
      mockViewer.mockClear();
      render(<HighlightViewerRoute />);
      expect(mockViewer).toHaveBeenCalledWith({ mode: { kind: "single", highlightId: "h1", source: "push" } });
    }
  });

  it("hosts its own BottomSheetModalProvider around the viewer, so viewer sheets open inside the transparent modal, not behind it", () => {
    const { __SheetHostContext } = jest.requireMock("@gorhom/bottom-sheet") as { __SheetHostContext: React.Context<boolean> };
    let insideProvider: boolean | null = null;
    mockViewer.mockImplementationOnce(() => {
      // Called while the mocked ViewerShell renders, so the hook is legal.
      insideProvider = React.useContext(__SheetHostContext);
      return null;
    });
    mockParams = { id: "h1", source: "home" };
    const { getByTestId } = render(<HighlightViewerRoute />);
    expect(getByTestId("route-sheet-provider")).toBeTruthy();
    expect(insideProvider).toBe(true);
  });

  it("parseHighlightSource takes the first of a repeated param", () => {
    expect(parseHighlightSource(["profile", "push"])).toBe("profile");
  });

  it("highlightHref builds /highlight/<id>?source=<tag> and encodes the id", () => {
    expect(highlightHref("h1", "profile")).toBe("/highlight/h1?source=profile");
    expect(highlightHref("a/b", "home")).toBe("/highlight/a%2Fb?source=home");
  });
});

describe("component size rules (jits_web CLAUDE.md)", () => {
  const dir = path.join(__dirname, "..", "..", "components", "highlight-viewer");
  const lines = (p: string) => fs.readFileSync(p, "utf8").split("\n").length;

  it.each(fs.readdirSync(dir).filter((f) => f.endsWith(".tsx")))("%s is under 80 lines", (file) => {
    expect(lines(path.join(dir, file))).toBeLessThanOrEqual(80);
  });

  it("the route stays small", () => {
    expect(lines(path.join(APP_DIR, "highlight", "[id].tsx"))).toBeLessThan(200);
  });
});
