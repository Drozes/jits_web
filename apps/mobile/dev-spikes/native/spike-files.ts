/**
 * DEV-ONLY (native spikes, slice N; `tks-handoff/NATIVE-SPIKES.md`). Files of
 * a spike run: everything goes to `Documents/native-spikes/` so the owner can
 * send it to the Mac from the screen (`sendToMac`) or pull the folder with
 * `xcrun devicectl device copy from`.
 *
 * Reached only through `app/(app)/settings/native-spikes.tsx`, which requires
 * this folder under `__DEV__` only, so none of it is in a release bundle.
 */
import { Directory, File, Paths } from "expo-file-system";
import * as Legacy from "expo-file-system/legacy";
import { env } from "@/lib/env";

export const SPIKE_DIR_NAME = "native-spikes";
/** The Mac helper (`tools/native-spikes/spike-server.mjs`) listens here. */
export const HELPER_PORT = 8099;
/** The helper refuses every request without its per-run token (printed when it starts). */
export const HELPER_TOKEN_HEADER = "x-spike-token";

/** Where the helper is and the token it printed. */
export interface Helper {
  base: string;
  token: string;
}

export function helperHeaders(helper: Helper, extra: Record<string, string> = {}): Record<string, string> {
  return { ...extra, [HELPER_TOKEN_HEADER]: helper.token.trim() };
}

export function spikeDir(): Directory {
  const dir = new Directory(Paths.document, SPIKE_DIR_NAME);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** A run id that sorts by time and is safe in a file name and a storage key. */
export function newRunId(prefix: string): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${prefix}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** The helper's base URL: the Mac that serves the Supabase stack to this build, port 8099. */
export function defaultHelperBase(): string {
  try {
    const u = new URL(env.supabaseUrl);
    return `http://${u.hostname}:${HELPER_PORT}`;
  } catch {
    return `http://127.0.0.1:${HELPER_PORT}`;
  }
}

/** The saved run logs whose file name starts with `prefix` (for example `bg-`), newest first. */
export function savedRunLogs(prefix: string): File[] {
  return spikeDir()
    .list()
    .filter((e): e is File => e instanceof File && e.name.startsWith(prefix) && e.name.endsWith(".json"))
    .sort((a, b) => b.name.localeCompare(a.name));
}

/** Write a run's JSON log next to its media. Returns the file uri. */
export function writeRunLog(runId: string, log: unknown): string {
  const file = new File(spikeDir(), `${runId}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(JSON.stringify(log, null, 2));
  return file.uri;
}

/** Move a finished recording into the spike folder under the run id, keeping its extension. */
export function keepRecording(runId: string, uri: string): string {
  const source = new File(uri);
  const ext = (uri.split(".").pop() ?? "mov").toLowerCase();
  const dest = new File(spikeDir(), `${runId}.${ext}`);
  if (dest.exists) dest.delete();
  source.move(dest);
  return source.uri;
}

export async function fileInfo(uri: string): Promise<{ size: number | null; md5: string | null }> {
  const info = await Legacy.getInfoAsync(uri, { md5: true });
  if (!info.exists) return { size: null, md5: null };
  return { size: info.size ?? null, md5: info.md5 ?? null };
}

/**
 * Send one file to the Mac helper (`POST /files/<name>`), in the foreground,
 * as a raw body. Returns the helper's HTTP status.
 */
export async function sendToMac(helper: Helper, uri: string): Promise<number> {
  const name = uri.split("/").pop() ?? "file.bin";
  const res = await Legacy.uploadAsync(`${helper.base}/files/${encodeURIComponent(name)}`, uri, {
    httpMethod: "POST",
    uploadType: Legacy.FileSystemUploadType.BINARY_CONTENT,
    sessionType: Legacy.FileSystemSessionType.FOREGROUND,
    headers: helperHeaders(helper, { "content-type": "application/octet-stream" }),
  });
  return res.status;
}
