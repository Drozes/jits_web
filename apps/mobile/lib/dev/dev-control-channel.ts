/**
 * DEV-ONLY: listen for simulator control messages addressed to this athlete
 * (`dev-control-protocol.ts`) and apply them to the dev-sim hooks. Mounted
 * once by `<ArenaOwner />`; a release build never subscribes.
 */
import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import { DEV_CONTROL_EVENT, devControlTopic } from "./dev-control-protocol";
import { devSimApply, devSimReadLaunchDefault } from "./dev-sim-hooks";

export function useDevControlChannel(athleteId: string): void {
  React.useEffect(() => {
    if (!__DEV__ || process.env.NODE_ENV === "test") return;
    devSimReadLaunchDefault();
    const ch = supabase
      .channel(devControlTopic(athleteId))
      .on("broadcast", { event: DEV_CONTROL_EVENT }, ({ payload }) => {
        const text = (payload as { config?: unknown })?.config;
        if (typeof text === "string") devSimApply(text);
      })
      .subscribe((status) => console.log(`[dev-sim] control channel ${status}`));
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [athleteId]);
}
