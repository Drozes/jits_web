/**
 * DEV-ONLY (native spikes, slice N). Spike 2, iOS background upload on the
 * 1.0 binary: ONE `PUT` of a test file through `expo-file-system/legacy`
 * `createUploadTask` with the BACKGROUND session (plan section 6), to a
 * Supabase signed upload URL on the local integration stack, minted by the
 * Mac helper (`tools/native-spikes/spike-server.mjs`). With the helper's
 * relay (default) the bytes go through the Mac at a capped rate, so a 500 MB
 * upload outlasts a 10 minute screen lock and the helper logs the bytes that
 * arrive while the phone is locked.
 *
 * What the code says (the spike measures the rest): the legacy module makes
 * its background `URLSession` with a NEW random identifier per process
 * (`expo-file-system/ios/Legacy/NetworkingHelpers.swift` `createUrlSession`),
 * so a task that outlives the process still finishes in the OS, but the
 * relaunched JS can never re-attach to it; the server landing is then the
 * only completion signal.
 *
 * So the run log must survive the process (review F2): it is written to disk
 * on every app-state change (a few kB, synchronous, before iOS suspends the
 * app), and when the screen opens in a NEW process it marks every saved run
 * of an earlier process whose upload never resolved with `relaunchedAtMs`.
 * "Send saved upload logs" posts every saved `bg-*.json`, so a run whose
 * process died can still be judged (`spike-server.mjs verify`).
 */
import * as React from "react";
import { AppState, Platform } from "react-native";
import * as Device from "expo-device";
import * as Legacy from "expo-file-system/legacy";
import { fileInfo, helperHeaders, newRunId, savedRunLogs, spikeDir, writeRunLog, type Helper } from "./spike-files";

export type UploadMode = "relay" | "direct";

/** This JS process: a saved run with another value was started by an earlier process. */
const PROCESS_STARTED_AT_MS = Date.now();

interface Ticket {
  uploadUrl: string;
  objectPath: string;
  expiresAt: string | null;
  mode: UploadMode;
}

export interface BgRunLog {
  kind: "bg-upload-spike";
  version: 2;
  runId: string;
  sizeBytes: number;
  helperBase: string;
  mode: UploadMode;
  device: Record<string, unknown>;
  processStartedAtMs: number;
  /** Set by a later process that found this run unresolved: the process that ran it had ended. */
  relaunchedAtMs: number | null;
  file: { uri: string; size: number | null; md5: string | null } | null;
  ticket: Omit<Ticket, "uploadUrl"> | null;
  events: { at: number; msg: string }[];
  progress: { at: number; sent: number; total: number }[];
  uploadStartedAtMs: number | null;
  uploadResolvedAtMs: number | null;
  result: { status: number; body: string } | null;
  error: string | null;
}

const PROGRESS_EVERY_MS = 2_000;
const BG_PREFIX = "bg-";

function newLog(sizeBytes: number, helperBase: string, mode: UploadMode): BgRunLog {
  return {
    kind: "bg-upload-spike",
    version: 2,
    runId: newRunId("bg"),
    sizeBytes,
    helperBase,
    mode,
    device: { modelName: Device.modelName, osVersion: Device.osVersion, platform: Platform.OS },
    processStartedAtMs: PROCESS_STARTED_AT_MS,
    relaunchedAtMs: null,
    file: null,
    ticket: null,
    events: [],
    progress: [],
    uploadStartedAtMs: null,
    uploadResolvedAtMs: null,
    result: null,
    error: null,
  };
}

/** Mark the saved runs an earlier process left unresolved. Returns their run ids. */
function markRelaunchedRuns(): string[] {
  const marked: string[] = [];
  for (const file of savedRunLogs(BG_PREFIX)) {
    try {
      const log = JSON.parse(file.textSync()) as BgRunLog;
      if (log.kind !== "bg-upload-spike" || log.processStartedAtMs === PROCESS_STARTED_AT_MS) continue;
      if (log.uploadStartedAtMs === null || log.uploadResolvedAtMs !== null || log.relaunchedAtMs) continue;
      const now = Date.now();
      log.relaunchedAtMs = now;
      log.events.push({ at: now, msg: "relaunch: the screen opened in a new process; this run's upload promise is gone" });
      writeRunLog(log.runId, log);
      marked.push(log.runId);
    } catch {
      /* not a run log */
    }
  }
  return marked;
}

async function postLog(helper: Helper, runId: string, body: string): Promise<number> {
  const resp = await fetch(`${helper.base}/report/${encodeURIComponent(runId)}`, {
    method: "POST",
    headers: helperHeaders(helper, { "content-type": "application/json" }),
    body,
  });
  return resp.status;
}

export function useBgUploadRun() {
  const logRef = React.useRef<BgRunLog | null>(null);
  const [, bump] = React.useReducer((n: number) => n + 1, 0);
  const [busy, setBusy] = React.useState(false);
  const [savedNote, setSavedNote] = React.useState<string | null>(null);
  const lastProgressRef = React.useRef(0);

  const save = React.useCallback(() => {
    if (logRef.current) writeRunLog(logRef.current.runId, logRef.current);
  }, []);

  const note = React.useCallback((msg: string) => {
    logRef.current?.events.push({ at: Date.now(), msg });
    bump();
  }, []);

  React.useEffect(() => {
    try {
      const marked = markRelaunchedRuns();
      if (marked.length) setSavedNote(`earlier process ended during: ${marked.join(", ")}; send the saved logs`);
    } catch (err) {
      setSavedNote(`could not scan saved logs: ${String(err)}`);
    }
    const sub = AppState.addEventListener("change", (s) => {
      note(`appstate ${s}`);
      try {
        save();
      } catch {
        /* the next change writes again */
      }
    });
    return () => sub.remove();
  }, [note, save]);

  const fetchFile = React.useCallback(
    async (helper: Helper, sizeBytes: number, mode: UploadMode) => {
      setBusy(true);
      const log = newLog(sizeBytes, helper.base, mode);
      logRef.current = log;
      try {
        const dest = `${spikeDir().uri.replace(/\/?$/, "/")}${log.runId}.bin`;
        note(`downloading ${sizeBytes} bytes from the helper`);
        const res = await Legacy.downloadAsync(`${helper.base}/blob?bytes=${sizeBytes}&seed=${encodeURIComponent(log.runId)}`, dest, {
          sessionType: Legacy.FileSystemSessionType.FOREGROUND,
          headers: helperHeaders(helper),
        });
        if (res.status !== 200) throw new Error(`blob HTTP ${res.status}`);
        const info = await fileInfo(res.uri);
        log.file = { uri: res.uri, ...info };
        note(`test file ready: ${info.size} bytes, md5 ${info.md5}`);
      } catch (err) {
        log.error = String(err);
        note(`download failed: ${String(err)}`);
      } finally {
        save();
        setBusy(false);
      }
    },
    [note, save],
  );

  const upload = React.useCallback(
    async (helper: Helper) => {
      const log = logRef.current;
      if (!log?.file) return;
      setBusy(true);
      try {
        const resp = await fetch(`${helper.base}/ticket`, {
          method: "POST",
          headers: helperHeaders(helper, { "content-type": "application/json" }),
          body: JSON.stringify({ runId: log.runId, bytes: log.file.size, mode: log.mode }),
        });
        if (!resp.ok) throw new Error(`ticket HTTP ${resp.status}: ${await resp.text()}`);
        const ticket = (await resp.json()) as Ticket;
        log.ticket = { objectPath: ticket.objectPath, expiresAt: ticket.expiresAt, mode: ticket.mode };
        const task = Legacy.createUploadTask(
          ticket.uploadUrl,
          log.file.uri,
          {
            httpMethod: "PUT",
            uploadType: Legacy.FileSystemUploadType.BINARY_CONTENT,
            sessionType: Legacy.FileSystemSessionType.BACKGROUND,
            headers: { "content-type": "video/mp4", "x-upsert": "true" },
          },
          (p) => {
            const now = Date.now();
            if (now - lastProgressRef.current < PROGRESS_EVERY_MS && p.totalBytesSent < p.totalBytesExpectedToSend) return;
            lastProgressRef.current = now;
            log.progress.push({ at: now, sent: p.totalBytesSent, total: p.totalBytesExpectedToSend });
            bump();
          },
        );
        log.uploadStartedAtMs = Date.now();
        note("background upload task started: lock the phone now");
        save();
        const result = await task.uploadAsync();
        log.uploadResolvedAtMs = Date.now();
        log.result = result ? { status: result.status, body: result.body.slice(0, 2_000) } : null;
        note(`upload resolved: HTTP ${result?.status ?? "none"}`);
      } catch (err) {
        log.uploadResolvedAtMs = Date.now();
        log.error = String(err);
        note(`upload failed: ${String(err)}`);
      } finally {
        save();
        setBusy(false);
      }
    },
    [note, save],
  );

  const report = React.useCallback(
    async (helper: Helper) => {
      const log = logRef.current;
      if (!log) return;
      save();
      try {
        note(`report sent: HTTP ${await postLog(helper, log.runId, JSON.stringify(log))}`);
      } catch (err) {
        note(`report failed: ${String(err)}`);
      }
    },
    [note, save],
  );

  /** Post every saved upload log (including runs of an earlier process). */
  const sendSaved = React.useCallback(async (helper: Helper) => {
    const results: string[] = [];
    for (const file of savedRunLogs(BG_PREFIX)) {
      const runId = file.name.replace(/\.json$/, "");
      try {
        results.push(`${runId} HTTP ${await postLog(helper, runId, file.textSync())}`);
      } catch (err) {
        results.push(`${runId} failed: ${String(err)}`);
      }
    }
    setSavedNote(results.length ? results.join("; ") : "no saved upload logs");
  }, []);

  return { log: logRef.current, busy, savedNote, fetchFile, upload, report, sendSaved };
}
