import { FightersList } from "./fighters-list";
import type { RankingsLayoutProps } from "./rankings-list-shell";

/**
 * Rankings layout `classic` (PFA M-2): today's screen, unchanged. It renders
 * `FightersList` with the same props, so the default (and any failure to
 * read the server's layout) is exactly what shipped before.
 */
export function LayoutClassic(props: RankingsLayoutProps) {
  return <FightersList {...props} />;
}
