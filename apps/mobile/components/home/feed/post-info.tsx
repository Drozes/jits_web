import { Pressable, Text, View } from "react-native";
import type { HomeAthlete, HomePost } from "@jits/shared/api/home-feed";
import { Avatar } from "@/components/ui/avatar";
import { DeltaChip } from "@/components/ui/elo-system/delta-chip";
import { usePalette } from "@/lib/theme/palette";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { typeStep } from "@/lib/typography";
import { methodText, titleParts } from "@/lib/home-feed/copy";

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

/** Both athletes, winner in front. The names beside them are the links. */
function Faces({ athletes }: { athletes: [HomeAthlete, HomeAthlete] }) {
  // The card's own ground, so the two faces stay apart where they overlap.
  const tokens = useThemedTokens();
  return (
    <View style={{ flexDirection: "row" }}>
      {athletes.map((a, i) => (
        <View
          key={a.athleteId}
          style={{ marginLeft: i === 0 ? 0 : -8, zIndex: 2 - i, borderWidth: 2, borderColor: tokens.bgSecondary, borderRadius: 4 }}
        >
          <Avatar
            size={AVATAR}
            name={a.displayName}
            firstName={a.firstName}
            lastName={a.lastName}
            photoUrl={a.profilePhotoUrl}
            decorative
          />
        </View>
      ))}
    </View>
  );
}

export interface PostInfoProps {
  post: HomePost;
  onOpenAthlete: (athleteId: string) => void;
}

/**
 * "Pablo Hurtado beat Ali Aboutalebi", each name its own link. Separate
 * views, not nested text: a nested span takes no touch slop, and VoiceOver
 * ignores its label inside a labelled paragraph. The row's padding (cancelled
 * by its margin, so nothing moves) keeps the slop inside a parent's bounds.
 */
function TitleLine({ post, onOpenAthlete }: PostInfoProps) {
  const style = typeStep("subhead");
  const parts = titleParts(post);
  const names = parts.filter((part) => part.athleteId);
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
        part.athleteId ? (
          <Pressable
            key={i}
            hitSlop={slops[names.indexOf(part)]}
            style={{ flexShrink: 1 }}
            accessibilityRole="link"
            accessibilityLabel={`${part.text}, athlete profile`}
            onPress={() => onOpenAthlete(part.athleteId as string)}
          >
            {({ pressed }) => (
              <Text className={`font-heading ${pressed ? "text-ink-2" : "text-ink"}`} style={style}>
                {part.text}
              </Text>
            )}
          </Pressable>
        ) : (
          <Text key={i} {...UNSPOKEN} className="font-heading text-ink" style={style}>
            {part.text.trim()}
          </Text>
        ),
      )}
    </View>
  );
}

/** Title, method and time, and the viewer's own rating change on their own post. */
export function PostInfo({ post, onOpenAthlete }: PostInfoProps) {
  const p = usePalette();
  const method = methodText(post);
  const delta = post.ownEloDelta;
  const deltaColor = delta == null ? p.text3 : delta > 0 ? p.win : delta === 0 ? p.text3 : post.outcome === "draw" ? p.amber : p.loss;
  return (
    <View style={{ flexDirection: "row", gap: 10, padding: 12 }}>
      <Faces athletes={post.athletes} />
      <View style={{ flex: 1, gap: 4 }}>
        <TitleLine post={post} onOpenAthlete={onOpenAthlete} />
        <View {...UNSPOKEN} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10 }}>
          {method ? (
            <Text className="font-body text-ink-2" style={typeStep("body")}>
              {method}
            </Text>
          ) : null}
          {delta != null ? (
            <View testID={`home-post-delta-${post.id}`}>
              <DeltaChip delta={delta} color={deltaColor} shown animate={false} style={typeStep("body")} />
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}
