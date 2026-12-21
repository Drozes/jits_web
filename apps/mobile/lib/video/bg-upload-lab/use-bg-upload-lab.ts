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
  type LabLogEntry,
} from "./lab-log";
import { generateTestFile, pickLabVideo, type LabFile } from "./lab-files";
import {
  LAB_UPLOAD_HEADERS,
  createLabSignedUpload,
  findLabHostMatchId,
  loadLabAttempts,
  removeLabObjects,
  saveLabAttempts,
  type LabAttempt,
} from "./lab-storage";
import { nextProgressSample, type LabProgressSample } from "./lab-format";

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
  pickVideo: () => Promise<void>;
  generate: (sizeMb: number) => Promise<void>;
  startTransport: () => Promise<void>;
  refresh: () => Promise<void>;
  cancel: (id: string) => Promise<void>;
  acknowledgeFinished: () => Promise<void>;
  deleteTestObjects: () => Promise<void>;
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
  const mounted = React.useRef(true);
  const hostMatch = React.useRef<string | null>(null);

  const progressRef = React.useRef<Record<string, LabProgressSample>>({});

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

  const updateAttempts = React.useCallback((next: (prev: LabAttempt[]) => LabAttempt[]) => {
    setAttempts((prev) => {
      const value = next(prev);
      saveLabAttempts(value);
      return value;
    });
  }, []);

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
      const sample = nextProgressSample(progressRef.current[p.id], p.bytesSent, p.bytesTotal, Date.now());
      progressRef.current = { ...progressRef.current, [p.id]: sample };
      write("progress", { id: p.id, bytesSent: p.bytesSent, bytesTotal: p.bytesTotal, rateBps: sample.rateBps });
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
      setBusy(label);
      setError(null);
      try {
        await body();
      } catch (err) {
        write("error", { op: label, message: message(err) });
        if (mounted.current) setError(message(err));
      } finally {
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
          headers: { ...LAB_UPLOAD_HEADERS },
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

  const deleteTestObjects = React.useCallback(
    () =>
      run("delete", async () => {
        const paths = attempts.filter((a) => !a.deleted).map((a) => a.path);
        const removed = await removeLabObjects(supabase, paths);
        write("delete", { requested: paths, removed });
        updateAttempts((prev) => prev.map((a) => (paths.includes(a.path) ? { ...a, deleted: true } : a)));
      }),
    [run, attempts, write, updateAttempts],
  );

  // Text only, through the system sheet (it has Copy). Never a file: the share
  // packages stay inside lib/highlight-share/ (highlight-share-guard.test.ts).
  const shareLogText = React.useCallback(
    () =>
      run("share", async () => {
        await Share.share({ message: readLabLog(LOG_TAIL).map(formatLabLogLine).join("\n") || "(empty log)" });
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
    pickVideo,
    generate,
    startTransport,
    refresh,
    cancel,
    acknowledgeFinished,
    deleteTestObjects,
    shareLogText,
    clearLog,
  };
}
