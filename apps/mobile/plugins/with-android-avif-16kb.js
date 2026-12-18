const { withProjectBuildGradle } = require("expo/config-plugins");

/**
 * Keeps libavif 16 KB page aligned: never lets org.aomedia.avif.android:avif
 * resolve to a 0.x release (Google Play 16 KB page size requirement for apps
 * targeting API 35+, https://developer.android.com/guide/practices/page-sizes).
 *
 * THE RISK. expo-image 3.0.x (SDK 54) declares
 * `com.github.bumptech.glide:avif-integration:4.16.0`, whose POM asks for
 * `org.aomedia.avif.android:avif:0.11.1.3c786d2`. That AAR's
 * libavif_android.so (arm64-v8a, x86_64) has 4 KB aligned LOAD segments.
 *
 * WHY THE APP IS SAFE TODAY (verified on a release assemble, 2026-12-17).
 * expo-image also depends on `com.github.penfeizhou.android.animation:glide-plugin:3.0.5`,
 * whose `avif:3.0.5` module asks for `avif:1.1.1.14d8e3c4`. Gradle's conflict
 * resolution picks the higher version, so the resolved graph already reads
 * `avif:0.11.1.3c786d2 -> 1.1.1.14d8e3c4` and the APK's libavif_android.so is
 * 16 KB aligned (llvm-readelf LOAD Align 0x4000; `zipalign -c -P 16` passes).
 * Glide's AVIF integration has therefore always run against avif 1.1.1 in this
 * app, which is also expo-image's own shipped configuration.
 *
 * WHAT THIS PLUGIN ADDS. A floor, not a pin: any request for an avif 0.x
 * version is resolved as 1.1.1.14d8e3c4, in every Gradle project. Today that
 * is a no-op (the graph already resolves there). It matters if a later
 * expo-image or penfeizhou release drops the 1.1.1 dependency: without it, the
 * 4 KB aligned 0.11 library would silently come back and Play would refuse
 * the upload. A request for 1.1.1 or newer is left alone.
 *
 * REJECTED: excluding `avif-integration`. It fixes nothing (libavif stays, via
 * penfeizhou) and only removes Glide's static AVIF decoder.
 *
 * Remove this plugin once expo-image itself requires a 16 KB aligned avif.
 */
const GROUP = "org.aomedia.avif.android";
const MODULE = "avif";
const MIN_VERSION = "1.1.1.14d8e3c4";
const MARKER = "// @elo with-android-avif-16kb";

const BLOCK = `
${MARKER} (16 KB page size: see apps/mobile/plugins/with-android-avif-16kb.js)
allprojects {
    configurations.all {
        resolutionStrategy.eachDependency { details ->
            if (details.requested.group == '${GROUP}' && details.requested.name == '${MODULE}' &&
                    details.requested.version != null && details.requested.version.startsWith('0.')) {
                details.useVersion '${MIN_VERSION}'
                details.because 'avif 0.x ships a 4 KB aligned libavif_android.so (Play 16 KB page size)'
            }
        }
    }
}
`;

/** The Gradle half, pure, so the test can assert it without a prebuild. */
function addAvifFloor(contents) {
  if (contents.includes(MARKER)) return contents;
  return `${contents.replace(/\s*$/, "\n")}${BLOCK}`;
}

module.exports = function withAndroidAvif16kb(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== "groovy") {
      throw new Error(
        "[with-android-avif-16kb] expected a Groovy android/build.gradle, got " +
          cfg.modResults.language,
      );
    }
    cfg.modResults.contents = addAvifFloor(cfg.modResults.contents);
    return cfg;
  });
};

module.exports.addAvifFloor = addAvifFloor;
module.exports.GROUP = GROUP;
module.exports.MODULE = MODULE;
module.exports.MIN_VERSION = MIN_VERSION;
module.exports.MARKER = MARKER;
