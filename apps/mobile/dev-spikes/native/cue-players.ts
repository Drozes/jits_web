/**
 * DEV-ONLY (native spikes, slice N). The two candidate players of plan
 * section 6 "Audible cues", plus a silent control, all on native modules the
 * 1.0 binary already links (expo-av 16.0.8, expo-video 3.0.16).
 *
 * This file is the one place in the app that imports `expo-av`. It sits
 * outside `app/`, `components/` and `lib/`, so the jits-n2im.19 guard
 * (`__tests__/lib/match-detail/use-video-playback.test.tsx`) still passes,
 * and it is only reachable through a `__DEV__`-only require, so a release
 * bundle never contains it (expo-av leaves the binary in jits-n2im.31).
 *
 * What the code says about each candidate (the spike measures the rest):
 * - A, expo-av: `setAudioModeAsync` only STORES the mode while no expo-av
 *   player is playing; the category reaches AVAudioSession when a sound
 *   starts (`EXAV.m` `promoteAudioSessionIfNecessary`), and expo-av skips the
 *   native call when its cached category and options are unchanged
 *   (`EXAV.m:322`, `EXAudioSessionManager.m` `_updateSessionConfiguration`).
 *   So "set before the camera mounts" is done by PRIMING: a sound played at
 *   volume 0. "Set again after recording starts" toggles the interruption
 *   mode (DuckOthers, then MixWithOthers) around a second prime, which forces
 *   two real `setCategory` calls even if the capture session changed the
 *   category behind expo-av's back. The mode is PlayAndRecord with
 *   MixWithOthers and AllowBluetooth, and expo-av never adds DefaultToSpeaker,
 *   so the route (speaker or earpiece) while the camera records is a measured
 *   item, not a known one.
 * - B, expo-video: every play sets the category to Playback with mode
 *   MoviePlayback (`VideoManager.swift` `setAudioSession`), a category that
 *   cannot record. Whether the capture session keeps its microphone after
 *   that is exactly what the recording shows.
 */
import { Audio, InterruptionModeAndroid, InterruptionModeIOS, type AVPlaybackSource } from "expo-av";
import { createVideoPlayer, type VideoPlayer } from "expo-video";
import type { MatchCue } from "@/lib/audio/match-cues";

export type Candidate = "control" | "expo-av" | "expo-video";

export interface CueEvent {
  at: number;
  msg: string;
}

export interface CuePlayer {
  candidate: Candidate;
  /** Load the sounds and, for A and B, prime the audio session (before the camera mounts). */
  prepare(log: (msg: string) => void): Promise<void>;
  /** After `recordAsync` is issued and the session is recording (A: re-apply the mode). */
  afterRecordingStarted(log: (msg: string) => void): Promise<void>;
  /** Start one cue. Resolves when the native call returns. */
  play(cue: MatchCue): Promise<void>;
  dispose(): Promise<void>;
}

/* eslint-disable @typescript-eslint/no-require-imports */
const ASSETS: Record<Exclude<MatchCue, "ready_cleared">, number> = {
  countdown_tick: require("./assets/cue-tick.wav"),
  countdown_go: require("./assets/cue-go.wav"),
  time_up: require("./assets/cue-end.wav"),
};
/* eslint-enable @typescript-eslint/no-require-imports */

function assetFor(cue: MatchCue): number {
  return cue === "ready_cleared" ? ASSETS.countdown_tick : ASSETS[cue];
}

const CUES: MatchCue[] = ["countdown_tick", "countdown_go", "time_up"];

const AV_MODE = {
  allowsRecordingIOS: true,
  playsInSilentModeIOS: true,
  interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
  staysActiveInBackground: false,
  shouldDuckAndroid: false,
  interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
  playThroughEarpieceAndroid: false,
} as const;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function controlPlayer(): CuePlayer {
  return {
    candidate: "control",
    prepare: async (log) => log("control: no audio session change, no sound"),
    afterRecordingStarted: async () => undefined,
    play: async () => undefined,
    dispose: async () => undefined,
  };
}

function expoAvPlayer(opts: { reapplyAfterStart: boolean }): CuePlayer {
  const sounds = new Map<MatchCue, Audio.Sound>();
  let prime: Audio.Sound | null = null;

  async function primeSession(log: (msg: string) => void, label: string): Promise<void> {
    if (!prime) return;
    await prime.setVolumeAsync(0);
    await prime.replayAsync();
    log(`expo-av: primed (${label})`);
    await wait(250);
  }

  return {
    candidate: "expo-av",
    async prepare(log) {
      await Audio.setAudioModeAsync(AV_MODE);
      log("expo-av: setAudioModeAsync PlayAndRecord + MixWithOthers stored");
      for (const cue of CUES) {
        const { sound } = await Audio.Sound.createAsync(assetFor(cue) as AVPlaybackSource, { shouldPlay: false, volume: 1 });
        sounds.set(cue, sound);
      }
      prime = (await Audio.Sound.createAsync(ASSETS.countdown_tick as AVPlaybackSource, { shouldPlay: false, volume: 0 })).sound;
      await primeSession(log, "before the camera mounts");
    },
    async afterRecordingStarted(log) {
      if (!opts.reapplyAfterStart) {
        log("expo-av: re-apply after start skipped (option off)");
        return;
      }
      await Audio.setAudioModeAsync({ ...AV_MODE, interruptionModeIOS: InterruptionModeIOS.DuckOthers });
      await primeSession(log, "after recording started, DuckOthers");
      await Audio.setAudioModeAsync(AV_MODE);
      await primeSession(log, "after recording started, MixWithOthers again");
    },
    async play(cue) {
      const s = sounds.get(cue === "ready_cleared" ? "countdown_tick" : cue);
      if (s) await s.replayAsync();
    },
    async dispose() {
      for (const s of sounds.values()) await s.unloadAsync().catch(() => undefined);
      await prime?.unloadAsync().catch(() => undefined);
      sounds.clear();
      prime = null;
    },
  };
}

function expoVideoPlayer(): CuePlayer {
  const players = new Map<MatchCue, VideoPlayer>();
  let prime: VideoPlayer | null = null;

  function make(asset: number, volume: number): VideoPlayer {
    const p = createVideoPlayer(asset);
    p.audioMixingMode = "mixWithOthers";
    p.muted = false;
    p.volume = volume;
    p.loop = false;
    return p;
  }

  return {
    candidate: "expo-video",
    async prepare(log) {
      for (const cue of CUES) players.set(cue, make(assetFor(cue), 1));
      prime = make(ASSETS.countdown_tick, 0);
      await wait(500);
      prime.play();
      log("expo-video: primed (volume 0 play; the session becomes Playback/MoviePlayback)");
      await wait(400);
    },
    async afterRecordingStarted(log) {
      log("expo-video: nothing to re-apply (every play sets the session)");
    },
    async play(cue) {
      const p = players.get(cue === "ready_cleared" ? "countdown_tick" : cue);
      if (!p) return;
      p.currentTime = 0;
      p.play();
    },
    async dispose() {
      for (const p of players.values()) p.release();
      prime?.release();
      players.clear();
      prime = null;
    },
  };
}

export function makeCuePlayer(candidate: Candidate, opts: { reapplyAfterStart: boolean }): CuePlayer {
  if (candidate === "expo-av") return expoAvPlayer(opts);
  if (candidate === "expo-video") return expoVideoPlayer();
  return controlPlayer();
}
