const { withAndroidManifest, AndroidConfig } = require("expo/config-plugins");

/**
 * Removes expo-location's background location service from the merged
 * Android manifest.
 *
 * WHY. expo-location's library manifest
 * (node_modules/expo-location/android/src/main/AndroidManifest.xml) always
 * declares `.services.LocationTaskService` with
 * `android:foregroundServiceType="location"`. The app reads location only
 * while in use (app.json: isAndroidBackgroundLocationEnabled false, no
 * FOREGROUND_SERVICE permissions) and never starts location updates in a
 * task, so the service is dead weight. Left in, Google Play sees a location
 * foreground service and asks for a foreground service declaration (with a
 * video) the app cannot honestly give.
 *
 * `tools:node="remove"` drops the library's element at manifest merge time.
 * If background location is ever wanted, remove this plugin and declare the
 * service and its permissions on purpose.
 */
const SERVICE = "expo.modules.location.services.LocationTaskService";

/** The manifest half, pure, so the test can assert it without a prebuild. */
function removeLocationTaskService(androidManifest) {
  AndroidConfig.Manifest.ensureToolsAvailable(androidManifest);
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(androidManifest);
  const services = (application.service ?? []).filter(
    (s) => !(s.$ && s.$["android:name"] === SERVICE),
  );
  services.push({ $: { "android:name": SERVICE, "tools:node": "remove" } });
  application.service = services;
  return androidManifest;
}

module.exports = function withAndroidNoLocationService(config) {
  return withAndroidManifest(config, (cfg) => {
    removeLocationTaskService(cfg.modResults);
    return cfg;
  });
};

module.exports.removeLocationTaskService = removeLocationTaskService;
module.exports.SERVICE = SERVICE;
