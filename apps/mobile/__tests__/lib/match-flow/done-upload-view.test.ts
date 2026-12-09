/**
 * The done screen's film rules (board P-TKS-07 frames 7, 8, 8b, 9; spike
 * SPIKE-SIM-TIMEKEEPER open question 3) and the was-live-going-in read
 * (plan 5.4, frame 8b). Exhaustive tables.
 */
import { renderHook } from "@testing-library/react-native";

const mockIntent = { live: false, seq: 0, decided: false, explicit: false };
jest.mock("@/lib/arena/arena-store", () => ({ useLiveIntent: () => mockIntent }));

import { doneAsksFirst, doneIsPrimary, doneUploadView, type DoneUploadView } from "@/lib/match-flow/done-upload-view";
import { useWasLiveGoingIn } from "@/lib/match-flow/use-was-live-going-in";

type Entry = Parameters<typeof doneUploadView>[0];

describe("doneUploadView", () => {
  it.each<[string, Entry, boolean, DoneUploadView]>([
    ["no entry (nothing recorded here)", null, false, { kind: "none" }],
    ["no entry, background binary", null, true, { kind: "none" }],
    ["pending: a recording that produced no file never leaves it", { status: "pending", progress: null }, false, { kind: "none" }],
    ["pending, background binary", { status: "pending", progress: null }, true, { kind: "none" }],
    ["uploading, today's binary", { status: "uploading", progress: 0.64 }, false, { kind: "uploading", pct: 64, background: false }],
    ["uploading, background binary", { status: "uploading", progress: 0.64 }, true, { kind: "uploading", pct: 64, background: true }],
    ["uploading before the first byte", { status: "uploading", progress: null }, false, { kind: "uploading", pct: 0, background: false }],
    ["uploading, rounded", { status: "uploading", progress: 0.005 }, false, { kind: "uploading", pct: 1, background: false }],
    ["uploading, clamped above", { status: "uploading", progress: 1.4 }, false, { kind: "uploading", pct: 100, background: false }],
    ["uploading, clamped below", { status: "uploading", progress: -0.2 }, false, { kind: "uploading", pct: 0, background: false }],
    ["uploading, not a number", { status: "uploading", progress: Number.NaN }, false, { kind: "uploading", pct: 0, background: false }],
    ["uploaded", { status: "uploaded", progress: 1 }, false, { kind: "up" }],
    ["uploaded, background binary", { status: "uploaded", progress: 1 }, true, { kind: "up" }],
    ["paused", { status: "paused", progress: 0.4 }, false, { kind: "attention" }],
    ["failed", { status: "error", progress: 0.4 }, true, { kind: "attention" }],
  ])("%s", (_name, entry, background, expected) => {
    expect(doneUploadView(entry, background)).toEqual(expected);
  });
});

describe("doneUploadView while the recorder is still finishing the clip (review r1 m-3)", () => {
  it.each<[string, Entry, boolean, DoneUploadView]>([
    ["pending, recorder finishing: film coming at 0%", { status: "pending", progress: null }, false, { kind: "uploading", pct: 0, background: false }],
    ["pending, recorder finishing, background binary", { status: "pending", progress: null }, true, { kind: "uploading", pct: 0, background: true }],
    ["uploading, recorder finishing: unchanged", { status: "uploading", progress: 0.3 }, false, { kind: "uploading", pct: 30, background: false }],
    ["no entry, recorder finishing: nothing (no upload attempt here)", null, false, { kind: "none" }],
  ])("%s", (_name, entry, background, expected) => {
    expect(doneUploadView(entry, background, true)).toEqual(expected);
  });

  it("negative: the same pending entry once the recorder is done is no film (spike question 3)", () => {
    expect(doneUploadView({ status: "pending", progress: null }, false, false)).toEqual({ kind: "none" });
  });
});

describe("Done: primary, and whether it asks first (frame 8)", () => {
  it.each<[string, DoneUploadView, boolean, boolean]>([
    ["nothing on its way", { kind: "none" }, true, false],
    ["uploading in today's binary: a secondary that asks", { kind: "uploading", pct: 10, background: false }, false, true],
    ["uploading in the background: the primary, safe at any time (frame 9)", { kind: "uploading", pct: 10, background: true }, true, false],
    ["up (frame 8b)", { kind: "up" }, true, false],
    ["paused or failed", { kind: "attention" }, true, false],
  ])("%s", (_name, view, primary, asks) => {
    expect(doneIsPrimary(view)).toBe(primary);
    expect(doneAsksFirst(view)).toBe(asks);
  });
});

describe("useWasLiveGoingIn (the decided live intent the match exit restores from)", () => {
  it.each<[string, Partial<typeof mockIntent>, boolean]>([
    ["chose live", { decided: true, live: true }, true],
    ["chose offline", { decided: true, live: false }, false],
    ["no choice this run", { decided: false, live: false }, false],
    ["undecided with a stale live flag", { decided: false, live: true }, false],
  ])("%s", (_name, intent, expected) => {
    Object.assign(mockIntent, { live: false, seq: 1, decided: false, explicit: false }, intent);
    expect(renderHook(() => useWasLiveGoingIn()).result.current).toBe(expected);
  });
});
