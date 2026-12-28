import * as React from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import type { HomePost } from "@jits/shared/api/home-feed";
import { PostInfo } from "@/components/home/feed/post-info";
import { PostMedia } from "@/components/home/feed/post-media";
import { relationTag, watchLabel } from "@/lib/home-feed/copy";
import { FEED_MAX_FONT_SCALE } from "@/lib/home-feed/layout";
import { typeStep } from "@/lib/typography";

export interface FeedPostCardProps {
  post: HomePost;
  posterUrl: string | null;
  unseen: boolean;
  hidden: boolean;
  onOpen: (post: HomePost) => void;
  onOpenAthlete: (athleteId: string) => void;
  /** Keeps the media box for the zoom. */
  registerNode: (postId: string, node: View | null) => void;
  /** Keeps the media box for silent playback. */
  registerMedia: (postId: string) => (node: View | null) => void;
  /** The card's height, for the place it keeps if it goes away. */
  onHeight: (postId: string, height: number) => void;
  onPosterError: (path: string) => void;
  onPosterLoad: (path: string) => void;
}

const CARD = "overflow-hidden rounded-md border border-hairline bg-surface-2";
const MARGIN = { marginHorizontal: 16, marginBottom: 16 };

/**
 * The place a post keeps when it is removed or blocked while being read:
 * the same height, so nothing moves, and nothing of the post in it.
 */
export function FeedPostGone({ postId, height }: { postId: string; height: number }) {
  return (
    <View className={`${CARD} items-center justify-center`} style={[MARGIN, { height }]} testID={`home-post-gone-${postId}`}>
      <Text className="font-body text-ink-3" style={typeStep("small")} maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}>
        Highlight removed
      </Text>
    </View>
  );
}

/**
 * One highlight post: the poster and the text open the reel, the names open profiles.
 * Memoised: the list must not redraw while a video plays or the strip moves.
 */
export const FeedPostCard = React.memo(function FeedPostCard(props: FeedPostCardProps) {
  const { post, onOpen, registerNode, registerMedia } = props;
  const mediaRef = React.useMemo(() => {
    const playback = registerMedia(post.id);
    return (node: View | null) => {
      registerNode(post.id, node);
      playback(node);
    };
  }, [post.id, registerNode, registerMedia]);
  return (
    <View
      className={CARD}
      style={MARGIN}
      testID={`home-post-${post.id}`}
      onLayout={(e: LayoutChangeEvent) => props.onHeight(post.id, e.nativeEvent.layout.height)}
    >
      <PostMedia
        postId={post.id}
        posterPath={post.reel.posterPath}
        posterUrl={props.posterUrl}
        durationS={post.reel.durationS}
        unseen={props.unseen}
        tag={relationTag(post.relation)}
        hidden={props.hidden}
        label={watchLabel(post, { durationS: post.reel.durationS, unseen: props.unseen })}
        onPress={() => onOpen(post)}
        mediaRef={mediaRef}
        onPosterError={props.onPosterError}
        onPosterLoad={props.onPosterLoad}
      />
      <PostInfo post={post} onOpenAthlete={props.onOpenAthlete} onOpen={() => onOpen(post)} />
    </View>
  );
});
