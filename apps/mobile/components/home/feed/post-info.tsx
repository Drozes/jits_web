import { Text, View } from "react-native";
import type { HomeAthlete, HomePost } from "@jits/shared/api/home-feed";
import { Avatar } from "@/components/ui/avatar";
import { DeltaChip } from "@/components/ui/elo-system/delta-chip";
import { usePalette } from "@/lib/theme/palette";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { typeStep } from "@/lib/typography";
import { methodText, ratingSpoken, titleParts, titleText } from "@/lib/home-feed/copy";

const AVATAR = 28;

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
        <Text
          className="font-heading text-ink"
          style={typeStep("subhead")}
          accessibilityLabel={titleText(post)}
          testID={`home-post-title-${post.id}`}
        >
          {titleParts(post).map((part, i) =>
            part.athleteId ? (
              <Text
                key={i}
                accessibilityRole="link"
                accessibilityLabel={`${part.text}, athlete profile`}
                onPress={() => onOpenAthlete(part.athleteId as string)}
                suppressHighlighting={false}
              >
                {part.text}
              </Text>
            ) : (
              part.text
            ),
          )}
        </Text>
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
