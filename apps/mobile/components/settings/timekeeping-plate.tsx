import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { getTimekeepingPrefs, setTimekeeperCreditMe } from "@jits/shared/api/highlight-share";
import { formatInstagramHandle } from "@jits/shared/utils";
import { Plate } from "@/components/ui/elo-system";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { SHIPPED_COPY, TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { useSendCeiling } from "@/lib/match-flow/send-timing";
import { useTimekeeperEnabled } from "@/lib/match-flow/use-timekeeper-enabled";

/**
 * The TIMEKEEPING section of Settings (P-TKS-08 frame 8). One neutral switch,
 * "Credit me on reels I film": off sets `athletes.timekeeper_credit_opt_out`,
 * which removes "Filmed by @handle" from FUTURE endcards and captions
 * (already rendered reels keep it, PM-TKS-8).
 *
 * Shown only while `timekeeper_role` is known ON (`useTimekeeperEnabled`), so
 * Settings is unchanged with the flag off (PM-TKS-83), and only for an
 * athlete with an Instagram handle (nothing to credit otherwise, and the row's
 * words name the handle). The "First look at winners' reels" row (TKS-371,
 * TKS-372) is NOT drawn while frame 6 is held (PM-TKS-83 M4); its column
 * `notification_preferences.enable_timekeeper_first_look` stays, unused.
 * Until the settings read lands (or if it fails) the row shows its words with
 * no switch, never a default ON. A flip goes back with a toast when the save
 * fails or gets no reply within `SEND_CEILING_MS`; the switch is inert while
 * its save runs.
 */
export function TimekeepingPlate({ athleteId, handle }: { athleteId: string | null | undefined; handle: string | null | undefined }) {
  const { enabled } = useTimekeeperEnabled();
  const [creditMe, setCreditMe] = React.useState<boolean | null>(null);
  const [saving, setSaving] = React.useState(false);
  const { within } = useSendCeiling();
  const active = enabled && !!athleteId && !!handle;

  React.useEffect(() => {
    if (!active || !athleteId) return;
    let cancelled = false;
    void getTimekeepingPrefs(supabase, athleteId).then((res) => {
      if (!cancelled && res.ok) setCreditMe(res.data.creditMe);
    });
    return () => {
      cancelled = true;
    };
  }, [active, athleteId]);

  const toggle = React.useCallback(() => {
    if (!athleteId || creditMe === null || saving) return;
    const prev = creditMe;
    setSaving(true);
    setCreditMe(!prev);
    void within(setTimekeeperCreditMe(supabase, athleteId, !prev)).then((res) => {
      if (!res.ok) {
        setCreditMe(prev);
        toast.error(SHIPPED_COPY.checkConnection);
      }
      setSaving(false);
    });
  }, [athleteId, creditMe, saving, within]);

  if (!active) return null;
  const label = TIMEKEEPER_COPY["TKS-369"];
  const description = TIMEKEEPER_COPY["TKS-370"]({ timekeeperHandle: formatInstagramHandle(handle) });
  const known = creditMe !== null;
  return (
    <View testID="settings-timekeeping" className="gap-2">
      <Text accessibilityRole="header" className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l px-1">
        {TIMEKEEPER_COPY["TKS-368"]}
      </Text>
      <Plate className="p-0 overflow-hidden">
        <Pressable
          testID="settings-timekeeping-credit"
          onPress={toggle}
          disabled={!known || saving}
          accessibilityRole={known ? "switch" : "text"}
          accessibilityLabel={label}
          accessibilityHint={description}
          accessibilityState={known ? { checked: creditMe, busy: saving } : { disabled: true }}
          className="flex-row items-center gap-3 px-4 py-3 active:bg-surface-4"
        >
          <View className="flex-1 min-w-0">
            <Text className="font-body-medium text-body text-ink mb-1">{label}</Text>
            <Text className="font-body text-small text-ink-3 leading-snug">{description}</Text>
          </View>
          {known ? (
            <Switch importantForAccessibility="no-hide-descendants" label={label} value={creditMe} disabled={saving} onValueChange={toggle} />
          ) : null}
        </Pressable>
      </Plate>
    </View>
  );
}
