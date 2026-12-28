import { Pressable, Text, View } from "react-native";
import type { HomeAthlete, HomePost } from "@jits/shared/api/home-feed";
import { Avatar } from "@/components/ui/avatar";
import { DeltaChip } from "@/components/ui/elo-system/delta-chip";
import { StatePressable } from "@/components/ui/state-pressable";
import { useBlockState, type BlockState } from "@/lib/moderation/block-store";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { methodText, titleParts } from "@/lib/home-feed/copy";
import { FEED_MAX_FONT_SCALE } from "@/lib/home-feed/layout";

const AVATAR = 28;
/**
 * A title line is 21 pt, and the second name may wrap under the first. So with
 * two names each reaches away from the other only, the first up and the second
 * down (44 pt); a single name takes both sides (45 pt).
 */
const ONE_NAME = [{ top: 12, bottom: 12, left: 4, right: 4 }];
const TWO_NAMES = [
  { top: 23, bottom: 0, left: 4, right: 4 },
  { top: 0, bottom: 23, left: 4, right: 4 },
];
const SLOP_ROOM = 23;
/** The cover's label already says the whole post: VoiceOver skips the repeats. */
const UNSPOKEN = {
  accessible: false,
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

/** Both athletes, winner first, side by side. The names beside them are the links. */
function Faces({ athletes }: { athletes: [HomeAthlete, HomeAthlete] }) {
  return (
    <View testID="home-post-faces" style={{ flexDirection: "row", gap: 4 }}>
      {athletes.map((a) => (
        <Avatar
          key={a.athleteId}
          size={AVATAR}
          name={a.displayName}
          firstName={a.firstName}
          lastName={a.lastName}
          photoUrl={a.profilePhotoUrl}
          decorative
        />
      ))}
    </View>
  );
}

export interface PostInfoProps {
  post: HomePost;
  onOpenAthlete: (athleteId: string) => void;
  /** Opens the reel, as the cover does. */
  onOpen: () => void;
}

/**
 * The opponent on an own post whose profile would not open, or null. The feed
 * sends no legal names for an opponent who is blocked either way, or whose
 * account others cannot read (suspended, banned, pending, deleted). A blocked
 * profile still opens (Unblock is there), so only the rest count, and only once
 * the blocks have been read.
 */
function unopenableOpponent(post: HomePost, blocks: BlockState): string | null {
  if (post.relation !== "own" || !blocks.loaded) return null;
  const other = post.athletes.find((a) => !a.isViewer);
  if (!other || other.firstName !== null || other.lastName !== null) return null;
  return blocks.ids.has(other.athleteId) ? null : other.athleteId;
}

/**
 * "Nico Ferrowick beat Oz Quillfeather", each name its own link. Separate
 * views, not nested text: a nested span takes no touch slop, and VoiceOver
 * ignores its label inside a labelled paragraph. The row's padding (cancelled
 * by its margin, so nothing moves) keeps the slop inside a parent's bounds.
 */
function TitleLine({ post, onOpenAthlete }: Pick<PostInfoProps, "post" | "onOpenAthlete">) {
  const style = typeStep("subhead");
  const parts = titleParts(post);
  const closed = unopenableOpponent(post, useBlockState());
  const names = parts.filter((part) => part.athleteId && part.athleteId !== closed);
  const slops = names.length > 1 ? TWO_NAMES : ONE_NAME;
  return (
    <View
      collapsable={false}
      pointerEvents="box-none"
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: 4,
        paddingVertical: SLOP_ROOM,
        marginVertical: -SLOP_ROOM,
        zIndex: 1,
      }}
      testID={`home-post-title-${post.id}`}
    >
      {parts.map((part, i) =>
        part.athleteId && part.athleteId !== closed ? (
          <Pressable
            key={i}
            hitSlop={slops[names.indexOf(part)]}
            style={{ flexShrink: 1 }}
            accessibilityRole="link"
            accessibilityLabel={`${part.text}, athlete profile`}
            onPress={() => onOpenAthlete(part.athleteId as string)}
          >
            {({ pressed }) => (
              <Text
                className={`font-heading ${pressed ? "text-ink-2" : "text-ink"}`}
                style={style}
                maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
              >
                {part.text}
              </Text>
            )}
          </Pressable>
        ) : (
          <Text
            key={i}
            {...UNSPOKEN}
            className="font-heading text-ink"
            // A name with no profile to open shrinks and wraps as a link does.
            style={part.athleteId ? [style, { flexShrink: 1 }] : style}
            maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
          >
            {part.text.trim()}
          </Text>
        ),
      )}
    </View>
  );
}

/**
 * Title, method and time, and the viewer's own rating change on their own post.
 * A tap anywhere but a name opens the reel; VoiceOver already has the cover for
 * that, so the row is no stop of its own (for TalkBack and a keyboard too; the
 * names inside stay reachable).
 */
export function PostInfo({ post, onOpenAthlete, onOpen }: PostInfoProps) {
  const p = usePalette();
  const method = methodText(post);
  const delta = post.ownEloDelta;
  const deltaColor = delta == null ? p.text3 : delta > 0 ? p.win : delta === 0 ? p.text3 : post.outcome === "draw" ? p.amber : p.loss;
  return (
    <StatePressable
      dim
      accessible={false}
      focusable={false}
      importantForAccessibility="no"
      onPress={onOpen}
      style={{ flexDirection: "row", gap: 10, padding: 12 }}
      testID={`home-post-info-${post.id}`}
    >
      <Faces athletes={post.athletes} />
      <View style={{ flex: 1, gap: 4 }}>
        <TitleLine post={post} onOpenAthlete={onOpenAthlete} />
        <View {...UNSPOKEN} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10 }}>
          {method ? (
            <Text
              className="font-body text-ink-2"
              style={typeStep("body")}
              maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
            >
              {method}
            </Text>
          ) : null}
          {delta != null ? (
            <View testID={`home-post-delta-${post.id}`}>
              <DeltaChip
                delta={delta}
                color={deltaColor}
                shown
                animate={false}
                style={typeStep("body")}
                maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
              />
            </View>
          ) : null}
        </View>
      </View>
    </StatePressable>
  );
}
