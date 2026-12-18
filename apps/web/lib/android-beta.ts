/**
 * The Android beta, installed from /android while the Google Play listing
 * waits for approval. The APK sits on one GitHub release tagged
 * `android-beta`; each new build replaces the asset under the same name, so
 * this URL never changes.
 */
export const DEFAULT_ANDROID_APK_URL =
  "https://github.com/Drozes/jits_web/releases/download/android-beta/elorated-android-beta.apk";

/**
 * The opt-in link for the Google Play closed test. It works only for Google
 * accounts already on the tester list; anyone else sees a "not available"
 * page, so /android keeps the sideload download as its main action.
 */
export const ANDROID_PLAY_TESTING_URL = "https://play.google.com/apps/testing/com.elorated.mobile";

/** The release page that publishes the APK's SHA-256 checksum. */
export const ANDROID_BETA_RELEASE_URL = "https://github.com/Drozes/jits_web/releases/tag/android-beta";

/**
 * SHA-256 fingerprint of the certificate the APK is signed with. It must
 * match apps/web/public/.well-known/assetlinks.json (a test checks this).
 */
export const ANDROID_SIGNING_CERT_SHA256 =
  "B6:E4:B0:9A:E1:4A:0F:6A:8A:8A:5E:75:72:9E:16:A7:32:07:89:57:EA:52:9B:F7:1F:5A:38:62:52:CF:0C:D0";

/**
 * The APK download target: NEXT_PUBLIC_ANDROID_APK_URL when it is a valid
 * https URL (with no credentials), else the default release asset. Read as a
 * literal member expression, so a change needs a redeploy.
 */
export function androidApkUrl(raw: string | undefined = process.env.NEXT_PUBLIC_ANDROID_APK_URL): string {
  const value = raw?.trim();
  if (!value) return DEFAULT_ANDROID_APK_URL;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return DEFAULT_ANDROID_APK_URL;
    return url.href;
  } catch {
    return DEFAULT_ANDROID_APK_URL;
  }
}
