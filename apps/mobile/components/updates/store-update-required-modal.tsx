import { Modal, Text, View } from "react-native";
import { Wordmark } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { useModalPresentWatchdog } from "@/lib/updates/use-modal-present-watchdog";

export const STORE_REQUIRED_TITLE = "Update required";
export const STORE_REQUIRED_DEFAULT_BODY =
  "This version of ELO RATED is no longer supported. Update from the App Store to keep using the app.";

interface StoreUpdateRequiredModalProps {
  message: string | null;
  onUpdate: () => void;
}

// Deliberately a no-op: blocks Android back and iOS swipe-to-dismiss.
const blockClose = () => {};

/**
 * Full-screen, non-dismissible App Store gate for a binary below the server's
 * `min_supported_version`. Same shell as `CriticalUpdateModal`, one button,
 * no close. The watchdog remounts the Modal until iOS really presents it.
 */
export function StoreUpdateRequiredModal({ message, onUpdate }: StoreUpdateRequiredModalProps) {
  const { modalKey, onShow } = useModalPresentWatchdog(true);
  return (
    <Modal
      key={modalKey}
      visible
      transparent={false}
      animationType="none"
      statusBarTranslucent
      onRequestClose={blockClose}
      onShow={onShow}
    >
      <View
        accessibilityViewIsModal
        className="flex-1 bg-surface items-center justify-center px-6"
      >
        <View className="w-full max-w-md items-center gap-4">
          <Wordmark size="sm" />
          <Text accessibilityRole="header" className="font-heading text-title text-ink text-center">
            {STORE_REQUIRED_TITLE}
          </Text>
          <Text className="font-body text-callout text-ink-2 text-center">
            {message ?? STORE_REQUIRED_DEFAULT_BODY}
          </Text>
          <Button
            testID="store-update-required-update"
            label="Update"
            className="w-full mt-2"
            onPress={onUpdate}
          />
        </View>
      </View>
    </Modal>
  );
}
