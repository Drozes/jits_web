import type { ConfigPlugin } from "expo/config-plugins";

/** Types for the CommonJS config plugin (same shape as with-android-backup-rules.d.ts). */
declare const withAndroidLargeScreenOptOut: ConfigPlugin;

export default withAndroidLargeScreenOptOut;

export declare const PROPERTY: string;
/** The manifest half, as a pure function, so it can be asserted directly. */
export declare function allowRestrictedResizability<T>(androidManifest: T): T;
