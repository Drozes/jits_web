/**
 * Settings > Connect Claude (jr_be spec 027): link a computer running the
 * elo-admin-mcp connector to the caller's staff access by typing the code it
 * shows.
 *
 * Reads no route parameters: a link or a notification only opens the screen,
 * it can never fill the code. Anyone the server does not call staff (or a
 * backend without the functions) is sent back to Settings. Error reporting
 * takes no picture of this screen while it is focused.
 */
import * as React from "react";
import { AccessibilityInfo, ActivityIndicator, AppState, Platform, Text, View } from "react-native";
import { Redirect, useFocusEffect, type Href } from "expo-router";
import { AppHeader } from "@/components/layout/app-header";
import { PageContainer } from "@/components/layout/page-container";
import { Plate, GroupErrorLine } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { CodeEntry } from "@/components/settings/connect-claude/code-entry";
import { LinkedComputerList } from "@/components/settings/connect-claude/linked-computer-list";
import { PairingConfirm } from "@/components/settings/connect-claude/pairing-confirm";
import { Reveal, RevealContext, useRevealingScroll } from "@/components/settings/connect-claude/reveal";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { setScreenCaptureAllowed } from "@/lib/error-tracking/sentry";
import { CONNECT_CLAUDE_COPY as COPY, statusErrorMessage } from "@/lib/staff/connect-claude-copy";
import { markConnectClaudeOnTop } from "@/lib/staff/connect-claude-on-top";
import { useConnectClaude } from "@/lib/staff/use-connect-claude";
import { useStaffLinkStatus } from "@/lib/staff/use-staff-link-status";

export default function ConnectClaudeScreen() {
  const tokens = useThemedTokens();
  const { data, error, outdated, reload } = useStaffLinkStatus();
  const flow = useConnectClaude(reload);

  useFocusEffect(
    React.useCallback(() => {
      setScreenCaptureAllowed(false);
      return () => setScreenCaptureAllowed(true);
    }, []),
  );

  // A tapped push reads this screen again instead of opening a second one.
  useFocusEffect(React.useCallback(() => markConnectClaudeOnTop(reload), [reload]));

  // Coming back to the app does not refocus the screen, and the list may have changed.
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") reload();
    });
    return () => sub.remove();
  }, [reload]);

  React.useEffect(() => {
    if (flow.notice && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(flow.notice);
  }, [flow.notice]);

  // Only a staff member can hold a lookup, so it is shown even before the
  // status read answers.
  const staff = data?.staff ? data : null;
  const page = useRevealingScroll(flow.pending ? "confirm" : staff ? "main" : "wait", flow.notice);

  // Once "Try again" has read the list, an unconfirmed disconnect is answered.
  const tried = React.useRef(false);
  const [readAgain, setReadAgain] = React.useState(0);
  React.useEffect(() => {
    if (!tried.current || error || outdated) return;
    tried.current = false;
    setReadAgain((n) => n + 1);
  }, [error, outdated]);
  const retry = () => {
    tried.current = true;
    reload();
  };

  if ((data && !data.staff) || (!data && error?.code === "RPC_MISSING")) {
    return <Redirect href={"/settings" as Href} />;
  }

  const statusError = error ? (
    <Reveal message={statusErrorMessage(error.code)} passive>
      <View className="gap-4" testID="connect-claude-unavailable">
        <GroupErrorLine message={statusErrorMessage(error.code)} />
        <Button label={COPY.retry} variant="secondary" height={44} onPress={retry} className="self-start" />
      </View>
    </Reveal>
  ) : null;

  return (
    <RevealContext.Provider value={page.show}>
      <AppHeader title={staff || flow.pending || error ? COPY.title : ""} back />
      <PageContainer
        ref={page.ref}
        onScroll={page.onScroll}
        scrollEventThrottle={16}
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
            {statusError}
            <LinkedComputerList
              computers={staff.computers}
              onChanged={reload}
              stale={!!error || outdated}
              onDisconnect={() => {
                tried.current = false;
                flow.clearMessages();
              }}
              readAgain={readAgain}
            />
          </>
        ) : (
          statusError ?? (
            <ActivityIndicator testID="connect-claude-loading" color={tokens.textTertiary} />
          )
        )}
      </PageContainer>
    </RevealContext.Provider>
  );
}
