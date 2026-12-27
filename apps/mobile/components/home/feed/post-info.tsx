import { Pressable, Text, View } from "react-native";
import type { HomeAthlete, HomePost } from "@jits/shared/api/home-feed";
import { Avatar } from "@/components/ui/avatar";
import { DeltaChip } from "@/components/ui/elo-system/delta-chip";
import { usePalette } from "@/lib/theme/palette";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { typeStep } from "@/lib/typography";
import { methodText, ratingSpoken, titleParts } from "@/lib/home-feed/copy";

const AVATAR = 28;
/** A title line is 21 pt: with this above and below a name is a 45 pt target. */
const NAME_SLOP = { top: 12, bottom: 12, left: 4, right: 4 };
const SLOP_ROOM = NAME_SLOP.top;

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
      {titleParts(post).map((part, i) =>
        part.athleteId ? (
          <Pressable
            key={i}
            hitSlop={NAME_SLOP}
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
          <Text key={i} className="font-heading text-ink" style={style}>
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
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10 }}>
          {method ? (
            <Text className="font-body text-ink-2" style={typeStep("body")}>
              {method}
            </Text>
          ) : null}
          {delta != null ? (
            <View accessible accessibilityLabel={ratingSpoken(delta)} testID={`home-post-delta-${post.id}`}>
              <DeltaChip delta={delta} color={deltaColor} shown animate={false} style={typeStep("body")} />
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}
