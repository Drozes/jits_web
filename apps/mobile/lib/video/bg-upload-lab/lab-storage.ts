import { File } from "expo-file-system";
import { getMatchHistory } from "@jits/shared/api/queries";
import type { supabase as SupabaseClient } from "@/lib/supabase/client";
import { labDir } from "./lab-log";
import { labObjectPath } from "./lab-ids";

/**
 * Storage side of the lab's "Transport only" mode (bead jits-oibe.4): sign a
 * PUT for a lab object in the `match-videos` bucket, and delete it again.
 * No `match_videos` row is ever written, so nothing in the video pipeline
 * sees the object (see `labObjectPath` for why the key is safe).
 */

type Client = typeof SupabaseClient;

export const LAB_BUCKET = "match-videos";
export const LAB_CONTENT_TYPE = "video/mp4";

/** Headers of the background PUT to a Supabase signed upload URL. */
export const LAB_UPLOAD_HEADERS: Readonly<Record<string, string>> = {
  "content-type": LAB_CONTENT_TYPE,
  "x-upsert": "true",
};

/**
 * The match whose storage folder the lab borrows: the athlete's most recent
 * finished match, where the bucket's insert policy already admits them.
 * Null when they have none (the lab then cannot run transport-only).
 */
export async function findLabHostMatchId(client: Client, athleteId: string): Promise<string | null> {
  const history = await getMatchHistory(client, athleteId);
  return history.find((row) => typeof row.match_id === "string" && row.match_id.length > 0)?.match_id ?? null;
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

/** Delete lab objects. Resolves the keys the server reported removed. */
export async function removeLabObjects(client: Client, paths: string[]): Promise<string[]> {
  if (paths.length === 0) return [];
  const { data, error } = await client.storage.from(LAB_BUCKET).remove(paths);
  if (error) throw new Error(error.message);
  return (data ?? []).map((object) => object.name);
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

/** Rewrite the attempts file (small: at most the 50 newest attempts). */
export function saveLabAttempts(attempts: LabAttempt[]): void {
  const file = new File(labDir(), ATTEMPTS_FILE);
  if (!file.exists) file.create();
  file.write(JSON.stringify(attempts.slice(-50)));
}
