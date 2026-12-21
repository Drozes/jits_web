import { File } from "expo-file-system";
import { getMatchHistory } from "@jits/shared/api/queries";
import type { supabase as SupabaseClient } from "@/lib/supabase/client";
import { labDir } from "./lab-log";
import { isOwnLabObjectPath, labObjectPath } from "./lab-ids";

/**
 * Storage side of the lab's "Transport only" mode (bead jits-oibe.4): sign a
 * PUT for a lab object in the `match-videos` bucket, and delete it again.
 * No `match_videos` row is ever written, so nothing in the video pipeline
 * sees the object (see `labObjectPath` for why the key is safe).
 */

type Client = typeof SupabaseClient;

export const LAB_BUCKET = "match-videos";

/**
 * Content type of a lab upload, from the file's extension: `video/quicktime`
 * for a `.mov` (what the iPhone camera roll hands over), `video/mp4` for
 * everything else (the generated `.bin` test files included). Both are in
 * the bucket's `allowed_mime_types` (jr_be `20260610000000`).
 */
export function labContentType(fileName: string): string {
  return fileName.toLowerCase().endsWith(".mov") ? "video/quicktime" : "video/mp4";
}

/** Headers of the background PUT to a Supabase signed upload URL. */
export function labUploadHeaders(fileName: string): Record<string, string> {
  return { "content-type": labContentType(fileName), "x-upsert": "true" };
}

/**
 * The match whose storage folder the lab borrows: the athlete's most recent
 * finished match (a row with a `completed_at`), where the bucket's insert
 * policy already admits them. Null when they have none (the lab then cannot
 * run transport-only).
 */
export async function findLabHostMatchId(client: Client, athleteId: string): Promise<string | null> {
  const history = await getMatchHistory(client, athleteId);
  const host = history.find(
    (row) => typeof row.match_id === "string" && row.match_id.length > 0 && Boolean(row.completed_at),
  );
  return host?.match_id ?? null;
}

export interface LabSignedUpload {
  path: string;
  signedUrl: string;
}

/** Sign one upsert PUT for a fresh lab key. Throws with the storage error text. */
export async function createLabSignedUpload(
  client: Client,
  matchId: string,
  athleteId: string,
  now: number = Date.now(),
): Promise<LabSignedUpload> {
  const path = labObjectPath(matchId, athleteId, now);
  const { data, error } = await client.storage.from(LAB_BUCKET).createSignedUploadUrl(path, { upsert: true });
  if (error || !data?.signedUrl) throw new Error(error?.message ?? "No signed upload URL returned");
  return { path, signedUrl: data.signedUrl };
}

export interface LabRemoveResult {
  /** Keys the server reported removed. */
  removed: string[];
  /** Keys refused before any request: not `<match>/<athleteId>/lab-bgupload-...`. */
  refused: string[];
}

/**
 * Delete lab objects, and only lab objects of this athlete. Storage RLS lets
 * an athlete delete anything in their own folder (real match footage too),
 * so every key is checked with `isOwnLabObjectPath` and the rest are never
 * sent. Resolves the keys the server reported removed.
 */
export async function removeLabObjects(client: Client, paths: string[], athleteId: string): Promise<LabRemoveResult> {
  const allowed = paths.filter((path) => isOwnLabObjectPath(path, athleteId));
  const refused = paths.filter((path) => !isOwnLabObjectPath(path, athleteId));
  if (allowed.length === 0) return { removed: [], refused };
  const { data, error } = await client.storage.from(LAB_BUCKET).remove(allowed);
  if (error) throw new Error(error.message);
  const sent = new Set(allowed);
  return { removed: (data ?? []).map((object) => object.name).filter((name) => sent.has(name)), refused };
}

/** One lab upload attempt, kept on disk so a later process can clean it up. */
export interface LabAttempt {
  id: string;
  path: string;
  fileName: string;
  bytes: number;
  startedAt: number;
  deleted: boolean;
}

const ATTEMPTS_FILE = "lab-attempts.json";

/** How many attempts are kept, unless more are still undeleted. */
export const LAB_ATTEMPTS_KEPT = 50;

/**
 * Keep at most `max` attempts by dropping the OLDEST DELETED ones. An
 * undeleted attempt is never dropped: it is the only record of an object
 * still in the bucket (the server's orphan sweep never sees lab objects).
 */
export function trimLabAttempts(attempts: LabAttempt[], max: number = LAB_ATTEMPTS_KEPT): LabAttempt[] {
  let excess = attempts.length - max;
  if (excess <= 0) return attempts;
  return attempts.filter((a) => {
    if (excess > 0 && a.deleted) {
      excess--;
      return false;
    }
    return true;
  });
}

export function loadLabAttempts(): LabAttempt[] {
  try {
    const file = new File(labDir(), ATTEMPTS_FILE);
    if (!file.exists) return [];
    const value = JSON.parse(file.textSync()) as unknown;
    return Array.isArray(value) ? (value as LabAttempt[]) : [];
  } catch {
    return [];
  }
}

/** Rewrite the attempts file, trimmed by `trimLabAttempts`. Throws on a disk failure. */
export function saveLabAttempts(attempts: LabAttempt[]): void {
  const file = new File(labDir(), ATTEMPTS_FILE);
  if (!file.exists) file.create();
  file.write(JSON.stringify(trimLabAttempts(attempts)));
}
