/**
 * Ids and storage keys of the staff-only background upload lab
 * (`app/(app)/settings/bg-upload-lab.tsx`, bead jits-oibe.4).
 *
 * The lab drives the `EloBackgroundUpload` native session directly, the
 * same session the real upload manager will use once jits-n2im.9 wires it
 * in. Every task the lab starts carries an id that begins with
 * `LAB_UPLOAD_ID_PREFIX`, so the two can share the one session without
 * touching each other's tasks: a future reconcile in
 * `video-upload-manager.ts` MUST skip every id for which `isLabUploadId` is
 * true (and the lab only ever lists, cancels and acknowledges lab ids).
 */

export const LAB_UPLOAD_ID_PREFIX = "lab-";

/** File name prefix of every object the lab writes into the bucket. */
export const LAB_OBJECT_PREFIX = "lab-bgupload-";

/** True for an id the lab started (and only the lab may act on). */
export function isLabUploadId(id: string): boolean {
  return id.startsWith(LAB_UPLOAD_ID_PREFIX);
}

/**
 * A fresh id per attempt, never reused. The native store acknowledges
 * completions by id alone, so a reused id could drop a newer record unseen
 * (module README, `acknowledgeFinishedUploads`).
 */
export function newLabUploadId(now: number = Date.now(), random: () => number = Math.random): string {
  const tail = Math.floor(random() * 36 ** 6)
    .toString(36)
    .padStart(6, "0");
  return `${LAB_UPLOAD_ID_PREFIX}${now.toString(36)}-${tail}`;
}

/**
 * Storage key of one lab object in the `match-videos` bucket.
 *
 * The bucket's INSERT policy (`match_videos_insert`, jr_be
 * `20261006100000_match_timekeeper_join.sql`) admits
 * `<match_id>/<own athlete id>/...` only when the caller competed in (or
 * timed) that match. It does NOT need a `match_videos` row, so the lab
 * borrows the folder of one of the athlete's own matches and writes a file
 * no row names: the landing trigger flips only the row whose
 * `storage_path` equals the key (none), the upload rate cap counts
 * `match_videos` rows (none is written), and no pipeline lists the folder.
 * The file sits at the uploader level, never under `chunks/`, `normalized/`,
 * `poster/` or `highlights/`, which pipelines read.
 */
export function labObjectPath(matchId: string, athleteId: string, now: number = Date.now()): string {
  return `${matchId}/${athleteId}/${LAB_OBJECT_PREFIX}${now}.mp4`;
}
