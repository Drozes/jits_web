/**
 * Lazy loader for the native Google sign-in module (kept out of the startup
 * bundle path, and a seam for tests: jest cannot run a dynamic `import()`).
 */
export function loadGoogleSignin() {
  return import("@react-native-google-signin/google-signin");
}
