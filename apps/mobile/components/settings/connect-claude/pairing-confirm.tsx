/**
 * "Connect this computer?" (jr_be spec 027, contracts 12.2). The computer's
 * name is its own claim and says so; it is cleaned and held to two lines so a
 * hostile one cannot push the warnings or the buttons away. The switch is off
 * every time the screen is shown, and gates the one primary button.
 */
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import type { StaffLinkRequest } from "@jits/shared/api";
import { Plate, GroupErrorLine } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { Switch } from "@/components/ui/switch";
import { Reveal } from "@/components/settings/connect-claude/reveal";
import {
  CONNECT_CLAUDE_COPY,
  osText,
  safeComputerText,
  sameNameText,
  scopeText,
  startedText,
} from "@/lib/staff/connect-claude-copy";
import type { ConnectBusy } from "@/lib/staff/use-connect-claude";

const COPY = CONNECT_CLAUDE_COPY.confirm;
/** How often "Started" is worked out again while the screen sits. */
const STARTED_TICK_MS = 15_000;

export interface PairingConfirmProps {
  request: StaffLinkRequest;
  /** When the lookup answered, to keep "Started" true on a reopened screen. */
  fetchedAt: number;
  confirmed: boolean;
  onConfirmedChange: (value: boolean) => void;
  onConnect: () => void;
  onNotNow: () => void;
  onNotMe: () => void;
  busy: ConnectBusy | null;
  error: string | null;
}

export function PairingConfirm({
  request,
  fetchedAt,
  confirmed,
  onConfirmedChange,
  onConnect,
  onNotNow,
  onNotMe,
  busy,
  error,
}: PairingConfirmProps) {
  const [, tick] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    const timer = setInterval(tick, STARTED_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  const elapsed = Math.max(0, (Date.now() - fetchedAt) / 1000);

  return (
    <View className="gap-4" testID="connect-claude-confirm">
      <Text accessibilityRole="header" className="font-heading text-title text-ink">
        {COPY.title}
      </Text>

      <Plate className="gap-4">
        <Fact label={COPY.nameLabel}>
          <View className="overflow-hidden">
            <Text testID="connect-claude-name" numberOfLines={2} className="font-body-medium text-subhead text-ink">
              {safeComputerText(request.name)}
            </Text>
          </View>
        </Fact>
        <Fact label={COPY.osLabel}>
          <Value>{osText(request.os)}</Value>
        </Fact>
        <Fact label={COPY.startedLabel}>
          <Value>{startedText(request.started_seconds_ago + elapsed)}</Value>
        </Fact>
        <Fact label={COPY.scopesLabel}>
          {request.scopes.map((scope, index) => (
            <Value key={`${index}-${scope}`}>{scopeText(scope)}</Value>
          ))}
        </Fact>
        <Fact label={COPY.staysLabel}>
          <Value>{COPY.stays}</Value>
        </Fact>
      </Plate>

      {request.same_name_connected_at ? (
        <Text className="font-body text-body leading-relaxed text-ink">
          {sameNameText(request.same_name_connected_at)}
        </Text>
      ) : null}
      <Text className="font-body text-body leading-relaxed text-ink">{COPY.look}</Text>
      <Text className="font-body-medium text-body leading-relaxed text-ink">{COPY.onlyIfYou}</Text>

      <Plate>
        {/* The whole row toggles for a sighted tap; the switch is the one a screen reader focuses. */}
        <Pressable
          testID="connect-claude-switch-row"
          accessible={false}
          onPress={() => onConfirmedChange(!confirmed)}
          disabled={busy !== null}
          className="min-h-11 flex-row items-center gap-3"
        >
          <Text className="flex-1 font-body text-body leading-relaxed text-ink">{COPY.switchLabel}</Text>
          <Switch
            testID="connect-claude-switch"
            label={COPY.switchLabel}
            value={confirmed}
            onValueChange={onConfirmedChange}
            disabled={busy !== null}
          />
        </Pressable>
      </Plate>

      <Reveal message={error}>
        <GroupErrorLine testID="connect-claude-error" message={error} />
      </Reveal>

      <Button
        testID="connect-claude-connect"
        label={COPY.connect}
        onPress={onConnect}
        disabled={!confirmed || (busy !== null && busy !== "approve")}
        busy={busy === "approve"}
        className="w-full"
      />
      <Button
        testID="connect-claude-not-now"
        label={COPY.notNow}
        variant="secondary"
        onPress={onNotNow}
        disabled={busy !== null && busy !== "not_now"}
        busy={busy === "not_now"}
        className="w-full"
      />
      <Button
        testID="connect-claude-not-me"
        label={COPY.notMe}
        variant="destructive"
        onPress={onNotMe}
        disabled={busy !== null && busy !== "not_me"}
        busy={busy === "not_me"}
        className="w-full"
      />
    </View>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View className="gap-1">
      <Text className="font-body text-small text-ink-3">{label}</Text>
      {children}
    </View>
  );
}

function Value({ children }: { children: React.ReactNode }) {
  return <Text className="font-body text-subhead text-ink">{children}</Text>;
}
