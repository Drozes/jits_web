/**
 * The film save control's outcome toasts (owner demo 2026-12-09): with Photos access denied the film went to the
 * share sheet, and a toast offers Settings for next time (a tap opens Settings); the other outcomes are unchanged.
 * The save itself is `film-save.test.tsx`'s; here `useFilmSave` reports a chosen outcome on press.
 */
import * as React from "react";
import { Linking } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockOutcome: { current: string } = { current: "saved" };
jest.mock("@/lib/highlight-share", () => {
  const actual = jest.requireActual("@/lib/highlight-share/film-save");
  return {
    FILM_DOWNLOAD_ENABLED: true,
    FILM_SAVE_COPY: actual.FILM_SAVE_COPY,
    filmSaveProgressLabel: actual.filmSaveProgressLabel,
    useFilmSave: (_id: string, onDone: (o: string) => void) => ({ saving: false, progress: null, save: () => onDone(mockOutcome.current) }),
  };
});

import { toast } from "@/components/ui/toast";
import { FilmSaveButton } from "@/components/match-detail/film-save-button";
import { FILM_SAVE_COPY } from "@/lib/highlight-share/film-save";

beforeEach(() => jest.clearAllMocks());

it.each([["media", "player-save"], ["plate", "film-save-V1"]] as const)(
  "%s: Photos access denied, the film was shared: a toast offers Settings, and a tap opens Settings",
  (variant, testID) => {
    const settings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    mockOutcome.current = "shared";
    const s = render(<FilmSaveButton videoId="V1" participant variant={variant} testID={testID} />);
    fireEvent.press(s.getByTestId(testID));
    expect(toast.info).toHaveBeenCalledWith(expect.objectContaining({ text1: FILM_SAVE_COPY.settingsTitle, description: FILM_SAVE_COPY.settingsHint }));
    const shown = (toast.info as jest.Mock).mock.calls[0][0] as { onPress: () => void };
    shown.onPress();
    expect(settings).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();
  },
);

it.each([
  ["saved", "success", FILM_SAVE_COPY.saved],
  ["permission", "error", FILM_SAVE_COPY.permission],
  ["failed", "error", FILM_SAVE_COPY.failed],
] as const)("negative: %s keeps its shipped toast, with no Settings offer", (outcome, kind, text) => {
  mockOutcome.current = outcome;
  const s = render(<FilmSaveButton videoId="V1" participant />);
  fireEvent.press(s.getByTestId("player-save"));
  expect(toast[kind]).toHaveBeenCalledWith(text);
  expect(toast.info).not.toHaveBeenCalled();
});

it("the new lines have no em dash and no exclamation mark", () => {
  for (const line of [FILM_SAVE_COPY.shareTitle, FILM_SAVE_COPY.settingsTitle, FILM_SAVE_COPY.settingsHint]) expect(/—|!/.test(line)).toBe(false);
});
