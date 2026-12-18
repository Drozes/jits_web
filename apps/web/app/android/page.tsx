import type { Metadata, Viewport } from "next";
import { AndroidBetaPage } from "@/components/android-beta/android-beta-page";

export const metadata: Metadata = {
  title: { absolute: "ELO RATED for Android (beta)" },
  description: "Install the ELO RATED Android beta while we wait for Google Play.",
  // Unlisted: shared with beta testers by link only.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0D0F14" };

/**
 * Public Android beta download page (outside the (app) group, like
 * /welcome). Served signed out in locked and unlocked mode: /android is in
 * PUBLIC_PATHS and LOCKED_ALLOWED_PATHS (lib/supabase/public-paths.ts).
 * Static: no cookies, headers or search params, so it prerenders.
 */
export default function AndroidPage() {
  return <AndroidBetaPage />;
}
