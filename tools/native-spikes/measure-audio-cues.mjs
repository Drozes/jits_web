#!/usr/bin/env node
/**
 * Native spike 1 (plan section 6 "Audible cues"): measure one recording the
 * phone made while it played the cues. Reads the video file and the run log
 * the spike screen wrote (`dev-spikes/native/use-cue-run.ts`), and checks:
 *
 *   A1 continuity: one video and one audio stream, durations agree, no video
 *      or audio packet gap, no digital-silence dropout (the microphone lost),
 *      the file is not cut short.
 *   A2 presence: every planned cue is in the file (none for the control).
 *   A3 timing: each cue within 100 ms of its plan once one constant offset is
 *      removed (the jitter), and the absolute lateness inside a two-sided
 *      window (below).
 *
 * Usage:
 *   node tools/native-spikes/measure-audio-cues.mjs --video <file.mov> --log <run.json> [--out <report.json>]
 *   node tools/native-spikes/measure-audio-cues.mjs --run <dir>/<runId>     (finds <runId>.mov|.mp4 and .json)
 * Exit: 0 PASS, 1 FAIL, 2 could not measure. Needs ffmpeg and ffprobe.
 *
 * Timing model (stated so the numbers are read right): the file spans
 * [recordCalled + startLatency, stopCalled + stopLatency]. A cue's place in
 * the file is t = soundStart - recordCalled - startLatency. The script
 * removes one constant offset (median over cues) and reports each cue's
 * residual: that is the jitter the athlete hears between beeps. The absolute
 * lateness (sound vs plan) is offset + startLatency; startLatency is not in
 * the file, so the script uses its lower bound (stopCalled - recordCalled)
 * minus the file duration. The true lateness is larger by the stop latency
 * (unknown, usually tens of ms). The pass criterion is "on time within
 * 100 ms" both ways, so with an allowance of 50 ms for the stop latency the
 * lower bound must lie in [-100, +50] ms: then the true lateness lies in
 * [-100, +100] ms whenever the stop latency is at most 50 ms (review F3). A
 * stop latency above 50 ms would go unseen; the owner's "in time" ear check
 * in NATIVE-SPIKES.md is the second guard.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

export const LIMITS = {
  residualMs: 100,
  /** The window for the lateness LOWER BOUND, ms: [-100, 100 - stopLatencyAllowanceMs]. */
  latenessWindowMs: [-100, 50],
  stopLatencyAllowanceMs: 50,
  durationAgreeS: 0.25,
  audioGapS: 0.1,
  dropoutS: 0.3,
  cutShortS: 1.0,
};

const SR = 16_000;
const FREQ = { countdown_tick: 1000, ready_cleared: 1000, countdown_go: 1500, time_up: 2000 };

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) out[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
  }
  return out;
}

function probe(file) {
  return JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { encoding: "utf8" }));
}

function packetTimes(file, sel) {
  const raw = execFileSync("ffprobe", ["-v", "error", "-select_streams", sel, "-show_entries", "packet=pts_time", "-of", "csv=p=0", file], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  return raw
    .split("\n")
    .map((l) => parseFloat(l))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
}

function decodeMono(file) {
  const buf = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-map", "0:a:0", "-ac", "1", "-ar", String(SR), "-f", "s16le", "-"], {
    maxBuffer: 1024 * 1024 * 1024,
  });
  const n = buf.length / 2;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = buf.readInt16LE(i * 2) / 32768;
  return x;
}

const median = (a) => {
  if (!a.length) return NaN;
  const s = [...a].sort((p, q) => p - q);
  return s[Math.floor(s.length / 2)];
};

function gaps(times, minGap) {
  const out = [];
  for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] > minGap) out.push({ at: times[i - 1], gap: times[i] - times[i - 1] });
  return out;
}

/** Runs of digital silence (every sample exactly 0) of at least minS, after the first 0.5 s. */
function dropouts(x, minS) {
  const out = [];
  let start = -1;
  const skip = Math.floor(0.5 * SR);
  for (let i = skip; i <= x.length; i++) {
    const zero = i < x.length && x[i] === 0;
    if (zero && start < 0) start = i;
    if (!zero && start >= 0) {
      if ((i - start) / SR >= minS) out.push({ at: start / SR, length: (i - start) / SR });
      start = -1;
    }
  }
  return out;
}

/** Fraction of a frame's power at f (rectangular window, f on an exact bin). */
function toneRatio(x, from, n, f) {
  const w = (2 * Math.PI * f) / SR;
  const c = 2 * Math.cos(w);
  let s1 = 0;
  let s2 = 0;
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const v = x[from + i];
    energy += v * v;
    const s0 = v + c * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const power = s1 * s1 + s2 * s2 - c * s1 * s2;
  const amp = (2 * Math.sqrt(Math.max(power, 0))) / n;
  const ms = energy / n;
  return { ratio: ms > 0 ? (amp * amp) / 2 / ms : 0, levelDb: 20 * Math.log10(amp + 1e-12) };
}

/** RBJ band-pass, then a 2 ms envelope: for the onset inside a detected burst. */
function envelope(x, f) {
  const Q = 8;
  const w0 = (2 * Math.PI * f) / SR;
  const alpha = Math.sin(w0) / (2 * Q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const b2 = -alpha / a0;
  const a1 = (-2 * Math.cos(w0)) / a0;
  const a2 = (1 - alpha) / a0;
  const env = new Float32Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  let e = 0;
  const k = 1 - Math.exp(-1 / (0.002 * SR));
  for (let i = 0; i < x.length; i++) {
    const y = b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = y;
    e += k * (Math.abs(y) - e);
    env[i] = e;
  }
  return env;
}

/** Bursts of a tone: frames of 20 ms every 5 ms where the tone holds 30% of the power and is above -45 dBFS for 40 ms or more. */
export function detectTone(x, f) {
  const N = 320;
  const HOP = 80;
  const hits = [];
  for (let from = 0; from + N <= x.length; from += HOP) {
    const { ratio, levelDb } = toneRatio(x, from, N, f);
    hits.push(ratio >= 0.3 && levelDb >= -45);
  }
  const bursts = [];
  let start = -1;
  for (let i = 0; i <= hits.length; i++) {
    const on = i < hits.length && hits[i];
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      const len = ((i - start) * HOP) / SR;
      if (len >= 0.04 - 1e-9) bursts.push({ startS: (start * HOP) / SR, endS: ((i - 1) * HOP + N) / SR });
      start = -1;
    }
  }
  if (!bursts.length) return [];
  const env = envelope(x, f);
  return bursts.map((b) => {
    const a = Math.floor(b.startS * SR);
    const z = Math.min(x.length, Math.floor(b.endS * SR));
    const peak = median(Array.from(env.subarray(a, z)));
    const from = Math.max(0, a - Math.floor(0.03 * SR));
    let i = from;
    while (i < z && env[i] < 0.5 * peak) i++;
    return { onsetS: i / SR, endS: b.endS };
  });
}

/** The time-up cue is three pulses: one detection per cue, the first pulse. */
function groupPulses(dets, withinS) {
  const out = [];
  for (const d of dets) {
    const last = out[out.length - 1];
    if (last && d.onsetS - last.onsetS < withinS) continue;
    out.push(d);
  }
  return out;
}

/** One constant offset by vote (pairs of the same kind within -1..+2 s), then the median of the matched residuals. */
export function alignCues(planned, detected) {
  const votes = [];
  for (const p of planned) for (const d of detected[p.freq] ?? []) {
    const off = d.onsetS - p.relS;
    if (off >= -1 && off <= 2) votes.push(off);
  }
  let best = { off: 0, n: -1 };
  for (const v of votes) {
    const n = votes.filter((w) => Math.abs(w - v) <= 0.15).length;
    if (n > best.n) best = { off: v, n };
  }
  const match = (off) =>
    planned.map((p) => {
      let hit = null;
      for (const d of detected[p.freq] ?? []) {
        const r = d.onsetS - (p.relS + off);
        if (Math.abs(r) <= 0.3 && (!hit || Math.abs(r) < Math.abs(hit.r))) hit = { d, r };
      }
      return { ...p, detectedS: hit ? hit.d.onsetS : null };
    });
  const first = match(best.off);
  const resid = first.filter((m) => m.detectedS !== null).map((m) => m.detectedS - m.relS);
  const offset = resid.length ? median(resid) : null;
  const final = offset === null ? first : match(offset);
  return {
    offsetS: offset,
    cues: final.map((m) => ({ ...m, residualMs: m.detectedS === null || offset === null ? null : Math.round((m.detectedS - m.relS - offset) * 1000) })),
  };
}

export function measure(videoFile, log) {
  const info = probe(videoFile);
  const v = info.streams.find((s) => s.codec_type === "video");
  const a = info.streams.find((s) => s.codec_type === "audio");
  const fileDur = parseFloat(info.format.duration);
  const vDur = v ? parseFloat(v.duration ?? info.format.duration) : null;
  const aDur = a ? parseFloat(a.duration ?? info.format.duration) : null;
  const vTimes = v ? packetTimes(videoFile, "v:0") : [];
  const aTimes = a ? packetTimes(videoFile, "a:0") : [];
  const frame = median(vTimes.slice(1).map((t, i) => t - vTimes[i]));
  const vGaps = gaps(vTimes, Math.max(0.25, 4 * (frame || 0.033)));
  const aGaps = gaps(aTimes, LIMITS.audioGapS);
  const x = a ? decodeMono(videoFile) : new Float32Array(0);
  const drop = dropouts(x, LIMITS.dropoutS);
  const expectedS = (log.stopCalledAtMs - log.recordCalledAtMs) / 1000;

  const continuity = {
    streams: { video: !!v, audio: !!a, videoCodec: v?.codec_name ?? null, audioCodec: a?.codec_name ?? null, audioRate: a ? Number(a.sample_rate) : null },
    durations: { file: fileDur, video: vDur, audio: aDur, expectedFromLog: expectedS },
    videoFrameS: frame,
    videoGaps: vGaps,
    audioGaps: aGaps,
    audioDropouts: drop,
  };
  const a1 =
    !!v &&
    !!a &&
    Math.abs(vDur - aDur) <= LIMITS.durationAgreeS &&
    vGaps.length === 0 &&
    aGaps.length === 0 &&
    drop.length === 0 &&
    fileDur >= expectedS - LIMITS.cutShortS;

  const planned = (log.cues ?? []).map((c) => ({
    cue: c.cue,
    probe: !!c.probe,
    freq: FREQ[c.cue],
    relS: (c.plannedAtMs - log.recordCalledAtMs) / 1000,
    jsLateMs: c.calledAtMs ? c.calledAtMs - c.plannedAtMs : null,
    playCallMs: c.calledAtMs && c.returnedAtMs ? c.returnedAtMs - c.calledAtMs : null,
    error: c.error ?? null,
  }));
  const detected = {};
  for (const f of [1000, 1500, 2000]) {
    const d = a ? detectTone(x, f) : [];
    detected[f] = f === 2000 ? groupPulses(d, 1.0) : d;
  }
  const control = log.options?.candidate === "control";
  const aligned = alignCues(planned, detected);
  const startLatencyMinS = expectedS - fileDur;
  const latenessLowerMs = aligned.offsetS === null ? null : Math.round((aligned.offsetS + startLatencyMinS) * 1000);
  const missing = aligned.cues.filter((c) => c.detectedS === null).length;
  const totalDetections = Object.values(detected).reduce((n, d) => n + d.length, 0);
  const maxResid = aligned.cues.reduce((m, c) => (c.residualMs === null ? m : Math.max(m, Math.abs(c.residualMs))), 0);

  const a2 = control ? totalDetections === 0 : planned.length > 0 && missing === 0;
  const [lo, hi] = LIMITS.latenessWindowMs;
  const a3 = control ? null : missing === 0 && maxResid <= LIMITS.residualMs && latenessLowerMs !== null && latenessLowerMs >= lo && latenessLowerMs <= hi;
  const verdict = a1 && a2 && (control || a3) ? "PASS" : "FAIL";
  return {
    runId: log.runId,
    candidate: log.options?.candidate ?? null,
    options: log.options ?? null,
    device: log.device ?? null,
    file: basename(videoFile),
    verdict,
    checks: {
      A1_continuity: a1,
      A2_presence: a2,
      A3_timing: a3,
    },
    timing: {
      offsetMs: aligned.offsetS === null ? null : Math.round(aligned.offsetS * 1000),
      startLatencyLowerBoundMs: Math.round(startLatencyMinS * 1000),
      latenessLowerBoundMs: latenessLowerMs,
      maxResidualMs: maxResid,
      missing,
      cues: aligned.cues,
      extraDetections: control ? totalDetections : totalDetections - (planned.length - missing),
    },
    continuity,
    hapticCalls: (log.hapticCalls ?? []).length,
    limits: LIMITS,
  };
}

function summary(r) {
  const yes = (b) => (b === null ? "n/a" : b ? "pass" : "FAIL");
  const lines = [
    `run ${r.runId} candidate ${r.candidate} on ${r.device?.modelName ?? "?"} iOS ${r.device?.osVersion ?? "?"}: ${r.verdict}`,
    `  A1 continuity ${yes(r.checks.A1_continuity)}: file ${r.continuity.durations.file?.toFixed(2)} s (log ${r.continuity.durations.expectedFromLog.toFixed(2)} s), video ${r.continuity.durations.video?.toFixed(2)} s, audio ${r.continuity.durations.audio?.toFixed(2)} s, video gaps ${r.continuity.videoGaps.length}, audio gaps ${r.continuity.audioGaps.length}, dropouts ${r.continuity.audioDropouts.length}`,
    `  A2 presence ${yes(r.checks.A2_presence)}: missing ${r.timing.missing} of ${r.timing.cues.length}, extra detections ${r.timing.extraDetections}`,
    `  A3 timing ${yes(r.checks.A3_timing)}: max residual ${r.timing.maxResidualMs} ms, offset ${r.timing.offsetMs} ms, lateness lower bound ${r.timing.latenessLowerBoundMs} ms (window ${r.limits.latenessWindowMs[0]} to ${r.limits.latenessWindowMs[1]} ms: true lateness within 100 ms if the stop latency is at most ${r.limits.stopLatencyAllowanceMs} ms; start latency >= ${r.timing.startLatencyLowerBoundMs} ms)`,
  ];
  for (const c of r.timing.cues) {
    lines.push(
      `    ${c.cue}${c.probe ? " (probe)" : ""} at ${c.relS.toFixed(3)} s: ${c.detectedS === null ? "NOT FOUND" : `found ${c.detectedS.toFixed(3)} s, residual ${c.residualMs} ms`}; js late ${c.jsLateMs ?? "?"} ms, play call ${c.playCallMs ?? "?"} ms${c.error ? `, error ${c.error}` : ""}`,
    );
  }
  return lines.join("\n");
}

function main() {
  const a = args(process.argv.slice(2));
  let video = a.video;
  let logFile = a.log;
  if (a.run) {
    logFile = `${a.run}.json`;
    video = [".mov", ".mp4", ".MOV"].map((e) => `${a.run}${e}`).find((p) => existsSync(p));
  }
  if (!video || !logFile || !existsSync(video) || !existsSync(logFile)) {
    console.error("usage: measure-audio-cues.mjs --video <file> --log <json> | --run <dir>/<runId>");
    process.exit(2);
  }
  let report;
  try {
    report = measure(video, JSON.parse(readFileSync(logFile, "utf8")));
  } catch (err) {
    console.error(`could not measure: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }
  const out = a.out ?? join(dirname(logFile), `${basename(logFile, ".json")}.measure.json`);
  writeFileSync(out, JSON.stringify(report, null, 2));
  console.log(summary(report));
  console.log(`report: ${out}`);
  process.exit(report.verdict === "PASS" ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
