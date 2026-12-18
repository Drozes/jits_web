import type { ConfigPlugin } from "expo/config-plugins";

/** Types for the CommonJS config plugin (same shape as with-android-backup-rules.d.ts). */
declare const withAndroidAvif16kb: ConfigPlugin;

export default withAndroidAvif16kb;

export declare const GROUP: string;
export declare const MODULE: string;
export declare const MIN_VERSION: string;
export declare const MARKER: string;
/** The Gradle half, as a pure function of android/build.gradle, so it can be asserted directly. */
export declare function addAvifFloor(contents: string): string;
