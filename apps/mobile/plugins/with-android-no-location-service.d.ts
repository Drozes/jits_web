import type { ConfigPlugin } from "expo/config-plugins";

/** Types for the CommonJS config plugin (same shape as with-android-backup-rules.d.ts). */
declare const withAndroidNoLocationService: ConfigPlugin;

export default withAndroidNoLocationService;

export declare const SERVICE: string;
/** The manifest half, as a pure function, so it can be asserted directly. */
export declare function removeLocationTaskService<T>(androidManifest: T): T;
