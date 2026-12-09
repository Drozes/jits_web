import * as React from "react";
import { Text, View, type ViewStyle } from "react-native";
import { SkeletonBlock, SkeletonProvider } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/elo-system/button";

/**
 * Loading: an empty 9:16 poster frame, one skeleton bar with the registered
 * shimmer (Motion Rule registry, Ambient, while loading); a plain static
 * frame under Reduce Motion. Display only (touches reach the viewer).
 */
export function ViewerSkeleton({ frameStyle }: { frameStyle: ViewStyle }) {
  return (
    <View testID="viewer-skeleton" pointerEvents="none" className="self-center" style={frameStyle}>
      <SkeletonProvider>
        <SkeletonBlock testID="viewer-skeleton-frame" radius="md" style={{ width: frameStyle.width, height: frameStyle.height }} />
      </SkeletonProvider>
    </View>
  );
}

interface ViewerMessageProps {
  testID: string;
  message: string;
  /** Optional recovery action; the message alone when absent. */
  action?: { testID: string; label: string; variant: "primary" | "secondary"; onPress: () => void };
}

/**
 * A centred state message (not found, replaced, paused, error). Only its
 * button takes touches: a tap anywhere else still reaches the stories
 * viewer's tap zones underneath (spec 8.3).
 */
export function ViewerMessage({ testID, message, action }: ViewerMessageProps) {
  return (
    <View testID={testID} pointerEvents="box-none" className="flex-1 items-center justify-center gap-4 px-6">
      <Text pointerEvents="none" className="font-body text-callout text-ink text-center">{message}</Text>
      {action ? (
        <Button height={44} testID={action.testID} label={action.label} variant={action.variant} onPress={action.onPress} />
      ) : null}
    </View>
  );
}
