/**
 * STUB by Foundation (CONTRACT.md part 2 section 6.5), owned by slice B from
 * the commit that added it: the one-time filming setup slice A's "Who's
 * timing?" step runs (P-TKS-01 frame 3c): the shipped "Before you film"
 * sheet, then the camera and microphone prompts.
 */
export interface FilmingSetup {
  needed: boolean;
  running: boolean;
  /** The shipped "Before you film" sheet, then the camera and microphone prompts. */
  run: () => Promise<"done" | "declined" | "camera_denied">;
}

const STUB: FilmingSetup = { needed: false, running: false, run: async () => "done" };

/** Stub: nothing needed. */
export function useFilmingSetup(_athleteId: string): FilmingSetup {
  return STUB;
}
