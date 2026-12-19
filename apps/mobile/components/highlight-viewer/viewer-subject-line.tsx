import * as React from "react";
import { Text, View } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { ON_MEDIA } from "@/lib/theme/palette";

/**
 * A public feed reel's subject line (jr_be spec 025 section 14, home feed
 * contract D2): the subject's name, then its source tag (`FRIEND`, `YOU
 * TIMED`) on the on-media badge, or no tag for anyone else's reel. Never
 * red, never the gain colour. Read as one element with the tile's words
 * (`Dana Okafor, from a friend`). With a name, a 28px face leads the line
 * (PFA M-2, SHIP AV-2-5): ON_MEDIA edge, decorative (the line names them).
 */
export function ViewerSubjectLine({
  name,
  tag,
  a11y,
  photoUrl,
}: {
  name: string | null;
  tag: string | null;
  a11y: string;
  /** The subject's raw `profile_photo_url`; initials when absent. */
  photoUrl?: string | null;
}) {
  if (!name && !tag) return null;
  const label = name ? `${name}${a11y}` : a11y.replace(/^,\s*/, "").replace(/^./, (c) => c.toUpperCase());
  return (
    <View testID="viewer-subject" pointerEvents="none" accessible accessibilityLabel={label} className="flex-row items-center gap-2">
      {name ? <Avatar size={28} name={name} photoUrl={photoUrl} onMedia decorative testID="viewer-subject-face" /> : null}
      {name ? (
        <Text className="font-heading text-callout" numberOfLines={1} style={{ color: ON_MEDIA.text, flexShrink: 1 }}>
          {name}
        </Text>
      ) : null}
      {tag ? (
        <View testID="viewer-subject-tag" className="rounded-xs px-1.5 justify-center" style={{ height: 18, backgroundColor: ON_MEDIA.badge }}>
          <Text className="font-mono-bold text-micro tracking-caps tabular-nums" style={{ color: ON_MEDIA.tagText }}>
            {tag}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
