/**
 * Settings > Connect Claude (jr_be spec 027): link a computer running the
 * elo-admin-mcp connector to the caller's staff access by typing the code it
 * shows.
 *
 * Reads no route parameters: a link or a notification only opens the screen,
 * it can never fill the code. Anyone the server does not call staff (or a
 * backend without the functions) is sent back to Settings.
 */
import * as React from "react";
import { AccessibilityInfo, ActivityIndicator, Platform, Text, View } from "react-native";
import { Redirect, type Href } from "expo-router";
import { AppHeader } from "@/components/layout/app-header";
import { PageContainer } from "@/components/layout/page-container";
import { Plate, GroupErrorLine } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { CodeEntry } from "@/components/settings/connect-claude/code-entry";
import { LinkedComputerList } from "@/components/settings/connect-claude/linked-computer-list";
import { PairingConfirm } from "@/components/settings/connect-claude/pairing-confirm";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { CONNECT_CLAUDE_COPY as COPY, staffLinkMessage } from "@/lib/staff/connect-claude-copy";
import { useConnectClaude } from "@/lib/staff/use-connect-claude";
import { useStaffLinkStatus } from "@/lib/staff/use-staff-link-status";

export default function ConnectClaudeScreen() {
  const tokens = useThemedTokens();
  const { data, error, refresh } = useStaffLinkStatus();
  const reload = React.useCallback(() => void refresh(), [refresh]);
  const flow = useConnectClaude(reload);

  React.useEffect(() => {
    if (flow.notice && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(flow.notice);
  }, [flow.notice]);

  if ((data && !data.staff) || (!data && error?.code === "RPC_MISSING")) {
    return <Redirect href={"/settings" as Href} />;
  }

  // Only a staff member can hold a lookup, so it is shown even before the
  // status read answers.
  const staff = data?.staff ? data : null;

  return (
    <>
      <AppHeader title={staff || flow.pending ? COPY.title : ""} back />
      <PageContainer
        noTabBar
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingTop: 24, gap: 24 }}
      >
        {flow.notice ? (
          <Plate testID="connect-claude-notice" accessibilityLiveRegion="polite">
            <Text className="font-body text-body leading-relaxed text-ink">{flow.notice}</Text>
          </Plate>
        ) : null}

        {flow.pending ? (
          <PairingConfirm
            request={flow.pending.request}
            fetchedAt={flow.pending.fetchedAt}
            confirmed={flow.confirmed}
            onConfirmedChange={flow.setConfirmed}
            onConnect={() => void flow.approve()}
            onNotNow={() => void flow.notNow()}
            onNotMe={() => void flow.notMe()}
            busy={flow.busy}
            error={flow.error}
          />
        ) : staff ? (
          <>
            <Text className="font-body text-body leading-relaxed text-ink-2">{COPY.intro}</Text>
            <CodeEntry
              code={flow.code}
              onChangeCode={flow.setCode}
              canSubmit={flow.canSubmit}
              onSubmit={() => void flow.submit()}
              busy={flow.busy === "lookup"}
              blocker={staff.blocker}
              error={flow.error}
            />
            <LinkedComputerList computers={staff.computers} onChanged={reload} />
          </>
        ) : error ? (
          <View className="gap-4" testID="connect-claude-unavailable">
            <GroupErrorLine message={staffLinkMessage(error.code)} />
            <Button label={COPY.retry} variant="secondary" height={44} onPress={reload} className="self-start" />
          </View>
        ) : (
          <ActivityIndicator testID="connect-claude-loading" color={tokens.textTertiary} />
        )}
      </PageContainer>
    </>
  );
}
