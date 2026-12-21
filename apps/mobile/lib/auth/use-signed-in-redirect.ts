import * as React from "react";
import { useRouter } from "expo-router";
import { useScreenFocused } from "@/lib/navigation/use-screen-focused";
import { useAuth } from "./hooks";

/**
 * The signed-out screens' (Sign in, Sign up, Forgot password) "already
 * signed in, go Home" redirect. It only fires from the focused screen and
 * never while a password recovery is running: a recovery link opened over
 * these screens signs the user in while they stay mounted underneath, and a
 * `router.replace("/")` from one of them would replace the focused reset
 * password screen with Home before a password is chosen (S8 review B1).
 * Otherwise it is the old effect exactly.
 */
export function useSignedInRedirect(): void {
  const router = useRouter();
  const { user, isLoading, recoveryInProgress } = useAuth();
  const focused = useScreenFocused();

  React.useEffect(() => {
    if (!isLoading && user && focused && !recoveryInProgress) router.replace("/");
  }, [user, isLoading, focused, recoveryInProgress, router]);
}
