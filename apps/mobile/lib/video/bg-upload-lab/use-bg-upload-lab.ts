import * as React from "react";
import { AppState, Share } from "react-native";
import { supabase } from "@/lib/supabase/client";
import {
  acknowledgeFinishedNativeBackgroundUploads,
  addNativeBackgroundUploadCompletionListener,
  addNativeBackgroundUploadProgressListener,
  cancelNativeBackgroundUpload,
  getNativeBackgroundUploads,
  getNativeBackgroundUploadSessionIdentifier,
  isNativeBackgroundUploadAvailable,
  peekFinishedNativeBackgroundUploads,
  startNativeBackgroundUpload,
  type NativeBackgroundUpload,
  type NativeBackgroundUploadCompletion,
} from "@/lib/video/native-background-upload";
import { isLabUploadId, newLabUploadId } from "./lab-ids";
import {
  appendLabLog,
  clearLabLog,
  formatLabLogLine,
  readLabLog,
  readLabLogForShare,
  type LabLogEntry,
} from "./lab-log";
import { deleteLabFiles, generateTestFile, pickLabVideo, type LabFile } from "./lab-files";
import {
  createLabSignedUpload,
  findLabHostMatchId,
  labUploadHeaders,
  loadLabAttempts,
  removeLabObjects,
  saveLabAttempts,
  trimLabAttempts,
  type LabAttempt,
} from "./lab-storage";
import {
  nextProgressSample,
  shouldLogProgress,
  type LabLoggedProgress,
  type LabProgressSample,
} from "./lab-format";

/**
 * State and actions of the staff-only background upload lab (bead
 * jits-oibe.4, `app/(app)/settings/bg-upload-lab.tsx`).
 *
 * The lab only ever lists, cancels and acknowledges ids that start with
 * `lab-` (`isLabUploadId`); any other task in the shared native session
 * belongs to the real upload manager and is counted, never touched.
 * Every event is appended to the on-disk log before it is shown.
 */

const LOG_TAIL = 400;

/**
 * Lab tasks still in flight in the shared native session, read fresh from
 * the session rather than from screen state: a lab id the session still
 * lists that has no stored completion yet. Such a task can still land its
 * object in the bucket and still reads its file from disk, so neither may be
 * deleted under it. A task the session no longer lists has nothing to send.
 */
async function readLabInFlightIds(): Promise<Set<string>> {
  const [all, done] = await Promise.all([getNativeBackgroundUploads(), peekFinishedNativeBackgroundUploads()]);
  const finished = new Set(done.map((c) => c.id));
  return new Set(all.map((u) => u.id).filter((id) => isLabUploadId(id) && !finished.has(id)));
}

export interface LabGenerating {
  sizeMb: number;
  writtenMb: number;
}

export interface BgUploadLab {
  available: boolean;
  sessionIdentifier: string | null;
  file: LabFile | null;
  generating: LabGenerating | null;
  wifiOnly: boolean;
  setWifiOnly: (value: boolean) => void;
  uploads: NativeBackgroundUpload[];
  /** Tasks in the session that are not the lab's (the real manager's). */
  foreignUploadCount: number;
  finished: NativeBackgroundUploadCompletion[];
  progress: Record<string, LabProgressSample>;
  attempts: LabAttempt[];
  log: LabLogEntry[];
  busy: string | null;
  error: string | null;
  /** The outcome of the last delete (objects or local files), for the screen. */
  notice: string | null;
  pickVideo: () => Promise<void>;
  generate: (sizeMb: number) => Promise<void>;
  startTransport: () => Promise<void>;
  refresh: () => Promise<void>;
  cancel: (id: string) => Promise<void>;
  acknowledgeFinished: () => Promise<void>;
  deleteTestObjects: () => Promise<void>;
  deleteLocalFiles: () => Promise<void>;
  shareLogText: () => Promise<void>;
  clearLog: () => void;
}

function message(err: unknown): string {
  if (err && typeof err === "object" && "code" in err && typeof (err as { code: unknown }).code === "string") {
    return `${(err as { code: string }).code}: ${err instanceof Error ? err.message : String(err)}`;
  }
  return err instanceof Error ? err.message : String(err);
}

export function useBgUploadLab(athleteId: string | null): BgUploadLab {
  const available = isNativeBackgroundUploadAvailable();
  const sessionIdentifier = getNativeBackgroundUploadSessionIdentifier();
  const [file, setFile] = React.useState<LabFile | null>(null);
  const [generating, setGenerating] = React.useState<LabGenerating | null>(null);
  const [wifiOnly, setWifiOnly] = React.useState(false);
  const [uploads, setUploads] = React.useState<NativeBackgroundUpload[]>([]);
  const [foreignUploadCount, setForeignUploadCount] = React.useState(0);
  const [finished, setFinished] = React.useState<NativeBackgroundUploadCompletion[]>([]);
  const [progress, setProgress] = React.useState<Record<string, LabProgressSample>>({});
  const [attempts, setAttempts] = React.useState<LabAttempt[]>(() => (available ? loadLabAttempts() : []));
  const [log, setLog] = React.useState<LabLogEntry[]>(() => (available ? readLabLog(LOG_TAIL) : []));
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const mounted = React.useRef(true);
  const hostMatch = React.useRef<string | null>(null);
  /** The attempts as last saved: the source of truth that `attempts` mirrors. */
  const attemptsRef = React.useRef<LabAttempt[]>(attempts);
  /** Set synchronously when an action starts, so a double tap runs it once. */
  const running = React.useRef<string | null>(null);

  const progressRef = React.useRef<Record<string, LabProgressSample>>({});
  /** The last progress written to the disk log, per task (thinning). */
  const loggedProgress = React.useRef<Record<string, LabLoggedProgress>>({});

  /** Append to the disk log first, then show it. Nothing is written when the module is absent. */
  const write = React.useCallback(
    (kind: string, data: Record<string, unknown> = {}) => {
      if (!available) return;
      const { entry, error: failure } = appendLabLog({ ...data, kind });
      if (!mounted.current) return;
      setLog((prev) => [...prev.slice(-(LOG_TAIL - 1)), entry]);
      if (failure) setError(`Log write failed: ${failure}`);
    },
    [available],
  );

  /** Change the attempts: ref first, then the disk, then the screen. A disk failure is logged, not thrown. */
  const updateAttempts = React.useCallback(
    (next: (prev: LabAttempt[]) => LabAttempt[]) => {
      const value = trimLabAttempts(next(attemptsRef.current));
      attemptsRef.current = value;
      try {
        saveLabAttempts(value);
      } catch (err) {
        write("error", { op: "save-attempts", message: message(err) });
        if (mounted.current) setError(`Saving attempts failed: ${message(err)}`);
      }
      if (mounted.current) setAttempts(value);
    },
    [write],
  );

  const refresh = React.useCallback(async () => {
    if (!available) return;
    try {
      const [all, done] = await Promise.all([getNativeBackgroundUploads(), peekFinishedNativeBackgroundUploads()]);
      const lab = all.filter((u) => isLabUploadId(u.id));
      const labDone = done.filter((c) => isLabUploadId(c.id));
      write("refresh", { uploads: lab, foreign: all.length - lab.length, finished: labDone });
      if (!mounted.current) return;
      setUploads(lab);
      setForeignUploadCount(all.length - lab.length);
      setFinished(labDone);
    } catch (err) {
      write("error", { op: "refresh", message: message(err) });
    }
  }, [available, write]);

  // Open, AppState timeline and native events, all logged as they happen.
  React.useEffect(() => {
    mounted.current = true;
    if (!available) {
      return () => {
        mounted.current = false;
      };
    }
    write("open", { appState: AppState.currentState, sessionIdentifier });
    const appState = AppState.addEventListener("change", (state) => {
      write("appstate", { state });
      if (state === "active") void refresh();
    });
    const onProgress = addNativeBackgroundUploadProgressListener((p) => {
      if (!isLabUploadId(p.id)) return;
      const now = Date.now();
      const sample = nextProgressSample(progressRef.current[p.id], p.bytesSent, p.bytesTotal, now);
      progressRef.current = { ...progressRef.current, [p.id]: sample };
      if (shouldLogProgress(loggedProgress.current[p.id], p.bytesSent, p.bytesTotal, now)) {
        loggedProgress.current[p.id] = { bytesSent: p.bytesSent, at: now };
        write("progress", { id: p.id, bytesSent: p.bytesSent, bytesTotal: p.bytesTotal, rateBps: sample.rateBps });
      }
      setProgress(progressRef.current);
    });
    const onComplete = addNativeBackgroundUploadCompletionListener((c) => {
      if (!isLabUploadId(c.id)) return;
      write("complete", { ...c });
      void refresh();
    });
    void refresh();
    return () => {
      mounted.current = false;
      appState.remove();
      onProgress.remove();
      onComplete.remove();
    };
    // Mount once: `write` and `refresh` are stable for a fixed `available`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = React.useCallback(
    async (label: string, body: () => Promise<void>) => {
      // Claimed before the first await: a second tap in the same frame is ignored.
      if (running.current !== null) return;
      running.current = label;
      setBusy(label);
      setError(null);
      try {
        await body();
      } catch (err) {
        write("error", { op: label, message: message(err) });
        if (mounted.current) setError(message(err));
      } finally {
        running.current = null;
        if (mounted.current) setBusy(null);
      }
    },
    [write],
  );

  const pickVideo = React.useCallback(
    () =>
      run("pick", async () => {
        const picked = await pickLabVideo();
        write("file", picked ? { source: picked.source, name: picked.name, bytes: picked.bytes } : { cancelled: true });
        if (picked && mounted.current) setFile(picked);
      }),
    [run, write],
  );

  const generate = React.useCallback(
    (sizeMb: number) =>
      run("generate", async () => {
        setGenerating({ sizeMb, writtenMb: 0 });
        try {
          const made = await generateTestFile(sizeMb, (writtenMb) => {
            if (mounted.current) setGenerating({ sizeMb, writtenMb });
          });
          write("file", { source: made.source, name: made.name, bytes: made.bytes });
          if (mounted.current) setFile(made);
        } finally {
          if (mounted.current) setGenerating(null);
        }
      }),
    [run, write],
  );

  const startTransport = React.useCallback(
    () =>
      run("start", async () => {
        if (!file) throw new Error("Pick a video or generate a test file first.");
        if (!athleteId) throw new Error("No athlete signed in.");
        hostMatch.current ??= await findLabHostMatchId(supabase, athleteId);
        if (!hostMatch.current) throw new Error("Needs one finished match of your own: its storage folder is borrowed.");
        const signed = await createLabSignedUpload(supabase, hostMatch.current, athleteId);
        const id = newLabUploadId();
        // The signed URL carries a token: the log keeps only the key.
        write("start", { id, path: signed.path, file: file.name, bytes: file.bytes, wifiOnly });
        updateAttempts((prev) => [
          ...prev,
          { id, path: signed.path, fileName: file.name, bytes: file.bytes, startedAt: Date.now(), deleted: false },
        ]);
        await startNativeBackgroundUpload(id, file.uri, signed.signedUrl, {
          httpMethod: "PUT",
          headers: labUploadHeaders(file.name),
          allowsCellularAccess: !wifiOnly,
        });
        write("started", { id });
        await refresh();
      }),
    [run, file, athleteId, wifiOnly, write, updateAttempts, refresh],
  );

  const cancel = React.useCallback(
    (id: string) =>
      run("cancel", async () => {
        if (!isLabUploadId(id)) return;
        const found = await cancelNativeBackgroundUpload(id);
        write("cancel", { id, found });
        await refresh();
      }),
    [run, write, refresh],
  );

  const acknowledgeFinished = React.useCallback(
    () =>
      run("acknowledge", async () => {
        const ids = finished.map((c) => c.id).filter(isLabUploadId);
        const removed = await acknowledgeFinishedNativeBackgroundUploads(ids);
        write("acknowledge", { ids, removed });
        await refresh();
      }),
    [run, finished, write, refresh],
  );

  /**
   * Delete the bucket objects of undeleted attempts. A task still in flight
   * is cancelled and skipped (its PUT could land after a delete), and an
   * attempt is marked deleted only when the server reports its key removed.
   */
  const deleteTestObjects = React.useCallback(
    () =>
      run("delete", async () => {
        if (!athleteId) throw new Error("No athlete signed in.");
        const inFlight = await readLabInFlightIds();
        const pending = attemptsRef.current.filter((a) => !a.deleted);
        const busyIds = pending.filter((a) => inFlight.has(a.id)).map((a) => a.id);
        for (const id of busyIds) {
          const found = await cancelNativeBackgroundUpload(id);
          write("cancel", { id, found, reason: "delete" });
        }
        const paths = pending.filter((a) => !inFlight.has(a.id)).map((a) => a.path);
        const { removed, refused } = await removeLabObjects(supabase, paths, athleteId);
        const gone = new Set(removed);
        const missing = paths.filter((path) => !gone.has(path) && !refused.includes(path));
        write("delete", { requested: paths, removed, refused, missing, cancelled: busyIds });
        updateAttempts((prev) => prev.map((a) => (gone.has(a.path) ? { ...a, deleted: true } : a)));
        const parts = [`Removed ${removed.length}.`];
        if (missing.length > 0) parts.push(`${missing.length} not found on the server (never landed, or not yours).`);
        if (refused.length > 0) parts.push(`${refused.length} refused: not a lab key in your folder.`);
        if (busyIds.length > 0) {
          parts.push(`${busyIds.length} still uploading: cancelled, delete again once it shows in Finished.`);
        }
        if (mounted.current) setNotice(parts.join(" "));
        await refresh();
      }),
    [run, athleteId, write, updateAttempts, refresh],
  );

  /** Delete every picked copy and generated test file, refused while a lab upload still reads one. */
  const deleteLocalFiles = React.useCallback(
    () =>
      run("delete-files", async () => {
        const inFlight = await readLabInFlightIds();
        if (inFlight.size > 0) {
          const names = [...inFlight].map((id) => attemptsRef.current.find((a) => a.id === id)?.fileName ?? id);
          write("delete-files", { refused: true, inFlight: [...inFlight] });
          throw new Error(`Upload in flight (${names.join(", ")}): cancel it or wait for it to finish.`);
        }
        const removed = deleteLabFiles();
        write("delete-files", { removed });
        if (!mounted.current) return;
        setFile(null);
        setNotice(`Deleted ${removed} local test file${removed === 1 ? "" : "s"}.`);
      }),
    [run, write],
  );

  // Text only, through the system sheet (it has Copy). Never a file: the share
  // packages stay inside lib/highlight-share/ (highlight-share-guard.test.ts).
  const shareLogText = React.useCallback(
    () =>
      run("share", async () => {
        await Share.share({ message: readLabLogForShare().map(formatLabLogLine).join("\n") || "(empty log)" });
      }),
    [run],
  );

  const clearLog = React.useCallback(() => {
    clearLabLog();
    setLog([]);
    write("cleared");
  }, [write]);

  return {
    available,
    sessionIdentifier,
    file,
    generating,
    wifiOnly,
    setWifiOnly,
    uploads,
    foreignUploadCount,
    finished,
    progress,
    attempts,
    log,
    busy,
    error,
    notice,
    pickVideo,
    generate,
    startTransport,
    refresh,
    cancel,
    acknowledgeFinished,
    deleteTestObjects,
    deleteLocalFiles,
    shareLogText,
    clearLog,
  };
}
