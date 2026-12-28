/**
 * The feed's sizes (specs/home-feed 5.1). Its text stops growing where the
 * strip's does, and the day heading's height follows from the text size alone,
 * so what floats over the feed can be placed under it.
 */
import { STRIP_MAX_FONT_SCALE, stripTextScale } from "@/lib/home-mat/layout";
import { TEXT_STEPS } from "@/lib/typography";

/** Text in the feed stops growing here (Dynamic Type). */
export const FEED_MAX_FONT_SCALE = STRIP_MAX_FONT_SCALE;
/** The floating "new highlights" button stops sooner, clear of the NEW mark. */
export const NEW_HIGHLIGHTS_MAX_FONT_SCALE = 1.3;

export const DAY_HEADING = {
  paddingTop: 12,
  /** Between the date and the session line. */
  gap: 2,
  paddingBottom: 8,
  rule: 1,
  /** Before the first card. */
  spaceBelow: 12,
} as const;

/** From the heading's top to the bottom of its rule: two one-line texts. */
export function dayHeadingHeight(fontScale: number): number {
  const s = stripTextScale(fontScale);
  const lines = (TEXT_STEPS["title-l"].lineHeight + TEXT_STEPS.body.lineHeight) * s;
  return DAY_HEADING.paddingTop + lines + DAY_HEADING.gap + DAY_HEADING.paddingBottom + DAY_HEADING.rule;
}

/** Where the "new highlights" button starts: under the stuck heading, over the post. */
export function newHighlightsTop(fontScale: number): number {
  return Math.ceil(dayHeadingHeight(fontScale)) + 8;
}
