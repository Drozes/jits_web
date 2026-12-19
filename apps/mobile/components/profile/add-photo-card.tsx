import { Text, View } from "react-native";
import { Button } from "@/components/ui/elo-system/button";

export const ADD_PHOTO_COPY = {
  title: "Add a photo",
  body: "Opponents and gym-mates see it on rankings, highlights and the Arena.",
  action: "Add photo",
} as const;

/**
 * The own-Profile `Add a photo` card (PFA M-2, SHIP AV-4-1), shown only while
 * the athlete has no photo. Its button is secondary (Share keeps Profile's
 * primary place) and runs the profile photo editor's pick-and-upload flow
 * through `onAdd`; the card goes once the photo lands.
 */
export function AddPhotoCard({ onAdd, busy }: { onAdd: () => void; busy?: boolean }) {
  return (
    <View testID="add-photo-card" className="bg-surface-3 border border-hairline-strong rounded-md" style={{ padding: 14, gap: 12 }}>
      <View style={{ gap: 4 }}>
        <Text className="font-heading text-callout text-ink">{ADD_PHOTO_COPY.title}</Text>
        <Text className="font-body text-body text-ink-2">{ADD_PHOTO_COPY.body}</Text>
      </View>
      <Button
        testID="add-photo-card-action"
        variant="secondary"
        label={ADD_PHOTO_COPY.action}
        height={44}
        className="w-full"
        busy={busy}
        onPress={onAdd}
      />
    </View>
  );
}
