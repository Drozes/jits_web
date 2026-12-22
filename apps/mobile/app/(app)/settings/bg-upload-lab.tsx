import * as React from "react";
import { Redirect } from "expo-router";
import { useAuth, useIsAdmin } from "@/lib/auth/hooks";
import { BgUploadLabScreen } from "@/components/settings/bg-upload-lab/bg-upload-lab-screen";

/**
 * Staff-only background upload lab (bead jits-oibe.4, epic jits-oibe). In
 * release bundles on purpose: it is how the `EloBackgroundUpload` native
 * module is proven on a real iPhone, possibly through a production OTA to
 * App Store build 1.1 (29).
 *
 * Gate: staff means `useIsAdmin()` (platform role admin or founder), the
 * same check as the Admin hub. The entry row lives in the Settings admin
 * plate, which only staff see; this redirect is the defence in depth for a
 * deep link. Nothing of the lab mounts (no native listener, no log write)
 * until the gate passes.
 */
export default function BgUploadLabRoute() {
  const { isLoading, athlete } = useAuth();
  const isAdmin = useIsAdmin();

  if (isLoading) return null;
  if (!isAdmin) return <Redirect href="/" />;
  return <BgUploadLabScreen athleteId={athlete?.id ?? null} />;
}
