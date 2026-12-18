/**
 * Android 16 large-screen opt-out: the application keeps its orientation
 * locks on sw600dp displays while targetSdk is 36 (ignored from API 37).
 *
 * Source: apps/mobile/plugins/with-android-large-screen-opt-out.js
 */
import withAndroidLargeScreenOptOut, {
  allowRestrictedResizability,
  PROPERTY,
} from "../../plugins/with-android-large-screen-opt-out";

type Node = { $: Record<string, string> };
type FakeManifest = {
  manifest: { $: Record<string, string>; application: Array<{ $: Record<string, string>; property?: Node[] }> };
};

const manifest = (properties?: Node[]): FakeManifest => ({
  manifest: {
    $: { "xmlns:android": "http://schemas.android.com/apk/res/android" },
    application: [{ $: { "android:name": ".MainApplication" }, ...(properties ? { property: properties } : {}) }],
  },
});
const props = (m: FakeManifest) => m.manifest.application[0].property ?? [];

describe("allowRestrictedResizability", () => {
  it("uses the documented Android 16 property name", () => {
    expect(PROPERTY).toBe("android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY");
  });

  it("adds the property on <application> with value true", () => {
    const m = manifest();
    allowRestrictedResizability(m);
    expect(props(m)).toEqual([{ $: { "android:name": PROPERTY, "android:value": "true" } }]);
  });

  it("keeps other properties, replaces a false value and is idempotent", () => {
    const other = { $: { "android:name": "some.other.PROPERTY", "android:value": "x" } };
    const m = manifest([other, { $: { "android:name": PROPERTY, "android:value": "false" } }]);
    allowRestrictedResizability(m);
    allowRestrictedResizability(m);
    expect(props(m)).toEqual([other, { $: { "android:name": PROPERTY, "android:value": "true" } }]);
  });

  it("registers an Android manifest mod", () => {
    const cfg = withAndroidLargeScreenOptOut({ name: "x", slug: "x" } as never) as unknown as {
      mods?: { android?: { manifest?: unknown } };
    };
    expect(typeof cfg.mods?.android?.manifest).toBe("function");
  });
});

describe("app.json", () => {
  it("runs the plugin", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { expo } = require("../../app.json") as { expo: { plugins: unknown[] } };
    expect(expo.plugins).toContain("./plugins/with-android-large-screen-opt-out");
  });
});
