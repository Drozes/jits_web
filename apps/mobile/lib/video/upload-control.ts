/**
 * The upload actions UI and auth code call, WITHOUT importing the upload
 * manager.
 *
 * `video-upload-manager.ts` pulls in tus, the Supabase client and the file
 * system. Importing it from the auth context, the settings screen or a Film
 * Room card would drag that whole graph into every one of them (and every
 * test that renders them). So the manager registers its implementation
 * here when it loads, which it does at app start through
 * `<VideoUploadBootstrap />`, and callers go through these functions.
 * Before registration they are safe no-ops: nothing can be uploading if
 * the manager has never loaded.
 */
/** Mirrors `RetryResult` in the manager (kept here so this file imports nothing). */
export type RetryMatchUploadResult = "started" | "running" | "no_job" | "signed_out" | "other_athlete" | "needs_consent";

/**
 * What a reminder dismiss came to (jits-8pyo): "done" the server took it (or
 * is an older backend that sends no reminders), "queued" it could not be
 * sent now but is saved on this phone and resent on the next foreground,
 * reconnect or launch, "failed" it could not even be saved.
 */
export type ReminderDismissResult = "done" | "queued" | "failed";

export interface UploadControl {
  retry: (matchId: string) => Promise<RetryMatchUploadResult>;
  discard: (matchId: string) => Promise<boolean>;
  hasPending: () => Promise<boolean>;
  stopForSignOut: () => void;
  /**
   * Stop the upload reminder for the athlete's angle (jits-8pyo). `viewerId`
   * is the signed-in athlete as the UI knows it, used while the manager has
   * no owner yet. Optional so test doubles can omit it.
   */
  dismissReminder?: (matchId: string, viewerId?: string | null) => Promise<ReminderDismissResult>;
}

let impl: UploadControl | null = null;

export function registerUploadControl(control: UploadControl): void {
  impl = control;
}

/** Run a paused or failed upload now (see `retryMatchVideoUpload`). */
export function retryMatchUpload(matchId: string): Promise<RetryMatchUploadResult> {
  return impl ? impl.retry(matchId) : Promise.resolve("signed_out");
}

/** Drop a recording that can never upload (see `discardMatchVideoUpload`). */
export function discardMatchUpload(matchId: string): Promise<boolean> {
  return impl ? impl.discard(matchId) : Promise.resolve(false);
}

/** "I didn't film this" / "Stop reminders": "failed" when nothing is registered. */
export function dismissMatchUploadReminder(matchId: string, viewerId?: string | null): Promise<ReminderDismissResult> {
  return impl?.dismissReminder ? impl.dismissReminder(matchId, viewerId) : Promise.resolve("failed");
}

/** The signed-in athlete still owes the server a video. */
export function hasPendingMatchUploads(): Promise<boolean> {
  return impl ? impl.hasPending() : Promise.resolve(false);
}

/** Stop every runner and forget the leaving athlete's uploads. */
export function stopMatchUploadsForSignOut(): void {
  impl?.stopForSignOut();
}

/** Test-only. */
export function __setUploadControl(control: UploadControl | null): void {
  impl = control;
}
