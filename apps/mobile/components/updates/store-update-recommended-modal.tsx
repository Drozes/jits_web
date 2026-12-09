import { Modal, Text, View } from "react-native";
import { Wordmark } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { useModalPresentWatchdog } from "@/lib/updates/use-modal-present-watchdog";

export const STORE_RECOMMENDED_TITLE = "New version available";
export const STORE_RECOMMENDED_BODY =
  "Update ELO RATED from the App Store for the latest features and fixes.";

interface StoreUpdateRecommendedModalProps {
  onUpdate: () => void;
  onLater: () => void;
}

/**
 * Dismissible App Store prompt for a binary below the server's
 * `recommended_version`. Same shell as `CriticalUpdateModal`; Update is the
 * one Signal Red CTA, Later is secondary. Android back counts as Later.
 */
export function StoreUpdateRecommendedModal({ onUpdate, onLater }: StoreUpdateRecommendedModalProps) {
  const { modalKey, onShow } = useModalPresentWatchdog(true);
  return (
    <Modal
      key={modalKey}
      visible
      transparent={false}
      animationType="none"
      statusBarTranslucent
      onRequestClose={onLater}
      onShow={onShow}
    >
      <View
        accessibilityViewIsModal
        className="flex-1 bg-surface items-center justify-center px-6"
      >
        <View className="w-full max-w-md items-center gap-4">
          <Wordmark size="sm" />
          <Text accessibilityRole="header" className="font-heading text-title text-ink text-center">
            {STORE_RECOMMENDED_TITLE}
          </Text>
          <Text className="font-body text-callout text-ink-2 text-center">
            {STORE_RECOMMENDED_BODY}
          </Text>
          <Button
            testID="store-update-recommended-update"
            label="Update"
            className="w-full mt-2"
            onPress={onUpdate}
          />
          <Button
            testID="store-update-recommended-later"
            variant="secondary"
            label="Later"
            className="w-full"
            onPress={onLater}
          />
        </View>
      </View>
    </Modal>
  );
}
