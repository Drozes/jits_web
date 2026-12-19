import * as React from "react";
import { Text, View } from "react-native";
import { Image } from "expo-image";
import { athletePhotoSource } from "@/lib/athlete-photo";
import { cn } from "@/lib/cn";
import { ON_MEDIA } from "@/lib/theme/palette";
import { TRACKING, typeStep, type TypeStep } from "@/lib/typography";

/**
 * The one square athlete face (PFA W0, design sheet SHIP AV-1-1): a photo, or
 * "F·L" mono initials on the plate-bright square, with a 1px hairline-strong
 * edge and 2px corners at every size. It replaces the per-screen copies
 * (Avatar32, ProfileAvatar, CompetitorHeader, MatchCard's tile, AthleteTile)
 * as the M slices adopt it; nothing adopts it in W0.
 *
 * - `photoUrl` is the RAW `athletes.profile_photo_url` value (a storage key or
 *   an SSO URL). It is resolved through `athletePhotoSource`, the app wrapper
 *   of the shared `resolveProfilePhotoUrl`. A missing photo, or one that fails
 *   to load, shows the initials.
 * - Initials keep the middle dot ("D·K") and never drop below the 10px floor.
 *   At 20 the plate is too narrow for three mono glyphs at 10px, so it shows
 *   the first initial alone.
 * - Overlays: `ring` (the unwatched-reel ring, `unseen-ring` token, never red),
 *   and at most one of `live` (the green LIVE dot, top right) or `badge` (any
 *   node, bottom right). `live` wins when both are passed. The sheet allows
 *   no overlay at 20 or 24, so neither is drawn there.
 * - `onMedia` swaps the edge (and the live dot) to the ON_MEDIA palette for a
 *   face drawn over a poster or video.
 */

export const AVATAR_SIZES = [20, 24, 28, 40, 48, 56, 80, 112] as const;
export type AvatarSize = (typeof AVATAR_SIZES)[number];

/** Initials type per size: never under the 10px floor (`micro`), mono 700, ink. */
const INITIALS_STEP: Record<AvatarSize, TypeStep> = {
  20: "micro",
  24: "micro",
  28: "micro",
  40: "small",
  48: "callout",
  56: "subhead",
  80: "title-xl",
  112: "headline-2xl",
};

/** Sizes too narrow for letter spacing on "F·L" (the sheet sets 0 there). */
const TIGHT_SIZES: ReadonlySet<AvatarSize> = new Set<AvatarSize>([20, 24]);

/** The smallest size that may carry an overlay (sheet: never on 20 or 24). */
export const AVATAR_MIN_OVERLAY_SIZE = 28;

const RADIUS = 2;
/** The ring sits 2px outside the edge and is 2px thick (the ReelTile ring). */
const RING_GAP = 2;
const RING_WIDTH = 2;
const LIVE_DOT = 10;

export interface AvatarProps {
  size: AvatarSize;
  /** The display name: the accessibility label and the initials fallback. */
  name?: string | null;
  /** Preferred over `name` for the initials when either is set. */
  firstName?: string | null;
  lastName?: string | null;
  /** Raw `profile_photo_url` (storage key or SSO URL); null or absent shows initials. */
  photoUrl?: string | null;
  /** The unwatched-reel ring. */
  ring?: boolean;
  /** Bottom-right overlay (rating chip, FRIEND tag, gym tag). Ignored when `live` is set. */
  badge?: React.ReactNode;
  /** The green LIVE dot (top right). */
  live?: boolean;
  /** Drawn over a poster or video: ON_MEDIA edge and dot. */
  onMedia?: boolean;
  /** Hide from screen readers when the name is already read beside it. */
  decorative?: boolean;
  testID?: string;
}

function firstLetter(word: string | null | undefined): string {
  const w = (word ?? "").trim();
  return w ? w[0].toUpperCase() : "";
}

/**
 * "F·L" from the first and last name when given, else from the first and last
 * word of the display name; one letter for a single name; "?" for none. At 20
 * only the first initial is kept so the type stays at 10px.
 */
export function avatarInitials(
  input: { name?: string | null; firstName?: string | null; lastName?: string | null },
  size: AvatarSize = 40,
): string {
  let first = firstLetter(input.firstName);
  let last = firstLetter(input.lastName);
  if (!first && !last) {
    const parts = (input.name ?? "").trim().split(/\s+/).filter(Boolean);
    first = firstLetter(parts[0]);
    last = parts.length > 1 ? firstLetter(parts[parts.length - 1]) : "";
  }
  if (!first) {
    first = last;
    last = "";
  }
  if (!first) return "?";
  if (size === 20 || !last) return first;
  return `${first}·${last}`;
}

function labelOf(props: Pick<AvatarProps, "name" | "firstName" | "lastName">): string {
  const n = (props.name ?? "").trim();
  if (n) return n;
  const full = [props.firstName, props.lastName].map((s) => (s ?? "").trim()).filter(Boolean).join(" ");
  return full || "Athlete";
}

export function Avatar({
  size,
  name,
  firstName,
  lastName,
  photoUrl,
  ring,
  badge,
  live,
  onMedia,
  decorative,
  testID,
}: AvatarProps) {
  const src = athletePhotoSource(photoUrl);
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const showPhoto = !!src && failedSrc !== src;
  const canOverlay = size >= AVATAR_MIN_OVERLAY_SIZE;
  const showLive = canOverlay && !!live;
  const showBadge = canOverlay && !showLive && badge != null && badge !== false;
  const showRing = canOverlay && !!ring;
  const label = labelOf({ name, firstName, lastName });
  const id = (part: string) => (testID ? `${testID}-${part}` : undefined);

  const a11y = decorative
    ? { accessibilityElementsHidden: true, importantForAccessibility: "no-hide-descendants" as const }
    : { accessible: true, accessibilityRole: "image" as const, accessibilityLabel: label };

  return (
    <View testID={testID} style={{ width: size, height: size }} {...a11y}>
      {showRing ? (
        <View
          testID={id("ring")}
          pointerEvents="none"
          className="border-unseen-ring"
          style={{
            position: "absolute",
            top: -(RING_GAP + RING_WIDTH),
            left: -(RING_GAP + RING_WIDTH),
            right: -(RING_GAP + RING_WIDTH),
            bottom: -(RING_GAP + RING_WIDTH),
            borderWidth: RING_WIDTH,
            borderRadius: RADIUS + RING_GAP,
          }}
        />
      ) : null}
      <View
        testID={id("plate")}
        className={cn(
          "items-center justify-center overflow-hidden bg-surface-4",
          onMedia ? undefined : "border-hairline-strong",
        )}
        style={{
          width: size,
          height: size,
          borderRadius: RADIUS,
          borderWidth: 1,
          ...(onMedia ? { borderColor: ON_MEDIA.strong } : null),
        }}
      >
        {showPhoto ? (
          <Image
            testID={id("photo")}
            source={{ uri: src }}
            style={{ width: "100%", height: "100%" }}
            contentFit="cover"
            transition={150}
            onError={() => setFailedSrc(src)}
          />
        ) : (
          <Text
            testID={id("initials")}
            className="font-mono-bold tabular-nums text-ink"
            style={[
              typeStep(INITIALS_STEP[size]),
              { letterSpacing: TIGHT_SIZES.has(size) ? TRACKING.normal : TRACKING.caps },
            ]}
            numberOfLines={1}
            maxFontSizeMultiplier={1}
          >
            {avatarInitials({ name, firstName, lastName }, size)}
          </Text>
        )}
      </View>
      {showLive ? (
        <View
          testID={id("live")}
          pointerEvents="none"
          className={onMedia ? "rounded-full" : "rounded-full bg-positive border-surface"}
          style={{
            position: "absolute",
            top: -LIVE_DOT / 2,
            right: -LIVE_DOT / 2,
            width: LIVE_DOT,
            height: LIVE_DOT,
            borderWidth: 2,
            ...(onMedia ? { backgroundColor: ON_MEDIA.win, borderColor: ON_MEDIA.ground } : null),
          }}
        />
      ) : null}
      {showBadge ? (
        <View testID={id("badge")} pointerEvents="box-none" style={{ position: "absolute", right: -4, bottom: -4 }}>
          {badge}
        </View>
      ) : null}
    </View>
  );
}
