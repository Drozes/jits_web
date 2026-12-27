import type { VideoPlayer } from "expo-video";
import type { HighlightSource } from "./use-my-highlight";
import { poolAssignment, REEL_SIGN_REUSE_MS } from "./reel-pager-math";
import { addPlayed } from "./stories-math";
import { guardReels } from "./reel-guard";

/**
 * The stories viewer's player pool (jits-a4fw.5, Flat Stories jits-19w7.1),
 * as a plain controller so the slot logic is unit tested without native
 * video. The hook (`use-reel-player-pool.ts`) owns the players' lifecycle
 * and events.
 *
 * - A fixed set of players (3: previous, current, next). Slot k serves the
 *   page `poolAssignment` gives it; a one-reel move reassigns one slot, so
 *   the reel moved to is already loaded and paused at frame 0.
 * - Pages OFFER their signed source (`offer`); the controller loads it into
 *   the page's slot with `replaceAsync` (in place, never a new player) and
 *   remembers it for when the page gets a slot later.
 * - Players never loop (spec 8.3): the current reel's end (`playToEnd`) is
 *   reported once to `onEnded` and the reel holds on its last frame until
 *   the viewer moves on or restarts it.
 * - Only the visible page plays (unless the athlete paused it, holds the
 *   screen, drags, or the shell suspends it: `setHeld`); a page that stops
 *   being visible pauses and rewinds to frame 0. Playback is driven
 *   by a per-slot INTENT, never by `player.playing` (false while buffering
 *   on both platforms): a slot that must not play is always paused.
 * - It plays only while the app is active, the screen focused, no sheet is
 *   open and the mute preference has been read.
 * - One native `replaceAsync` per player at a time (jits-19w7.3, C1):
 *   expo-video's iOS source loader is not thread-safe, so overlapping swaps
 *   on one player can crash natively. A slot keeps at most one call in
 *   flight plus the latest source it wants; when the call settles, only
 *   that latest source is issued (a superseded result is dropped, never
 *   re-issued).
 * - The visible page's swap still running after SWAP_STALL_REPORT_MS is
 *   reported (`swapStalled`, once per viewer session); for as long as a
 *   slot's swap stays stuck, every SWAP_STALL_SKIP_MS hands the visible
 *   page to its error path (the page re-signs once, then shows cannot play
 *   and skips). The native call is never cancelled or overlapped.
 * - The poster covers a slot until a frame of its current item is up: the
 *   VideoView's `onFirstFrameRender`, accepted only once the player has
 *   reported loading that item (`sourceLoad` with its URL, so a superseded
 *   item's late frame never counts; a frame of the settled current load
 *   that reaches JS before its `sourceLoad` is kept and applied then), or, after a seek or a rewind (iOS does
 *   not fire it again for the same item), playback that moved past the seek
 *   point. Never `readyToPlay` or `playingChange` alone (both come before a
 *   frame is drawn; jits-19w7.3 B3, B4). A slot that is not the visible
 *   page also keeps its poster until it has played (a paused, never played
 *   AVPlayer layer off screen can draw black during a cube turn).
 * - A re-sign of the playing reel (same render, new URL, its load settled
 *   and a frame up) keeps it playing and keeps its frame up while the swap
 *   runs; it resumes at the position it had when the swap went out. A
 *   re-sign of a reel that never loaded is a new item (paused, covered, 0).
 * - Visible first (jits-19w7.5): with `visibleFirst`, a slot that is not the
 *   visible page loads only once the visible reel shows a playing frame, or
 *   NEIGHBOUR_LOAD_DELAY_MS after the landing, so three full reels never
 *   share the link while the one on screen starts. Neighbours buffer at most
 *   `buffer.neighbour` ahead; the visible slot gets `buffer.visible`.
 * - Start watchdog (jits-19w7.5): expo-video resolves `replaceAsync` before
 *   the item is even on the AVPlayer, so the swap stall watch never sees a
 *   reel that settles and then never plays (a buffer that never fills, a
 *   failed AVPlayer that ignores every new item and reports no new error).
 *   The visible slot, settled and meant to play, has PLAY_START_TIMEOUT_MS
 *   to show a playing frame (longer while its buffer still grows, up to
 *   PLAY_START_MAX_WAIT_MS). A stuck slot, and a player error, recover in
 *   steps: reload the same item (stuck only), then a FRESH native player for
 *   the slot (a failed AVPlayer cannot be revived by replacing its item),
 *   then the page's error path (re-sign once, then cannot play with Try
 *   again). Each step is one-shot per page; a playing frame, a new page or
 *   Try again (`resetRecovery`) starts the ladder over. Every error and step
 *   is logged with `console.warn("[reel-pool] ...")` (device logs; the
 *   signed URL's query is never logged, and the native message is sanitised).
 * - A player that reported an error is never given another item (review
 *   2026-12-11): the slot is marked broken and its next load goes to a fresh
 *   player. Only the VISIBLE slot climbs the ladder; a neighbour's error just
 *   marks it, and it gets its fresh player when it becomes the visible page
 *   (a broken neighbour holds any new load until then). When no fresh player
 *   is left, the page is told `{ final: true }` and shows cannot play at
 *   once instead of re-signing into the broken player. One error per load
 *   acts (a repeated `error` for the same item is logged only).
 * - Fresh players are bounded: MAX_FRESH_PLAYERS between proven playing
 *   frames of the visible reel (a playing frame or Try again refills it, so
 *   neighbours and one bad patch cannot use it up for good) and at most
 *   MAX_FRESH_PLAYERS_PER_VIEWER in all. A retired player drops its item
 *   (once any swap still running on it settles) and is then handed to the
 *   hook (`retired`) to release. Installing a fresh player always notifies
 *   (`emit`), and the hook releases a retired player only once no mounted
 *   VideoView renders it (`bindView` / `whenUnbound`), never while one still
 *   holds it.
 * - A rejected swap is a player error (the slot is marked broken and the
 *   visible one recovers), and an error the slot's own player reports while
 *   a swap is in flight still marks it broken (round 3 review).
 * - Start now, hitch if needed (jits-19w7.5 round 4, device logs): with
 *   AVPlayer's `automaticallyWaitsToMinimizeStalling` off (the iOS buffer
 *   options), a reel starts as soon as it can, and a stall the player cannot
 *   ride out leaves it stopped instead of waiting. So the visible slot that
 *   is meant to play is nudged to play again (`play()`) whenever its player
 *   stopped on its own: at once when the item reports `readyToPlay` again,
 *   and every STALL_RESUME_MS while it stays stopped. A stall after the
 *   first playing frame is a hitch, never a recovery step: the start watch
 *   only ever watches a load until it shows a playing frame.
 * - The start watch's reload step never throws away a download that is still
 *   arriving or already complete (round 4): a stuck reel whose buffer grew
 *   in the last check, or holds the whole reel, skips the reload (the player
 *   is the suspect, not the network) and goes to a fresh player.
 * - Only real stalls are nudged (round 5 review). With waits off, a pause the
 *   OS made (headphones or AirPods unplugged, an audio interruption: a call,
 *   Siri, an alarm, Music started from Control Center) and a stall both read
 *   as `isPlaying` false. A stall leaves the item without data (expo-video
 *   status `loading`); an OS pause leaves it `readyToPlay`. So a stop is
 *   nudged only while the status is not `readyToPlay`, at most
 *   STALL_NUDGE_MAX times by timer per stall (plus once each time data comes
 *   back, `readyToPlay`). A stop that stays `readyToPlay` for STALL_RESUME_MS
 *   is an OS pause: the reel stays paused, as if the athlete paused it
 *   (`paused` in the snapshot, `isUserPaused`: the Stories viewer's play
 *   glyph, its Play button and accessibility action), until the athlete
 *   resumes it (Play, a tap on the reel, a hold released, a swipe, a restart
 *   or Try again). Nothing is nudged or resumed while the app is
 *   `inactive` (Control Center, Siri, the notification shade, a call
 *   banner); the reel is not paused for it either.
 * - Mid-play stall watch (round 5): a stalled visible reel whose currentTime
 *   and buffered position both stay put for STALL_ESCALATE_MS (time while
 *   the app is inactive does not count) climbs the same ladder as a stuck
 *   start: reload (only when the reel is not whole in the buffer), then a
 *   fresh player, then the page (re-sign once, then cannot play with Try
 *   again). That ladder is per page and is not reset by a playing frame (a
 *   reel that stalls at the same spot every time still ends in Try again); a
 *   new page and Try again start it over. A slow download that still makes
 *   progress is never escalated.
 */
export interface SlotSnapshot {
  /** The slot serving this page, null when no player is assigned. */
  slot: number | null;
  player: VideoPlayer | null;
  covered: boolean;
  /** The athlete paused the visible page (the accessibility Pause action or the magic tap). */
  paused: boolean;
  /**
   * `cover` for a 9:16 reel; `contain` (over its blurred poster) for a legacy
   * asset whose intrinsic aspect is off 9:16 by more than 10% (spec 8.2).
   */
  fit: "cover" | "contain";
}

/** True when a video of `width` x `height` is within 9:16 plus or minus 10%. */
export function isReelAspect(width: number, height: number): boolean {
  if (!(width > 0) || !(height > 0)) return true;
  return Math.abs(width / height - 9 / 16) / (9 / 16) <= 0.1;
}

/** The visible page's swap still running after this long is reported (`swapStalled`, once per viewer session). */
export const SWAP_STALL_REPORT_MS = 5_000;
/** A stuck swap hands the visible page to its error path after this long, and again every time after it. */
export const SWAP_STALL_SKIP_MS = 8_000;

/** The visible reel, settled and meant to play, has this long to show a playing frame before it is treated as stuck (jits-19w7.5). */
export const PLAY_START_TIMEOUT_MS = 6_000;
/**
 * A visible reel whose buffer is still growing may wait this long in all before it is treated as stuck.
 * The longer wait does not apply on Android: expo-video 3.0.16 reports
 * `bufferedPosition` 0 while buffering there, so a buffer never looks like it
 * grows and PLAY_START_TIMEOUT_MS decides (here and in the Home feed player).
 */
export const PLAY_START_MAX_WAIT_MS = 20_000;
/** With `visibleFirst`, neighbours load this long after a landing even if the visible reel has not started. */
export const NEIGHBOUR_LOAD_DELAY_MS = 3_000;
/** A visible reel its player stopped on its own (a stall) is told to play again this often while it stays stopped. */
export const STALL_RESUME_MS = 1_000;
/** A stall is nudged by timer at most this often (a `readyToPlay` after a stall still nudges once each time). */
export const STALL_NUDGE_MAX = 10;
/** A stalled visible reel whose currentTime and buffered position both stay put this long climbs the recovery ladder (round 5). */
export const STALL_ESCALATE_MS = 15_000;
/** Stalls logged per load (a device log shows the first few, never a flood). */
const STALL_LOG_MAX = 5;
/** Fresh native players the viewer may create between proven playing frames of the visible reel (a playing frame and Try again refill it). */
export const MAX_FRESH_PLAYERS = 4;
/** Fresh native players one viewer session may create in all, refills included (a hard bound on native allocations). */
export const MAX_FRESH_PLAYERS_PER_VIEWER = 12;

/**
 * What a page's error handler is told (jits-19w7.5). `final`: the slot's
 * player is known broken and no fresh one is left, so a re-sign would only
 * load into that player again: show cannot play (Try again) now.
 */
export interface PageErrorInfo {
  final: boolean;
}

/** A recovery step for a reel that will not play (jits-19w7.5). */
export type RecoveryStep = "reload" | "fresh_player" | "page";
/**
 * Why a reel is being recovered: no playing frame in time, a player error, a
 * native swap that never settled, or a stall after it played that made no
 * progress for STALL_ESCALATE_MS (round 5).
 */
export type RecoveryReason = "stuck" | "error" | "stall" | "playback_stall";

/** expo-video's `bufferOptions` (only the fields the pool sets). */
export interface PoolBufferOptions {
  preferredForwardBufferDuration?: number;
  waitsToMinimizeStalling?: boolean;
  minBufferForPlayback?: number;
}

export interface PoolOptions {
  /** Neighbours load only after the visible reel plays (or NEIGHBOUR_LOAD_DELAY_MS). */
  visibleFirst?: boolean;
  /** Buffer options for the visible slot and for the others; none set when absent. */
  buffer?: { visible: PoolBufferOptions; neighbour: PoolBufferOptions };
}

/** The device-log line for a reel pool event (`console.warn` reaches the device log in a release build). */
export function reelPoolWarn(event: string, detail: Record<string, unknown>): void {
  try {
    console.warn(`[reel-pool] ${event}`, JSON.stringify(detail));
  } catch {
    // Logging never fails playback.
  }
}

/** A signed URL without its query (the token never reaches a log): the last two path segments. */
export function redactReelUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const path = url.split("?")[0];
  return path.split("/").slice(-2).join("/");
}

const URL_RE = /[a-z][a-z0-9+.-]*:\/\/[^\s,;}"'()<>]+/gi;
const JWT_RE = /\beyJ[\w-]+\.[\w-]+(?:\.[\w-]+)?/g;
const QUERY_RE = /\?[^\s,;}"'()<>]*=[^\s,;}"'()<>]*/g;
const SECRET_PARAM_RE = /\b(token|sig|signature|key|apikey|x-amz-[a-z-]+)=[^\s&,;}"'()<>]+/gi;
const HOST_RE = /(^|[^\w/.-])((?:[a-z0-9-]+\.)+[a-z]{2,})(?![\w.-])/gi;
const ERROR_MESSAGE_MAX = 300;

/**
 * A native player error message made safe for a log or Sentry: a URL keeps
 * only its last two path segments (`redactReelUrl`), and any query string,
 * signing token, JWT or host name left in the text is removed. Null for none.
 */
export function sanitizeReelError(message: string | null | undefined): string | null {
  if (message == null) return null;
  let out = String(message)
    .replace(URL_RE, (u) => `<url:${redactReelUrl(u) ?? ""}>`)
    .replace(JWT_RE, "<token>")
    .replace(QUERY_RE, "?<query>")
    .replace(SECRET_PARAM_RE, "$1=<redacted>")
    .replace(HOST_RE, "$1<host>");
  if (out.length > ERROR_MESSAGE_MAX) out = `${out.slice(0, ERROR_MESSAGE_MAX)}...`;
  return out;
}

export interface PoolHooks {
  sourceAttached?: (slot: number, resigned: boolean) => void;
  /** The visible page's native swap is still running after `SWAP_STALL_REPORT_MS` (once per viewer session; `current` is always true). */
  swapStalled?: (slot: number, current: boolean) => void;
  playIntent?: (slot: number, want: boolean) => void;
  firstFrame?: (slot: number) => void;
  /**
   * A fresh native player for `slot`, to replace `broken` (jits-19w7.5): the
   * hook creates and binds it (listeners, telemetry) and retires the broken
   * one. Null when it cannot; the ladder then goes to the page.
   */
  freshPlayer?: (slot: number, broken: VideoPlayer) => VideoPlayer | null;
  /** A recovery step was taken (telemetry; once per step per load). `message` is the player's error (sanitised), when there was one. */
  recovered?: (slot: number, step: RecoveryStep, reason: RecoveryReason, message: string | null) => void;
  /**
   * A player a recovery replaced has dropped its item (`replaceAsync(null)`,
   * after any swap still running on it settled): the hook may release it if
   * it created it, once no VideoView renders it (`whenUnbound`). Never called
   * for a slot's current player.
   */
  retired?: (player: VideoPlayer) => void;
}

interface Slot {
  index: number | null;
  key: string | null;
  url: string | null;
  seq: number;
  doneSeq: number;
  ready: boolean;
  played: boolean;
  firstFrame: boolean;
  progress: number;
  /** Intrinsic aspect off 9:16 (from the video track); false until known. */
  offAspect: boolean;
  /** The controller asked this player to play (and has not paused it since). */
  wantPlay: boolean;
  /** The current reel played to its end (it holds on its last frame). */
  ended: boolean;
  /** Seconds played while current, from time updates (seeks excluded). */
  playedS: number;
  /** The last time update while current, s (null after a seek or a new item). */
  lastTime: number | null;
  /** The render version of the loaded item (the watched version, spec 8.9). */
  version: number | null;
  /** A native `replaceAsync` is running on this slot's player (at most one, C1). */
  inFlight: boolean;
  /** The `seq` of the last load handed to the player (the slot's latest load is issued when this differs). */
  issuedSeq: number;
  /** The latest load re-signs the item already shown (telemetry `resigned`). */
  resigned: boolean;
  /** The latest load keeps this position (a re-sign of the same render), s; 0 starts over. */
  resumeAt: number;
  /** Playback past this time proves a frame is up after a seek or rewind (B3), s. */
  frameFrom: number;
  /** The first frame of the current item was reported to telemetry. */
  frameReported: boolean;
  /** The URL the player last reported loading (`sourceLoad`); null since the latest load. */
  loadedUrl: string | null;
  /** A first frame of this `seq`'s settled load arrived before its `sourceLoad` (-1: none). */
  frameSeenSeq: number;
  /** Recovery steps taken for this page (0 none, 1 reloaded, 2 fresh player, 3 handed to the page; jits-19w7.5). */
  recoveryLevel: number;
  /** When the start watchdog first armed for the current load (null: not armed). */
  startedAt: number | null;
  /** The buffered position at the last watchdog check, s. */
  lastBuffered: number;
  /** The last error message the player reported. */
  lastError: string | null;
  /** The buffer options applied to this slot's player ("visible" / "neighbour"; null: none yet). */
  bufferMode: "visible" | "neighbour" | null;
  /** The start watchdog gave up on this `seq` (the page was handed the reel): not watched again until a new load. */
  gaveUpSeq: number;
  /**
   * The slot's player reported an error (review 2026-12-11): it is never
   * given another item. The slot's next load goes to a fresh player (when it
   * is the visible page; a broken neighbour holds its load until then).
   */
  broken: boolean;
  /** The `seq` an error was last acted on (one recovery step per load, however often the player says "error"). */
  errorSeq: number;
  /** The player's last `playingChange` (false until it reports playing; a stall makes it false again). */
  playing: boolean;
  /** Stalls seen for the current load (logged up to STALL_LOG_MAX). */
  stalls: number;
  /** The player stopped without data (status not `readyToPlay`) while the reel was meant to play: a stall being nudged and watched (round 5). */
  stalled: boolean;
  /** Timer nudges spent on the current stall (at most STALL_NUDGE_MAX). */
  nudges: number;
  /** The current stall's last progress: currentTime and buffered position, s, and when they last moved. */
  stallTime: number;
  stallBuffered: number;
  stallAt: number;
  /** Mid-play stall escalations' ladder level for this page (kept across playing frames; a new page and Try again reset it). */
  stallLevel: number;
}

interface Offer {
  key: string;
  source: HighlightSource;
  signedAt: number;
  /** This offer's own limit: a 900 s public URL is fresh for far less than an own hour-long one. */
  maxAgeMs: number;
}

/** By default an offered signature older than this is not loaded into a slot (the page re-signs). */
export const POOL_OFFER_MAX_AGE_MS = REEL_SIGN_REUSE_MS;

const NO_SLOT: SlotSnapshot = { slot: null, player: null, covered: true, paused: false, fit: "cover" };

function safe(fn: () => void): void {
  try {
    fn();
  } catch {
    // A released player (unmount): nothing to drive.
  }
}

function emptySlot(): Slot {
  return {
    index: null,
    key: null,
    url: null,
    seq: 0,
    doneSeq: 0,
    ready: false,
    played: false,
    firstFrame: false,
    progress: 0,
    offAspect: false,
    wantPlay: false,
    ended: false,
    playedS: 0,
    lastTime: null,
    version: null,
    inFlight: false,
    issuedSeq: 0,
    resigned: false,
    resumeAt: 0,
    frameFrom: 0,
    frameReported: false,
    loadedUrl: null,
    frameSeenSeq: -1,
    recoveryLevel: 0,
    startedAt: null,
    lastBuffered: 0,
    lastError: null,
    bufferMode: null,
    gaveUpSeq: -1,
    broken: false,
    errorSeq: -1,
    playing: false,
    stalls: 0,
    stalled: false,
    nudges: 0,
    stallTime: 0,
    stallBuffered: 0,
    stallAt: 0,
    stallLevel: 0,
  };
}

export class ReelPoolController {
  private slots: Slot[];
  private active = 0;
  private userPaused = false;
  /** The OS paused the visible reel (route change, audio interruption): it stays paused until the athlete resumes it (round 5). */
  private osPaused = false;
  /** The app is `inactive` (Control Center, Siri, the notification shade): nothing is nudged or resumed, nothing paused for it. */
  private inactive = false;
  private held = false;
  private endedHandler: ((index: number) => void) | null = null;
  private screenFocused = true;
  private appActive = true;
  private suspended = false;
  private ready = true;
  private alive = true;
  private offered = new Map<number, Offer>();
  private errorHandlers = new Map<number, (info?: PageErrorInfo) => void>();
  private listeners = new Set<() => void>();
  private progressListeners = new Set<() => void>();
  private snapshots = new Map<number, SlotSnapshot>();
  private stallTimers: (ReturnType<typeof setTimeout> | null)[] = [];
  /** A stalled swap was reported this viewer session (one report each). */
  private stallReported = false;
  private startTimers: (ReturnType<typeof setTimeout> | null)[] = [];
  private resumeTimers: (ReturnType<typeof setTimeout> | null)[] = [];
  /** Neighbours may load (visible-first): the visible reel played, or the landing delay passed. */
  private gateOpen = false;
  private gateTimer: ReturnType<typeof setTimeout> | null = null;
  /** The first `setActive` happened (the first landing closes the gate too). */
  private landed = false;
  /** The lane's length at the last `setActive`. */
  private count = 0;
  /** Fresh players left before the visible reel proves a playing frame (or Try again). */
  private freshBudget = MAX_FRESH_PLAYERS;
  /** Fresh players made this viewer session (capped at MAX_FRESH_PLAYERS_PER_VIEWER). */
  private freshTotal = 0;
  /** Retired players whose abandoned swap is still running: cleared once it settles. */
  private retiring = new Set<VideoPlayer>();
  /** How many mounted VideoViews render each player (`bindView`). */
  private viewRefs = new Map<VideoPlayer, number>();
  /** Waiting for a player's last view to move off it (`whenUnbound`). */
  private unboundWaiters = new Map<VideoPlayer, Array<() => void>>();
  private muted: boolean | null = null;
  /** The slots' players; a broken one is replaced by a fresh one (jits-19w7.5), so read it through `playerOf`. */
  readonly players: VideoPlayer[];

  constructor(
    players: VideoPlayer[],
    private hooks: PoolHooks = {},
    private now: () => number = Date.now,
    private options: PoolOptions = {},
  ) {
    this.players = [...players];
    this.slots = players.map(emptySlot);
  }

  /** The slot's current player (a fresh one after a recovery replaced a broken one). */
  playerOf(slot: number): VideoPlayer {
    return this.players[slot];
  }

  // ---- subscriptions (useSyncExternalStore) ----

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  subscribeProgress = (cb: () => void): (() => void) => {
    this.progressListeners.add(cb);
    return () => this.progressListeners.delete(cb);
  };

  private emit(): void {
    this.snapshots.clear();
    for (const l of this.listeners) l();
  }

  private emitProgress(): void {
    for (const l of this.progressListeners) l();
  }

  slotOf(index: number): number | null {
    const k = this.slots.findIndex((s) => s.index === index);
    return k === -1 ? null : k;
  }

  snapshot(index: number): SlotSnapshot {
    const cached = this.snapshots.get(index);
    if (cached) return cached;
    const k = this.slotOf(index);
    let snap = NO_SLOT;
    if (k !== null) {
      const s = this.slots[k];
      // A frame of the current item is up (B4: never readyToPlay or playingChange
      // alone); a page that is not the visible one also has to have played (M3).
      const covered = !(s.url !== null && s.firstFrame && (index === this.active || s.played));
      snap = {
        slot: k,
        player: this.players[k],
        covered,
        paused: index === this.active && (this.userPaused || this.osPaused),
        fit: s.offAspect ? "contain" : "cover",
      };
    }
    this.snapshots.set(index, snap);
    return snap;
  }

  /** The page's slot already holds its item (it was preloaded before it became visible). */
  isLoaded(index: number): boolean {
    const k = this.slotOf(index);
    return k !== null && this.slots[k].url !== null;
  }

  /** A fresh source was already offered for the page (no need to prefetch it again). */
  hasFreshOffer(index: number): boolean {
    const offer = this.offered.get(index);
    return !!offer && this.now() - offer.signedAt < offer.maxAgeMs;
  }

  progress(index: number): number {
    const k = this.slotOf(index);
    return k === null ? 0 : this.slots[k].progress;
  }

  /** Seconds the page's reel has played while current (the watched rule, spec 8.9). */
  playedSeconds(index: number): number {
    const k = this.slotOf(index);
    return k === null ? 0 : this.slots[k].playedS;
  }

  /** The page's reel played to its end and holds on its last frame. */
  hasEnded(index: number): boolean {
    const k = this.slotOf(index);
    return k !== null && this.slots[k].ended;
  }

  /**
   * The page's reel is on screen: it has played and drawn a first frame (the
   * pool's own "not covered" rule). A first frame decoded for a paused or
   * held item (the shell's zoom open) does not count.
   */
  hasShownFrame(index: number): boolean {
    const k = this.slotOf(index);
    if (k === null) return false;
    const s = this.slots[k];
    return s.url !== null && s.played && s.firstFrame;
  }

  /** The render version loaded in the page's slot (null when none is). */
  loadedVersion(index: number): number | null {
    const k = this.slotOf(index);
    return k === null ? null : this.slots[k].version;
  }

  /** The current reel is paused until the athlete resumes it: they paused it (accessibility Pause or the magic tap), or the OS did (round 5). */
  isUserPaused(): boolean {
    return this.userPaused || this.osPaused;
  }

  // ---- inputs ----

  /**
   * The visible page changed (or the lane grew). `active` may equal `count`:
   * the loading page after the last reel, where nothing plays.
   */
  setActive(active: number, count: number): void {
    const prev = this.active;
    const moved = active !== prev;
    this.active = active;
    this.count = count;
    if (moved) this.userPaused = this.osPaused = false;
    // Visible first: each landing holds new neighbour loads until the reel landed on plays.
    if (moved || !this.landed) {
      this.landed = true;
      this.closeGate();
    }
    const plan = poolAssignment(active, count, this.slots.length);
    plan.forEach((index, k) => {
      const s = this.slots[k];
      if (s.index === index) return;
      // Re-pointed: anything still in flight for the old page is stale.
      s.seq += 1;
      s.doneSeq = s.seq;
      s.index = index;
      s.key = null;
      s.url = null;
      s.version = null;
      s.ready = s.played = s.firstFrame = s.offAspect = s.ended = s.frameReported = false;
      s.progress = 0;
      s.playedS = 0;
      s.lastTime = null;
      s.frameFrom = 0;
      s.loadedUrl = null;
      s.resigned = false;
      s.playing = false;
      s.stalls = 0;
      // A new page gets its own recovery ladder and start watch.
      s.recoveryLevel = 0;
      s.stallLevel = 0;
      s.lastError = null;
      this.clearStart(k);
      // A swap still stuck there now blocks this page: watch it afresh for it.
      if (s.inFlight) this.watchStall(k, "skip", SWAP_STALL_SKIP_MS);
      else this.clearStall(k);
      this.pauseSlot(k);
      const offer = index === null ? undefined : this.offered.get(index);
      if (offer) this.load(k, offer);
    });
    this.applyBuffers();
    if (moved) {
      const k = this.slotOf(prev);
      if (k !== null) this.rewind(k);
      // The page landed on may still be stuck behind a swap: watch it from now.
      const landed = this.slotOf(active);
      if (landed !== null && this.slots[landed].inFlight && !this.stallTimers[landed]) this.watchStall(landed, "skip", SWAP_STALL_SKIP_MS);
      // A neighbour whose player broke while it waited: its item loads again,
      // on a fresh player (never on the broken one; jits-19w7.5 review).
      // (A load it held, never issued, just goes out now.)
      const ls = landed === null ? null : this.slots[landed];
      if (landed !== null && ls && ls.broken && ls.url !== null && !ls.inFlight) {
        if (ls.issuedSeq === ls.seq) this.reissue(landed);
        else this.issue(landed);
      } else if (landed !== null && ls && ls.url !== null && !ls.inFlight && ls.issuedSeq !== ls.seq) {
        // A neighbour load the closed gate held (visible first) goes out now
        // it is the visible page, not when the gate timer opens (round 9).
        this.issue(landed);
      }
    }
    this.applyPlayback();
    this.emit();
    this.emitProgress();
  }

  /**
   * A page's signed source (null: none yet / gone). `key` is
   * `highlightId:version`; `signedAt` dates the signature (default: now);
   * `maxAgeMs` is how long it may still be loaded (default: the own hour's
   * reuse window; a public 900 s signature passes its shorter one).
   */
  offer(
    index: number,
    key: string,
    source: HighlightSource | null,
    signedAt: number = this.now(),
    maxAgeMs: number = POOL_OFFER_MAX_AGE_MS,
  ): void {
    if (!source) {
      this.offered.delete(index);
      return;
    }
    const offer = { key, source, signedAt, maxAgeMs };
    this.offered.set(index, offer);
    const k = this.slotOf(index);
    if (k !== null) this.load(k, offer);
  }

  /** The page's error path: re-sign once, then cannot play; `{ final: true }` means show cannot play now (no re-sign). */
  onError(index: number, handler: ((info?: PageErrorInfo) => void) | null): void {
    if (handler) this.errorHandlers.set(index, handler);
    else this.errorHandlers.delete(index);
  }

  /** Pause / play the visible page (the accessibility Pause / Play action, the magic tap). */
  toggle(index: number): void {
    if (index !== this.active) return;
    this.setUserPaused(!this.isUserPaused());
  }

  /** The athlete's pause; playing again also ends an OS pause (round 5). */
  setUserPaused(paused: boolean): void {
    if (paused === this.userPaused && (paused || !this.osPaused)) return;
    this.userPaused = paused;
    if (!paused) this.osPaused = false;
    this.applyPlayback();
    this.emit();
  }

  /**
   * A hold, a cube or dismiss drag, or the shell's open / close: the current
   * reel pauses and its timer stops until released (spec 8.3). Not the
   * athlete's pause: releasing resumes where it was.
   */
  setHeld(held: boolean): void {
    if (held === this.held) return;
    this.held = held;
    // The athlete touched the reel: a hold released also ends an OS pause (round 5).
    const resumed = !held && this.osPaused;
    if (resumed) this.osPaused = false;
    this.applyPlayback();
    if (resumed) this.emit();
  }

  /** The current reel ended (`playToEnd`); one handler, the viewer's. */
  onEnded(handler: ((index: number) => void) | null): void {
    this.endedHandler = handler;
  }

  /** Start the page's reel again from 0 (a left tap on the first reel). */
  restart(index: number): void {
    const k = this.slotOf(index);
    if (k === null) return;
    this.rewind(k);
    if (index === this.active) this.userPaused = this.osPaused = false;
    this.applyPlayback();
    this.emit();
    this.emitProgress();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    for (const p of this.players) safe(() => (p.muted = muted));
  }

  /**
   * The athlete asked to try the page again (Try again): its recovery ladder
   * starts over, so the next stuck start is reloaded and then given a fresh
   * player before the page is told again (jits-19w7.5).
   */
  resetRecovery(index: number): void {
    const k = this.slotOf(index);
    if (k === null) return;
    const s = this.slots[k];
    s.recoveryLevel = 0;
    s.stallLevel = 0;
    s.lastError = null;
    s.gaveUpSeq = -1;
    s.errorSeq = -1;
    // The athlete's tap buys fresh players again (still capped per viewer).
    this.freshBudget = MAX_FRESH_PLAYERS;
    this.clearStart(k);
    const resumed = index === this.active && this.osPaused;
    if (resumed) this.osPaused = false;
    this.applyPlayback();
    if (resumed) this.emit();
  }

  /** A sheet or alert is open on the visible page: it pauses until closed (spec 8.3). */
  setSuspended(suspended: boolean): void {
    this.suspended = suspended;
    this.applyPlayback();
  }

  /** The viewer screen gained / lost navigation focus (a pushed match detail blurs it). */
  setFocused(focused: boolean): void {
    this.screenFocused = focused;
    this.applyPlayback();
  }

  /** The app came to / left the foreground. Foregrounding never resumes a blurred screen. */
  setAppActive(active: boolean): void {
    this.appActive = active;
    this.applyPlayback();
  }

  /**
   * The app is `inactive` (Control Center, Siri, the notification shade, a
   * call banner; round 5): the reel is not paused for it, but nothing is
   * nudged, resumed or escalated until it is active again.
   */
  setInactive(inactive: boolean): void {
    this.inactive = inactive;
  }

  /** Holds the first play until the mute preference is known (no blast of sound for a muted athlete). */
  setReady(ready: boolean): void {
    this.ready = ready;
    this.applyPlayback();
  }

  /** (Re)arms the pool when the viewer mounts (a load queued while released goes out now). */
  start(): void {
    this.alive = true;
    this.slots.forEach((_s, k) => this.issue(k));
  }

  /** Native swaps running now, per player (at most 1 each; tests and diagnostics). */
  inFlight(): number[] {
    return this.slots.map((s) => (s.inFlight ? 1 : 0));
  }

  release(): void {
    this.alive = false;
    if (this.gateTimer) clearTimeout(this.gateTimer);
    this.gateTimer = null;
    this.slots.forEach((_s, k) => {
      this.clearStall(k);
      this.clearStart(k);
      this.pauseSlot(k);
      this.clearResume(k);
    });
  }

  // ---- player events (wired by the hook) ----

  /**
   * The player's `statusChange`. `message` is the error's text (expo-video's
   * `error.message`, sanitised here), logged with the `[reel-pool]` prefix
   * every time, even for a stale item or a repeat, so a device log shows
   * what the player said. Only the first error of a load acts: the slot is
   * marked broken, and the visible slot takes one recovery step (a
   * neighbour waits until it is the visible page).
   *
   * The hook passes only the events of the slot's CURRENT player (a retired
   * player's late events never reach here). So an error that arrives while a
   * swap is still in flight (or for an item the slot has since moved off)
   * still comes from the player the slot is using: it takes no recovery step
   * (that item is not this page's settled load), but the slot is marked
   * broken, so the next load and the start watch go to a fresh player and
   * never reload into this one (review 2026-12-11, round 3).
   */
  statusChanged(k: number, status: string, message?: string | null): void {
    const s = this.slots[k];
    // Only about the slot's current, settled item: a stale item's error is not this page's.
    const current = s.doneSeq === s.seq && !!s.url;
    if (status === "error") {
      const text = sanitizeReelError(message);
      const visible = s.index !== null && s.index === this.active;
      const repeat = current && s.errorSeq === s.seq;
      reelPoolWarn("player_error", {
        slot: k,
        index: s.index,
        visible,
        stale: !current,
        inFlight: s.inFlight,
        repeat,
        level: s.recoveryLevel,
        message: text,
        file: redactReelUrl(s.url),
      });
      if (!current) {
        // The player itself said error (it may be a terminally failed AVPlayer): it is never given another item.
        s.broken = true;
        s.lastError = text;
        return;
      }
      if (repeat) return;
      s.errorSeq = s.seq;
      s.lastError = text;
      // A player that failed is never given another item (it may be a terminally failed AVPlayer).
      s.broken = true;
      if (visible) this.recover(k, "error");
      else this.pauseSlot(k);
      return;
    }
    if (!current) return;
    if (status === "loading") {
      // The buffer ran dry under a reel that played and is meant to play: a
      // stall (round 5; its playingChange may have come first, while the
      // status still read readyToPlay).
      if (this.stoppedWhileWanted(k) && !s.stalled) this.markStall(k);
      return;
    }
    if (status === "readyToPlay") {
      // Data arrived again after a stall, or for the first time: the visible
      // reel its player left stopped plays now (round 4). Only after a STALL
      // (round 5): a stop that was not one (an OS pause) is never resumed,
      // and nothing is resumed while the app is inactive.
      if (s.stalled && this.stoppedWhileWanted(k) && !this.inactive) {
        // The stall is over: one nudge; still stopped at the next check (it
        // stays readyToPlay) is the OS's pause, never nudged again.
        s.stalled = false;
        s.nudges = 0;
        this.nudge(k);
        this.armResume(k);
      } else if (s.stalled && this.inactive) {
        // Data came back while the app was inactive (Control Center, Siri):
        // the audio may belong to someone else now, so this is not resumed;
        // still stopped once active again reads as the OS's pause.
        s.stalled = false;
        s.nudges = 0;
      } else if (!s.ready && this.waitingToStart(k)) this.nudge(k);
      if (!s.ready) {
        s.ready = true;
        this.emit();
      }
    }
  }

  playingChanged(k: number, isPlaying: boolean): void {
    const s = this.slots[k];
    s.playing = isPlaying;
    if (isPlaying) {
      this.endStall(k);
      if (s.doneSeq === s.seq && s.url && !s.played) {
        s.played = true;
        this.proven(k);
        this.emit();
      }
      return;
    }
    // The player stopped on its own while the controller still wants it
    // playing (round 5): without data it is a stall (nudged and watched);
    // with the item still readyToPlay it is the OS's pause, decided by the
    // check STALL_RESUME_MS from now (the status may still catch up).
    if (!this.stoppedWhileWanted(k)) return;
    if (!s.stalled && this.stallStatus(k)) this.markStall(k);
    else this.armResume(k);
  }

  /**
   * The player finished loading a source (`sourceLoad`). Only a frame drawn
   * once the slot's current item has loaded counts (a superseded item's
   * late frame never drops the poster).
   */
  sourceLoaded(k: number, uri: string | null | undefined): void {
    const s = this.slots[k];
    s.loadedUrl = uri ?? null;
    // iOS can deliver the first frame before `sourceLoad` (it is sent from a
    // Task after an await): a frame kept for this very load counts now.
    if (s.frameSeenSeq === s.seq && s.url !== null && s.loadedUrl === s.url) this.firstFrame(k);
  }

  /** The slot's VideoView drew the first frame of its item (`onFirstFrameRender`). */
  firstFrame(k: number): void {
    const s = this.slots[k];
    if (!s.url) return;
    if (s.loadedUrl !== s.url) {
      // Only a frame after the current load settled can be its own (an
      // earlier one is the item the layer had before): keep it for its sourceLoad.
      if (s.doneSeq === s.seq) s.frameSeenSeq = s.seq;
      return;
    }
    s.frameSeenSeq = -1;
    if (!s.frameReported) {
      s.frameReported = true;
      this.hooks.firstFrame?.(k);
    }
    this.frameUp(k);
  }

  private frameUp(k: number): void {
    const s = this.slots[k];
    if (s.firstFrame) return;
    s.firstFrame = true;
    this.proven(k);
    this.emit();
  }

  /**
   * The slot may have shown a playing frame (a frame of its item, and it
   * played): its start watch ends and its recovery ladder starts over, and
   * when it is the visible page its neighbours may now load (visible first).
   */
  private proven(k: number): void {
    const s = this.slots[k];
    if (!(s.firstFrame && s.played && s.url !== null && s.doneSeq === s.seq)) return;
    this.clearStart(k);
    s.recoveryLevel = 0;
    s.gaveUpSeq = -1;
    if (s.index !== null && s.index === this.active) {
      // The visible reel plays: the fresh-player budget is whole again.
      this.freshBudget = MAX_FRESH_PLAYERS;
      this.openGate();
    }
  }

  videoSize(k: number, width: number, height: number): void {
    const s = this.slots[k];
    const off = !isReelAspect(width, height);
    if (s.url && off !== s.offAspect) {
      s.offAspect = off;
      this.emit();
    }
  }

  timeUpdate(k: number, currentTime: number, duration: number): void {
    const s = this.slots[k];
    if (s.index !== this.active || !(duration > 0) || s.ended) return;
    // After a seek or rewind iOS never fires onFirstFrameRender again for the
    // same item: two time updates moving forward past the seek point, while
    // the slot is meant to play, prove playback (so frames) is on screen. Two,
    // so a time update still on its way from before the seek never counts.
    if (!s.firstFrame && s.wantPlay && s.url && s.doneSeq === s.seq && s.lastTime !== null && s.lastTime >= s.frameFrom && currentTime > s.lastTime) {
      // Moving playback is playing (no playingChange may arrive for it).
      s.played = true;
      this.frameUp(k);
    }
    if (s.wantPlay) s.playedS = addPlayed(s.playedS, s.lastTime, currentTime);
    s.lastTime = currentTime;
    s.progress = Math.max(0, Math.min(1, currentTime / duration));
    this.emitProgress();
  }

  /** The player reached the end of its item (`playToEnd`; players never loop). */
  playedToEnd(k: number): void {
    const s = this.slots[k];
    if (s.doneSeq !== s.seq || !s.url || s.ended || s.index === null) return;
    s.ended = true;
    s.progress = 1;
    s.lastTime = null;
    this.pauseSlot(k);
    this.emit();
    this.emitProgress();
    if (s.index === this.active) this.endedHandler?.(s.index);
  }

  // ---- internals ----

  private load(k: number, offer: Offer): void {
    const s = this.slots[k];
    const { key, source } = offer;
    if (s.url === source.url) {
      // The page's re-sign after an error came back with the same URL: the
      // visible slot's player is broken, so the item loads again on a fresh
      // player (never left on the broken one). With none left the page is
      // told `{ final: true }` (cannot play, Try again) instead of waiting on
      // a reel that will never load (review 2026-12-11, round 3).
      if (s.broken && !s.inFlight && s.index !== null && s.index === this.active) {
        if (this.canFresh()) this.reissue(k);
        else this.handToPage(k, "error", true);
      }
      return;
    }
    if (this.now() - offer.signedAt >= offer.maxAgeMs) return; // expired: the page re-signs
    // A re-sign only when the same render is really up (its load settled and
    // a frame drawn); a re-sign of a reel still loading is a new item, so the
    // layer's previous item is never played under the poster (round 3 M1).
    const sameKey = s.key === key && s.url !== null && s.doneSeq === s.seq && s.firstFrame;
    s.key = key;
    s.url = source.url;
    s.version = source.version;
    s.loadedUrl = null;
    s.resigned = sameKey;
    s.seq += 1;
    if (sameKey) {
      // A re-sign of the same render (m3): the reel keeps playing and its
      // frame stays up while the swap runs; it resumes where it was.
      this.issue(k);
      return;
    }
    // A new item: the old one stops now, and the poster covers the new one
    // until its own first frame (B3). It lands paused and plays once settled.
    this.pauseSlot(k);
    s.ready = s.played = s.offAspect = s.ended = s.playing = false;
    s.stalls = 0;
    s.progress = 0;
    s.playedS = 0;
    s.firstFrame = false;
    s.frameReported = false;
    s.frameFrom = 0;
    s.lastTime = null;
    s.resumeAt = 0;
    this.issue(k);
  }

  /**
   * Hands the slot's latest load to its player, unless a swap is already
   * running there (C1): that one settles first, then only the latest goes.
   * A superseded result is dropped; nothing is ever re-issued for it.
   */
  private issue(k: number): void {
    const s = this.slots[k];
    if (s.inFlight || !this.alive || s.url === null || s.issuedSeq === s.seq) return;
    // Visible first: a neighbour waits until the visible reel plays (or the landing delay).
    // (The loading page after the last reel has no reel to wait for.)
    if (!this.gateOpen && s.index !== this.active && this.active < this.count) return;
    // A broken player never gets a new item: a neighbour holds its load until
    // it is the visible page; the visible page loads on a fresh player, or is
    // told it cannot play when none is left (jits-19w7.5 review).
    if (s.broken) {
      if (s.index === null || s.index !== this.active) return;
      if (!this.replaceBroken(k)) return;
    }
    const player = this.players[k];
    const seq = s.seq;
    const url = s.url;
    // A re-sign resumes where the reel is now (it kept playing until here).
    let at = 0;
    if (s.resigned) safe(() => (at = player.currentTime));
    s.issuedSeq = seq;
    s.inFlight = true;
    this.hooks.sourceAttached?.(k, s.resigned);
    this.watchStall(k, "report", SWAP_STALL_REPORT_MS);
    const settle = (ok: boolean) => {
      // A swap on a player the slot has since replaced (a recovery) is not the
      // slot's any more: the retired player now drops that item.
      if (this.players[k] !== player) {
        if (this.retiring.delete(player)) this.clearRetired(player);
        return;
      }
      s.inFlight = false;
      this.clearStall(k);
      if (!this.alive) {
        // Released meanwhile: a re-armed pool (`start`) issues the latest load again.
        s.issuedSeq = -1;
        return;
      }
      if (seq !== s.seq) {
        // Superseded while it ran: only the latest wanted source goes out now.
        this.issue(k);
        return;
      }
      s.doneSeq = seq;
      // Playback is re-applied even if the page's handler throws.
      try {
        if (!ok) {
          const visible = s.index !== null && s.index === this.active;
          const repeat = s.errorSeq === s.seq;
          reelPoolWarn("swap_rejected", {
            slot: k,
            index: s.index,
            visible,
            repeat,
            level: s.recoveryLevel,
            file: redactReelUrl(url),
          });
          // A rejected swap is a player error (review 2026-12-11, round 3): the
          // player is never given another item, so the page's re-sign lands on
          // a fresh player. One step per load, as for a status error.
          if (repeat) return;
          s.errorSeq = s.seq;
          s.lastError = "swap_rejected";
          s.broken = true;
          if (visible) this.recover(k, "error");
          else this.pauseSlot(k);
          return;
        }
        safe(() => {
          if (player.status === "readyToPlay") s.ready = true;
          if (at > 0) player.currentTime = at;
          // A re-signed reel that kept playing goes on playing its new item.
          if (s.resigned && s.wantPlay) player.play();
        });
      } finally {
        this.applyPlayback();
        this.emit();
      }
    };
    let swap: Promise<void>;
    try {
      swap = player.replaceAsync(url);
    } catch {
      swap = Promise.reject(new Error("released"));
    }
    // A throw in the page's handler is reported, never an unhandled rejection (C4).
    swap.then(
      guardReels("player.swap_settle", () => settle(true)),
      guardReels("player.swap_settle", () => settle(false)),
    );
  }

  /**
   * Watches the slot's running swap for a stall: "report" reports the
   * visible page's stall (once per viewer session) at SWAP_STALL_REPORT_MS;
   * then, every SWAP_STALL_SKIP_MS for as long as the swap runs, "skip"
   * hands the visible page to its error path. The page decides: it re-signs
   * once, then shows cannot play and the viewer skips, so the poster is
   * never up for good. Only the visible page is watched past the report:
   * the watch stops when the slot is not the visible page, and starts again
   * when the viewer lands on it or re-points it while the swap is stuck.
   * Cleared when the swap settles and on release.
   */
  private watchStall(k: number, phase: "report" | "skip", delay: number): void {
    this.clearStall(k);
    const tick = guardReels("player.swap_stall", () => {
      const s = this.slots[k];
      this.stallTimers[k] = null;
      if (!s.inFlight || !this.alive) return;
      const current = s.index !== null && s.index === this.active;
      if (phase === "report") {
        if (current && !this.stallReported) {
          this.stallReported = true;
          this.hooks.swapStalled?.(k, true);
        }
        this.watchStall(k, "skip", SWAP_STALL_SKIP_MS - SWAP_STALL_REPORT_MS);
        return;
      }
      // A slot that is not the visible page stops here; landing on it starts
      // the watch again (`setActive`).
      if (!current) return;
      // Re-armed first, so a page handler that throws never ends the watch.
      this.watchStall(k, "skip", SWAP_STALL_SKIP_MS);
      // A swap the native player never settles: a fresh player first (once
      // per page), then the page's error path, as before (jits-19w7.5).
      this.recover(k, "stall");
    });
    this.stallTimers[k] = setTimeout(tick, delay);
  }

  private clearStall(k: number): void {
    const t = this.stallTimers[k];
    if (t) clearTimeout(t);
    this.stallTimers[k] = null;
  }

  private rewind(k: number): void {
    const player = this.players[k];
    this.pauseSlot(k);
    safe(() => {
      player.currentTime = 0;
    });
    const s = this.slots[k];
    s.progress = 0;
    s.ended = false;
    s.lastTime = null;
    // The seek leaves the layer on an old (or black) frame and iOS fires no
    // new onFirstFrameRender for the same item: the poster covers until
    // playback has moved past 0 again (B3).
    s.played = false;
    s.firstFrame = false;
    s.frameFrom = 0;
  }

  /** Always pauses (idempotent); reports the intent change once. */
  private pauseSlot(k: number): void {
    const s = this.slots[k];
    this.endStall(k);
    safe(() => this.players[k].pause());
    if (s.wantPlay) {
      s.wantPlay = false;
      this.hooks.playIntent?.(k, false);
    }
  }

  private applyPlayback(): void {
    if (!this.alive) return;
    const may = this.screenFocused && this.appActive && !this.suspended && !this.held && this.ready && !this.userPaused && !this.osPaused;
    this.slots.forEach((s, k) => {
      // A re-signed reel keeps playing while its swap runs (m3).
      const play = may && s.index === this.active && s.url !== null && (s.doneSeq === s.seq || s.resigned) && !s.ended;
      if (!play) {
        this.pauseSlot(k);
        this.clearStart(k);
        return;
      }
      this.armStart(k);
      if (s.wantPlay) return;
      s.wantPlay = true;
      safe(() => this.players[k].play());
      this.hooks.playIntent?.(k, true);
      // A reel that played before (a hold released, a sheet closed) gets no
      // new playingChange if its player stays stopped: checked like a stop.
      if (s.played) this.armResume(k);
    });
  }

  // ---- recovery (jits-19w7.5) ----

  /**
   * Starts the visible slot's start watch when its settled item is meant to
   * play and has not shown a playing frame. Once per load: a running watch
   * is left alone, and a load the ladder gave up on is not watched again.
   */
  private armStart(k: number): void {
    const s = this.slots[k];
    if (this.startTimers[k] || s.inFlight || s.doneSeq !== s.seq || s.url === null) return;
    if (s.gaveUpSeq === s.seq) return;
    if (s.firstFrame && s.played) return;
    if (s.startedAt === null) {
      s.startedAt = this.now();
      s.lastBuffered = this.buffered(k);
    }
    this.startTimers[k] = setTimeout(
      guardReels("player.start_watch", () => this.startTick(k)),
      PLAY_START_TIMEOUT_MS,
    );
  }

  private startTick(k: number): void {
    this.startTimers[k] = null;
    const s = this.slots[k];
    if (!this.alive || s.index === null || s.index !== this.active || !s.wantPlay) return;
    if (s.firstFrame && s.played) return;
    if (this.inactive) {
      // Control Center, Siri, a call banner (round 5): the wait does not count and nothing is recovered.
      s.startedAt = this.now();
      s.lastBuffered = this.buffered(k);
      this.startTimers[k] = setTimeout(
        guardReels("player.start_watch", () => this.startTick(k)),
        PLAY_START_TIMEOUT_MS,
      );
      return;
    }
    const waited = this.now() - (s.startedAt ?? this.now());
    const buffered = this.buffered(k);
    const growing = buffered > s.lastBuffered + 0.05;
    if (growing && waited < PLAY_START_MAX_WAIT_MS) {
      // Slow but still arriving (a player waiting to play, expo-video status
      // `loading`, whose buffer grows): more time, up to the cap, and a nudge
      // in case its player stopped on its own (round 4).
      s.lastBuffered = buffered;
      // Only a player without data is nudged (round 5): never one the OS paused, never while inactive.
      if (!s.playing && this.stallStatus(k)) this.nudge(k);
      const wait = Math.max(500, Math.min(PLAY_START_TIMEOUT_MS, PLAY_START_MAX_WAIT_MS - waited));
      this.startTimers[k] = setTimeout(
        guardReels("player.start_watch", () => this.startTick(k)),
        wait,
      );
      return;
    }
    // A download still arriving, or already whole, is never thrown away by a
    // reload of the same item: the player is the suspect then (round 4).
    const complete = this.bufferedWhole(k, buffered);
    reelPoolWarn("start_stuck", {
      slot: k,
      index: s.index,
      waitedMs: waited,
      buffered,
      growing,
      complete,
      playing: s.playing,
      status: this.statusOf(k),
      level: s.recoveryLevel,
      file: redactReelUrl(s.url),
    });
    this.recover(k, "stuck", growing || complete);
  }

  private clearStart(k: number): void {
    const t = this.startTimers[k];
    if (t) clearTimeout(t);
    this.startTimers[k] = null;
    const s = this.slots[k];
    if (s) s.startedAt = null;
  }

  /** The slot's buffer holds its whole reel (the download is complete). */
  private bufferedWhole(k: number, buffered: number): boolean {
    let duration = 0;
    safe(() => {
      const d = this.players[k].duration;
      if (typeof d === "number" && Number.isFinite(d)) duration = d;
    });
    return duration > 0 && buffered >= duration - 0.25;
  }

  // ---- stalls (round 4, round 5) ----

  /**
   * The visible slot's settled item played, is meant to play, has not ended,
   * and its player is not playing: it stopped on its own (a stall or an OS
   * pause; round 5).
   */
  private stoppedWhileWanted(k: number): boolean {
    const s = this.slots[k];
    return (
      this.alive &&
      s.wantPlay &&
      s.played &&
      !s.playing &&
      !s.ended &&
      s.url !== null &&
      s.doneSeq === s.seq &&
      s.index !== null &&
      s.index === this.active
    );
  }

  /** The visible slot's settled item is meant to play and has not started yet (its first `readyToPlay` nudges it). */
  private waitingToStart(k: number): boolean {
    const s = this.slots[k];
    return this.alive && s.wantPlay && !s.played && !s.playing && s.url !== null && s.doneSeq === s.seq && s.index === this.active;
  }

  /** The slot's player has no data to play (any status but `readyToPlay`; an error goes its own way). */
  private stallStatus(k: number): boolean {
    const status = this.statusOf(k);
    return status !== null && status !== "readyToPlay" && status !== "error";
  }

  /** Tells the slot's player to play again (a no-op for a player that already plays); never while the app is inactive. */
  private nudge(k: number): void {
    if (this.inactive) return;
    safe(() => this.players[k].play());
  }

  private currentTimeOf(k: number): number {
    let t = 0;
    safe(() => {
      const v = this.players[k].currentTime;
      if (typeof v === "number" && Number.isFinite(v)) t = v;
    });
    return t;
  }

  /** A stall starts: logged (STALL_LOG_MAX per load), its progress noted, and the check armed. */
  private markStall(k: number): void {
    const s = this.slots[k];
    s.stalled = true;
    s.nudges = 0;
    s.stallTime = this.currentTimeOf(k);
    s.stallBuffered = this.buffered(k);
    s.stallAt = this.now();
    if (s.stalls < STALL_LOG_MAX) {
      s.stalls += 1;
      reelPoolWarn("stall", {
        slot: k,
        index: s.index,
        count: s.stalls,
        at: s.lastTime,
        buffered: s.stallBuffered,
        status: this.statusOf(k),
        file: redactReelUrl(s.url),
      });
    }
    this.armResume(k);
  }

  /** The stall (or the pending stop check) is over: the player plays, or the controller paused it. */
  private endStall(k: number): void {
    const s = this.slots[k];
    s.stalled = false;
    s.nudges = 0;
    this.clearResume(k);
  }

  /** Checks the stopped slot again every STALL_RESUME_MS while it stays stopped and wanted. */
  private armResume(k: number): void {
    if (this.resumeTimers[k]) return;
    this.resumeTimers[k] = setTimeout(
      guardReels("player.stall_resume", () => {
        this.resumeTimers[k] = null;
        this.stopTick(k);
      }),
      STALL_RESUME_MS,
    );
  }

  /**
   * One check of a reel that stopped on its own (round 5). Inactive: nothing
   * is done and the time does not count. Still `readyToPlay`: the OS paused
   * it, so it stays paused until the athlete resumes it. Otherwise a stall:
   * nudged (STALL_NUDGE_MAX per stall) and escalated once neither its
   * currentTime nor its buffered position moved for STALL_ESCALATE_MS.
   */
  private stopTick(k: number): void {
    const s = this.slots[k];
    if (!this.stoppedWhileWanted(k)) {
      s.stalled = false;
      s.nudges = 0;
      return;
    }
    const time = this.currentTimeOf(k);
    const buffered = this.buffered(k);
    if (this.inactive) {
      // Data back while inactive is not resumed (see statusChanged).
      if (s.stalled && this.statusOf(k) === "readyToPlay") {
        s.stalled = false;
        s.nudges = 0;
      }
      if (s.stalled) {
        s.stallTime = time;
        s.stallBuffered = buffered;
        s.stallAt = this.now();
      }
      this.armResume(k);
      return;
    }
    const status = this.statusOf(k);
    if (status === null || status === "error") return;
    if (status === "readyToPlay") {
      if (s.stalled) {
        // Data came back (its statusChange may still be on its way): one
        // nudge, as that event gives; still stopped at the next check is the OS's pause.
        s.stalled = false;
        s.nudges = 0;
        this.nudge(k);
        this.armResume(k);
        return;
      }
      this.osPause(k, status);
      return;
    }
    if (!s.stalled) {
      this.markStall(k);
      return;
    }
    if (time > s.stallTime + 0.05 || buffered > s.stallBuffered + 0.05) {
      // Slow but moving: the clock starts again.
      s.stallTime = time;
      s.stallBuffered = buffered;
      s.stallAt = this.now();
    } else if (this.now() - s.stallAt >= STALL_ESCALATE_MS) {
      this.escalateStall(k, buffered);
      return;
    }
    if (s.nudges < STALL_NUDGE_MAX) {
      s.nudges += 1;
      this.nudge(k);
    }
    this.armResume(k);
  }

  /**
   * The OS stopped the visible reel while its item could play (round 5:
   * headphones unplugged, a call, Siri, Music taking the audio): it stays
   * paused, shown as paused, until the athlete resumes it. Never nudged.
   */
  private osPause(k: number, status: string): void {
    const s = this.slots[k];
    reelPoolWarn("os_pause", {
      slot: k,
      index: s.index,
      at: s.lastTime,
      status,
      file: redactReelUrl(s.url),
    });
    this.osPaused = true;
    this.applyPlayback();
    this.emit();
  }

  /**
   * A stall that made no progress for STALL_ESCALATE_MS climbs the page's
   * stall ladder (round 5): reload (only when the reel is not whole in the
   * buffer), then a fresh player, then the page. The ladder level is kept
   * across playing frames, so it always ends in Try again.
   */
  private escalateStall(k: number, buffered: number): void {
    const s = this.slots[k];
    const complete = this.bufferedWhole(k, buffered);
    reelPoolWarn("stall_stuck", {
      slot: k,
      index: s.index,
      at: s.lastTime,
      buffered,
      complete,
      nudges: s.nudges,
      status: this.statusOf(k),
      level: s.stallLevel,
      file: redactReelUrl(s.url),
    });
    this.endStall(k);
    s.recoveryLevel = Math.max(s.recoveryLevel, s.stallLevel);
    this.recover(k, "playback_stall", complete);
    s.stallLevel = Math.max(s.stallLevel, s.recoveryLevel);
  }

  private clearResume(k: number): void {
    const t = this.resumeTimers[k];
    if (t) clearTimeout(t);
    this.resumeTimers[k] = null;
  }

  private buffered(k: number): number {
    let b = 0;
    safe(() => {
      const v = (this.players[k] as { bufferedPosition?: number }).bufferedPosition;
      if (typeof v === "number" && Number.isFinite(v)) b = v;
    });
    return b;
  }

  private statusOf(k: number): string | null {
    let status: string | null = null;
    safe(() => {
      status = String(this.players[k].status);
    });
    return status;
  }

  /**
   * One step up the slot's recovery ladder. A stuck start reloads first; an
   * error or a swap that never settles skips the reload (the player itself
   * is suspect). Then a fresh native player; then the page's error path
   * (re-sign once, then cannot play), every time from there on. Bounded: each
   * step is taken once per page until a playing frame, a new page or Try again.
   */
  private recover(k: number, reason: RecoveryReason, downloading = false): void {
    const s = this.slots[k];
    // Only the visible page climbs the ladder (a neighbour's error only marks its slot broken).
    if (s.index === null || s.index !== this.active || !this.alive) return;
    this.clearStart(k);
    let step: RecoveryStep;
    // A reload of the same item would start its download over: only when nothing is arriving (round 4).
    if ((reason === "stuck" || reason === "playback_stall") && s.recoveryLevel < 1 && !s.broken && !downloading) step = "reload";
    else if (s.recoveryLevel < 2 && this.canFresh()) step = "fresh_player";
    else step = "page";
    if (step === "reload") {
      this.noteStep(k, step, reason);
      s.recoveryLevel = 1;
      this.reissue(k);
      return;
    }
    if (step === "fresh_player" && this.freshPlayer(k)) {
      this.noteStep(k, step, reason);
      s.recoveryLevel = 2;
      this.reissue(k);
      return;
    }
    // The page: a known-broken player with no fresh one left is never re-signed
    // into; the page shows cannot play at once. Otherwise the page re-signs
    // once, and that load goes to a fresh player when the slot is broken.
    const final = s.broken && !this.canFresh();
    this.handToPage(k, reason, final);
  }

  /**
   * The page's error path, once per load for telemetry (a stuck swap is
   * handed over again every SWAP_STALL_SKIP_MS, without a new event).
   */
  private handToPage(k: number, reason: RecoveryReason, final: boolean): void {
    const s = this.slots[k];
    if (s.index === null) return;
    if (s.gaveUpSeq !== s.seq) this.noteStep(k, "page", reason, { final });
    s.recoveryLevel = 3;
    s.gaveUpSeq = s.seq;
    const handler = this.errorHandlers.get(s.index);
    if (!handler) return;
    if (final) handler({ final: true });
    else handler();
  }

  /** Logs a recovery step and reports it to telemetry. */
  private noteStep(k: number, step: RecoveryStep, reason: RecoveryReason, extra: Record<string, unknown> = {}): void {
    const s = this.slots[k];
    reelPoolWarn("recover", {
      slot: k,
      index: s.index,
      step,
      reason,
      level: s.recoveryLevel,
      message: s.lastError,
      file: redactReelUrl(s.url),
      ...extra,
    });
    this.hooks.recovered?.(k, step, reason, s.lastError);
  }

  /**
   * The visible slot's player is broken and a load is about to go out: the
   * slot gets a fresh player first. False when none is left: the page is
   * told it cannot play (once per load) and nothing loads into the broken one.
   */
  private replaceBroken(k: number): boolean {
    const s = this.slots[k];
    if (this.canFresh() && this.freshPlayer(k)) {
      this.noteStep(k, "fresh_player", "error");
      s.recoveryLevel = Math.max(s.recoveryLevel, 2);
      return true;
    }
    if (s.gaveUpSeq !== s.seq) this.handToPage(k, "error", true);
    return false;
  }

  private canFresh(): boolean {
    return !!this.hooks.freshPlayer && this.freshBudget > 0 && this.freshTotal < MAX_FRESH_PLAYERS_PER_VIEWER;
  }

  /** Swaps the slot's player for a fresh one from the hook; false when none came. */
  private freshPlayer(k: number): boolean {
    const broken = this.players[k];
    let fresh: VideoPlayer | null = null;
    try {
      fresh = this.hooks.freshPlayer?.(k, broken) ?? null;
    } catch {
      fresh = null;
    }
    if (!fresh) return false;
    this.freshBudget -= 1;
    this.freshTotal += 1;
    const s = this.slots[k];
    safe(() => broken.pause());
    const swapping = s.inFlight;
    this.players[k] = fresh;
    // A swap still running on the broken player is abandoned (its result is dropped).
    s.inFlight = false;
    s.broken = false;
    s.playing = false;
    this.clearStall(k);
    this.endStall(k);
    s.bufferMode = null;
    const muted = this.muted;
    if (muted !== null) safe(() => (fresh!.muted = muted));
    this.applyBuffers();
    // The slot's VideoView moves to the fresh player now, on every path (a
    // load can install it without any other notification): a retired player
    // is released only once no view renders it (`bindView`, review round 3).
    this.emit();
    // The broken player drops its item (and any download still running for
    // it). With a swap still in flight there (one swap per player, C1), it
    // does so once that swap settles (`issue`'s settle).
    if (swapping) this.retiring.add(broken);
    else this.clearRetired(broken);
    return true;
  }

  // ---- view bindings (review 2026-12-11, round 3) ----

  /**
   * A mounted VideoView now renders `player` (the view calls it from a layout
   * effect, so after the commit that gave it the player). Returns the
   * unbind, for the effect's cleanup. A retired player is released only once
   * no view renders it (`whenUnbound`), so a native player is never released
   * while a VideoView still holds it.
   */
  bindView(player: VideoPlayer): () => void {
    this.viewRefs.set(player, (this.viewRefs.get(player) ?? 0) + 1);
    let bound = true;
    return () => {
      if (!bound) return;
      bound = false;
      const n = (this.viewRefs.get(player) ?? 1) - 1;
      if (n > 0) {
        this.viewRefs.set(player, n);
        return;
      }
      this.viewRefs.delete(player);
      const waiters = this.unboundWaiters.get(player);
      if (!waiters) return;
      this.unboundWaiters.delete(player);
      for (const fn of waiters) {
        try {
          fn();
        } catch {
          // Releasing never fails playback.
        }
      }
    };
  }

  /** A mounted VideoView renders `player`. */
  isViewBound(player: VideoPlayer): boolean {
    return (this.viewRefs.get(player) ?? 0) > 0;
  }

  /** Runs `fn` once no mounted VideoView renders `player` (at once when none does). */
  whenUnbound(player: VideoPlayer, fn: () => void): void {
    if (!this.isViewBound(player)) {
      fn();
      return;
    }
    const waiters = this.unboundWaiters.get(player) ?? [];
    waiters.push(fn);
    this.unboundWaiters.set(player, waiters);
  }

  /**
   * A retired player drops its item (`replaceAsync(null)`, so it stops
   * downloading; this covers the viewer's own useVideoPlayer originals too,
   * which only their hook releases), then goes to the hook to be released
   * (if the hook made it). After the pool is released (unmount) a retired
   * player is not touched: useVideoPlayer may already have released an
   * original, and the hook releases the fresh ones it made.
   */
  private clearRetired(player: VideoPlayer): void {
    if (!this.alive) return;
    const done = () => {
      try {
        this.hooks.retired?.(player);
      } catch {
        // Releasing never fails playback.
      }
    };
    let cleared: Promise<void> | undefined;
    try {
      cleared = player.replaceAsync(null) as Promise<void> | undefined;
    } catch {
      done();
      return;
    }
    Promise.resolve(cleared).then(done, done);
  }

  /** Loads the slot's current source again as a new item (the poster covers until its own frame). */
  private reissue(k: number): void {
    const s = this.slots[k];
    if (s.url === null) return;
    this.pauseSlot(k);
    s.seq += 1;
    s.loadedUrl = null;
    s.resigned = false;
    s.ready = s.played = s.ended = s.playing = false;
    s.stalls = 0;
    s.firstFrame = false;
    s.frameReported = false;
    s.frameSeenSeq = -1;
    s.progress = 0;
    s.playedS = 0;
    s.frameFrom = 0;
    s.lastTime = null;
    s.resumeAt = 0;
    this.issue(k);
    this.applyPlayback();
    this.emit();
    this.emitProgress();
  }

  // ---- visible first (jits-19w7.5) ----

  private closeGate(): void {
    if (this.gateTimer) clearTimeout(this.gateTimer);
    this.gateTimer = null;
    if (!this.options.visibleFirst) {
      this.gateOpen = true;
      return;
    }
    this.gateOpen = false;
    this.gateTimer = setTimeout(
      guardReels("player.neighbour_gate", () => this.openGate()),
      NEIGHBOUR_LOAD_DELAY_MS,
    );
  }

  private openGate(): void {
    if (this.gateTimer) clearTimeout(this.gateTimer);
    this.gateTimer = null;
    if (this.gateOpen) return;
    this.gateOpen = true;
    this.slots.forEach((_s, k) => this.issue(k));
  }

  /** The visible slot buffers as the platform likes; the others only a little ahead. */
  private applyBuffers(): void {
    const buffer = this.options.buffer;
    if (!buffer) return;
    this.slots.forEach((s, k) => {
      const mode = s.index !== null && s.index === this.active ? "visible" : "neighbour";
      if (s.bufferMode === mode) return;
      s.bufferMode = mode;
      const player = this.players[k];
      safe(() => {
        player.bufferOptions = {
          ...buffer[mode],
        } as VideoPlayer["bufferOptions"];
      });
    });
  }
}
