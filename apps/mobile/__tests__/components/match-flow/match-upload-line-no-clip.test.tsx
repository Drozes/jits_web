/**
 * Slice E, SLICE-D request 5 (D-5): a `pending` upload entry whose recorder
 * is idle or in error is a recording that produced no clip, so the line under
 * End / Result / Confirm shows nothing. While the recorder is still
 * recording, stopping or uploading, `pending` stays the "preparing" line.
 * (match-upload-line.test.tsx is Foundation's and is not edited.)
 */
let mockRecorderState = "idle";
jest.mock("@/components/match-flow/match-recorder-context", () => ({
  useMatchRecorder: () => ({ state: mockRecorderState, error: null }),
}));
jest.mock("@/lib/video/use-upload-actions", () => {
  const actual = jest.requireActual("@/lib/video/use-upload-actions");
  return { ...actual, useUploadActions: () => ({ retry: jest.fn(), discard: jest.fn() }) };
});

import * as React from "react";
import { act, render } from "@testing-library/react-native";
import { MatchUploadLine } from "@/components/match-flow/match-upload-line";
import { resetMatchUploadStore, setMatchUpload } from "@/lib/video/match-upload-store";

beforeEach(() => {
  mockRecorderState = "idle";
  resetMatchUploadStore();
});

describe("MatchUploadLine, a recording that produced no clip (D-5)", () => {
  it.each(["idle", "error"])("pending with the recorder %s: no line at all", (state) => {
    mockRecorderState = state;
    act(() => {
      setMatchUpload("m1", { status: "pending" });
    });
    expect(render(<MatchUploadLine matchId="m1" />).queryByTestId("match-upload-line")).toBeNull();
  });

  it.each(["recording", "stopping", "uploading"])("negative: pending with the recorder %s is still film on its way", (state) => {
    mockRecorderState = state;
    act(() => {
      setMatchUpload("m1", { status: "pending" });
    });
    const s = render(<MatchUploadLine matchId="m1" />);
    expect(s.getByTestId("match-upload-line")).toBeTruthy();
    expect(s.getByText("YOUR ANGLE: PREPARING UPLOAD")).toBeTruthy();
  });

  it("negative: an uploading or failed entry still shows with the recorder idle", () => {
    act(() => {
      setMatchUpload("m1", { status: "uploading", progress: 0.3 });
    });
    const up = render(<MatchUploadLine matchId="m1" />);
    expect(up.getByText("30%")).toBeTruthy();
    act(() => {
      setMatchUpload("m2", { status: "error", errorClass: "offline", error: "x" });
    });
    expect(render(<MatchUploadLine matchId="m2" />).getByTestId("match-upload-line")).toBeTruthy();
  });
});
