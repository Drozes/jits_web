import * as React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { AppHeader } from "@/components/layout/app-header";
import { PageContainer } from "@/components/layout/page-container";
import { Plate } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { RepeatFlaggerRowCard } from "@/components/admin/repeat-flaggers";
import { useAuth, useIsAdmin } from "@/lib/auth/hooks";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useRepeatFlaggers } from "@/lib/admin/use-repeat-flaggers";
import { REPEAT_FLAGGERS_COPY as C } from "@/lib/admin/repeat-flaggers-copy";

/**
 * Admin > Repeat flaggers (B-42, plan 5.4, acceptance R4-03): athletes with 2
 * or more flagger-chosen cancels after a weight flag in the last 7 days, with
 * a link to their profile. Read only and modelled on Admin > Repeat
 * disputers: the soft limit is the server's (`flag_cancel_limited`), this
 * list changes nothing. Self-guards like the hub, and also redirects when
 * the server says not_admin.
 */
export default function AdminRepeatFlaggersScreen() {
  const { isLoading: authLoading } = useAuth();
  const isAdmin = useIsAdmin();
  const tokens = useThemedTokens();
  const { rows, isLoading, error, notAdmin, reload } = useRepeatFlaggers(isAdmin);

  if ((!authLoading && !isAdmin) || notAdmin) return <Redirect href="/" />;

  return (
    <>
      <AppHeader title={C.title} back />
      <PageContainer noTabBar contentContainerStyle={{ paddingTop: 24, gap: 12 }}>
        <Text className="font-body text-small text-ink-3 px-1">{C.intro}</Text>
        {isLoading ? (
          <View className="items-center py-16">
            <ActivityIndicator color={tokens.textTertiary} />
          </View>
        ) : error ? (
          <Plate variant="loss" className="gap-3">
            <Text testID="flaggers-error" className="font-body text-body text-ink leading-relaxed">
              {error}
            </Text>
            <Button variant="secondary" label={C.retry} height={36} className="self-start" onPress={reload} />
          </Plate>
        ) : (
          <>
            {rows.length === 0 ? (
              <Plate>
                <Text testID="flaggers-empty" className="font-body text-body text-ink-2">
                  {C.empty}
                </Text>
              </Plate>
            ) : (
              rows.map((row) => <RepeatFlaggerRowCard key={row.athleteId} row={row} />)
            )}
            <Button variant="secondary" label={C.refresh} height={36} className="self-start" onPress={reload} />
          </>
        )}
      </PageContainer>
    </>
  );
}
