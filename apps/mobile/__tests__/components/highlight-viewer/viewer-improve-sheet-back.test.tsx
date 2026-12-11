/**
 * The reel viewer's improve sheet and Android back (jits-19w7.1, jits-mafl.2
 * M7): the back belongs to the FormSheet that `HighlightFeedbackSheet` is
 * (`useSheetBackHandler`, covered in use-sheet-back-handler.test.tsx), so the
 * viewer wrapper registers no `hardwareBackPress` of its own (a second one
 * would close the sheet by state, around the mid-present fix of jits-mafl.2.1)
 * and hands the sheet its open, busy and close wiring.
 */
import * as React from "react";
import { BackHandler } from "react-native";
import { render } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "sb" } }));
jest.mock("@/components/ui/toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
const mockSubmit = jest.fn();
const mockRegenerate = jest.fn();
jest.mock("@jits/shared/api/highlights", () => ({
  submitHighlightFeedback: (...a: unknown[]) => mockSubmit(...a),
  regenerateHighlight: (...a: unknown[]) => mockRegenerate(...a),
}));
// The sheet itself is gorhom; only its wiring matters here.
const mockSheetProps: Array<{ open: boolean; busy: boolean; onClosed: () => void }> = [];
jest.mock("@/components/match-detail/highlight/highlight-feedback-sheet", () => ({
  HighlightFeedbackSheet: (props: { open: boolean; busy: boolean; onClosed: () => void }) => {
    mockSheetProps.push(props);
    return null;
  },
}));
jest.mock("@/components/match-detail/highlight/highlight-feedback-form", () => ({ HighlightFeedbackForm: () => null }));

import type { UseHighlightRatingResult } from "@/lib/highlight/use-highlight-rating";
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
      ...over,
    };
  }

  it("registers no Android back of its own, open or closed (the FormSheet owns it)", () => {
    const { listeners } = captureBack();
    const { rerender, unmount } = render(<ViewerImproveSheet fb={fb({})} progress={{} as never} />);
    rerender(<ViewerImproveSheet fb={fb({ sheetOpen: true })} progress={{} as never} />);
    rerender(<ViewerImproveSheet fb={fb({ sheetOpen: true, busy: "sent" as never })} progress={{} as never} />);
    expect(listeners).toHaveLength(0);
    unmount();
  });

  it("hands the sheet its open, busy and close wiring", () => {
    mockSheetProps.length = 0;
    const open = fb({ sheetOpen: true, busy: "sent" as never });
    render(<ViewerImproveSheet fb={open} progress={{} as never} />);
    const last = mockSheetProps[mockSheetProps.length - 1];
    expect(last.open).toBe(true);
    expect(last.busy).toBe(true);
    expect(last.onClosed).toBe(open.onSheetClosed);
  });
});
