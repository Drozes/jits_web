import { View } from "react-native";
import { SkeletonAvatar, SkeletonBlock, SkeletonProvider } from "@/components/ui/skeleton";

/** One post's shape: the 4:5 poster, the faces and two lines. */
function SkeletonPost() {
  return (
    <View
      className="overflow-hidden rounded-md border border-hairline bg-surface-2"
      style={{ marginHorizontal: 16, marginBottom: 16 }}
    >
      <SkeletonBlock radius="xs" style={{ width: "100%", aspectRatio: 4 / 5 }} />
      <View style={{ flexDirection: "row", gap: 10, padding: 12 }}>
        <SkeletonAvatar size={28} radius="xs" />
        <View style={{ flex: 1, gap: 6 }}>
          <SkeletonBlock width="70%" height={16} radius="xs" />
          <SkeletonBlock width="45%" height={12} radius="xs" />
        </View>
      </View>
    </View>
  );
}

/** The day heading and the first posts, in the feed's own geometry. */
export function FeedSkeleton() {
  return (
    <SkeletonProvider>
      <View testID="home-feed-skeleton" style={{ paddingTop: 12 }}>
        <View style={{ paddingHorizontal: 16, paddingBottom: 8, marginBottom: 12, gap: 6 }}>
          <SkeletonBlock width={120} height={20} radius="xs" />
          <SkeletonBlock width={180} height={12} radius="xs" />
        </View>
        <SkeletonPost />
        <SkeletonPost />
      </View>
    </SkeletonProvider>
  );
}
