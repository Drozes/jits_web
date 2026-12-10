import * as React from "react";
import { Text, View } from "react-native";
import { Plate } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { Switch } from "@/components/ui/switch";
import { UNLISTED_GYMS_COPY as C } from "@/lib/admin/unlisted-gyms-copy";

export interface PublishPaneProps {
  /** The public name being published. */
  name: string;
  /** Ticked entries other than the survivor (they merge into it). */
  otherEntries: number;
  /** Active athletes on the ticked entries (each gets a push). */
  athletes: number;
  /** The staff claimant's name, when a ticked entry has one. */
  claimant: string | null;
  grantManager: boolean;
  onGrantManagerChange: (on: boolean) => void;
  busy: boolean;
  onPublish: () => void;
  onCancel: () => void;
}

/**
 * The publish confirm (AQ-9), drawn in place of the group form rather than
 * as a Modal, so no two Modals ever hand off: `Publish {name}?`, the body
 * (the merge sentence only when entries merge), the `Make {claimant} a
 * manager` switch (default on, only with a claim), then Publish / Cancel.
 */
export function UnlistedGymPublishPane(p: PublishPaneProps) {
  return (
    <Plate variant="accent" testID="unlisted-publish-pane" className="gap-4">
      <Text accessibilityRole="header" className="font-heading text-title text-ink">
        {C.publishTitle(p.name)}
      </Text>
      <Text className="font-body text-body text-ink">{C.publishBody(p.otherEntries, p.athletes)}</Text>
      {p.claimant ? (
        <View className="flex-row items-center justify-between gap-3">
          <Text className="flex-1 font-body text-callout text-ink">{C.makeManager(p.claimant)}</Text>
          <Switch
            testID="unlisted-publish-manager"
            label={C.makeManager(p.claimant)}
            value={p.grantManager}
            onValueChange={p.onGrantManagerChange}
            disabled={p.busy}
          />
        </View>
      ) : null}
      <View className="flex-row gap-3">
        <Button testID="unlisted-publish-cancel" variant="secondary" label={C.cancel} className="flex-1" height={48} disabled={p.busy} onPress={p.onCancel} />
        <Button testID="unlisted-publish-confirm" label={C.publishConfirm} className="flex-1" height={48} busy={p.busy} onPress={p.onPublish} />
      </View>
    </Plate>
  );
}
