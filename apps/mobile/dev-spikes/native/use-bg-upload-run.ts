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
 */
import * as React from "react";
import { AppState, Platform } from "react-native";
import * as Device from "expo-device";
import * as Legacy from "expo-file-system/legacy";
import { fileInfo, newRunId, spikeDir, writeRunLog } from "./spike-files";

export type UploadMode = "relay" | "direct";

interface Ticket {
  uploadUrl: string;
  objectPath: string;
  expiresAt: string | null;
  mode: UploadMode;
}

export interface BgRunLog {
  kind: "bg-upload-spike";
  version: 1;
  runId: string;
  sizeBytes: number;
  helperBase: string;
  mode: UploadMode;
  device: Record<string, unknown>;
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

function newLog(sizeBytes: number, helperBase: string, mode: UploadMode): BgRunLog {
  return {
    kind: "bg-upload-spike",
    version: 1,
    runId: newRunId("bg"),
    sizeBytes,
    helperBase,
    mode,
    device: { modelName: Device.modelName, osVersion: Device.osVersion, platform: Platform.OS },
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

export function useBgUploadRun() {
  const logRef = React.useRef<BgRunLog | null>(null);
  const [, bump] = React.useReducer((n: number) => n + 1, 0);
  const [busy, setBusy] = React.useState(false);
  const lastProgressRef = React.useRef(0);

  const note = React.useCallback((msg: string) => {
    logRef.current?.events.push({ at: Date.now(), msg });
    bump();
  }, []);

  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => note(`appstate ${s}`));
    return () => sub.remove();
  }, [note]);

  const save = React.useCallback(() => {
    if (logRef.current) writeRunLog(logRef.current.runId, logRef.current);
  }, []);

  const fetchFile = React.useCallback(
    async (helperBase: string, sizeBytes: number, mode: UploadMode) => {
      setBusy(true);
      const log = newLog(sizeBytes, helperBase, mode);
      logRef.current = log;
      try {
        const dest = `${spikeDir().uri.replace(/\/?$/, "/")}${log.runId}.bin`;
        note(`downloading ${sizeBytes} bytes from the helper`);
        const res = await Legacy.downloadAsync(`${helperBase}/blob?bytes=${sizeBytes}&seed=${encodeURIComponent(log.runId)}`, dest, {
          sessionType: Legacy.FileSystemSessionType.FOREGROUND,
        });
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

  const upload = React.useCallback(async () => {
    const log = logRef.current;
    if (!log?.file) return;
    setBusy(true);
    try {
      const resp = await fetch(`${log.helperBase}/ticket`, {
        method: "POST",
        headers: { "content-type": "application/json" },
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
  }, [note, save]);

  const report = React.useCallback(async () => {
    const log = logRef.current;
    if (!log) return;
    save();
    try {
      const resp = await fetch(`${log.helperBase}/report/${encodeURIComponent(log.runId)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(log),
      });
      note(`report sent: HTTP ${resp.status}`);
    } catch (err) {
      note(`report failed: ${String(err)}`);
    }
  }, [note, save]);

  return { log: logRef.current, busy, fetchFile, upload, report };
}
