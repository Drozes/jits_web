/**
 * `useHighlightRating().closeSheet` (Android back in the reel viewer,
 * jits-19w7.1) and the viewer's improve sheet registering it on
 * `hardwareBackPress` while open.
 */
import * as React from "react";
import { BackHandler } from "react-native";
import { act, render, renderHook } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "sb" } }));
jest.mock("@/components/ui/toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
const mockSubmit = jest.fn();
const mockRegenerate = jest.fn();
jest.mock("@jits/shared/api/highlights", () => ({
  submitHighlightFeedback: (...a: unknown[]) => mockSubmit(...a),
  regenerateHighlight: (...a: unknown[]) => mockRegenerate(...a),
}));
// The sheet itself is gorhom; only its wiring matters here.
jest.mock("@/components/match-detail/highlight/highlight-feedback-sheet", () => ({ HighlightFeedbackSheet: () => null }));
jest.mock("@/components/match-detail/highlight/highlight-feedback-form", () => ({ HighlightFeedbackForm: () => null }));

import { useHighlightRating, type UseHighlightRatingResult } from "@/lib/highlight/use-highlight-rating";
import { ViewerImproveSheet } from "@/components/highlight-viewer/viewer-improve-sheet";

type BackListener = () => boolean | null | undefined;

function captureBack() {
  const listeners: BackListener[] = [];
  const spy = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_e, fn) => {
    listeners.push(fn);
    return {
      remove: () => {
        const i = listeners.indexOf(fn);
        if (i >= 0) listeners.splice(i, 1);
      },
    };
  });
  return { listeners, spy };
}

beforeEach(() => {
  mockSubmit.mockReset().mockResolvedValue({ ok: true, data: null });
  mockRegenerate.mockReset();
});

afterEach(() => jest.restoreAllMocks());

describe("useHighlightRating closeSheet", () => {
  it("closes an open sheet as a swipe would", () => {
    const { result } = renderHook(() => useHighlightRating("h1", 1, jest.fn()));
    act(() => result.current.openImprove());
    expect(result.current.sheetOpen).toBe(true);
    act(() => result.current.closeSheet());
    expect(result.current.sheetOpen).toBe(false);
  });

  it("is ignored while a submit runs", async () => {
    let finish: (v: unknown) => void = () => {};
    mockSubmit.mockReturnValue(new Promise((r) => (finish = r)));
    const { result } = renderHook(() => useHighlightRating("h1", 1, jest.fn()));
    act(() => result.current.openImprove());
    act(() => result.current.submit("sent", { rating: 1, chips: [], freeText: null }));
    act(() => result.current.closeSheet());
    expect(result.current.sheetOpen).toBe(true);
    await act(async () => finish({ ok: true, data: null }));
  });
});

describe("ViewerImproveSheet", () => {
  function fb(over: Partial<UseHighlightRatingResult>): UseHighlightRatingResult {
    return {
      rating: null,
      sheet: null,
      sheetOpen: false,
      busy: null,
      sheetError: null,
      thumbsUp: jest.fn(),
      thumbsDown: jest.fn(),
      openImprove: jest.fn(),
      submit: jest.fn(),
      onSheetClosed: jest.fn(),
      closeSheet: jest.fn(),
      ...over,
    };
  }

  it("Android back closes the open sheet and is consumed; nothing is registered while closed", () => {
    const { listeners } = captureBack();
    const closed = fb({});
    const { rerender, unmount } = render(<ViewerImproveSheet fb={closed} progress={{} as never} />);
    expect(listeners).toHaveLength(0);
    const open = fb({ sheetOpen: true });
    rerender(<ViewerImproveSheet fb={open} progress={{} as never} />);
    expect(listeners).toHaveLength(1);
    expect(listeners[0]()).toBe(true);
    expect(open.closeSheet).toHaveBeenCalledTimes(1);
    rerender(<ViewerImproveSheet fb={fb({})} progress={{} as never} />);
    expect(listeners).toHaveLength(0);
    unmount();
  });
});
