import { connection, NextResponse } from "next/server";
import { androidApkUrl } from "@/lib/android-beta";

/**
 * Stable download link for the Android beta APK (/android). A 302 to the
 * current GitHub release asset; no-store so a browser or CDN never pins an
 * old target. connection() keeps the handler dynamic under cacheComponents.
 */
export async function GET() {
  await connection();
  const res = NextResponse.redirect(androidApkUrl(), 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
