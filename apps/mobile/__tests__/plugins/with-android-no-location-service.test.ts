/**
 * expo-location's LocationTaskService (a location foreground service) is
 * removed from the merged manifest: the app never uses background location.
 *
 * Source: apps/mobile/plugins/with-android-no-location-service.js
 */
import withAndroidNoLocationService, {
  removeLocationTaskService,
  SERVICE,
} from "../../plugins/with-android-no-location-service";

type Node = { $: Record<string, string> };
type FakeManifest = {
  manifest: { $: Record<string, string>; application: Array<{ $: Record<string, string>; service?: Node[] }> };
};

const manifest = (services?: Node[]): FakeManifest => ({
  manifest: {
    $: { "xmlns:android": "http://schemas.android.com/apk/res/android" },
    application: [{ $: { "android:name": ".MainApplication" }, ...(services ? { service: services } : {}) }],
  },
});
const app = (m: FakeManifest) => m.manifest.application[0];
const named = (m: FakeManifest) => (app(m).service ?? []).filter((s) => s.$["android:name"] === SERVICE);

describe("removeLocationTaskService", () => {
  it("targets expo-location's fully qualified service class", () => {
    expect(SERVICE).toBe("expo.modules.location.services.LocationTaskService");
  });

  it("adds a tools:node=remove entry and declares the tools namespace", () => {
    const m = manifest();
    removeLocationTaskService(m);
    expect(named(m)).toEqual([{ $: { "android:name": SERVICE, "tools:node": "remove" } }]);
    expect(m.manifest.$["xmlns:tools"]).toBe("http://schemas.android.com/tools");
  });

  it("keeps other services and replaces an existing entry for the same class", () => {
    const other = { $: { "android:name": "expo.modules.notifications.service.ExpoFirebaseMessagingService" } };
    const m = manifest([other, { $: { "android:name": SERVICE, "android:foregroundServiceType": "location" } }]);
    removeLocationTaskService(m);
    expect(app(m).service).toEqual([other, { $: { "android:name": SERVICE, "tools:node": "remove" } }]);
  });

  it("is idempotent on a second run", () => {
    const m = manifest();
    removeLocationTaskService(m);
    removeLocationTaskService(m);
    expect(named(m)).toHaveLength(1);
  });

  it("registers an Android manifest mod", () => {
    const cfg = withAndroidNoLocationService({ name: "x", slug: "x" } as never) as unknown as {
      mods?: { android?: { manifest?: unknown } };
    };
    expect(typeof cfg.mods?.android?.manifest).toBe("function");
  });
});

describe("app.json", () => {
  it("runs the plugin", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { expo } = require("../../app.json") as { expo: { plugins: unknown[] } };
    expect(expo.plugins).toContain("./plugins/with-android-no-location-service");
  });
});
