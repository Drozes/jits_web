/**
 * Side-effect-only component: keeps the PostHog identity in step with the
 * signed-in athlete and sends one `$screen` per route change (spec 6.4, 6.5).
 * Mounted once in app/_layout.tsx inside `<AuthProvider>`, next to
 * `<SentryUserBootstrap />`. Renders null; no-ops while analytics is off.
 */
import * as React from "react";
import { useSegments } from "expo-router";
import { normalizeScreenName } from "@jits/shared/analytics";
import { useAuth } from "@/lib/auth/hooks";
import { identifyAthlete, resetAnalyticsIfIdentified, trackScreen } from "./client";

export function AnalyticsBootstrapImpl(): null {
  const { user, athlete, isLoading } = useAuth();
  const userId = user?.id ?? null;
  const athleteId = athlete?.id ?? null;
  const status = athlete?.status ?? null;
  const platformRole = athlete?.platform_role ?? null;
  const isBot = athlete?.is_bot ?? false;

  React.useEffect(() => {
    if (athleteId && status) {
      // athletes.id is the distinct id, never the auth uid or the email.
      identifyAthlete({ athleteId, status, platformRole, isBot });
      return;
    }
    // Cold start: user is null until the session restores (isLoading), which
    // is not a sign-out. A signed-in user with no athlete row stays anonymous.
    if (!isLoading && !userId) resetAnalyticsIfIdentified();
  }, [athleteId, status, platformRole, isBot, userId, isLoading]);

  const segments = useSegments();
  const route = segments.join("/");
  React.useEffect(() => {
    const name = normalizeScreenName(route.split("/"));
    if (name) trackScreen(name);
  }, [route]);

  return null;
}
