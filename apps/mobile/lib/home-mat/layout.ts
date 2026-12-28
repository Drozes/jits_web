/**
 * The strip's sizes. Its height is fixed from the text size alone, at the
 * tallest state that can appear, so no state change moves the feed under it.
 */
import { TEXT_STEPS } from "@/lib/typography";

/** Text in the strip stops growing here (Dynamic Type). */
export const STRIP_MAX_FONT_SCALE = 1.4;
export const HEADER_HEIGHT = 44;
export const FACE_SIZE = 48;
/** A face column at normal text size; it widens with larger text. */
export const COLUMN_WIDTH = 64;
/** The nobody row's invite button, and the room between it and a sentence above it. */
export const INVITE_HEIGHT = 44;
export const INVITE_GAP = 6;
/** Narrower than this, the sentence cannot keep to two lines beside the button. */
export const INVITE_BESIDE_MIN_WIDTH = 360;

/** The invite button goes under the sentence for larger text and on narrow phones. */
export function inviteBelow(width: number, fontScale: number): boolean {
  return stripTextScale(fontScale) > 1 || width < INVITE_BESIDE_MIN_WIDTH;
}

export function stripTextScale(fontScale: number): number {
  return Math.min(fontScale > 0 ? fontScale : 1, STRIP_MAX_FONT_SCALE);
}

/** Sentences get a second line once text is larger than normal. */
export function stripLines(fontScale: number): 1 | 2 {
  return stripTextScale(fontScale) > 1 ? 2 : 1;
}

/** The fixed strip height, bottom hairline included. `nearbyAsk`: the full-width ask can appear. */
export function stripHeight(fontScale: number, nearbyAsk: boolean): number {
  const s = stripTextScale(fontScale);
  const lines = stripLines(fontScale);
  const line = (step: keyof typeof TEXT_STEPS, count = 1) => TEXT_STEPS[step].lineHeight * count * s;
  // Padding 6, face, gap 6, first name and relation, 10 below.
  const faces = HEADER_HEIGHT + 6 + FACE_SIZE + 6 + line("body") + line("caption") + 10;
  const one = HEADER_HEIGHT + 24 + Math.max(FACE_SIZE, line("subhead", lines) + line("small"));
  const nobody = HEADER_HEIGHT + 24 + Math.max(FACE_SIZE, line("callout", 2));
  // The nobody row with its invite button under the sentence, 6 above and below.
  const invite = HEADER_HEIGHT + 12 + Math.max(FACE_SIZE, line("callout", 2) + INVITE_GAP + INVITE_HEIGHT);
  // Padding, title (always two lines) and body beside the square, gap 10, the
  // button (8 above and below).
  const askText = Math.max(FACE_SIZE, line("subhead", 2) + line("small", lines));
  const ask = nearbyAsk ? 24 + askText + 10 + Math.max(44, line("callout", lines) + 16) : 0;
  return Math.ceil(Math.max(faces, one, nobody, invite, ask)) + 1;
}
