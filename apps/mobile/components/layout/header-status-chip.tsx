/**
 * The header status chip (spec 4.2, 4.3): on every tab root, it says whether
 * the athlete is live, how many others are on the mat and whether someone
 * wants them, and goes live in one tap. What it shows is
 * `describeHeaderChip` (`lib/arena/header-chip-model.ts`); this component
 * reads the stores, ticks while a countdown shows on a focused screen, and
 * routes the tap. Pushed screens get the non-interactive `HeaderLiveDot`
 * instead (decision Q1).
 *
 * While the athlete is the seated timekeeper of a `pending` or
 * `in_progress` match, the chip is `TIMEKEEPING` instead (TK-H6; timekeeper
 * mode A20, spec 9.1): it takes precedence over every live state, uses the
 * attention (amber) token and opens that match. Never during the completed
 * match's edit window, when the chip reports live status again (PM20).
 *
 * The `▪ CONFIRM` segment shows only for a two-athlete match (legacy or
 * own-weight), exactly as shipped. A timekeeper-mode athlete has no confirm
 * step (D-8, `caps.canConfirm` false: the timekeeper records and the result
 * counts at once), so their open match never draws it (`useConfirmOwed`).
 */
import * as React from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { Timer } from "lucide-react-native";
import type { MyTimekeepingMatch } from "@jits/shared/api/timekeeper";
import { LiveDot, PendingDot } from "@/components/ui/elo-system/live-pill";
import {
  arenaActions,
  useArenaSelfId,
  useArenaState,
  useGoLiveCancellable,
  useLiveIntent,
  useLiveSurface,
  useHasArenaController,
  useNeedsLocation,
  useNearbyCloseCount,
  useIncomingReopenSurface,
  useLiveSwitchDirection,
  useLiveSwitchPhase,
  type LiveSwitchDirection,
  type LiveSwitchPhase,
} from "@/lib/arena/arena-store";
import { ARENA_HREF, arenaMatchHref } from "@/lib/arena/constants";
import { openMatchToConfirm } from "@/lib/arena/open-match-to-confirm";
import { useOnMatCount } from "@/lib/arena/use-lobby-presence";
import { useMatchToConfirm } from "@/lib/match-flow/active-match-store";
import { isTimekeepingActive, useMyTimekeepingMatch } from "@/lib/match-flow/timekeeping-match-store";
import { shortName } from "@/lib/match-flow/short-name";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { usePalette } from "@/lib/theme/palette";
import { cn } from "@/lib/cn";
import { LiveMenuPopover } from "./live-menu-popover";
import { useConfirmOwed } from "./use-confirm-owed";
import {
  CHIP_HEIGHT,
  CHIP_MAX_WIDTH,
  CHIP_TARGET_HEIGHT,
  CONFIRM_COPY_COMPACT,
  FONT_PX,
  GLYPH_GAP,
  HEADER_CHIP_CONFIRM_TEST_ID,
  HEADER_CHIP_TEST_ID,
  LIVE_DOT_PX,
  NARROW_MIN_TEXT_SCALE,
  SEGMENT_PAD_X,
  chipAccessibilityValue,
  describeHeaderChip,
  effectiveScale,
  estimateChipWidth,
  layoutChip,
  statusPadRight,
  type ChipTone,
} from "@/lib/arena/header-chip-model";
import { msToNextSecond } from "@/lib/arena/fresh-countdown";
import { useScreenFocused } from "@/lib/navigation/use-screen-focused";

// ---------------------------------------------------------------------------
// Clock
// ---------------------------------------------------------------------------

/**
 * Re-renders on each second boundary of the countdown (`remainingMs` null
 * means none). Re-armed whenever the delay changes, so a countdown replacing
 * another ticks on its own boundary; `tick` in the deps re-arms equal delays.
 */
function useCountdownTicker(remainingMs: number | null): void {
  const [tick, setTick] = React.useState(0);
  const delay = remainingMs === null ? null : msToNextSecond(remainingMs);
  React.useEffect(() => {
    if (delay === null) return;
    const id = setTimeout(() => setTick((n) => n + 1), delay);
    return () => clearTimeout(id);
  }, [delay, tick]);
}

// ---------------------------------------------------------------------------
// Styling
// ---------------------------------------------------------------------------

const TEXT_TONE: Record<ChipTone, string> = {
  live: "text-positive",
  neutral: "text-ink-3",
  // Red is the border only; the copy stays readable ink.
  incoming: "text-ink",
};

/** The offline ring (`○`), drawn as a View. */
export const CHIP_RING_TEST_ID = "header-status-chip-ring";
/** The GOING LIVE / FINDING YOU pulse (UX 019), drawn in the glyph's slot. */
export const CHIP_PENDING_TEST_ID = "header-status-chip-pending";

const BORDER_TONE: Record<ChipTone, string> = {
  live: "border-positive",
  // Spec 4.3: offline and the degraded states draw an ink-3 outline.
  neutral: "border-ink-3",
  incoming: "border-cta",
};

// Literal for Tailwind's class scan; keep in step with FONT_PX.
const TEXT_CLASS = "font-mono-bold text-micro uppercase";
const TEXT_STYLE = { fontVariant: ["tabular-nums" as const] };

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * The interactive chip for a tab-root header. Reads the app-wide stores, so
 * it needs no props and no Provider.
 */
/** How long a second chip tap after a go-live tap is ignored (round 4). */
export const CHIP_DOUBLE_TAP_GUARD_MS = 300;

interface HeaderStatusChipProps {
  /** This header is the Arena tab's. */
  onArena?: boolean;
  /**
   * Reports the width the header leaves the chip that the chip does not use
   * (its slot minus its drawn row), so the header rating's post-match delta
   * shows only when it fits (jits-1ez5.4).
   */
  onSpareWidth?: (px: number) => void;
}

export function HeaderStatusChip(props: HeaderStatusChipProps = {}) {
  const timekeeping = useMyTimekeepingMatch(useArenaSelfId());
  if (isTimekeepingActive(timekeeping)) {
    return <TimekeepingChip match={timekeeping} onSpareWidth={props.onSpareWidth} />;
  }
  return <LiveStatusChip {...props} />;
}

/** How far each fitting step shrinks the TIMEKEEPING copy (as `layoutChip` steps). */
const TIMEKEEPING_SCALE_STEP = 0.05;

/**
 * The text scale `TIMEKEEPING` draws at in a slot `slotWidth` wide, fitted the
 * way `layoutChip` fits the live chip (the tab header rule: the chip runs its
 * own fit): the system scale capped at 1.3x, stepped down toward 1x, and on a
 * header narrower than the 160pt cap down to `NARROW_MIN_TEXT_SCALE`, so the
 * role label shrinks before it ellipsizes. Its width is the live chip's for
 * the same copy, with the stopwatch (`FONT_PX` wide, unscaled) for the dot.
 */
export function timekeepingTextScale(text: string, fontScale: number, slotWidth: number): number {
  const budget = Math.min(CHIP_MAX_WIDTH, Number.isFinite(slotWidth) && slotWidth > 0 ? slotWidth : CHIP_MAX_WIDTH);
  const scale = effectiveScale(fontScale);
  const floor = Math.min(scale, budget < CHIP_MAX_WIDTH ? NARROW_MIN_TEXT_SCALE : 1);
  const width = (s: number) =>
    estimateChipWidth({ glyph: "●", lead: text, name: null, tail: null }, s, null) + FONT_PX - LIVE_DOT_PX;
  let textScale = scale;
  while (width(textScale) > budget && textScale > floor) {
    textScale = Math.max(floor, Math.round((textScale - TIMEKEEPING_SCALE_STEP) * 100) / 100);
  }
  return textScale;
}

/**
 * `TIMEKEEPING` (TK-H6): the whole chip while on duty as a timekeeper. One
 * segment in the attention token (never Signal Red, never Gain Green), a
 * stopwatch for its glyph; the label starts `Live status:` like every chip
 * state and is never `Go live` / `Go offline` (the match-loop harness taps
 * those). A tap opens the match; it never navigates by itself.
 */
function TimekeepingChip({ match, onSpareWidth }: { match: MyTimekeepingMatch; onSpareWidth?: (px: number) => void }) {
  const router = useRouter();
  const p = usePalette();
  const { fontScale } = useWindowDimensions();
  const [slotWidth, setSlotWidth] = React.useState<number | null>(null);
  const [rowWidth, setRowWidth] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (onSpareWidth && slotWidth !== null && rowWidth !== null) onSpareWidth(Math.max(0, slotWidth - rowWidth));
  }, [onSpareWidth, slotWidth, rowWidth]);
  const [a = "", b = ""] = match.athletes.map((x) => shortName(x.displayName));
  const copy = TIMEKEEPER_COPY["TK-H6"];
  // As the live chip draws its fit: React Native ignores a multiplier cap
  // under 1, so a scale below 1x is reached by shrinking the font size.
  const textScale = timekeepingTextScale(copy.text, fontScale, slotWidth ?? CHIP_MAX_WIDTH);
  const textCap = Math.max(1, textScale);
  const drawnScale = Math.min(effectiveScale(fontScale), textCap);
  const textStyle = textScale < drawnScale - 1e-6 ? [TEXT_STYLE, { fontSize: (FONT_PX * textScale) / drawnScale }] : [TEXT_STYLE];
  return (
    <View
      testID="header-status-chip-slot"
      onLayout={(e) => setSlotWidth(Math.floor(e.nativeEvent.layout.width))}
      className="flex-row items-center justify-end"
      style={{ flexGrow: 1, flexShrink: 1 }}
    >
      <Pressable
        testID={HEADER_CHIP_TEST_ID}
        accessibilityRole="button"
        accessibilityLabel={copy.a11y({ a, b })}
        // navigate, not push: a double tap must not stack the match twice.
        onPress={() => router.navigate(arenaMatchHref(match.matchId) as never)}
        onLayout={(e) => setRowWidth(Math.ceil(e.nativeEvent.layout.width))}
        className="flex-row items-center active:opacity-70"
        style={{ height: CHIP_TARGET_HEIGHT, maxWidth: CHIP_MAX_WIDTH, paddingHorizontal: SEGMENT_PAD_X, gap: GLYPH_GAP, flexShrink: 1 }}
      >
        <View
          testID="header-status-chip-frame"
          pointerEvents="none"
          className="rounded-xs border border-attention"
          style={{ position: "absolute", top: (CHIP_TARGET_HEIGHT - CHIP_HEIGHT) / 2, bottom: (CHIP_TARGET_HEIGHT - CHIP_HEIGHT) / 2, left: 0, right: 0 }}
        />
        <Timer size={FONT_PX} color={p.amber} />
        <Text
          testID="header-status-chip-lead"
          numberOfLines={1}
          maxFontSizeMultiplier={textCap}
          className={cn(TEXT_CLASS, "text-attention")}
          style={textStyle}
        >
          {copy.text}
        </Text>
      </Pressable>
    </View>
  );
}

function LiveStatusChip({ onArena = false, onSpareWidth }: HeaderStatusChipProps) {
  const router = useRouter();
  const arena = useArenaState();
  const phase = useLiveSwitchPhase();
  const direction = useLiveSwitchDirection();
  const selfId = useArenaSelfId();
  const onMat = useOnMatCount(selfId);
  const nearbyClose = useNearbyCloseCount();
  const openMatch = useMatchToConfirm(selfId);
  // D-8: never CONFIRM for a timekeeper-mode match (no athlete confirm step).
  const confirmOwed = useConfirmOwed(openMatch?.matchId ?? null);
  const toConfirm = confirmOwed ? openMatch : null;
  const controllerReady = useHasArenaController();
  // Live as drawn, the overlay and pending: ONE snapshot, shared with the
  // Arena bar (rounds 5 and 6), restores and adoptions included.
  const surface = useLiveSurface();
  const display = surface.display;
  const needsLocation = useNeedsLocation();
  const cancellable = useGoLiveCancellable();
  const intent = useLiveIntent();
  const focused = useScreenFocused();
  // While on screen the chip can bring a tucked challenge back, so the prompt
  // may offer Later (AC-S4). Tab roots stay mounted (blurred) under pushed
  // screens, so it registers only while focused.
  useIncomingReopenSurface(focused);
  const { fontScale } = useWindowDimensions();
  const [menuOpen, setMenuOpen] = React.useState(false);
  // The width the header leaves the chip; null (the 160pt cap) until laid out.
  const [slotWidth, setSlotWidth] = React.useState<number | null>(null);
  // The chip's drawn width (its 44pt touch row), for the spare-width report.
  const [rowWidth, setRowWidth] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (onSpareWidth && slotWidth !== null && rowWidth !== null) onSpareWidth(Math.max(0, slotWidth - rowWidth));
  }, [onSpareWidth, slotWidth, rowWidth]);

  const model = describeHeaderChip({
    isLive: arena.isLive,
    drawnLive: surface.drawnLive,
    phase,
    direction,
    reconnecting: arena.reconnecting,
    lastLiveWriteFailed: arena.lastLiveWriteFailed,
    onMat,
    nearbyClose,
    outgoing: arena.outgoing,
    incoming: arena.incoming,
    incomingTucked: arena.incomingTucked,
    incomingCount: arena.incomingCount,
    confirm: toConfirm !== null,
    controllerReady,
    onArena,
    display,
    needsLocation,
    cancellable,
    intent,
    now: Date.now(),
  });

  // Tick only while a countdown is drawn, on the focused tab.
  useCountdownTicker(focused ? model.remainingMs : null);

  // The menu belongs to the live base state with no prompt sheet up (the
  // menu's native Modal would sit over the sheet and swallow its taps).
  const promptUp = arena.incoming !== null && !arena.incomingTucked;
  const menuAllowed = model.action === "popover" && !promptUp;
  React.useEffect(() => {
    if (!menuAllowed) setMenuOpen(false);
  }, [menuAllowed]);

  // A second chip tap right after a tap that started a go-live is the same
  // finger twice (the chip turned green under it): swallowed, so the live
  // menu does not pop open on an accidental double tap (round 4).
  const lastGoLiveTapAt = React.useRef<number | null>(null);
  const onPress = () => {
    const now = Date.now();
    if (lastGoLiveTapAt.current !== null && now - lastGoLiveTapAt.current < CHIP_DOUBLE_TAP_GUARD_MS) return;
    if (model.disabled) return;
    switch (model.action) {
      case "go-live":
        lastGoLiveTapAt.current = now;
        // A failure shows as OFFLINE · RETRY; a throw must not surface as an
        // unhandled rejection from a header tap.
        void arenaActions.goLive().catch(() => undefined);
        return;
      case "popover":
        if (menuAllowed) setMenuOpen(true);
        return;
      case "open-arena":
        router.navigate(ARENA_HREF);
        return;
      case "reopen-incoming":
        arenaActions.reopenIncoming();
        return;
      case "none":
        return;
    }
  };

  const textTone = TEXT_TONE[model.tone];
  const layout = layoutChip(model, fontScale, slotWidth ?? CHIP_MAX_WIDTH);
  const { confirmCopy } = layout;
  const confirmCompact = confirmCopy === CONFIRM_COPY_COMPACT;
  // React Native ignores a font multiplier cap under 1, so a narrow header's
  // text scale below 1x is reached by shrinking the font size itself.
  const textCap = Math.max(1, layout.textScale);
  const drawnScale = Math.min(effectiveScale(fontScale), textCap);
  const textStyle =
    layout.textScale < drawnScale - 1e-6
      ? [TEXT_STYLE, { fontSize: (FONT_PX * layout.textScale) / drawnScale }]
      : [TEXT_STYLE];

  return (
    <View
      testID="header-status-chip-slot"
      onLayout={(e) => {
        const w = Math.floor(e.nativeEvent.layout.width);
        setSlotWidth((prev) => (prev === w ? prev : w));
      }}
      className="flex-row items-center justify-end"
      style={{ flexGrow: 1, flexShrink: 1 }}
    >
      {/* The 44pt touch row: clips to CHIP_MAX_WIDTH, never to the 28pt frame. */}
      <View
        testID="header-status-chip-row"
        onLayout={(e) => {
          const w = Math.ceil(e.nativeEvent.layout.width);
          setRowWidth((prev) => (prev === w ? prev : w));
        }}
        className="flex-row items-center"
        style={{
          height: CHIP_TARGET_HEIGHT,
          maxWidth: CHIP_MAX_WIDTH,
          flexShrink: 1,
          overflow: "hidden",
        }}
      >
        {/* The drawn 28pt chip, centred in the row behind the segments. */}
        <View
          testID="header-status-chip-frame"
          pointerEvents="none"
          className={cn("overflow-hidden rounded-xs border", BORDER_TONE[model.tone])}
          style={{
            position: "absolute",
            top: (CHIP_TARGET_HEIGHT - CHIP_HEIGHT) / 2,
            bottom: (CHIP_TARGET_HEIGHT - CHIP_HEIGHT) / 2,
            left: 0,
            right: 0,
          }}
        >
          {model.tone === "live" ? (
            // The 10% green fill, from the theme's own green in either scheme.
            <View
              testID="header-status-chip-fill"
              className="bg-positive"
              style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, opacity: 0.1 }}
            />
          ) : null}
        </View>
        <Pressable
          testID={HEADER_CHIP_TEST_ID}
          // A chip with nothing to do (WAITING on the Arena itself) is read
          // as text, never as a button that does nothing.
          accessibilityRole={model.action === "none" && !model.disabled ? "text" : "button"}
          accessibilityLabel={model.accessibilityLabel}
          accessibilityHint={model.accessibilityHint}
          accessibilityValue={chipAccessibilityValue(model)}
          accessibilityState={{ disabled: model.disabled }}
          disabled={model.disabled}
          onPress={onPress}
          className="flex-row items-center active:opacity-70"
          style={{
            height: CHIP_TARGET_HEIGHT,
            paddingLeft: SEGMENT_PAD_X,
            paddingRight: statusPadRight(confirmCopy),
            flexShrink: 1,
            // If the header squeezes the chip, the status copy is cut at its
            // own edge and never draws under the CONFIRM segment.
            overflow: "hidden",
            gap: GLYPH_GAP,
          }}
        >
          {model.kind === "going-live" || model.kind === "finding-you" ? (
            // GOING LIVE (a network wait) or FINDING YOU (a fresh fix),
            // revealed 240 ms after the tap: never a still chip that reads
            // as a dead tap. Same 6pt slot as the other dots.
            <PendingDot size={LIVE_DOT_PX} testID={CHIP_PENDING_TEST_ID} />
          ) : model.glyph === "●" ? (
            <LiveDot size={LIVE_DOT_PX} />
          ) : model.glyph === "○" ? (
            // Not text: the bundled Mono Bold has no U+25CB (see VIEW_GLYPHS).
            <View
              testID={CHIP_RING_TEST_ID}
              className={cn("rounded-full border", BORDER_TONE[model.tone])}
              style={{ width: LIVE_DOT_PX, height: LIVE_DOT_PX }}
            />
          ) : (
            <Text
              maxFontSizeMultiplier={textCap}
              className={cn(TEXT_CLASS, textTone)}
              style={textStyle}
            >
              {model.glyph}
            </Text>
          )}
          <View className="flex-row items-center" style={{ flexShrink: 1 }}>
            {model.lead ? (
              <Text
                testID="header-status-chip-lead"
                numberOfLines={1}
                maxFontSizeMultiplier={textCap}
                className={cn(TEXT_CLASS, textTone)}
                style={[...textStyle, { flexShrink: 0 }]}
              >
                {model.lead}
              </Text>
            ) : null}
            {model.name ? (
              <Text
                testID="header-status-chip-name"
                numberOfLines={1}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={textCap}
                className={cn(TEXT_CLASS, textTone)}
                style={[...textStyle, { flexShrink: 1 }]}
              >
                {model.name}
              </Text>
            ) : null}
            {model.tail ? (
              <Text
                testID="header-status-chip-tail"
                numberOfLines={1}
                maxFontSizeMultiplier={textCap}
                className={cn(TEXT_CLASS, textTone)}
                style={[...textStyle, { flexShrink: 0 }]}
              >
                {model.tail}
              </Text>
            ) : null}
          </View>
        </Pressable>
        {toConfirm && confirmCopy ? (
          <Pressable
            testID={HEADER_CHIP_CONFIRM_TEST_ID}
            accessibilityRole="button"
            accessibilityLabel="Confirm result"
            // navigate, not push: a double tap must not stack the match
            // screen twice (an identical route is reused).
            onPress={() => openMatchToConfirm(router, toConfirm.matchId)}
            className="flex-row items-center justify-center active:opacity-70"
            style={{
              height: CHIP_TARGET_HEIGHT,
              // A real 44pt-wide target even for the lone `▪` (AC-H13).
              minWidth: CHIP_TARGET_HEIGHT,
              paddingRight: confirmCompact ? 0 : SEGMENT_PAD_X,
              flexShrink: 0,
            }}
          >
            <Text
              testID="header-status-chip-confirm-text"
              numberOfLines={1}
              maxFontSizeMultiplier={textCap}
              className={cn(TEXT_CLASS, textTone)}
              style={textStyle}
            >
              {confirmCopy}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <LiveMenuPopover visible={menuOpen} onClose={() => setMenuOpen(false)} />
    </View>
  );
}
