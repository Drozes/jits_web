import { Directory, File, Paths } from "expo-file-system";
import { excludeFromBackup } from "@/modules/backup-exclusion";

/**
 * The background upload lab's on-disk log (bead jits-oibe.4).
 *
 * WHY ON DISK, AT ONCE. The lab exists to watch what happens while the app is
 * suspended, killed or relaunched by iOS. A process that dies sends nothing,
 * so every event and every AppState change is appended to a JSON-lines file
 * synchronously, before anything else happens with it; the next process
 * reads the file back and shows it. One line per entry, appended through a
 * file handle, so no write rewrites what an earlier process left.
 *
 * Everything lives under `Documents/bg-upload-lab/`, which is excluded from
 * iCloud backup (test files are up to 400 MB).
 */

export const LAB_DIR_NAME = "bg-upload-lab";
export const LAB_LOG_FILE_NAME = "lab-log.jsonl";
export const LAB_LOG_PREV_FILE_NAME = "lab-log.prev.jsonl";
/** Past this size the log is rotated to `lab-log.prev.jsonl` (one generation kept). */
export const LAB_LOG_MAX_BYTES = 2 * 1024 * 1024;

export interface LabLogEntry {
  /** Unix ms. */
  t: number;
  /** Short event name: `open`, `appstate`, `progress`, `complete`, `start`, `error`, ... */
  kind: string;
  /** The random id of the JS process that wrote it, so a relaunch is visible. */
  pid: string;
  [key: string]: unknown;
}

/** One id per JS process (module scope): a new value in the log means a new process. */
export const LAB_PROCESS_ID = Math.floor(Math.random() * 36 ** 4)
  .toString(36)
  .padStart(4, "0");

export function labDir(): Directory {
  const dir = new Directory(Paths.document, LAB_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
    excludeFromBackup(dir.uri);
  }
  return dir;
}

export function labLogFile(): File {
  return new File(labDir(), LAB_LOG_FILE_NAME);
}

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/**
 * Append one entry, synchronously, and return it as written. Never throws: a
 * logging failure must not break the lab (`error` carries it so the screen
 * can show it).
 */
export function appendLabLog(data: { kind: string; [key: string]: unknown }): {
  entry: LabLogEntry;
  error: string | null;
} {
  const entry: LabLogEntry = { ...data, t: Date.now(), pid: LAB_PROCESS_ID };
  try {
    const file = labLogFile();
    if (file.exists && (file.size ?? 0) > LAB_LOG_MAX_BYTES) {
      const prev = new File(labDir(), LAB_LOG_PREV_FILE_NAME);
      if (prev.exists) prev.delete();
      file.move(prev);
    }
    const target = labLogFile();
    if (!target.exists) target.create();
    const handle = target.open();
    try {
      handle.offset = handle.size ?? 0;
      handle.writeBytes(utf8(`${JSON.stringify(entry)}\n`));
    } finally {
      handle.close();
    }
    return { entry, error: null };
  } catch (err) {
    return { entry, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Parse the log text; malformed lines (a write cut by a kill) are skipped. */
export function parseLabLog(text: string): LabLogEntry[] {
  const out: LabLogEntry[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const value = JSON.parse(line) as unknown;
      if (value && typeof value === "object" && typeof (value as LabLogEntry).t === "number") {
        out.push(value as LabLogEntry);
      }
    } catch {
      // A partial last line from a killed process: skip it.
    }
  }
  return out;
}

/** The newest `limit` entries of the current log, oldest first. Empty when there is none. */
export function readLabLog(limit = 400): LabLogEntry[] {
  try {
    const file = labLogFile();
    if (!file.exists) return [];
    const all = parseLabLog(file.textSync());
    return all.slice(Math.max(0, all.length - limit));
  } catch {
    return [];
  }
}

function readLogFile(name: string): LabLogEntry[] {
  const file = new File(labDir(), name);
  return file.exists ? parseLabLog(file.textSync()) : [];
}

/** How many progress entries the shared log keeps (all other entries are kept). */
export const LAB_SHARE_PROGRESS_TAIL = 200;

/**
 * What "Share or copy log" sends: EVERY non-progress entry of the rotated
 * and the current file (open, appstate, start, complete, error, ...), plus
 * the newest `progressTail` progress entries, oldest first. Progress is the
 * only kind that piles up; the rest is the story of the run.
 */
export function readLabLogForShare(progressTail: number = LAB_SHARE_PROGRESS_TAIL): LabLogEntry[] {
  let all: LabLogEntry[];
  try {
    all = [...readLogFile(LAB_LOG_PREV_FILE_NAME), ...readLogFile(LAB_LOG_FILE_NAME)];
  } catch {
    return [];
  }
  // Stable: entries of the same millisecond keep their file order.
  const ordered = all.map((entry, i) => ({ entry, i })).sort((a, b) => a.entry.t - b.entry.t || a.i - b.i);
  const progressIndexes = ordered.filter(({ entry }) => entry.kind === "progress").map(({ i }) => i);
  const keptProgress = new Set(progressIndexes.slice(Math.max(0, progressIndexes.length - progressTail)));
  return ordered.filter(({ entry, i }) => entry.kind !== "progress" || keptProgress.has(i)).map(({ entry }) => entry);
}

/** Delete the current log (and the rotated one). */
export function clearLabLog(): void {
  for (const name of [LAB_LOG_FILE_NAME, LAB_LOG_PREV_FILE_NAME]) {
    const file = new File(labDir(), name);
    if (file.exists) file.delete();
  }
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

/** `HH:MM:SS.mmm` in local time. */
export function formatLabTime(t: number): string {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

/** One human line: time, process id, kind, then the remaining fields as JSON. */
export function formatLabLogLine(entry: LabLogEntry): string {
  const { t, kind, pid, ...rest } = entry;
  const extra = Object.keys(rest).length > 0 ? ` ${JSON.stringify(rest)}` : "";
  return `${formatLabTime(t)} [${pid}] ${kind}${extra}`;
}
