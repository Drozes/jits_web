import * as React from "react";
import { View } from "react-native";
import type { HomePost } from "@jits/shared/api/home-feed";
import { PostInfo } from "@/components/home/feed/post-info";
import { PostMedia } from "@/components/home/feed/post-media";
import { relationTag, watchLabel } from "@/lib/home-feed/copy";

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
}

/**
 * One highlight post: the poster opens the reel, the names open profiles.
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
      className="overflow-hidden rounded-md border border-hairline bg-surface-2"
      style={{ marginHorizontal: 16, marginBottom: 16 }}
      testID={`home-post-${post.id}`}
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
      />
      <PostInfo post={post} onOpenAthlete={props.onOpenAthlete} />
    </View>
  );
});
