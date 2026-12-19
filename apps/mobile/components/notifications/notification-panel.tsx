/**
 * Bottom-sheet panel that lists recent notifications: challenges received,
 * accepted, declined, match results and ready reels, grouped by date, then a
 * "Missed" section for pending challenges past the freshness window
 * (jits-dq85.8). Rendered once, by `BellBootstrap`.
 *
 * Mirrors `apps/web/app/(app)/notifications/notification-list.tsx`.
 */
import * as React from "react";
import { Text, View } from "react-native";
import {
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import type { NotificationDateGroup } from "@jits/shared/types/notification";
import { getDateGroup } from "@jits/shared/utils";
import { SheetBackdrop, useSheetChrome } from "@/components/ui/sheet";
import { useSheetBackHandler } from "@/components/ui/use-sheet-back-handler";
import { bellItemRoute, type BellItem } from "@/lib/notifications/notification-items";
import { NotificationRow } from "./notification-item";

interface NotificationPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: BellItem[];
  /**
   * Pending challenges past the freshness window, listed after the feed.
   * Tappable like every challenge row (spec 4.5, AC-H15): they open the
   * Arena, where the athlete can challenge that opponent back.
   */
  missed?: BellItem[];
  /**
   * Opens a tappable row. A row is tappable when `bellItemRoute` gives it a
   * route: reels, challenges fresh or Missed (the Arena) and match results
   * (match detail).
   */
  onItemPress?: (item: BellItem) => void;
}

const renderBackdrop = (props: BottomSheetBackdropProps) => <SheetBackdrop {...props} />;

export function NotificationPanel({
  open,
  onOpenChange,
  items,
  missed = [],
  onItemPress,
}: NotificationPanelProps) {
  const ref = React.useRef<BottomSheetModal | null>(null);
  const chrome = useSheetChrome();

  // Only dismiss a sheet that is actually showing. Calling dismiss() on a gorhom
  // modal that was never presented (this effect's first run, open=false) or
  // that already closed itself (backdrop tap / pan down) leaves it stuck in
  // DISMISSING, so every later present() mounts and immediately tears down:
  // the bell looked dead.
  const wasOpen = React.useRef(false);
  React.useEffect(() => {
    if (open) ref.current?.present();
    else if (wasOpen.current) ref.current?.dismiss();
    wasOpen.current = open;
  }, [open]);

  // Android back closes the panel (jits-mafl.2 M7). It leaves `wasOpen` set:
  // a close dropped mid-present is re-issued (jits-mafl.2.1), and the close
  // itself clears it below, so `open` turning false never dismisses again.
  const back = useSheetBackHandler({
    open,
    onBack: () => {
      if (!wasOpen.current) return false;
      ref.current?.dismiss();
      return true;
    },
  });

  // Closed: onChange(-1), or only onDismiss for a close during the present
  // animation (jits-mafl.2.1), which never reaches onChange(-1).
  const handleClosed = React.useCallback(() => {
    wasOpen.current = false; // the sheet closed itself; don't dismiss again
    onOpenChange(false);
  }, [onOpenChange]);
  const handleSheetChange = React.useCallback(
    (idx: number) => {
      back.onChange(idx);
      if (idx === -1) handleClosed();
    },
    [back, handleClosed],
  );

  const groups = React.useMemo(() => {
    const result: { label: NotificationDateGroup; items: BellItem[] }[] = [];
    let current: (typeof result)[number] | null = null;
    for (const item of items) {
      const label = getDateGroup(item.createdAt);
      if (!current || current.label !== label) {
        current = { label, items: [] };
        result.push(current);
      }
      current.items.push(item);
    }
    return result;
  }, [items]);

  const renderRow = (item: BellItem) => (
    <View key={item.id} className="px-1">
      <NotificationRow
        item={item}
        onPress={onItemPress && bellItemRoute(item) ? () => onItemPress(item) : undefined}
      />
    </View>
  );

  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={["65%"]}
      // Fixed-height list with a BottomSheetScrollView, not a BottomSheetView,
      // so gorhom v5's default dynamic sizing would size it to a sliver.
      enableDynamicSizing={false}
      enablePanDownToClose
      onChange={handleSheetChange}
      onDismiss={handleClosed}
      backdropComponent={renderBackdrop}
      {...chrome}
      // Else gorhom makes the whole sheet one "Bottom Sheet" leaf, and
      // VoiceOver never reaches the rows (friend requests included).
      accessible={false}
    >
      <View className="border-b border-hairline px-4 pb-3">
        <Text className="font-heading text-callout text-ink uppercase tracking-caps-l">
          Notifications
        </Text>
      </View>

      <BottomSheetScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {items.length === 0 && missed.length === 0 ? (
          <View className="items-center py-12">
            <Text className="font-body text-body text-ink-2">
              No notifications yet
            </Text>
          </View>
        ) : (
          <>
            {groups.map((g) => (
              <View key={g.label}>
                <SectionLabel label={g.label} />
                {g.items.map((item) => renderRow(item))}
              </View>
            ))}
            {missed.length > 0 ? (
              <View testID="notification-missed">
                <SectionLabel label="Missed" />
                {missed.map((item) => renderRow(item))}
              </View>
            ) : null}
          </>
        )}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}

function SectionLabel({ label }: { label: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="px-4 pb-1 pt-4 font-mono-bold tabular-nums text-micro text-ink-3 uppercase tracking-caps-l"
    >
      {label}
    </Text>
  );
}
