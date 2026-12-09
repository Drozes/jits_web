import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import { getPublicHighlightDetail } from "@jits/shared/api/highlight-share";
import { publicReelItem, type ReelItem } from "./reel-types";

export interface PublicHighlightFallback {
  /** The public reel as a lane item, once found. */
  item: ReelItem | null;
  /** True while the public read is in flight (or about to start). */
  loading: boolean;
}

/**
 * The single-reel viewer's fallback (specs/matches-tab 22.7, PA-11): with
 * an id (passed ONLY after the own `get_highlight_detail` read answered not
 * found), reads `get_public_highlight_detail` once and maps it with
 * `publicReelItem` (poster unsigned: the page signs it with the reel).
 * Undefined id: no call. Any failure leaves `item` null (the not-found
 * state). Only the newest read writes, none after unmount.
 */
export function usePublicHighlightFallback(highlightId: string | undefined): PublicHighlightFallback {
  const [state, setState] = React.useState<{ id: string | null; item: ReelItem | null; done: boolean }>({ id: null, item: null, done: false });
  React.useEffect(() => {
    if (!highlightId) return;
    let cancelled = false;
    setState({ id: highlightId, item: null, done: false });
    void getPublicHighlightDetail(supabase, highlightId).then((res) => {
      if (cancelled) return;
      setState({ id: highlightId, item: res.ok ? publicReelItem(res.data, null) : null, done: true });
    });
    return () => {
      cancelled = true;
    };
  }, [highlightId]);
  if (!highlightId) return { item: null, loading: false };
  const current = state.id === highlightId;
  return { item: current ? state.item : null, loading: !current || !state.done };
}
