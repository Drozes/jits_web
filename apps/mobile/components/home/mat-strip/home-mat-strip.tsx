/**
 * SEAM (specs/home-feed 5.2): the "On the mat now" strip. This stub draws
 * nothing; the strip slice replaces this file.
 */
import type { AthleteGuardRow } from "@jits/shared/api/queries";

export interface HomeMatStripProps {
  athlete: AthleteGuardRow;
  /** Home is the focused screen. */
  focused: boolean;
  /** The strip may ask for location (`get_home_flags().nearby_ask`). */
  nearbyAsk: boolean;
}

export function HomeMatStrip(_props: HomeMatStripProps) {
  return null;
}
