import "../global.css";
import { useEffect, useState } from "react";
import { View } from "react-native";
import * as Sentry from "@sentry/react-native";
import { initSentry } from "@/lib/error-tracking/sentry";
import { AnalyticsBootstrap, initAnalytics } from "@/lib/analytics";
import * as SplashScreen from "expo-splash-screen";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { BebasNeue_400Regular } from "@expo-google-fonts/bebas-neue";
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_700Bold,
} from "@expo-google-fonts/dm-sans";
import {
  Inter_400Regular,
  Inter_400Regular_Italic,
  Inter_500Medium,
} from "@expo-google-fonts/inter";
import {
  JetBrainsMono_400Regular,
  JetBrainsMono_500Medium,
  JetBrainsMono_700Bold,
} from "@expo-google-fonts/jetbrains-mono";
import { AuthProvider } from "@/lib/auth/auth-context";
import { primeSignupFlagCache } from "@/lib/onboarding/signup-flow-flag";
import { ThemeProvider, restoreThemePreference, useThemeRestored } from "@/lib/theme";
import { ThemedStatusBar } from "@/lib/theme/themed-status-bar";
import { darkTokens } from "@/lib/tokens";
import { Toaster } from "@/components/ui/toast";
import { PushRegistrationBootstrap } from "@/lib/notifications/push-registration-bootstrap";
import { ensureAndroidChannel } from "@/lib/notifications/register-push";
import { SentryUserBootstrap } from "@/lib/error-tracking/sentry-user-bootstrap";
import { OnlinePresenceBootstrap } from "@/lib/presence/online-presence-bootstrap";
import { VideoUploadBootstrap } from "@/lib/video/video-upload-bootstrap";
import { OrientationBootstrap } from "@/lib/orientation-bootstrap";
import { ErrorBoundary } from "@/components/error-boundary";
import { OfflineBanner } from "@/components/offline-banner";
import { OtaUpdateBootstrap } from "@/components/updates/ota-update-bootstrap";
import { SplashReveal } from "@/components/ui/elo-system/splash-reveal";
import { SplashStatement } from "@/components/ui/elo-system/splash-statement";
import { SplashGlowStatement } from "@/components/ui/elo-system/splash-glow-statement";
import { getCachedElo } from "@/lib/splash/elo-cache";
import { getSplashVariant } from "@/lib/splash/splash-variant";
import {
  DEFAULT_SPLASH_VARIANT,
  SPLASH_REVEAL,
  SPLASH_VARIANT,
  type SplashVariant,
} from "@jits/shared/constants";

// Initialize Sentry before any component renders.
// No-ops when EXPO_PUBLIC_SENTRY_DSN is not set.
initSentry();

// Product analytics (PostHog, specs/posthog-analytics). No-ops without
// EXPO_PUBLIC_POSTHOG_KEY, and in dev unless EXPO_PUBLIC_POSTHOG_DEV=1.
initAnalytics();

// Keep the native splash up until the JS "Climb" overlay is mounted, so the
// hand-off is seamless. SplashReveal calls hideAsync() once it paints.
SplashScreen.preventAutoHideAsync().catch(() => {});

// Theme: follow the phone unless the athlete picked Light or Dark (spec
// signup-gk 8.1; stored choices are kept as is, no migration). Restore the
// stored preference now, while the native splash is up, and render nothing
// themed until it settles: the stored choice is applied AND NativeWind
// reports it (on a device that lands on the native appearance event, a frame
// or more later). Bounded at 400 ms in all, falling back to Auto, so the
// first themed frame is already in the athlete's theme.
void restoreThemePreference();

// signup_gk (spec signup-gk 6.2): read the cached flag into memory now, fire
// and forget, so an in-app sign-out (an active athlete's launch never resolves
// the flag) knows where to land without a storage read. Never awaited.
primeSignupFlagCache();

// Android: create the "default" notification channel at startup, not only on
// push registration, so it exists before any push arrives (the backend sends
// channelId 'default'). Idempotent, Android only, fire and forget.
ensureAndroidChannel().catch(() => {});

function RootLayout() {
  const [fontsLoaded] = useFonts({
    BebasNeue_400Regular,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
    Inter_400Regular,
    // Italic spans in the legal documents (jits-rog5.8): RN cannot slant a
    // custom font on iOS, so the face is loaded (a JS asset, OTA-safe).
    Inter_400Regular_Italic,
    Inter_500Medium,
    JetBrainsMono_400Regular,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });

  const themeRestored = useThemeRestored();
  const [revealDone, setRevealDone] = useState(false);
  const [targetElo, setTargetElo] = useState<number | null>(null);
  const [variant, setVariant] = useState<SplashVariant | null>(null);

  // Resolve which launch reveal to play. Best-effort, never blocks — a short
  // max-wait guarantees a variant is picked (and the native splash lifts) even
  // if AsyncStorage hangs.
  useEffect(() => {
    let settled = false;
    const apply = (v: SplashVariant) => {
      if (!settled) {
        settled = true;
        setVariant(v);
      }
    };
    getSplashVariant().then(apply);
    const fallback = setTimeout(() => apply(DEFAULT_SPLASH_VARIANT), 400);
    return () => clearTimeout(fallback);
  }, []);

  // Resolve the odometer target before mounting the overlay: the user's cached
  // ELO if we have one, else the brand default. Best-effort, never blocks — a
  // short max-wait guarantees the reveal mounts even if AsyncStorage hangs (the
  // only path that could otherwise leave the native splash stuck).
  useEffect(() => {
    let settled = false;
    const apply = (v: number) => {
      if (!settled) {
        settled = true;
        setTargetElo(v);
      }
    };
    getCachedElo().then((v) => apply(v ?? SPLASH_REVEAL.DEFAULT_ELO));
    const fallback = setTimeout(() => apply(SPLASH_REVEAL.DEFAULT_ELO), 400);
    return () => clearTimeout(fallback);
  }, []);

  // While fonts load and the theme restores, paint the Void background
  // (matches the native splash and the reveal) so there's never a white
  // flash if the native splash lifts early.
  if (!fontsLoaded || !themeRestored) return <View style={{ flex: 1, backgroundColor: darkTokens.bgPrimary }} />;

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <OrientationBootstrap />
        <ThemeProvider>
          {/* Status bar follows the app theme; light over the dark launch
            reveal. Screens over camera or video mount their own above it. */}
          <ThemedStatusBar overMedia={!revealDone} />
          <SafeAreaProvider>
            {/*
              BottomSheetModalProvider hosts the portal that all <BottomSheetModal>
              sheets (gym edit/create, share, notifications, etc.) render into, so
              they measure the full window regardless of where their trigger sits.
              OfflineBanner + Toaster stay above it so they stack over an open sheet.
            */}
            <BottomSheetModalProvider>
              <AuthProvider>
                <PushRegistrationBootstrap />
                <SentryUserBootstrap />
                <AnalyticsBootstrap />
                <OnlinePresenceBootstrap />
                <VideoUploadBootstrap />
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="(auth)" />
                  <Stack.Screen name="(app)" />
                  <Stack.Screen name="profile-setup" options={{ presentation: "modal" }} />
                  {/* Invites (jr_be spec 016): the link route works signed out and
                    only stores the token; invite setup is the invitee's one screen. */}
                  <Stack.Screen name="c/[token]" />
                  <Stack.Screen name="invite-setup" />
                  {/* Terms / Privacy full text (jits-rog5.8). Root level, not in
                    (app), so it opens signed out and over profile setup. */}
                  <Stack.Screen name="legal/[doc]" options={{ presentation: "modal" }} />
                </Stack>
              </AuthProvider>
            </BottomSheetModalProvider>
            <OfflineBanner />
            <Toaster />
            <OtaUpdateBootstrap suppressed={!revealDone} />
          </SafeAreaProvider>
          {!revealDone && variant === SPLASH_VARIANT.GLOW_STATEMENT && (
            <SplashGlowStatement onDone={() => setRevealDone(true)} />
          )}
          {!revealDone && variant === SPLASH_VARIANT.STATEMENT && (
            <SplashStatement onDone={() => setRevealDone(true)} />
          )}
          {!revealDone && variant === SPLASH_VARIANT.CLIMB && targetElo !== null && (
            <SplashReveal targetElo={targetElo} onDone={() => setRevealDone(true)} />
          )}
        </ThemeProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

// Wrap the root so Sentry can mount the feedback form provider (the
// shake-to-report form renders from here) and capture touch context. No-ops
// safely when Sentry is not initialized.
export default Sentry.wrap(RootLayout);
