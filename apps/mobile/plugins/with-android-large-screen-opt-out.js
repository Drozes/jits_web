const { withAndroidManifest, AndroidConfig } = require("expo/config-plugins");

/**
 * Keeps the app's orientation locks on large screens under targetSdk 36.
 *
 * WHY. For apps targeting Android 16 (API 36), the system ignores
 * screenOrientation, resizeableActivity, min/maxAspectRatio and
 * setRequestedOrientation() on displays with smallest width >= 600 dp
 * (tablets, unfolded foldables): the app fills the window in any orientation.
 * ELO RATED is a portrait phone app that locks orientation at runtime with
 * expo-screen-orientation (app.json initialOrientation PORTRAIT_UP; only the
 * match live screen turns to landscape), and its layouts were never designed
 * for a landscape tablet window.
 *
 * The documented temporary opt-out is this application-level property, which
 * restores the previous behavior (compatibility mode):
 * https://developer.android.com/about/versions/16/behavior-changes-16
 * ("Ignore orientation, resizability, and aspect ratio restrictions").
 *
 * THIS GOES AWAY AT API 37: the opt-out is ignored for apps targeting API 37.
 * Before raising targetSdk to 37 the app must handle large-screen layouts and
 * rotation, and this plugin should be deleted.
 */
const PROPERTY = "android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY";

/** The manifest half, pure, so the test can assert it without a prebuild. */
function allowRestrictedResizability(androidManifest) {
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(androidManifest);
  const properties = (application.property ?? []).filter(
    (p) => !(p.$ && p.$["android:name"] === PROPERTY),
  );
  properties.push({ $: { "android:name": PROPERTY, "android:value": "true" } });
  application.property = properties;
  return androidManifest;
}

module.exports = function withAndroidLargeScreenOptOut(config) {
  return withAndroidManifest(config, (cfg) => {
    allowRestrictedResizability(cfg.modResults);
    return cfg;
  });
};

module.exports.allowRestrictedResizability = allowRestrictedResizability;
module.exports.PROPERTY = PROPERTY;
