import type { MyHighlightItem, PublicHighlightItem, PublicHighlightRelation } from "@jits/shared/api/highlight-share";

/**
 * Shared contract for the reel carousels and the swipe viewer (specs/matches-tab).
 *
 * `own` is the athlete's own reels. The public Home feed (home feed contract
 * D1 to D3, `get_public_highlights`) adds three: `friend` (an accepted
 * friend's winner reel), `timed` (either athlete's reel of a match the
 * viewer filmed as timekeeper) and `public` (anyone else's winner reel).
 * `local` and `elo` stay reserved for future lanes (jr_be-o7c and a local
 * lane). The viewer honours `isOwn`, never the source, for owner actions.
 */
export type ReelSource = "own" | "friend" | "timed" | "public" | "local" | "elo";

/**
 * The live render a non-own page signs itself (jr_be spec 025 section 14): a public page never
 * reads `get_highlight_progress` (own-only), it signs these keys directly.
 */
export interface ReelPlayback {
  storagePath: string;
  posterPath: string | null;
  version: number;
  durationS: number;
  readyAt: string;
}

/**
 * Which surface opened the viewer; drives the lane token and telemetry `source`.
 * `profile` is an athlete profile's reel wall (PFA Track 1, `get_athlete_public_highlights`).
 */
export type ReelLaneKey = "home" | "matches" | "profile";

export interface ReelItem {
  highlightId: string;
  matchId: string;
  matchVideoId: string;
  source: ReelSource;
  /**
   * True only when the signed-in athlete is the reel's subject. Owner decision
   * 2026-10-06: a reel that is not yours never offers Share to Instagram, Save to
   * Photos or Improve this reel. Never derive this from `source` alone.
   */
  isOwn: boolean;
  version: number;
  durationS: number;
  /** Storage key of the 9:16 cover; sign before display. */
  posterPath: string | null;
  /** Signed poster URL, null when unsigned or signing failed. */
  posterUrl: string | null;
  /** Display name for the tile caption and the viewer's VoiceOver label: the opponent on an own reel ("vs {name}"), the reel's subject on a reel that is not yours. */
  opponentName: string | null;
  readyAt: string;
  unseen: boolean;
  /**
   * The reel subject's Instagram handle, stored normalized (no @). The viewer
   * shows it as a tappable `@handle` under the date line; null or absent shows
   * nothing. Own items are filled from the signed-in athlete's live profile
   * when the viewer renders (`pageMeta`), so a profile edit shows at once; a
   * reserved non-own lane sets it from its own read.
   */
  subjectInstagramHandle?: string | null;
  /**
   * The athlete the reel is about (its subject); null or absent when unknown.
   * The block filter in use-reel-lane hides a non-own reel whose subject is
   * in a block with me (jits-rog5.11), so a shared lane must set it.
   */
  subjectAthleteId?: string | null;
  /**
   * The other athlete in the footage, on a reel that is not yours; null or
   * absent when unknown. The block filter also hides a reel whose opponent is
   * in a block with me (jr_be spec 025 section 14). Never set on an own item.
   */
  opponentAthleteId?: string | null;
  /** Set only by the public feed's items (`friend`, `timed`, `public`), which sign their own playback; see `ReelPlayback`. */
  playback?: ReelPlayback | null;
  /**
   * When the match was played, for the viewer's date line on a page that has
   * no detail read (a public feed item); own pages take it from `get_highlight_detail`.
   */
  playedAt?: string | null;
  /**
   * The subject's raw `profile_photo_url` column value (a storage key or an
   * SSO URL), as the server sent it; the client resolves it through
   * `resolveProfilePhotoUrl`. Null or absent shows initials.
   */
  subjectPhotoUrl?: string | null;
  /** The opponent's raw `profile_photo_url`, same rules as `subjectPhotoUrl`. Never set on an own item. */
  opponentPhotoUrl?: string | null;
}

/** Maps the caller's own highlight row (get_my_highlights) to a lane item. */
export function ownReelItem(item: MyHighlightItem, posterUrl: string | null): ReelItem {
  return {
    highlightId: item.highlightId,
    matchId: item.matchId,
    matchVideoId: item.matchVideoId,
    source: "own",
    isOwn: true,
    version: item.version,
    durationS: item.durationS,
    posterPath: item.posterPath,
    posterUrl,
    opponentName: item.opponentName,
    readyAt: item.readyAt,
    unseen: item.unseen,
  };
}

/** The tile source of a public feed item (contract O1: the server already applied own > timed > friend > other). */
export function relationSource(relation: PublicHighlightRelation): ReelSource {
  return relation === "timed_by_you" ? "timed" : relation === "friend" ? "friend" : "public";
}

/**
 * Maps a public feed reel (`get_public_highlights` / `_detail`) to a lane
 * item (jr_be spec 025 section 14): never yours; `unseen` comes from the
 * server (jr_be-iirf, specs/matches-tab 8.9, which reverses contract O7), and
 * a backend without it reads as false (no ring); `opponentName` carries the SUBJECT's name (the field's
 * non-own meaning), the source follows the server's `relation`, and the live
 * render rides along for the page to sign.
 */
export function publicReelItem(item: PublicHighlightItem, posterUrl: string | null): ReelItem {
  return {
    highlightId: item.highlightId,
    matchId: item.matchId,
    matchVideoId: item.matchVideoId,
    source: relationSource(item.relation),
    isOwn: false,
    version: item.version,
    durationS: item.durationS,
    posterPath: item.posterPath,
    posterUrl,
    opponentName: item.subject.displayName || null,
    readyAt: item.readyAt,
    unseen: item.unseen === true,
    playedAt: item.playedAt || null,
    subjectInstagramHandle: item.subject.instagramHandle,
    subjectAthleteId: item.subject.athleteId,
    opponentAthleteId: item.opponent?.athleteId ?? null,
    subjectPhotoUrl: item.subject.profilePhotoUrl ?? null,
    opponentPhotoUrl: item.opponent?.profilePhotoUrl ?? null,
    playback: {
      storagePath: item.storagePath,
      posterPath: item.posterPath,
      version: item.version,
      durationS: item.durationS,
      readyAt: item.readyAt,
    },
  };
}

/**
 * A page that plays from the lane item itself (a public feed reel): it never
 * reads the own-only detail or progress RPCs and is never logged to the
 * own-only funnel. It is marked watched through `mark_public_highlight_seen`
 * (`lib/highlight/reel-seen.ts`), never the own `mark_highlight_seen`.
 */
export function playsFromItem(item: Pick<ReelItem, "isOwn" | "playback">): boolean {
  return item.isOwn !== true && !!item.playback;
}

/** Owner-only actions on a reel (share, save, improve). */
export function canManageReel(item: Pick<ReelItem, "isOwn">): boolean {
  return item.isOwn === true;
}
