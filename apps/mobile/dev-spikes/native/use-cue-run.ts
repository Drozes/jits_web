/**
 * DEV-ONLY (native spikes, slice N). One audio cue run: prime the candidate's
 * audio session, mount the camera, record, play the countdown, GO, optional
 * probe ticks and time-up on schedule with the shipped haptics, stop, and
 * write the run log that `tools/native-spikes/measure-audio-cues.mjs` reads.
 *
 * Times are epoch ms from `Date.now()`; the measurement aligns them with the
 * file (`recordCalledAtMs` and `stopCalledAtMs` bound the file).
 */
import * as React from "react";
import { AppState, Platform } from "react-native";
import type { CameraView } from "expo-camera";
import * as Device from "expo-device";
import { haptics } from "@/lib/motion";
import { matchCuePlan, type MatchCue } from "@/lib/audio/match-cues";
import { makeCuePlayer, type Candidate, type CueEvent, type CuePlayer } from "./cue-players";
import { keepRecording, newRunId, writeRunLog } from "./spike-files";

/** GO this long after `recordAsync` is issued, so the file has a clean lead-in. */
export const LEAD_MS = 8_000;
/** The countdown the spike plays (the own-weight 10 s countdown; three ticks either way). */
export const SPIKE_COUNTDOWN_MS = 10_000;
/** Recording continues this long after time-up, so the time-up cue is whole in the file. */
export const TAIL_MS = 3_000;
/** Probe ticks during the match (more timing samples, and audio checks after many plays). */
export const PROBE_EVERY_MS = 30_000;
/** Re-apply the audio mode this long after `recordAsync` is issued (candidate A). */
export const REAPPLY_AFTER_MS = 1_200;

export type Phase = "idle" | "preparing" | "camera" | "ready" | "recording" | "saving" | "done" | "error";

export interface CueRecord {
  cue: MatchCue;
  probe: boolean;
  plannedAtMs: number;
  calledAtMs: number | null;
  returnedAtMs: number | null;
  error: string | null;
}

export interface RunOptions {
  candidate: Candidate;
  matchMs: number;
  reapplyAfterStart: boolean;
  hapticsOn: boolean;
}

const HAPTIC_FOR: Record<MatchCue, keyof typeof haptics> = {
  countdown_tick: "countdownTick",
  countdown_go: "countdownGo",
  time_up: "matchEnd",
  ready_cleared: "timeWarning",
};

function cuePlan(goAtMs: number, matchMs: number): Omit<CueRecord, "calledAtMs" | "returnedAtMs" | "error">[] {
  const endAtMs = goAtMs + matchMs;
  const main = matchCuePlan({ goAtMs, countdownMs: SPIKE_COUNTDOWN_MS, endAtMs }).map((c) => ({
    cue: c.cue,
    probe: false,
    plannedAtMs: c.atMs,
  }));
  const probes = [];
  for (let t = goAtMs + PROBE_EVERY_MS; t < endAtMs - 5_000; t += PROBE_EVERY_MS) {
    probes.push({ cue: "countdown_tick" as MatchCue, probe: true, plannedAtMs: t });
  }
  return [...main, ...probes].sort((a, b) => a.plannedAtMs - b.plannedAtMs);
}

export function useCueRun(cameraRef: React.RefObject<CameraView | null>) {
  const [phase, setPhase] = React.useState<Phase>("idle");
  const [lines, setLines] = React.useState<string[]>([]);
  const [result, setResult] = React.useState<{ runId: string; videoUri: string | null; logUri: string } | null>(null);
  const playerRef = React.useRef<CuePlayer | null>(null);
  const eventsRef = React.useRef<CueEvent[]>([]);
  const timersRef = React.useRef<ReturnType<typeof setTimeout>[]>([]);

  const log = React.useCallback((msg: string) => {
    const at = Date.now();
    eventsRef.current.push({ at, msg });
    setLines((l) => [...l.slice(-30), `${new Date(at).toISOString().slice(11, 23)} ${msg}`]);
  }, []);

  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => log(`appstate ${s}`));
    return () => {
      sub.remove();
      timersRef.current.forEach(clearTimeout);
      void playerRef.current?.dispose();
    };
  }, [log]);

  const prepare = React.useCallback(
    async (opts: RunOptions) => {
      eventsRef.current = [];
      setResult(null);
      setPhase("preparing");
      try {
        await playerRef.current?.dispose();
        const player = makeCuePlayer(opts.candidate, { reapplyAfterStart: opts.reapplyAfterStart });
        playerRef.current = player;
        await player.prepare(log);
        setPhase("camera");
      } catch (err) {
        log(`prepare failed: ${String(err)}`);
        setPhase("error");
      }
    },
    [log],
  );

  const onCameraReady = React.useCallback(() => {
    log("camera ready");
    setPhase((p) => (p === "camera" ? "ready" : p));
  }, [log]);

  const start = React.useCallback(
    async (opts: RunOptions) => {
      const cam = cameraRef.current;
      const player = playerRef.current;
      if (!cam || !player) return;
      const runId = newRunId(`cue-${opts.candidate}`);
      setPhase("recording");
      const recordCalledAtMs = Date.now();
      const goAtMs = recordCalledAtMs + LEAD_MS;
      const cues: CueRecord[] = cuePlan(goAtMs, opts.matchMs).map((c) => ({ ...c, calledAtMs: null, returnedAtMs: null, error: null }));
      const hapticCalls: { event: string; calledAtMs: number }[] = [];
      log(`recordAsync issued (${runId})`);
      const recording = cam.recordAsync({ maxDuration: Math.ceil((LEAD_MS + opts.matchMs + TAIL_MS) / 1000) + 60 });
      let recordResolvedAtMs: number | null = null;
      let recordError: string | null = null;
      const settled = recording.then(
        (r) => {
          recordResolvedAtMs = Date.now();
          return r?.uri ?? null;
        },
        (err) => {
          recordResolvedAtMs = Date.now();
          recordError = String(err);
          log(`recordAsync rejected: ${recordError}`);
          return null;
        },
      );
      timersRef.current.push(setTimeout(() => void player.afterRecordingStarted(log).catch((e) => log(`re-apply failed: ${String(e)}`)), REAPPLY_AFTER_MS));
      for (const c of cues) {
        timersRef.current.push(
          setTimeout(async () => {
            c.calledAtMs = Date.now();
            if (opts.hapticsOn) {
              const ev = HAPTIC_FOR[c.probe ? "ready_cleared" : c.cue];
              hapticCalls.push({ event: ev, calledAtMs: Date.now() });
              void haptics[ev]();
            }
            try {
              await player.play(c.cue);
            } catch (err) {
              c.error = String(err);
            }
            c.returnedAtMs = Date.now();
          }, Math.max(0, c.plannedAtMs - Date.now())),
        );
      }
      const stopAt = goAtMs + opts.matchMs + TAIL_MS;
      await new Promise<void>((resolve) => timersRef.current.push(setTimeout(resolve, Math.max(0, stopAt - Date.now()))));
      const stopCalledAtMs = Date.now();
      cam.stopRecording();
      setPhase("saving");
      const rawUri = await settled;
      let videoUri: string | null = null;
      try {
        videoUri = rawUri ? keepRecording(runId, rawUri) : null;
      } catch (err) {
        log(`keep recording failed: ${String(err)}`);
        videoUri = rawUri;
      }
      const logUri = writeRunLog(runId, {
        kind: "audio-cue-spike",
        version: 1,
        runId,
        options: opts,
        device: { modelName: Device.modelName, osName: Device.osName, osVersion: Device.osVersion, platform: Platform.OS },
        leadMs: LEAD_MS,
        countdownMs: SPIKE_COUNTDOWN_MS,
        recordCalledAtMs,
        recordResolvedAtMs,
        recordError,
        stopCalledAtMs,
        videoFile: videoUri ? videoUri.split("/").pop() : null,
        cues,
        hapticCalls,
        events: eventsRef.current,
      });
      setResult({ runId, videoUri, logUri });
      log(`saved ${runId}`);
      setPhase("done");
    },
    [cameraRef, log],
  );

  return { phase, lines, result, prepare, start, onCameraReady };
}
