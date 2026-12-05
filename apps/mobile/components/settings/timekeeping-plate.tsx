import * as React from "react";
import { Pressable, Text, View } from "react-native";
import {
  getTimekeepingPrefs,
  setTimekeeperCreditMe,
  setTimekeeperFirstLook,
  type TimekeepingPrefs,
} from "@jits/shared/api/highlight-share";
import { formatInstagramHandle } from "@jits/shared/utils";
import { Plate } from "@/components/ui/elo-system";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { SHIPPED_COPY, TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { useSendCeiling } from "@/lib/match-flow/send-timing";

type PrefKey = keyof TimekeepingPrefs;

/**
 * The TIMEKEEPING section of Settings (P-TKS-08 frame 8). Two neutral
 * switches, both on by default:
 *  - "Credit me on reels I film": off sets `athletes.timekeeper_credit_opt_out`,
 *    which removes "Filmed by @handle" from FUTURE endcards and captions
 *    (already rendered reels keep it, PM-TKS-8). Hidden while the athlete has
 *    no Instagram handle: with no handle there is nothing to credit and the
 *    server never credits one, and the row's words name the handle.
 *  - "First look at winners' reels": stored in
 *    `notification_preferences.enable_timekeeper_first_look`. First look
 *    itself is held, so nothing reads the value yet.
 * A switch flips at once and goes back with a toast when the save fails or
 * gets no reply within `SEND_CEILING_MS`; it is inert while its save runs.
 */
export function TimekeepingPlate({ athleteId, handle }: { athleteId: string | null | undefined; handle: string | null | undefined }) {
  const [prefs, setPrefs] = React.useState<TimekeepingPrefs | null>(null);
  const [saving, setSaving] = React.useState<PrefKey | null>(null);
  const { within } = useSendCeiling();

  React.useEffect(() => {
    if (!athleteId) return;
    let cancelled = false;
    void getTimekeepingPrefs(supabase, athleteId).then((res) => {
      if (!cancelled) setPrefs(res.ok ? res.data : { creditMe: true, firstLook: true });
    });
    return () => {
      cancelled = true;
    };
  }, [athleteId]);

  const toggle = React.useCallback(
    (key: PrefKey) => {
      if (!athleteId || !prefs || saving) return;
      const prev = prefs[key];
      const next = !prev;
      setSaving(key);
      setPrefs({ ...prefs, [key]: next });
      const write = key === "creditMe" ? setTimekeeperCreditMe(supabase, athleteId, next) : setTimekeeperFirstLook(supabase, athleteId, next);
      void within(write).then((res) => {
        if (!res.ok) {
          setPrefs((p) => (p ? { ...p, [key]: prev } : p));
          toast.error(SHIPPED_COPY.checkConnection);
        }
        setSaving(null);
      });
    },
    [athleteId, prefs, saving, within],
  );

  if (!athleteId || !prefs) return null;
  const showCredit = !!handle;
  return (
    <View testID="settings-timekeeping" className="gap-2">
      <Text accessibilityRole="header" className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l px-1">
        {TIMEKEEPER_COPY["TKS-368"]}
      </Text>
      <Plate className="p-0 overflow-hidden">
        {showCredit ? (
          <>
            <SwitchRow
              testID="settings-timekeeping-credit"
              label={TIMEKEEPER_COPY["TKS-369"]}
              description={TIMEKEEPER_COPY["TKS-370"]({ timekeeperHandle: formatInstagramHandle(handle) })}
              value={prefs.creditMe}
              busy={saving === "creditMe"}
              onToggle={() => toggle("creditMe")}
            />
            <View className="h-px bg-hairline-faint" />
          </>
        ) : null}
        <SwitchRow
          testID="settings-timekeeping-first-look"
          label={TIMEKEEPER_COPY["TKS-371"]}
          description={TIMEKEEPER_COPY["TKS-372"]}
          value={prefs.firstLook}
          busy={saving === "firstLook"}
          onToggle={() => toggle("firstLook")}
        />
      </Plate>
    </View>
  );
}

function SwitchRow({
  testID,
  label,
  description,
  value,
  busy,
  onToggle,
}: {
  testID: string;
  label: string;
  description: string;
  value: boolean;
  busy: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onToggle}
      disabled={busy}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value, busy }}
      className="flex-row items-center gap-3 px-4 py-3 active:bg-surface-4"
    >
      <View className="flex-1 min-w-0">
        <Text className="font-body-medium text-body text-ink mb-1">{label}</Text>
        <Text className="font-body text-small text-ink-3 leading-snug">{description}</Text>
      </View>
      <Switch importantForAccessibility="no-hide-descendants" label={label} value={value} disabled={busy} onValueChange={onToggle} />
    </Pressable>
  );
}
